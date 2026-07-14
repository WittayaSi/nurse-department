import { NextResponse } from 'next/server';
import { getDbHosoffice, getDbApp } from '@/lib/db-server';
import * as schema from '@/db/schema';
import { eq } from 'drizzle-orm';
import { sendTelegramMessage } from '@/lib/telegram';

/**
 * API Route สำหรับการทำ Cron Job เพื่อแจ้งเตือนใบอนุญาตประกอบวิชาชีพใกล้หมดอายุทาง Telegram
 * รองรับทั้ง Query String (?secret=...) หรือ Headers (Authorization: Bearer ...)
 * GET /api/cron/license-warnings
 */
export async function GET(request: Request) {
    try {
        // 1. ตรวจสอบความปลอดภัยด้วยรหัสผ่านความปลอดภัย (Secret Key Verification)
        const { searchParams } = new URL(request.url);
        const secretParam = searchParams.get('secret');
        const authHeader = request.headers.get('authorization');

        const expectedSecret = process.env.CRON_SECRET || 'nurse-cron-secret-token';
        let isAuthorized = false;

        if (secretParam === expectedSecret) {
            isAuthorized = true;
        } else if (authHeader === `Bearer ${expectedSecret}`) {
            isAuthorized = true;
        }

        // หากมีการตั้งค่า CRON_SECRET ใน .env แต่ไม่ผ่านสิทธิ์
        if (!isAuthorized && process.env.CRON_SECRET) {
            return new NextResponse('Unauthorized: Invalid secret key', { status: 401 });
        }

        const dbHos = getDbHosoffice();
        const dbAp = getDbApp();

        // 2. ดึงข้อมูลใบประกอบวิชาชีพทั้งหมดของแอป
        const allLicenses = await dbAp.select().from(schema.licenses);

        // ดึงประเภทใบอนุญาตวิชาชีพทั้งหมดมาทำแผนที่คีย์ (Lookup dictionary) เพื่อลดการคิวรี่ซ้ำซ้อนใน Loop
        const allLicenseTypes = await dbAp.select().from(schema.licenseTypes);
        const licenseTypeMap = new Map(allLicenseTypes.map((t: any) => [t.id, t.name]));

        const today = new Date();
        // ดึงค่าจำนวนวันแจ้งเตือนล่วงหลังจากระบบตั้งค่า (Default component = 30 วัน)
        let warningThresholdDays = 30;
        try {
            const thresholdSetting = await dbAp.select()
                .from(schema.systemSettings)
                .where(eq(schema.systemSettings.key, 'warningThresholdDays'));
            if (thresholdSetting[0] && thresholdSetting[0].value) {
                const val = parseInt(thresholdSetting[0].value, 10);
                if (!isNaN(val) && val > 0) warningThresholdDays = val;
            }
        } catch (e) {
            console.error('[Warning Threshold Cron Config Error]:', e);
        }

        let alertedCount = 0;
        const alertList: any[] = [];

        // 3. วนลูปตรวจสอบใบประกอบวิชาชีพแต่ละรายการ
        for (const lic of allLicenses) {
            if (!lic.expiryDate) continue;

            const expDate = new Date(lic.expiryDate);
            if (isNaN(expDate.getTime())) continue; // ข้ามหากวันหมดอายุไม่ถูกต้อง

            // คำนวณจำนวนวันที่เหลือก่อนหมดอายุ
            const timeDiff = expDate.getTime() - today.getTime();
            const diffDays = Math.ceil(timeDiff / (1000 * 60 * 60 * 24));

            // ตรวจสอบว่าใกล้หมดอายุ (อยู่ในช่วง 1 ถึง 30 วันข้างหน้า)
            if (diffDays > 0 && diffDays <= warningThresholdDays) {
                const targetStaffId = Number(lic.staffId);
                if (isNaN(targetStaffId)) continue;

                // ดึงข้อมูลบัญชีผู้ใช้และ Telegram Bot Token/Chat ID จาก db ฐานข้อมูลกลาง (hr_person)
                const hrPeople = await dbHos.select()
                    .from(schema.hrPerson)
                    .where(eq(schema.hrPerson.id, targetStaffId));

                const user = hrPeople[0];
                if (!user) continue;

                const botToken = user.telegramBotToken;
                const chatId = user.telegramChatId;

                // ข้ามหากไม่มีการตั้งค่า Telegram Bot Token หรือ Chat ID ไว้ในโปรไฟล์ของผู้ใช้นี้
                if (!botToken || !chatId) {
                    continue;
                }

                const licenseTypeName = licenseTypeMap.get(lic.licenseTypeId) || 'ใบอนุญาตประกอบวิชาชีพ';
                const fullname = `${user.hrFname || ''} ${user.hrLname || ''}`.trim();

                // สร้างข้อความเตือนรูปแบบ HTML
                const message = `⚠️ <b>แจ้งเตือนใบประกอบวิชาชีพใกล้หมดอายุ</b>\n\n` +
                    `👤 เรียนคุณ: <b>${fullname}</b>\n` +
                    `📜 เอกสาร: <b>${licenseTypeName}</b>\n` +
                    `🔢 เลขที่: <code>${lic.licenseNo}</code>\n` +
                    `📅 วันสิ้นอายุ: <b>${lic.expiryDate}</b> (เหลืออีกประมาณ <b>${diffDays} วัน</b>)\n\n` +
                    `🔴 โปรดดำเนินการต่ออายุเอกสารใบประกอบวิชาชีพ`;

                const isSent = await sendTelegramMessage(botToken, chatId, message);
                if (isSent) {
                    alertedCount++;
                    alertList.push({
                        staffId: lic.staffId,
                        fullname,
                        licenseNo: lic.licenseNo,
                        licenseTypeName,
                        expiryDate: lic.expiryDate,
                        daysLeft: diffDays
                    });
                }
            }
        }

        return NextResponse.json({
            success: true,
            alertedCount,
            alertsDispatched: alertList
        });
    } catch (e: any) {
        console.error('[Cron License Warnings Exception]:', e);
        return new NextResponse(e.message || 'Internal Server Error', { status: 500 });
    }
}
