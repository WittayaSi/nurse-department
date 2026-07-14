'use client';

import React, { Suspense } from 'react';
import { useAuth } from '@/context/AuthContext';
import TrainingsView from '@/components/TrainingsView';

function TrainingsPageContent() {
    const { currentUser, currentPersonnel } = useAuth();
    if (!currentUser || !currentPersonnel) return null;
    return <TrainingsView currentUser={currentUser} currentPersonnel={currentPersonnel} />;
}

export default function TrainingsPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-gray-500 font-sans">กำลังโหลดประวัติการฝึกอบรม...</div>}>
            <TrainingsPageContent />
        </Suspense>
    );
}
