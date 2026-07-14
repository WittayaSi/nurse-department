import { drizzle } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import * as schema from '../db/schema';
import { eq, and, inArray, desc } from 'drizzle-orm';
import crypto from 'crypto';

let poolHosoffice: mysql.Pool | null = null;
let poolApp: mysql.Pool | null = null;

function getDbHosoffice() {
    if (!poolHosoffice) {
        const uri = process.env.DATABASE_URL_HOSOFFICE || 'mysql://root:password@127.0.0.1:3306/hosoffice';
        poolHosoffice = mysql.createPool({ uri });
    }
    return drizzle(poolHosoffice, { mode: 'default', schema });
}

function getDbApp() {
    if (!poolApp) {
        const uri = process.env.DATABASE_URL_APP || 'mysql://root:password@127.0.0.1:3306/app';
        poolApp = mysql.createPool({ uri });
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
                    isDepHead: isDepHead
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

            await writeLog(username, 'LOGIN_SUCCESS', 'users', String(row.id), `เข้าสู่ระบบสำเร็จ (สิทธิ์: ${role === 'admin' ? 'ผู้ดูแลระบบ' : role === 'head' ? (isDepHead ? 'หัวหน้ากลุ่มงานการพยาบาล' : 'หัวหน้าตึก') : 'พยาบาลทั่วไป'})`);

            return {
                id: row.id,
                username: row.hrUsername || '',
                password: row.hrPassword || '',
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
            const isAdmin = await checkIsAdmin(dbHos, actor);
            // Find all active personnel (Bypass for Admin)
            const baseRows = await dbHos.select().from(schema.hrPerson)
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
            let fullname = 'ไม่พบรายชื่อในระบบ';
            try {
                const baseRows = await dbHos.select().from(schema.hrPerson)
                    .where(eq(schema.hrPerson.id, Number(id)));
                if (baseRows[0]) {
                    fullname = `${baseRows[0].hrFname || ''} ${baseRows[0].hrLname || ''}`.trim();
                }
            } catch (err) {
                console.error('Error fetching fullname for writeLog in personnel.delete', err);
            }
            await dbAp.delete(schema.personnel)
                .where(eq(schema.personnel.userId, id));
            await writeLog(actor, 'DELETE', 'personnel', String(id), `ลบประวัติสะสมรายละเอียดพยาบาลของ "${fullname}" (ID: ${id})`);
            return true;
        }
    }

    if (table === 'licenses') {
        if (action === 'findMany') {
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
                .leftJoin(schema.licenseTypes, eq(schema.licenses.licenseTypeId, schema.licenseTypes.id));
        }
        if (action === 'findByStaffId') {
            const [staffId] = params;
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

            const isAdmin = await checkIsAdmin(dbHos, actor);
            let allP;
            let subDeps;

            if (isAdmin) {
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
            } else {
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
            }

            return rows.map(r => {
                const p = allP.find(person => String(person.id) === String(r.staffId));
                if (!p) return null; // Filter out personnel not in the Nursing Department
                const depSubObj = p.hrDepartmentSubId
                    ? subDeps.find(d => d.id === p.hrDepartmentSubId)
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
            const [result] = await dbAp.insert(schema.licenses).values(data);
            const insertId = (result as any).insertId;
            await writeLog(actor, 'CREATE', 'license', String(insertId), `เพิ่มใบประกอบวิชาชีพเลขที่ "${data.licenseNo}"`);
            return { id: insertId, ...data };
        }
        if (action === 'update') {
            const [id, data] = params;
            await dbAp.update(schema.licenses).set(data)
                .where(eq(schema.licenses.id, id));
            await writeLog(actor, 'UPDATE', 'license', String(id), `แก้ไขใบประกอบวิชาชีพเลขที่ "${data.licenseNo || ''}" (ID: ${id})`);
            return { id, ...data };
        }
        if (action === 'delete') {
            const [id] = params;
            let licenseNo = 'ไม่ระบุ';
            let fullname = 'ไม่ระบุ';
            let staffId = 'ไม่ระบุ';
            try {
                const existing = await dbAp.select().from(schema.licenses)
                    .where(eq(schema.licenses.id, Number(id)));
                if (existing[0]) {
                    licenseNo = existing[0].licenseNo || 'ไม่ระบุ';
                    staffId = existing[0].staffId || 'ไม่ระบุ';
                    const baseRows = await dbHos.select().from(schema.hrPerson)
                        .where(eq(schema.hrPerson.id, Number(staffId)));
                    if (baseRows[0]) {
                        fullname = `${baseRows[0].hrFname || ''} ${baseRows[0].hrLname || ''}`.trim();
                    }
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
                .leftJoin(schema.trainingTypes, eq(schema.trainings.trainingTypeId, schema.trainingTypes.id));
        }
        if (action === 'findByStaffId') {
            const [staffId] = params;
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
            const [result] = await dbAp.insert(schema.trainings).values(data);
            const insertId = (result as any).insertId;
            await writeLog(actor, 'CREATE', 'training', String(insertId), `เพิ่มประวัติพัฒนาบุคลากรหลักสูตร "${data.courseName}"`);
            return { id: insertId, ...data };
        }
        if (action === 'update') {
            const [id, data] = params;
            await dbAp.update(schema.trainings).set(data)
                .where(eq(schema.trainings.id, id));
            await writeLog(actor, 'UPDATE', 'training', String(id), `แก้ไขประวัติพัฒนาบุคลากรหลักสูตร "${data.courseName || ''}" (ID: ${id})`);
            return { id, ...data };
        }
        if (action === 'delete') {
            const [id] = params;
            let courseName = 'ไม่ระบุ';
            let fullname = 'ไม่ระบุ';
            let staffId = 'ไม่ระบุ';
            try {
                const existing = await dbAp.select().from(schema.trainings)
                    .where(eq(schema.trainings.id, Number(id)));
                if (existing[0]) {
                    courseName = existing[0].courseName || 'ไม่ระบุ';
                    staffId = existing[0].staffId || 'ไม่ระบุ';
                    const baseRows = await dbHos.select().from(schema.hrPerson)
                        .where(eq(schema.hrPerson.id, Number(staffId)));
                    if (baseRows[0]) {
                        fullname = `${baseRows[0].hrFname || ''} ${baseRows[0].hrLname || ''}`.trim();
                    }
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
