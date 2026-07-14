'use client';

import React, { Suspense } from 'react';
import { useAuth } from '@/context/AuthContext';
import LicensesView from '@/components/LicensesView';

function LicensesPageContent() {
    const { currentUser, currentPersonnel } = useAuth();
    if (!currentUser || !currentPersonnel) return null;
    return <LicensesView currentUser={currentUser} currentPersonnel={currentPersonnel} />;
}

export default function LicensesPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-gray-500 font-sans">กำลังโหลดข้อมูลใบอนุญาตประกอบวิชาชีพ...</div>}>
            <LicensesPageContent />
        </Suspense>
    );
}
