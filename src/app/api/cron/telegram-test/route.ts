import { NextResponse } from 'next/server';
import { sendTelegramMessage } from '@/lib/telegram';
import { getDbHosoffice } from '@/lib/db-server';
import * as schema from '@/db/schema';
import { eq } from 'drizzle-orm';

/**
 * API Route สำหรับทดสอบการส่งข้อความเข้าห้องแชต Telegram Bot มือถือ
 * GET /api/cron/telegram-test?token=BOT_TOKEN&chat_id=CHAT_ID&msg=ทดสอบ
 * หรือ GET /api/cron/telegram-test?userId=USER_ID&msg=ทดสอบ
 */
export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const userId = searchParams.get('userId');
        let token = searchParams.get('token');
        let chatId = searchParams.get('chat_id');
        const msg = searchParams.get('msg') || '🔔 [ระบบทดสอบ] ทดสอบเชื่อมต่อ Telegram Bot สำเร็จในระบบพยาบาล!';

        if (userId) {
            const dbHos = getDbHosoffice();
            const hrPeople = await dbHos.select()
                .from(schema.hrPerson)
                .where(eq(schema.hrPerson.id, Number(userId)));
            const user = hrPeople[0];
            if (user) {
                token = user.telegramBotToken;
                chatId = user.telegramChatId;
            }
            if (!token || !chatId) {
                return NextResponse.json({
                    success: false,
                    error: `ไม่สามารถส่งข้อความทดสอบได้เนื่องจากพนักงาน ID: ${userId} ยังไม่ได้ลงทะเบียนข้อมูล Telegram ในระบบ HosOffice`
                }, { status: 400 });
            }
        }

        if (!token || !chatId) {
            return NextResponse.json({
                success: false,
                error: 'กรุณาระบุ token และ chat_id หรือ userId ใน Query Parameters เพื่อใช้ทดสอบ'
            }, { status: 400 });
        }

        const ok = await sendTelegramMessage(token, chatId, msg);
        if (ok) {
            return NextResponse.json({
                success: true,
                message: 'ส่งข้อความทดสอบสำเร็จแล้ว! โปรดตรวจสอบในแอปพลิเคชัน Telegram ของท่าน'
            });
        } else {
            return NextResponse.json({
                success: false,
                error: 'ส่งข้อความล้มเหลว กรุณาตรวจสอบความถูกต้องของ Bot Token และ Chat ID หรือเช็คสัญญาณอินเทอร์เน็ต'
            }, { status: 500 });
        }
    } catch (e: any) {
        console.error('[Telegram Test Route Error]:', e);
        return NextResponse.json({
            success: false,
            error: e.message || 'Internal Server Error'
        }, { status: 500 });
    }
}

