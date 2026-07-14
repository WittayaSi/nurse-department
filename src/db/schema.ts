import { mysqlTable, serial, varchar, text, int, date, boolean, timestamp, customType, decimal } from 'drizzle-orm/mysql-core';

// Custom type for MySQL BLOB columns that returns Buffer
const blobColumn = customType<{ data: Buffer; driverData: Buffer }>({
    dataType() {
        return 'longblob';
    },
});

const longtextColumn = customType<{ data: string; driverData: string }>({
    dataType() {
        return 'longtext';
    },
});


// ==========================================
// CENTRAL HOSPITAL DB SCHEMA (Read Only)
// Trigger cache reload
// ==========================================
export const hrPerson = mysqlTable('hr_person', {
    id: int('ID').primaryKey().autoincrement(),
    dep: varchar('DEP', { length: 255 }),
    posi: varchar('POSI', { length: 255 }),
    hrCid: varchar('HR_CID', { length: 20 }),
    hrFname: varchar('HR_FNAME', { length: 50 }),
    hrLname: varchar('HR_LNAME', { length: 50 }),
    sex: varchar('SEX', { length: 10 }), // enum('F','M')
    hrBirthday: date('HR_BIRTHDAY'),
    hrPhone: varchar('HR_PHONE', { length: 30 }),
    hrDepartmentId: varchar('HR_DEPARTMENT_ID', { length: 11 }),
    hrDepartmentSubId: int('HR_DEPARTMENT_SUB_ID'),
    hrStatusId: varchar('HR_STATUS_ID', { length: 10 }),
    hrUsername: varchar('HR_USERNAME', { length: 100 }),
    hrPassword: varchar('HR_PASSWORD', { length: 100 }),
    hrStartworkDate: date('HR_STARTWORK_DATE'),
    nickname: varchar('NICKNAME', { length: 10 }),
    positionInWork: varchar('POSITION_IN_WORK', { length: 150 }),
    hrDatePut: date('HR_DATE_PUT'), // วันเริ่มทำงานราชการ
    userType: varchar('USER_TYPE', { length: 20 }),
    hrPersonTypeId: varchar('HR_PERSON_TYPE_ID', { length: 5 }),
    hrPositionId: varchar('HR_POSITION_ID', { length: 3 }),
    hrImage: blobColumn('HR_IMAGE'),
    telegramBotToken: varchar('telegram_bot_token', { length: 255 }),
    telegramChatId: varchar('telegram_chat_id', { length: 100 }),
});

export const hrPersonType = mysqlTable('hr_person_type', {
    id: varchar('HR_PERSON_TYPE_ID', { length: 5 }).primaryKey(),
    name: varchar('HR_PERSON_TYPE_NAME', { length: 255 }),
});

export const hrPosition = mysqlTable('hr_position', {
    id: varchar('HR_POSITION_ID', { length: 3 }).primaryKey(),
    name: varchar('HR_POSITION_NAME', { length: 255 }),
});

export const hrDepartment = mysqlTable('hr_department', {
    id: varchar('HR_DEPARTMENT_ID', { length: 11 }).primaryKey(),
    name: varchar('HR_DEPARTMENT_NAME', { length: 255 }),
    leaderHrId: varchar('LEADER_HR_ID', { length: 11 }), // Head of main department
});

export const hrDepartmentSub = mysqlTable('hr_department_sub', {
    id: int('HR_DEPARTMENT_SUB_ID').primaryKey().autoincrement(),
    hrDepartmentId: varchar('HR_DEPARTMENT_ID', { length: 11 }),
    name: varchar('HR_DEPARTMENT_SUB_NAME', { length: 100 }),
    active: varchar('ACTIVE', { length: 10 }),
    leaderHrId: varchar('LEADER_HR_ID', { length: 11 }), // Head of sub-department
});

// ==========================================
// 1. BASE DATABASE SCHEMAS (Auth & Core Personnel)
// ==========================================

export const users = mysqlTable('users', {
    id: serial('id').primaryKey(),
    username: varchar('username', { length: 255 }).notNull().unique(),
    password: varchar('password', { length: 255 }).notNull(),
    role: varchar('role', { length: 50 }).notNull().default('nurse'), // 'admin', 'head', 'nurse'
    fullname: varchar('fullname', { length: 255 }).notNull(),
});

