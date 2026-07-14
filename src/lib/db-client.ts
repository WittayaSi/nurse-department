// DB Client interface routing database queries over HTTP bridge to Server-side Drizzle MySQL
async function fetchDb(table: string, action: string, ...params: any[]) {
    if (typeof window === 'undefined') {
        return []; // Safe fallback during Server-Side Rendering (SSR) compilation
    }

    let actor = 'system';
    let token = '';
    try {
        const stored = localStorage.getItem('user_session');
        if (stored) {
            const u = JSON.parse(stored);
            if (u && u.username) {
                actor = u.username;
            }
            if (u && u.password) {
                token = u.password;
            }
        }
    } catch (e) {
        // ignore
    }

    const res = await fetch('/api/db', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-system-actor': actor,
            'x-system-token': token
        },
        body: JSON.stringify({ table, action, params }),
    });

    if (!res.ok) {
        if (res.status === 401) {
            if (typeof window !== 'undefined') {
                localStorage.removeItem('user_session');
                localStorage.removeItem('user_last_activity');
                window.location.href = '/';
                return []; // Return fallback value to avoid crashing components while redirecting
            }
        }
        const errText = await res.text();
        throw new Error(errText || 'เกิดข้อผิดพลาดในการดึงข้อมูลจากเซิร์ฟเวอร์');
    }

    return await res.json();
}

export const dbClient = {
    users: {
        findMany: async () => fetchDb('users', 'findMany'),
        findUnique: async (username: string, password?: string) => fetchDb('users', 'findUnique', username, password),
        verifyOTP: async (username: string, otpCode: string) => fetchDb('users', 'verifyOTP', username, otpCode),
        create: async (data: any) => fetchDb('users', 'create', data),
        update: async (id: number, data: any) => fetchDb('users', 'update', id, data),
        delete: async (id: number) => fetchDb('users', 'delete', id)
    },

    personnel: {
        findMany: async () => fetchDb('personnel', 'findMany'),
        findUniqueByStaffId: async (staffId: string) => fetchDb('personnel', 'findUniqueByStaffId', staffId),
        findUniqueByUserId: async (userId: number) => fetchDb('personnel', 'findUniqueByUserId', userId),
        create: async (data: any) => fetchDb('personnel', 'create', data),
        update: async (id: number, data: any) => fetchDb('personnel', 'update', id, data),
        delete: async (id: number) => fetchDb('personnel', 'delete', id)
    },
    licenses: {
        findMany: async () => fetchDb('licenses', 'findMany'),
        findByStaffId: async (staffId: string) => fetchDb('licenses', 'findByStaffId', staffId),
        findAlerts: async () => fetchDb('licenses', 'findAlerts'),
        create: async (data: any) => fetchDb('licenses', 'create', data),
        update: async (id: number, data: any) => fetchDb('licenses', 'update', id, data),
        delete: async (id: number) => fetchDb('licenses', 'delete', id)
    },
    trainings: {
        findMany: async () => fetchDb('trainings', 'findMany'),
        findByStaffId: async (staffId: string) => fetchDb('trainings', 'findByStaffId', staffId),
        create: async (data: any) => fetchDb('trainings', 'create', data),
        update: async (id: number, data: any) => fetchDb('trainings', 'update', id, data),
        delete: async (id: number) => fetchDb('trainings', 'delete', id)
    },
    licenseTypes: {
        findMany: async () => fetchDb('license_types', 'findMany'),
        create: async (data: any) => fetchDb('license_types', 'create', data),
        update: async (id: number, data: any) => fetchDb('license_types', 'update', id, data),
        delete: async (id: number) => fetchDb('license_types', 'delete', id)
    },
    trainingTypes: {
        findMany: async () => fetchDb('training_types', 'findMany'),
        create: async (data: any) => fetchDb('training_types', 'create', data),
        update: async (id: number, data: any) => fetchDb('training_types', 'update', id, data),
        delete: async (id: number) => fetchDb('training_types', 'delete', id)
    },
    systemSettings: {
        findMany: async () => fetchDb('system_settings', 'findMany'),
        findByKey: async (key: string) => fetchDb('system_settings', 'findByKey', key),
        set: async (key: string, value: string) => fetchDb('system_settings', 'set', key, value)
    },
    systemLogs: {
        findMany: async () => fetchDb('system_logs', 'findMany')
    }
};
