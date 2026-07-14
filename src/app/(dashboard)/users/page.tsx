'use client';

import React, { Suspense } from 'react';
import UserManagement from '@/components/UserManagement';

export default function UsersPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-gray-500 font-sans">กำลังโหลดรายชื่อผู้ใช้งาน...</div>}>
            <UserManagement />
        </Suspense>
    );
}