export const personnel = mysqlTable('personnel', {
    id: serial('id').primaryKey(),
    staffId: varchar('staff_id', { length: 50 }).notNull().unique(), // e.g. 'ICU14'
    userId: int('user_id'), // Relates to users.id
    fullname: varchar('fullname', { length: 255 }).notNull(),
    nickname: varchar('nickname', { length: 100 }),
    photo: longtextColumn('photo'), // base64 image or url
    age: int('age'),
    birthdate: varchar('birthdate', { length: 50 }),
    gender: varchar('gender', { length: 50 }),
    generation: varchar('generation', { length: 50 }), // 'Baby Boomer', 'Gen X', 'Gen Y', 'Gen Z'
    phone: varchar('phone', { length: 50 }),
    specialty: text('specialty'), // 'Specialty & Competency'
    employmentPosition: varchar('employment_position', { length: 255 }), // e.g. พยาบาลวิชาชีพชำนาญการ
    employmentUnit: varchar('employment_unit', { length: 255 }), // e.g. ICU
    employmentStart: varchar('employment_start', { length: 50 }), // วันที่เริ่มงาน
    isCivilServant: boolean('is_civil_servant').default(false), // ข้าราชการ bool
    createdAt: timestamp('created_at').defaultNow(),
});

// ==========================================
// 2. APP DATABASE SCHEMAS (Licenses & Trainings)
// ==========================================

export const licenses = mysqlTable('licenses', {
    id: serial('id').primaryKey(),
    staffId: varchar('staff_id', { length: 50 }).notNull(),
    licenseNo: varchar('license_no', { length: 100 }).notNull(),
    licenseTypeId: int('license_type_id').notNull().references(() => licenseTypes.id),
    issueDate: varchar('issue_date', { length: 50 }).notNull(),
    expiryDate: varchar('expiry_date', { length: 50 }).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
});


export const trainings = mysqlTable('trainings', {
    id: serial('id').primaryKey(),
    staffId: varchar('staff_id', { length: 50 }).notNull(),
    courseName: varchar('course_name', { length: 255 }).notNull(), // หลักสูตรการอบรม
    institute: varchar('institute', { length: 255 }).notNull(), // สถาบัน
    trainingDate: varchar('training_date', { length: 50 }).notNull(), // วันที่อบรม
    expiryDate: varchar('expiry_date', { length: 50 }), // วันหมดอายุ (ถ้ามี)
    hours: int('hours'), // จำนวนชั่วโมง (optional)
    cneu: decimal('cneu', { precision: 5, scale: 2 }), // คะแนน CNEU
    cost: int('cost'), // ค่าใช้จ่ายเบิกจ่าย
    certificateFile: longtextColumn('certificate_file'), // ไฟล์ใบสำคัญ/ประกาศนียบัตร (Base64)
    certificateName: varchar('certificate_name', { length: 255 }), // ชื่อไฟล์ใบรับรอง
    licenseTypeId: int('license_type_id').references(() => licenseTypes.id), // ใบประกอบวิชาชีพที่อ้างอิง (ถ้ามี)
    trainingTypeId: int('training_type_id').references(() => trainingTypes.id).notNull(), // ประเภทการฝึกอบรมแบบตาราง
    createdAt: timestamp('created_at').defaultNow(),
});

export const licenseTypes = mysqlTable('license_types', {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull().unique(),
    createdAt: timestamp('created_at').defaultNow(),
});

export const trainingTypes = mysqlTable('training_types', {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull().unique(),
    createdAt: timestamp('created_at').defaultNow(),
});

export const systemSettings = mysqlTable('system_settings', {
    id: serial('id').primaryKey(),
    key: varchar('key', { length: 100 }).notNull().unique(),
    value: text('value').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
});

export const loginOtps = mysqlTable('login_otps', {
    id: serial('id').primaryKey(),
    username: varchar('username', { length: 255 }).notNull(),
    otpCode: varchar('otp_code', { length: 6 }).notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
});


export const systemLogs = mysqlTable('system_logs', {
    id: serial('id').primaryKey(),
    actor: varchar('actor', { length: 100 }).notNull(),
    action: varchar('action', { length: 50 }).notNull(),
    target: varchar('target', { length: 100 }).notNull(),
    refId: varchar('ref_id', { length: 50 }),
    details: text('details').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
});


