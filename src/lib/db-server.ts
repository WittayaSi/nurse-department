import { drizzle } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import * as schema from '../db/schema';
import { eq, and, inArray, desc } from 'drizzle-orm';
import crypto from 'crypto';
import { sendTelegramMessage } from './telegram';

let poolHosoffice: mysql.Pool | null = null;
let poolApp: mysql.Pool | null = null;

const SESSION_SECRET = process.env.SESSION_SECRET || 'nurse-dept-fallback-key';

/**
 * generateSessionToken
 * Creates a cryptographically signed HMAC token for the logged-in user.
 */
export function generateSessionToken(username: string, role: string): string {
    const timestamp = Date.now();
    const data = `${username}:${role}:${timestamp}`;
    const hmac = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('hex');
    return `${data}.${hmac}`;
}

export function getDbHosoffice() {
    if (!poolHosoffice) {
        const uri = process.env.DATABASE_URL_HOSOFFICE || 'mysql://root:password@127.0.0.1:3306/hosoffice';
        poolHosoffice = mysql.createPool({
            uri,
            connectionLimit: 10,
            waitForConnections: true,
            queueLimit: 0,
            enableKeepAlive: true,
        });
    }
    return drizzle(poolHosoffice, { mode: 'default', schema });
}

export function getDbApp() {
    if (!poolApp) {
        const uri = process.env.DATABASE_URL_APP || 'mysql://root:password@127.0.0.1:3306/app';
        poolApp = mysql.createPool({
            uri,
            connectionLimit: 10,
            waitForConnections: true,
            queueLimit: 0,
            enableKeepAlive: true,
        });
    }
    return drizzle(poolApp, { mode: 'default', schema });
}

// -------------------------------------------------------------
// System Audit Log Writer
// -------------------------------------------------------------
async function writeLog(actor: string, action: string, target: string, refId: string | null, details: string) {
    try {
        const dbAp = getDbApp();
        await dbAp.insert(schema.systemLogs).values({
            actor,
            action,
            target,
            refId: refId ? String(refId) : null,
            details,
        });
    } catch (e) {
        console.error('Error writing system log:', e);
    }
}

// -------------------------------------------------------------
// Helper utility functions for parsing dates, age and generation
// -------------------------------------------------------------
function formatDateString(dateVal: any): string {
    if (!dateVal) return '';
    try {
        const dateObj = dateVal instanceof Date ? dateVal : new Date(dateVal);
        if (isNaN(dateObj.getTime())) return '';
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    } catch (e) {
        return '';
    }
}

function calculateAge(birthdayVal: any): number | null {
    if (!birthdayVal) return null;
    try {
        const birth = birthdayVal instanceof Date ? birthdayVal : new Date(birthdayVal);
        if (isNaN(birth.getTime())) return null;
        const today = new Date();
        let age = today.getFullYear() - birth.getFullYear();
        const m = today.getMonth() - birth.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
            age--;
        }
        return age;
    } catch (e) {
        return null;
    }
}

function calculateGeneration(birthdayVal: any): string {
    if (!birthdayVal) return 'Gen Y';
    try {
        const birth = birthdayVal instanceof Date ? birthdayVal : new Date(birthdayVal);
        if (isNaN(birth.getTime())) return 'Gen Y';
        const year = birth.getFullYear();
        if (year <= 1964) return 'Baby Boomer';
        if (year <= 1979) return 'Gen X';
        if (year <= 1994) return 'Gen Y';
        if (year <= 2009) return 'Gen Z';
        if (year <= 2024) return 'Gen Alpha';
        return 'Gen Beta';
    } catch (e) {
        return 'Gen Y';
    }
}

function parseHrImage(hrImage: any, appPhoto: string | null | undefined): string | null {
    if (hrImage) {
        try {
            const buffer = Buffer.isBuffer(hrImage) ? hrImage : Buffer.from(hrImage);
            if (buffer && buffer.length > 0) {
                const base64Str = buffer.toString('base64');
                let mimeType = 'image/jpeg';
                if (buffer.length > 4) {
                    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
                        mimeType = 'image/png';
                    } else if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) {
                        mimeType = 'image/gif';
                    }
                }
                return `data:${mimeType};base64,${base64Str}`;
            }
        } catch (e) {
            console.error('Error parsing hrImage blob:', e);
        }
    }
    return appPhoto || null;
}

// -------------------------------------------------------------
// Core Database execute functions
// -------------------------------------------------------------
async function checkIsAdmin(dbHos: any, actor: string): Promise<boolean> {
    if (!actor || actor === 'system') return false;
    const actorRows = await dbHos.select().from(schema.hrPerson)
        .where(eq(schema.hrPerson.hrUsername, actor));
    const actorRow = actorRows[0];
    return !!(actorRow && (actorRow.userType === 'SUPER' || actorRow.userType === 'ADMIN'));
}

/**
 * verifyActorSession
 * Verification helper targeting API requests. Compares the supplied password hash
 * token header parameter against the official stored credentials in database to enforce validity.
 * 
 * ฟังก์ชันสำหรับตรวจสอบความปลอดภัยช่วงเซสชันเปรียบเทียบโทเค็นรหัสผ่านของผู้เข้าใช้กับฐานข้อมูลตรง
 */
export async function verifyActorSession(actor: string, token: string): Promise<boolean> {
    if (!actor || !token || actor === 'system') return false;
    try {
        const parts = token.split('.');
        if (parts.length === 2) {
            // HMAC token validation path
            const [data, signature] = parts;
            const expectedSignature = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('hex');
            if (expectedSignature !== signature) {
                console.warn(`[Security] Session token signature mismatch for actor="${actor}"`);
                return false;
            }

            const [username, role, timestampStr] = data.split(':');
            if (username !== actor) {
                console.warn(`[Security] Session token actor mismatch for actor="${actor}"`);
                return false;
            }

            // Database status check to enforce user is still active (hrStatusId = 01)
            const dbHos = getDbHosoffice();
            const rows = await dbHos.select({ hrStatusId: schema.hrPerson.hrStatusId }).from(schema.hrPerson)
                .where(eq(schema.hrPerson.hrUsername, actor));
            const row = rows[0];
            if (!row || row.hrStatusId !== '01') {
                console.warn(`[Security] Session check failed: user "${actor}" not found or inactive`);
                return false;
            }

            return true;
        } else {
            // Legacy MD5 fallback validation path
            const dbHos = getDbHosoffice();
            const rows = await dbHos.select({ hrPassword: schema.hrPerson.hrPassword, hrStatusId: schema.hrPerson.hrStatusId }).from(schema.hrPerson)
                .where(eq(schema.hrPerson.hrUsername, actor));
            const row = rows[0];
            if (!row || row.hrStatusId !== '01' || !row.hrPassword) return false;

            return row.hrPassword.toLowerCase() === token.toLowerCase();
        }
    } catch (e: any) {
        console.error('[Security] Session verification error:', e.message);
        return false;
    }
}

/**
 * getActorPrivileges
 * Helper function to retrieve security role and sub-department context for an actor.
 */
