'use client';

import React, { Suspense } from 'react';
import PersonnelManagement from '@/components/PersonnelManagement';

export default function PersonnelPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-gray-500 font-sans">กำลังโหลดข้อมูลประวัติบุคลากร...</div>}>
            <PersonnelManagement />
        </Suspense>
    );
}
