'use client';

import React, { Suspense } from 'react';
import { useAuth } from '@/context/AuthContext';
import AlertsView from '@/components/AlertsView';

function AlertsPageContent() {
    const { currentUser, currentPersonnel } = useAuth();
    if (!currentUser || !currentPersonnel) return null;
    return <AlertsView currentUser={currentUser} currentPersonnel={currentPersonnel} />;
}

export default function AlertsPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-gray-500 font-sans">กำลังโหลดข้อมูลบอร์ดแจ้งเตือน...</div>}>
            <AlertsPageContent />
        </Suspense>
    );
}