async function getActorPrivileges(dbHos: any, actor: string) {
    if (!actor || actor === 'system') {
        return { isSystem: true, isAdmin: false, isHead: false, isDepHead: false, id: null, subDepId: null };
    }
    const actorRows = await dbHos.select().from(schema.hrPerson)
        .where(eq(schema.hrPerson.hrUsername, actor));
    const actorRow = actorRows[0];
    if (!actorRow) {
        return { isSystem: false, isAdmin: false, isHead: false, isDepHead: false, id: null, subDepId: null };
    }

    const isAdmin = actorRow.userType === 'SUPER' || actorRow.userType === 'ADMIN';
    if (isAdmin) {
        return { isSystem: false, isAdmin: true, isHead: false, isDepHead: false, id: actorRow.id, subDepId: actorRow.hrDepartmentSubId };
    }

    const subDeps = await dbHos.select().from(schema.hrDepartmentSub);
    const deps = await dbHos.select().from(schema.hrDepartment);
    const isDepHead = deps.some((d: any) => String(d.leaderHrId) === String(actorRow.id) && d.id === '01');
    const isHead = isDepHead ||
        subDeps.some((d: any) => String(d.leaderHrId) === String(actorRow.id)) ||
        actorRow.positionInWork?.includes('หัวหน้า') ||
        actorRow.posi?.includes('หัวหน้า');

    return {
        isSystem: false,
        isAdmin: false,
        isHead,
        isDepHead,
        id: actorRow.id,
        subDepId: actorRow.hrDepartmentSubId
    };
}

/**
 * checkSecurityAuth
 * Verifies if the request actor has permission to read/write records for targetStaffId (IDOR validation).
 */
async function checkSecurityAuth(dbHos: any, actor: string, targetStaffId: string | number | null): Promise<boolean> {
    const privs = await getActorPrivileges(dbHos, actor);
    if (privs.isSystem || privs.isAdmin || privs.isDepHead) return true;
    if (!privs.id) return false;

    if (!targetStaffId) return true;

    const targetIdNum = Number(targetStaffId);
    if (isNaN(targetIdNum)) return false;

    if (privs.isHead) {
        if (targetIdNum === privs.id) return true;
        const targetRows = await dbHos.select().from(schema.hrPerson)
            .where(eq(schema.hrPerson.id, targetIdNum));
        const targetRow = targetRows[0];
        return targetRow?.hrDepartmentSubId === privs.subDepId;
    }

    // Nurse
    return targetIdNum === privs.id;
}

