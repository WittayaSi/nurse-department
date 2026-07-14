// Pure TypeScript interface contract definitions representing database models
export interface User {
    id: number;
    username: string;
    password?: string;
    role: 'admin' | 'head' | 'nurse';
    fullname: string;
}

export interface Personnel {
    id: number;
    staffId: string;
    userId?: number | null;
    fullname: string;
    nickname?: string | null;
    photo?: string | null;
    age?: number | null;
    birthdate?: string | null;
    gender?: string | null;
    generation?: string | null;
    phone?: string | null;
    specialty?: string | null;
    employmentPosition?: string | null;
    employmentUnit?: string | null;
    employmentStart?: string | null;
    isCivilServant?: boolean | null;
}

export interface License {
    id: number;
    staffId: string;
    licenseNo: string;
    licenseType: string;
    issueDate: string;
    expiryDate: string;
}

export interface Training {
    id: number;
    staffId: string;
    courseName: string;
    institute: string;
    trainingDate: string;
    expiryDate?: string | null;
}