export async function executeDbServer(table: string, action: string, params: any[], actor: string = 'system') {
    const dbHos = getDbHosoffice();
    const dbAp = getDbApp();

    if (table === 'users') {
        if (action === 'findMany') {
            const isAdmin = await checkIsAdmin(dbHos, actor);
            // Find active users (Bypass for Admin to display '01' and '18')
            const rows = await dbHos.select().from(schema.hrPerson)
                .where(isAdmin
                    ? and(
                        inArray(schema.hrPerson.hrDepartmentId, ['01', '18']),
                        eq(schema.hrPerson.hrStatusId, '01')
                    )
                    : and(
                        eq(schema.hrPerson.hrDepartmentId, '01'),
                        eq(schema.hrPerson.hrStatusId, '01')
                    )
                );
            const subDeps = await dbHos.select().from(schema.hrDepartmentSub);
            const deps = await dbHos.select().from(schema.hrDepartment);

            return rows.map(row => {
                const isDepHead = deps.some(d => String(d.leaderHrId) === String(row.id) && d.id === '01');
                let role = 'nurse';
                if (row.userType === 'SUPER' || row.userType === 'ADMIN') role = 'admin';
                else if (isDepHead || subDeps.some(d => String(d.leaderHrId) === String(row.id)) || row.positionInWork?.includes('หัวหน้า') || row.posi?.includes('หัวหน้า')) role = 'head';

                return {
                    id: row.id,
                    username: row.hrUsername || '',
                    password: row.hrPassword || '',
                    role: role,
                    fullname: `${row.hrFname || ''} ${row.hrLname || ''}`.trim(),
                    isDepHead: isDepHead,
                    hasTelegram: !!(row.telegramBotToken && row.telegramChatId)
                };
            });
        }
        if (action === 'findUnique') {
            const [username, password] = params;
            const rows = await dbHos.select().from(schema.hrPerson)
                .where(and(
                    eq(schema.hrPerson.hrUsername, username),
                    eq(schema.hrPerson.hrStatusId, '01')
                ));
            const row = rows[0];
            if (!row) {
                await writeLog(username, 'LOGIN_FAILED', 'users', null, 'เข้าสู่ระบบล้มเหลว: ไม่พบผู้ใช้งาน หรือถูกระงับสิทธิ์');
                return null;
            }

            const isAdmin = row.userType === 'SUPER' || row.userType === 'ADMIN';
            // Non-admins must belong to Nursing Department '01'
            if (!isAdmin && row.hrDepartmentId !== '01') {
                await writeLog(username, 'LOGIN_FAILED', 'users', String(row.id), 'เข้าสู่ระบบล้มเหลว: ไม่ใช่ผู้ปฏิบัติงานกลุ่มการพยาบาล');
                return null;
            }

            if (password) {
                const hashed = crypto.createHash('md5').update(password).digest('hex');
                if (row.hrPassword?.toLowerCase() !== hashed.toLowerCase()) {
                    await writeLog(username, 'LOGIN_FAILED', 'users', String(row.id), 'เข้าสู่ระบบล้มเหลว: รหัสผ่านไม่ถูกต้อง');
                    return null;
                }
            }

            const subDeps = await dbHos.select().from(schema.hrDepartmentSub);
            const deps = await dbHos.select().from(schema.hrDepartment);
            const isDepHead = deps.some(d => String(d.leaderHrId) === String(row.id) && d.id === '01');

            let role = 'nurse';
            if (row.userType === 'SUPER' || row.userType === 'ADMIN') role = 'admin';
            else if (isDepHead || subDeps.some(d => String(d.leaderHrId) === String(row.id)) || row.positionInWork?.includes('หัวหน้า') || row.posi?.includes('หัวหน้า')) role = 'head';

            // Check if global 2FA is enabled
            let enable2FA = false;
            try {
                const setting = await dbAp.select()
                    .from(schema.systemSettings)
                    .where(eq(schema.systemSettings.key, 'enable2FA'));
                if (setting[0] && setting[0].value === 'true') {
                    enable2FA = true;
                }
            } catch (err) {
                console.error('[2FA Config Load Error]', err);
            }

            if (enable2FA) {
                const hasTelegram = !!(row.telegramBotToken && row.telegramChatId);
                if (!hasTelegram) {
                    await writeLog(username, 'LOGIN_FAILED_2FA', 'users', String(row.id), 'เข้าสู่ระบบล้มเหลว: จำเป็นต้องตั้งค่า Telegram 2FA ก่อนเข้าใช้งาน');
                    return {
                        status: 'REQUIRES_2FA_SETUP',
                        message: 'ชื่อบัญชีของคุณถูกเปิดใช้งานระบบยืนยันตัวตนสองขั้นตอน (2FA) แต่พบบัญชียังไม่ได้ลงทะเบียนเข้ากับระบบบอต Telegram ในทะเบียนประวัติบุคลากร กรุณาติดต่อผู้ดูแลระบบเพื่อแจ้งลงทะเบียน Telegram ให้เปิดการทำงาน'
                    };
                }

                // Generates random 6-digit OTP
                const otp = String(Math.floor(100000 + Math.random() * 900000));
                const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes expiration

                // Save to login_otps table
                await dbAp.insert(schema.loginOtps).values({
                    username: row.hrUsername || '',
                    otpCode: otp,
                    expiresAt: expiresAt
                });

                // Send Telegram OTP Message
                const botToken = row.telegramBotToken!;
                const chatId = row.telegramChatId!;
                const msg = `⚡ <b>รหัสความปลอดภัยเข้าสู่ระบบ (2FA OTP)</b>\n\nรหัส OTP สำหรับเข้าใช้งานระบบแผนกพยาบาลของคุณคือ: <code>${otp}</code>\n\n<i>รหัสนี้มีอายุใช้งาน 5 นาที กรุณาอย่าส่งต่อข้อมูลนี้ให้ผู้อื่น</i>`;

                const sent = await sendTelegramMessage(botToken, chatId, msg);
                if (!sent) {
                    console.error('[2FA OTP Dispatch failed] to chat user:', row.hrUsername);
                }

                await writeLog(username, '2FA_OTP_SENT', 'users', String(row.id), 'ส่งรหัสยืนยัน OTP ไปยังบัญชี Telegram ของผู้ใช้เรียบร้อย');

                return {
                    status: 'REQUIRES_2FA',
                    username: row.hrUsername || ''
                };
            }

            const sessionToken = generateSessionToken(row.hrUsername || '', role);
            await writeLog(username, 'LOGIN_SUCCESS', 'users', String(row.id), `เข้าสู่ระบบสำเร็จ (สิทธิ์: ${role === 'admin' ? 'ผู้ดูแลระบบ' : role === 'head' ? (isDepHead ? 'หัวหน้ากลุ่มงานการพยาบาล' : 'หัวหน้าตึก') : 'พยาบาลทั่วไป'})`);

            return {
                status: 'SUCCESS',
                id: row.id,
                username: row.hrUsername || '',
                password: sessionToken,
                role: role,
                fullname: `${row.hrFname || ''} ${row.hrLname || ''}`.trim(),
                isDepHead: isDepHead
            };
        }
        if (action === 'verifyOTP') {
            const [username, otpCode] = params;

            // Query current active OTPs for the username
            const otps = await dbAp.select()
                .from(schema.loginOtps)
                .where(eq(schema.loginOtps.username, username))
                .orderBy(desc(schema.loginOtps.id));

            const matchedOtp = otps.find(o => o.otpCode === otpCode);
            if (!matchedOtp) {
                await writeLog(username, '2FA_VERIFY_FAILED', 'users', null, 'ยืนยัน OTP ล้มเหลว: รหัสผ่านยืนยันไม่ถูกต้อง');
                return { status: 'INVALID_OTP', message: 'รหัส OTP ไม่ถูกต้อง' };
            }

            // Check expiration
            if (new Date() > new Date(matchedOtp.expiresAt)) {
                await writeLog(username, '2FA_VERIFY_FAILED', 'users', null, 'ยืนยัน OTP ล้มเหลว: รหัสยืนยันหมดอายุ');
                return { status: 'EXPIRED_OTP', message: 'รหัส OTP หมดอายุการใช้งานแล้ว' };
            }

            // Cleanup OTP records for this user (Delete multiple sessions if any)
            await dbAp.delete(schema.loginOtps).where(eq(schema.loginOtps.username, username));

            // Fetch user info to perform standard session token generation
            const rows = await dbHos.select().from(schema.hrPerson)
                .where(and(
                    eq(schema.hrPerson.hrUsername, username),
                    eq(schema.hrPerson.hrStatusId, '01')
                ));
            const row = rows[0];
            if (!row) {
                return { status: 'ERROR', message: 'ไม่พบผู้ใช้งานตามชื่อดังกล่าว' };
            }

            const subDeps = await dbHos.select().from(schema.hrDepartmentSub);
            const deps = await dbHos.select().from(schema.hrDepartment);
            const isDepHead = deps.some(d => String(d.leaderHrId) === String(row.id) && d.id === '01');

            let role = 'nurse';
            if (row.userType === 'SUPER' || row.userType === 'ADMIN') role = 'admin';
            else if (isDepHead || subDeps.some(d => String(d.leaderHrId) === String(row.id)) || row.positionInWork?.includes('หัวหน้า') || row.posi?.includes('หัวหน้า')) role = 'head';

            const sessionToken = generateSessionToken(row.hrUsername || '', role);

            await writeLog(username, 'LOGIN_SUCCESS_2FA', 'users', String(row.id), `เข้าสู่ระบบสำเร็จผ่าน 2FA OTP (สิทธิ์: ${role === 'admin' ? 'ผู้ดูแลระบบ' : role === 'head' ? (isDepHead ? 'หัวหน้ากลุ่มงานการพยาบาล' : 'หัวหน้าตึก') : 'พยาบาลทั่วไป'})`);

            return {
                status: 'SUCCESS',
                id: row.id,
                username: row.hrUsername || '',
                password: sessionToken,
                role: role,
                fullname: `${row.hrFname || ''} ${row.hrLname || ''}`.trim(),
                isDepHead: isDepHead
            };
        }

        // Custom creation and updates not allowed directly on HR users table over UI
        if (action === 'create') {
            throw new Error('การสร้างผู้ใช้ใหม่ต้องดำเนินการผ่านระบบจัดการบุคคลกลาง');
        }
        if (action === 'update') {
            throw new Error('ไม่อนุญาตให้แก้ไขข้อมูลบัญชีผู้ใช้งานผ่านระบบย่อย');
        }
        if (action === 'delete') {
            throw new Error('ไม่อนุญาตให้ลบบัญชีผู้ใช้งานผ่านระบบย่อย');
        }
    }

    if (table === 'personnel') {
        if (action === 'findMany') {
            const privs = await getActorPrivileges(dbHos, actor);
            let baseRows = [];

            if (privs.isSystem || privs.isAdmin) {
                baseRows = await dbHos.select().from(schema.hrPerson)
                    .where(and(
                        inArray(schema.hrPerson.hrDepartmentId, ['01', '18']),
                        eq(schema.hrPerson.hrStatusId, '01')
                    ));
            } else if (privs.isDepHead) {
                baseRows = await dbHos.select().from(schema.hrPerson)
                    .where(and(
                        eq(schema.hrPerson.hrDepartmentId, '01'),
                        eq(schema.hrPerson.hrStatusId, '01')
                    ));
            } else if (privs.isHead) {
                baseRows = await dbHos.select().from(schema.hrPerson)
                    .where(and(
                        eq(schema.hrPerson.hrDepartmentId, '01'),
                        eq(schema.hrPerson.hrDepartmentSubId, privs.subDepId || 0),
                        eq(schema.hrPerson.hrStatusId, '01')
                    ));
            } else {
                baseRows = await dbHos.select().from(schema.hrPerson)
                    .where(and(
                        eq(schema.hrPerson.id, privs.id || 0),
                        eq(schema.hrPerson.hrStatusId, '01')
                    ));
            }

            const appRows = await dbAp.select().from(schema.personnel);

            const personTypes = await dbHos.select().from(schema.hrPersonType);
            const positions = await dbHos.select().from(schema.hrPosition);
            const departmentsSub = await dbHos.select().from(schema.hrDepartmentSub);

            return baseRows.map(baseRow => {
                const appRow = appRows.find(r => r.userId === baseRow.id);
                const pTypeObj = personTypes.find(t => t.id === baseRow.hrPersonTypeId);
                const posObj = positions.find(p => p.id === baseRow.hrPositionId);
                const depSubObj = baseRow.hrDepartmentSubId
                    ? departmentsSub.find(d => d.id === baseRow.hrDepartmentSubId)
                    : null;

                return {
                    id: baseRow.id,
                    staffId: String(baseRow.id),
                    userId: baseRow.id,
                    fullname: `${baseRow.hrFname || ''} ${baseRow.hrLname || ''}`.trim(),
                    nickname: baseRow.nickname || appRow?.nickname || '',
                    photo: parseHrImage(baseRow.hrImage, appRow?.photo),
                    age: calculateAge(baseRow.hrBirthday),
                    birthdate: formatDateString(baseRow.hrBirthday),
                    gender: baseRow.sex === 'F' ? 'หญิง' : 'ชาย',
                    generation: calculateGeneration(baseRow.hrBirthday),
                    phone: baseRow.hrPhone || '',
                    specialty: appRow?.specialty || '',
                    employmentPosition: posObj?.name || baseRow.posi || baseRow.positionInWork || '',
                    employmentUnit: depSubObj?.name || baseRow.dep || '',
                    employmentType: pTypeObj?.name || 'ไม่ระบุ',
                    employmentStart: formatDateString(baseRow.hrStartworkDate) || 'ยังไม่กำหนด',
                    isCivilServant: pTypeObj?.name === 'ข้าราชการ' || baseRow.positionInWork?.includes('ข้าราชการ') || false,
                };
            });
        }
        if (action === 'findUniqueByStaffId' || action === 'findUniqueByUserId') {
            const [queryId] = params;
            const targetId = Number(queryId); // staffId is mapped to String(ID), userId in session is ID (number)

            if (isNaN(targetId)) return null;

            const authorized = await checkSecurityAuth(dbHos, actor, targetId);
            if (!authorized) {
                console.warn(`[Security] Unauthorized access block. Actor "${actor}" attempted to retrieve personnel ID "${targetId}"`);
                throw new Error('สิทธิ์ของคุณไม่เพียงพอสำหรับการเข้าถึงโปรไฟล์บุคลากรนี้');
            }

            const baseRows = await dbHos.select().from(schema.hrPerson)
                .where(eq(schema.hrPerson.id, targetId));
            const baseRow = baseRows[0];
            if (!baseRow) return null;

            // Fetch editable record from APP custom db details
            const appRows = await dbAp.select().from(schema.personnel)
                .where(eq(schema.personnel.userId, baseRow.id));
            const appRow = appRows[0] || null;

            // Query lookup items
            const [pTypeObj] = baseRow.hrPersonTypeId
                ? await dbHos.select().from(schema.hrPersonType).where(eq(schema.hrPersonType.id, baseRow.hrPersonTypeId))
                : [];
            const [posObj] = baseRow.hrPositionId
                ? await dbHos.select().from(schema.hrPosition).where(eq(schema.hrPosition.id, baseRow.hrPositionId))
                : [];
            const [depSubObj] = baseRow.hrDepartmentSubId
                ? await dbHos.select().from(schema.hrDepartmentSub).where(eq(schema.hrDepartmentSub.id, baseRow.hrDepartmentSubId))
                : [];

            return {
                id: baseRow.id,
                staffId: String(baseRow.id),
                userId: baseRow.id,
                fullname: `${baseRow.hrFname || ''} ${baseRow.hrLname || ''}`.trim(),
                nickname: baseRow.nickname || appRow?.nickname || '',
                photo: parseHrImage(baseRow.hrImage, appRow?.photo),
                age: calculateAge(baseRow.hrBirthday),
                birthdate: formatDateString(baseRow.hrBirthday),
                gender: baseRow.sex === 'F' ? 'หญิง' : 'ชาย',
                generation: calculateGeneration(baseRow.hrBirthday),
                phone: baseRow.hrPhone || '',
                specialty: appRow?.specialty || '',
                employmentPosition: posObj?.name || baseRow.posi || baseRow.positionInWork || '',
                employmentUnit: depSubObj?.name || baseRow.dep || '',
                employmentType: pTypeObj?.name || 'ไม่ระบุ',
                employmentStart: formatDateString(baseRow.hrStartworkDate) || 'ยังไม่กำหนด',
                isCivilServant: pTypeObj?.name === 'ข้าราชการ' || baseRow.positionInWork?.includes('ข้าราชการ') || false,
            };
        }
        if (action === 'create') {
            const [data] = params;

            const authorized = await checkSecurityAuth(dbHos, actor, data.userId);
            if (!authorized) {
                console.warn(`[Security] Unauthorized access block. Actor "${actor}" attempted to create personnel for ID "${data.userId}"`);
                throw new Error('สิทธิ์ของคุณไม่เพียงพอสำหรับการสร้างโปรไฟล์ของบุคลากรนี้');
            }

            // Check if record already exists in app.personnel
            const existing = await dbAp.select().from(schema.personnel)
                .where(eq(schema.personnel.userId, data.userId));
            if (existing.length > 0) {
                return existing[0];
            }

            const [result] = await dbAp.insert(schema.personnel).values({
                userId: data.userId,
                staffId: String(data.userId),
                fullname: data.fullname || '',
                nickname: data.nickname || '',
                photo: data.photo || null,
                specialty: data.specialty || ''
            });
            const insertId = (result as any).insertId;
            await writeLog(actor, 'CREATE', 'personnel', String(data.userId), `ลงทะเบียนรายละเอียดพยาบาล "${data.fullname}" (ID: ${data.userId})`);
            return { id: insertId, ...data };
        }
        if (action === 'update') {
            const [id, data] = params;
            const targetId = Number(id);

            const authorized = await checkSecurityAuth(dbHos, actor, targetId);
            if (!authorized) {
                console.warn(`[Security] Unauthorized access block. Actor "${actor}" attempted to update personnel ID "${targetId}"`);
                throw new Error('สิทธิ์ของคุณไม่เพียงพอสำหรับการแก้ไขข้อมูลบุคลากรนี้');
            }

            // Lookup base personnel to find base fields values
            const baseRows = await dbHos.select().from(schema.hrPerson)
                .where(eq(schema.hrPerson.id, targetId));
            const baseRow = baseRows[0];
            const fullname = baseRow ? `${baseRow.hrFname || ''} ${baseRow.hrLname || ''}`.trim() : '';

            // Upsert into app.personnel for local editable custom properties
            const existing = await dbAp.select().from(schema.personnel)
                .where(eq(schema.personnel.userId, targetId));

            if (existing.length > 0) {
                await dbAp.update(schema.personnel)
                    .set({
                        nickname: data.nickname,
                        photo: data.photo,
                        specialty: data.specialty
                    })
                    .where(eq(schema.personnel.userId, targetId));
            } else {
                await dbAp.insert(schema.personnel)
                    .values({
                        userId: targetId,
                        staffId: String(targetId),
                        fullname: fullname,
                        nickname: data.nickname || '',
                        photo: data.photo || null,
                        specialty: data.specialty || ''
                    });
            }

            await writeLog(actor, 'UPDATE', 'personnel', String(targetId), `แก้ไขข้อมูลพยาบาล "${fullname}" (ID: ${targetId})`);

            // Query lookup items
            const [pTypeObj] = baseRow?.hrPersonTypeId
                ? await dbHos.select().from(schema.hrPersonType).where(eq(schema.hrPersonType.id, baseRow.hrPersonTypeId))
                : [];
            const [posObj] = baseRow?.hrPositionId
                ? await dbHos.select().from(schema.hrPosition).where(eq(schema.hrPosition.id, baseRow.hrPositionId))
                : [];
            const [depSubObj] = baseRow?.hrDepartmentSubId
                ? await dbHos.select().from(schema.hrDepartmentSub).where(eq(schema.hrDepartmentSub.id, baseRow.hrDepartmentSubId))
                : [];

            return {
                id: targetId,
                staffId: String(targetId),
                userId: targetId,
                fullname: fullname,
                nickname: baseRow?.nickname || data.nickname,
                photo: data.photo,
                specialty: data.specialty,
                age: baseRow ? calculateAge(baseRow.hrBirthday) : null,
                birthdate: baseRow ? formatDateString(baseRow.hrBirthday) : '',
                gender: baseRow ? (baseRow.sex === 'F' ? 'หญิง' : 'ชาย') : 'หญิง',
                generation: baseRow ? calculateGeneration(baseRow.hrBirthday) : 'Gen Y',
                phone: baseRow ? baseRow.hrPhone || '' : '',
                employmentPosition: posObj?.name || baseRow?.posi || baseRow?.positionInWork || '',
                employmentUnit: depSubObj?.name || baseRow?.dep || '',
                employmentType: pTypeObj?.name || 'ไม่ระบุ',
                employmentStart: baseRow ? (formatDateString(baseRow.hrStartworkDate) || 'ยังไม่กำหนด') : 'ยังไม่กำหนด',
                isCivilServant: pTypeObj?.name === 'ข้าราชการ' || baseRow?.positionInWork?.includes('ข้าราชการ') || false
            };
        }
        if (action === 'delete') {
            const [id] = params;
            const targetId = Number(id);

            const authorized = await checkSecurityAuth(dbHos, actor, targetId);
            if (!authorized) {
                console.warn(`[Security] Unauthorized access block. Actor "${actor}" attempted to delete personnel ID "${targetId}"`);
                throw new Error('สิทธิ์ของคุณไม่เพียงพอสำหรับการลบประวัติบุคลากรนี้');
            }

            let fullname = 'ไม่พบรายชื่อในระบบ';
            try {
                const baseRows = await dbHos.select().from(schema.hrPerson)
                    .where(eq(schema.hrPerson.id, targetId));
                if (baseRows[0]) {
                    fullname = `${baseRows[0].hrFname || ''} ${baseRows[0].hrLname || ''}`.trim();
                }
            } catch (err) {
                console.error('Error fetching fullname for writeLog in personnel.delete', err);
            }
            await dbAp.delete(schema.personnel)
                .where(eq(schema.personnel.userId, targetId));
            await writeLog(actor, 'DELETE', 'personnel', String(targetId), `ลบประวัติสะสมรายละเอียดพยาบาลของ "${fullname}" (ID: ${targetId})`);
            return true;
        }
    }

    if (table === 'licenses') {
        if (action === 'findMany') {
            const privs = await getActorPrivileges(dbHos, actor);
            const rawLicenses = await dbAp.select({
                id: schema.licenses.id,
                staffId: schema.licenses.staffId,
                licenseNo: schema.licenses.licenseNo,
                licenseTypeId: schema.licenses.licenseTypeId,
                licenseType: schema.licenseTypes.name,
                issueDate: schema.licenses.issueDate,
                expiryDate: schema.licenses.expiryDate,
                createdAt: schema.licenses.createdAt
            })
                .from(schema.licenses)
                .leftJoin(schema.licenseTypes, eq(schema.licenses.licenseTypeId, schema.licenseTypes.id));

            if (privs.isSystem || privs.isAdmin) {
                return rawLicenses;
            }

            let allowedPersonIds: string[] = [];
            if (privs.isDepHead) {
                const depP = await dbHos.select({ id: schema.hrPerson.id }).from(schema.hrPerson)
                    .where(eq(schema.hrPerson.hrDepartmentId, '01'));
                allowedPersonIds = depP.map((p: any) => String(p.id));
            } else if (privs.isHead) {
                const subP = await dbHos.select({ id: schema.hrPerson.id }).from(schema.hrPerson)
                    .where(eq(schema.hrPerson.hrDepartmentSubId, privs.subDepId || 0));
                allowedPersonIds = subP.map((p: any) => String(p.id));
            } else if (privs.id) {
                allowedPersonIds = [String(privs.id)];
            }

            return rawLicenses.filter(l => allowedPersonIds.includes(String(l.staffId)));
        }
        if (action === 'findByStaffId') {
            const [staffId] = params;
            const authorized = await checkSecurityAuth(dbHos, actor, staffId);
            if (!authorized) {
                console.warn(`[Security] Unauthorized access block. Actor "${actor}" attempted to retrieve licenses for staffId "${staffId}"`);
                throw new Error('สิทธิ์ของคุณไม่เพียงพอสำหรับการเข้าถึงข้อมูลใบประกอบวิชาชีพนี้');
            }
            return await dbAp.select({
                id: schema.licenses.id,
                staffId: schema.licenses.staffId,
                licenseNo: schema.licenses.licenseNo,
                licenseTypeId: schema.licenses.licenseTypeId,
                licenseType: schema.licenseTypes.name,
                issueDate: schema.licenses.issueDate,
                expiryDate: schema.licenses.expiryDate,
                createdAt: schema.licenses.createdAt
            })
                .from(schema.licenses)
                .leftJoin(schema.licenseTypes, eq(schema.licenses.licenseTypeId, schema.licenseTypes.id))
                .where(eq(schema.licenses.staffId, staffId));
        }
        if (action === 'findAlerts') {
            const rows = await dbAp.select({
                id: schema.licenses.id,
                staffId: schema.licenses.staffId,
                licenseNo: schema.licenses.licenseNo,
                licenseTypeId: schema.licenses.licenseTypeId,
                licenseTypeName: schema.licenseTypes.name,
                issueDate: schema.licenses.issueDate,
                expiryDate: schema.licenses.expiryDate,
                createdAt: schema.licenses.createdAt
            })
                .from(schema.licenses)
                .leftJoin(schema.licenseTypes, eq(schema.licenses.licenseTypeId, schema.licenseTypes.id));

            const privs = await getActorPrivileges(dbHos, actor);
            let allP: any[] = [];
            let subDeps: any[] = [];

            if (privs.isAdmin || privs.isSystem) {
                allP = await dbHos.select().from(schema.hrPerson)
                    .where(and(
                        inArray(schema.hrPerson.hrDepartmentId, ['01', '18']),
                        eq(schema.hrPerson.hrStatusId, '01')
                    ));
                subDeps = await dbHos.select().from(schema.hrDepartmentSub)
                    .where(and(
                        inArray(schema.hrDepartmentSub.hrDepartmentId, ['01', '18']),
                        eq(schema.hrDepartmentSub.active, 'True')
                    ));
            } else if (privs.isDepHead) {
                allP = await dbHos.select().from(schema.hrPerson)
                    .where(and(
                        eq(schema.hrPerson.hrDepartmentId, '01'),
                        eq(schema.hrPerson.hrStatusId, '01')
                    ));
                subDeps = await dbHos.select().from(schema.hrDepartmentSub)
                    .where(and(
                        eq(schema.hrDepartmentSub.hrDepartmentId, '01'),
                        eq(schema.hrDepartmentSub.active, 'True')
                    ));
            } else if (privs.isHead) {
                allP = await dbHos.select().from(schema.hrPerson)
                    .where(and(
                        eq(schema.hrPerson.hrDepartmentId, '01'),
                        eq(schema.hrPerson.hrDepartmentSubId, privs.subDepId || 0),
                        eq(schema.hrPerson.hrStatusId, '01')
                    ));
                subDeps = await dbHos.select().from(schema.hrDepartmentSub)
                    .where(and(
                        eq(schema.hrDepartmentSub.hrDepartmentId, '01'),
                        eq(schema.hrDepartmentSub.active, 'True')
                    ));
            } else {
                allP = await dbHos.select().from(schema.hrPerson)
                    .where(and(
                        eq(schema.hrPerson.id, privs.id || 0),
                        eq(schema.hrPerson.hrStatusId, '01')
                    ));
                subDeps = [];
            }

            return rows.map(r => {
                const p = allP.find(person => String(person.id) === String(r.staffId));
                if (!p) return null; // Filter out personnel not in the Nursing Department or not authorized
                const depSubObj = p.hrDepartmentSubId
                    ? subDeps.find((d: any) => d.id === p.hrDepartmentSubId)
                    : null;
                return {
                    ...r,
                    fullname: `${p.hrFname || ''} ${p.hrLname || ''}`.trim(),
                    employmentUnit: depSubObj?.name || p.dep || 'ไม่ระบุหอผู้ป่วย',
                };
            }).filter((item): item is NonNullable<typeof item> => item !== null);
        }
        if (action === 'create') {
            const [data] = params;
            // Server-side validation check
            if (!data.licenseNo || !/^\d+$/.test(String(data.licenseNo).trim())) {
                throw new Error('ข้อมูลไม่ถูกต้อง: เลขที่ใบอนุญาตต้องเป็นตัวเลขเท่านั้น');
            }
            if (data.issueDate && data.expiryDate) {
                const issue = new Date(data.issueDate);
                const expiry = new Date(data.expiryDate);
                if (expiry <= issue) {
                    throw new Error('ข้อมูลไม่ถูกต้อง: วันหมดอายุต้องอยู่หลังวันที่ออกใบอนุญาต');
                }
            }

            const authorized = await checkSecurityAuth(dbHos, actor, data.staffId);
            if (!authorized) {
                console.warn(`[Security] Unauthorized access block. Actor "${actor}" attempted to create license for staffId "${data.staffId}"`);
                throw new Error('สิทธิ์ของคุณไม่เพียงพอสำหรับการเพิ่มข้อมูลใบประกอบวิชาชีพของบุคลากรนี้');
            }
            const [result] = await dbAp.insert(schema.licenses).values(data);
            const insertId = (result as any).insertId;
            await writeLog(actor, 'CREATE', 'license', String(insertId), `เพิ่มใบประกอบวิชาชีพเลขที่ "${data.licenseNo}"`);
            return { id: insertId, ...data };
        }
        if (action === 'update') {
            const [id, data] = params;
            // Server-side validation check
            if (data.licenseNo !== undefined && (!data.licenseNo || !/^\d+$/.test(String(data.licenseNo).trim()))) {
                throw new Error('ข้อมูลไม่ถูกต้อง: เลขที่ใบอนุญาตต้องเป็นตัวเลขเท่านั้น');
            }
            if (data.issueDate && data.expiryDate) {
                const issue = new Date(data.issueDate);
                const expiry = new Date(data.expiryDate);
                if (expiry <= issue) {
                    throw new Error('ข้อมูลไม่ถูกต้อง: วันหมดอายุต้องอยู่หลังวันที่ออกใบอนุญาต');
                }
            }

            // Target security checking
            const existing = await dbAp.select().from(schema.licenses).where(eq(schema.licenses.id, id));
            if (!existing[0]) throw new Error('ไม่พบข้อมูลใบประกอบวิชาชีพที่ระบุ');

            const authorized = await checkSecurityAuth(dbHos, actor, existing[0].staffId);
            if (!authorized) {
                console.warn(`[Security] Unauthorized access block. Actor "${actor}" attempted to update license ID "${id}" belonging to staffId "${existing[0].staffId}"`);
                throw new Error('สิทธิ์ของคุณไม่เพียงพอสำหรับการแก้ไขข้อมูลใบประกอบวิชาชีพนี้');
            }

            await dbAp.update(schema.licenses).set(data)
                .where(eq(schema.licenses.id, id));
            await writeLog(actor, 'UPDATE', 'license', String(id), `แก้ไขใบประกอบวิชาชีพเลขที่ "${data.licenseNo || ''}" (ID: ${id})`);
            return { id, ...data };
        }
        if (action === 'delete') {
            const [id] = params;
            const existing = await dbAp.select().from(schema.licenses).where(eq(schema.licenses.id, id));
            if (!existing[0]) throw new Error('ไม่พบข้อมูลใบประกอบวิชาชีพที่ระบุ');

            const authorized = await checkSecurityAuth(dbHos, actor, existing[0].staffId);
            if (!authorized) {
                console.warn(`[Security] Unauthorized access block. Actor "${actor}" attempted to delete license ID "${id}" belonging to staffId "${existing[0].staffId}"`);
                throw new Error('สิทธิ์ของคุณไม่เพียงพอสำหรับการลบข้อมูลใบประกอบวิชาชีพนี้');
            }

            let licenseNo = existing[0].licenseNo || 'ไม่ระบุ';
            let fullname = 'ไม่ระบุ';
            let staffId = existing[0].staffId || 'ไม่ระบุ';
            try {
                const baseRows = await dbHos.select().from(schema.hrPerson)
                    .where(eq(schema.hrPerson.id, Number(staffId)));
                if (baseRows[0]) {
                    fullname = `${baseRows[0].hrFname || ''} ${baseRows[0].hrLname || ''}`.trim();
                }
            } catch (err) {
                console.error('Error fetching details for writeLog in licenses.delete', err);
            }
            await dbAp.delete(schema.licenses)
                .where(eq(schema.licenses.id, id));
            await writeLog(actor, 'DELETE', 'license', String(id), `ลบใบประกอบวิชาชีพเลขที่ "${licenseNo}" ของ "${fullname}" (ID พนักงาน: ${staffId})`);
            return true;
        }
    }

    if (table === 'trainings') {
        if (action === 'findMany') {
            const privs = await getActorPrivileges(dbHos, actor);
            const rawTrainings = await dbAp.select({
                id: schema.trainings.id,
                staffId: schema.trainings.staffId,
                courseName: schema.trainings.courseName,
                institute: schema.trainings.institute,
                trainingDate: schema.trainings.trainingDate,
                expiryDate: schema.trainings.expiryDate,
                hours: schema.trainings.hours,
                cneu: schema.trainings.cneu,
                trainingType: schema.trainingTypes.name,
                trainingTypeId: schema.trainings.trainingTypeId,
                cost: schema.trainings.cost,
                certificateFile: schema.trainings.certificateFile,
                certificateName: schema.trainings.certificateName,
                licenseTypeId: schema.trainings.licenseTypeId,
                licenseTypeName: schema.licenseTypes.name,
                createdAt: schema.trainings.createdAt
            })
                .from(schema.trainings)
                .leftJoin(schema.licenseTypes, eq(schema.trainings.licenseTypeId, schema.licenseTypes.id))
                .leftJoin(schema.trainingTypes, eq(schema.trainings.trainingTypeId, schema.trainingTypes.id));

            if (privs.isSystem || privs.isAdmin) {
                return rawTrainings;
            }

            let allowedPersonIds: string[] = [];
            if (privs.isDepHead) {
                const depP = await dbHos.select({ id: schema.hrPerson.id }).from(schema.hrPerson)
                    .where(eq(schema.hrPerson.hrDepartmentId, '01'));
                allowedPersonIds = depP.map((p: any) => String(p.id));
            } else if (privs.isHead) {
                const subP = await dbHos.select({ id: schema.hrPerson.id }).from(schema.hrPerson)
                    .where(eq(schema.hrPerson.hrDepartmentSubId, privs.subDepId || 0));
                allowedPersonIds = subP.map((p: any) => String(p.id));
            } else if (privs.id) {
                allowedPersonIds = [String(privs.id)];
            }

            return rawTrainings.filter(t => allowedPersonIds.includes(String(t.staffId)));
        }
        if (action === 'findByStaffId') {
            const [staffId] = params;
            const authorized = await checkSecurityAuth(dbHos, actor, staffId);
            if (!authorized) {
                console.warn(`[Security] Unauthorized access block. Actor "${actor}" attempted to retrieve trainings for staffId "${staffId}"`);
                throw new Error('สิทธิ์ของคุณไม่เพียงพอสำหรับการเข้าถึงข้อมูลประวัติการอบรมนี้');
            }
            return await dbAp.select({
                id: schema.trainings.id,
                staffId: schema.trainings.staffId,
                courseName: schema.trainings.courseName,
                institute: schema.trainings.institute,
                trainingDate: schema.trainings.trainingDate,
                expiryDate: schema.trainings.expiryDate,
                hours: schema.trainings.hours,
                cneu: schema.trainings.cneu,
                trainingType: schema.trainingTypes.name,
                trainingTypeId: schema.trainings.trainingTypeId,
                cost: schema.trainings.cost,
                certificateFile: schema.trainings.certificateFile,
                certificateName: schema.trainings.certificateName,
                licenseTypeId: schema.trainings.licenseTypeId,
                licenseTypeName: schema.licenseTypes.name,
                createdAt: schema.trainings.createdAt
            })
                .from(schema.trainings)
                .leftJoin(schema.licenseTypes, eq(schema.trainings.licenseTypeId, schema.licenseTypes.id))
                .leftJoin(schema.trainingTypes, eq(schema.trainings.trainingTypeId, schema.trainingTypes.id))
                .where(eq(schema.trainings.staffId, staffId));
        }
        if (action === 'create') {
            const [data] = params;
            // Server-side validation check
            if (!data.courseName || !String(data.courseName).trim()) {
                throw new Error('ข้อมูลไม่ถูกต้อง: กรุณากรอกหัวข้อหลักสูตรการจัดตั้งฝึกอบรม');
            }
            if (!data.trainingDate) {
                throw new Error('ข้อมูลไม่ถูกต้อง: กรุณากรอกวันที่รับการอบรม');
            }
            if (data.hours) {
                const parsedHours = Number(data.hours);
                if (isNaN(parsedHours) || parsedHours < 0) {
                    throw new Error('ข้อมูลไม่ถูกต้อง: จำนวนชั่วโมงต้องเป็นตัวเลขที่ไม่ติดลบ');
                }
            }
            if (data.cneu) {
                const parsedCneu = Number(data.cneu);
                if (isNaN(parsedCneu) || parsedCneu < 0) {
                    throw new Error('ข้อมูลไม่ถูกต้อง: จำนวนหน่วย CNEU ต้องเป็นตัวเลขที่ไม่ติดลบ');
                }
            }
            if (data.cost) {
                const parsedCost = Number(data.cost);
                if (isNaN(parsedCost) || parsedCost < 0) {
                    throw new Error('ข้อมูลไม่ถูกต้อง: จำนวนค่าใช้จ่ายต้องเป็นตัวเลขที่ไม่ติดลบ');
                }
            }
            if (data.trainingDate && data.expiryDate) {
                const tr = new Date(data.trainingDate);
                const exp = new Date(data.expiryDate);
                if (exp <= tr) {
                    throw new Error('ข้อมูลไม่ถูกต้อง: วันหมดอายุความรับรองการฝึกอบรมต้องอยู่หลังการอบรม');
                }
            }

            const authorized = await checkSecurityAuth(dbHos, actor, data.staffId);
            if (!authorized) {
                console.warn(`[Security] Unauthorized access block. Actor "${actor}" attempted to create training for staffId "${data.staffId}"`);
                throw new Error('สิทธิ์ของคุณไม่เพียงพอสำหรับการเพิ่มข้อมูลการอบรมของบุคลากรนี้');
            }
            const [result] = await dbAp.insert(schema.trainings).values(data);
            const insertId = (result as any).insertId;
            await writeLog(actor, 'CREATE', 'training', String(insertId), `เพิ่มประวัติพัฒนาบุคลากรหลักสูตร "${data.courseName}"`);
            return { id: insertId, ...data };
        }
        if (action === 'update') {
            const [id, data] = params;
            // Server-side validation check
            if (data.courseName !== undefined && (!data.courseName || !String(data.courseName).trim())) {
                throw new Error('ข้อมูลไม่ถูกต้อง: กรุณากรอกหัวข้อหลักสูตรการจัดตั้งฝึกอบรม');
            }
            if (data.trainingDate !== undefined && !data.trainingDate) {
                throw new Error('ข้อมูลไม่ถูกต้อง: กรุณากรอกวันที่รับการอบรม');
            }
            if (data.hours) {
                const parsedHours = Number(data.hours);
                if (isNaN(parsedHours) || parsedHours < 0) {
                    throw new Error('ข้อมูลไม่ถูกต้อง: จำนวนชั่วโมงต้องเป็นตัวเลขที่ไม่ติดลบ');
                }
            }
            if (data.cneu) {
                const parsedCneu = Number(data.cneu);
                if (isNaN(parsedCneu) || parsedCneu < 0) {
                    throw new Error('ข้อมูลไม่ถูกต้อง: จำนวนหน่วย CNEU ต้องเป็นตัวเลขที่ไม่ติดลบ');
                }
            }
            if (data.cost) {
                const parsedCost = Number(data.cost);
                if (isNaN(parsedCost) || parsedCost < 0) {
                    throw new Error('ข้อมูลไม่ถูกต้อง: จำนวนค่าใช้จ่ายต้องเป็นตัวเลขที่ไม่ติดลบ');
                }
            }
            if (data.trainingDate && data.expiryDate) {
                const tr = new Date(data.trainingDate);
                const exp = new Date(data.expiryDate);
                if (exp <= tr) {
                    throw new Error('ข้อมูลไม่ถูกต้อง: วันหมดอายุความรับรองการฝึกอบรมต้องอยู่หลังการอบรม');
                }
            }

            const existing = await dbAp.select().from(schema.trainings).where(eq(schema.trainings.id, id));
            if (!existing[0]) throw new Error('ไม่พบข้อมูลประวัติอบรมที่ระบุ');

            const authorized = await checkSecurityAuth(dbHos, actor, existing[0].staffId);
            if (!authorized) {
                console.warn(`[Security] Unauthorized access block. Actor "${actor}" attempted to update training ID "${id}" belonging to staffId "${existing[0].staffId}"`);
                throw new Error('สิทธิ์ของคุณไม่เพียงพอสำหรับการแก้ไขข้อมูลประวัติอบรมนี้');
            }

            await dbAp.update(schema.trainings).set(data)
                .where(eq(schema.trainings.id, id));
            await writeLog(actor, 'UPDATE', 'training', String(id), `แก้ไขประวัติพัฒนาบุคลากรหลักสูตร "${data.courseName || ''}" (ID: ${id})`);
            return { id, ...data };
        }
        if (action === 'delete') {
            const [id] = params;
            const existing = await dbAp.select().from(schema.trainings).where(eq(schema.trainings.id, id));
            if (!existing[0]) throw new Error('ไม่พบข้อมูลประวัติอบรมที่ระบุ');

            const authorized = await checkSecurityAuth(dbHos, actor, existing[0].staffId);
            if (!authorized) {
                console.warn(`[Security] Unauthorized access block. Actor "${actor}" attempted to delete training ID "${id}" belonging to staffId "${existing[0].staffId}"`);
                throw new Error('สิทธิ์ของคุณไม่เพียงพอสำหรับการลบข้อมูลประวัติอบรมนี้');
            }

            let courseName = existing[0].courseName || 'ไม่ระบุ';
            let fullname = 'ไม่ระบุ';
            let staffId = existing[0].staffId || 'ไม่ระบุ';
            try {
                const baseRows = await dbHos.select().from(schema.hrPerson)
                    .where(eq(schema.hrPerson.id, Number(staffId)));
                if (baseRows[0]) {
                    fullname = `${baseRows[0].hrFname || ''} ${baseRows[0].hrLname || ''}`.trim();
                }
            } catch (err) {
                console.error('Error fetching details for writeLog in trainings.delete', err);
            }
            await dbAp.delete(schema.trainings)
                .where(eq(schema.trainings.id, id));
            await writeLog(actor, 'DELETE', 'training', String(id), `ลบประวัติพัฒนาบุคลากรหลักสูตร "${courseName}" ของ "${fullname}" (ID พนักงาน: ${staffId})`);
            return true;
        }
    }

    if (table === 'license_types') {
        if (action === 'findMany') {
            return await dbAp.select().from(schema.licenseTypes);
        }
        if (action === 'create') {
            const [data] = params;
            const [result] = await dbAp.insert(schema.licenseTypes).values(data);
            const insertId = (result as any).insertId;
            await writeLog(actor, 'CREATE', 'license_type', String(insertId), `เพิ่มประเภทความยินยอม/ใบประกอบ "${data.name}"`);
            return { id: insertId, ...data };
        }
        if (action === 'update') {
            const [id, data] = params;
            await dbAp.update(schema.licenseTypes).set(data)
                .where(eq(schema.licenseTypes.id, id));
            await writeLog(actor, 'UPDATE', 'license_type', String(id), `แก้ไขประเภทความยินยอม/ใบประกอบเป็น "${data.name}" (ID: ${id})`);
            return { id, ...data };
        }
        if (action === 'delete') {
            const [id] = params;
            let name = 'ไม่ระบุ';
            try {
                const existing = await dbAp.select().from(schema.licenseTypes)
                    .where(eq(schema.licenseTypes.id, Number(id)));
                if (existing[0]) {
                    name = existing[0].name || 'ไม่ระบุ';
                }
            } catch (err) {
                console.error('Error fetching name for writeLog in licenseTypes.delete', err);
            }
            await dbAp.delete(schema.licenseTypes)
                .where(eq(schema.licenseTypes.id, id));
            await writeLog(actor, 'DELETE', 'license_type', String(id), `ลบประเภทใบประกอบวิชาชีพ "${name}" (ID: ${id})`);
            return true;
        }
    }

    if (table === 'training_types') {
        if (action === 'findMany') {
            return await dbAp.select().from(schema.trainingTypes);
        }
        if (action === 'create') {
            const [data] = params;
            const [result] = await dbAp.insert(schema.trainingTypes).values(data);
            const insertId = (result as any).insertId;
            await writeLog(actor, 'CREATE', 'training_type', String(insertId), `เพิ่มประเภทการอบรม "${data.name}"`);
            return { id: insertId, ...data };
        }
        if (action === 'update') {
            const [id, data] = params;
            await dbAp.update(schema.trainingTypes).set(data)
                .where(eq(schema.trainingTypes.id, id));
            await writeLog(actor, 'UPDATE', 'training_type', String(id), `แก้ไขประเภทการอบรมเป็น "${data.name}" (ID: ${id})`);
            return { id, ...data };
        }
        if (action === 'delete') {
            const [id] = params;
            let name = 'ไม่ระบุ';
            try {
                const existing = await dbAp.select().from(schema.trainingTypes)
                    .where(eq(schema.trainingTypes.id, Number(id)));
                if (existing[0]) {
                    name = existing[0].name || 'ไม่ระบุ';
                }
            } catch (err) {
                console.error('Error fetching name for writeLog in trainingTypes.delete', err);
            }
            await dbAp.delete(schema.trainingTypes)
                .where(eq(schema.trainingTypes.id, id));
            await writeLog(actor, 'DELETE', 'training_type', String(id), `ลบประเภทการอบรม "${name}" (ID: ${id})`);
            return true;
        }
    }

    if (table === 'system_settings') {
        if (action === 'findMany') {
            return await dbAp.select().from(schema.systemSettings);
        }
        if (action === 'findByKey') {
            const [key] = params;
            const [result] = await dbAp.select().from(schema.systemSettings)
                .where(eq(schema.systemSettings.key, key));
            return result || null;
        }
        if (action === 'set') {
            const [key, value] = params;
            const [existing] = await dbAp.select().from(schema.systemSettings)
                .where(eq(schema.systemSettings.key, key));
            if (existing) {
                await dbAp.update(schema.systemSettings).set({ value })
                    .where(eq(schema.systemSettings.key, key));
                await writeLog(actor, 'SET', 'settings', key, `ตั้งค่าระบบ "${key}" เป็น "${value}"`);
                return { ...existing, value };
            } else {
                const [result] = await dbAp.insert(schema.systemSettings).values({ key, value });
                const insertId = (result as any).insertId;
                await writeLog(actor, 'SET', 'settings', key, `สร้างค่าระบบใหม่ "${key}" เป็น "${value}"`);
                return { id: insertId, key, value };
            }
        }
    }

    if (table === 'system_logs') {
        if (action === 'findMany') {
            return await dbAp.select().from(schema.systemLogs).orderBy(desc(schema.systemLogs.createdAt));
        }
    }

    throw new Error(`Unsupported table/action: ${table}/${action}`);
}
