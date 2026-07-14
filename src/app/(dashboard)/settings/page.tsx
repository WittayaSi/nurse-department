'use client';

import React from 'react';
import AdminSettings from '@/components/AdminSettings';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';

export default function SettingsPage() {
    const { currentUser } = useAuth();
    const router = useRouter();

    // Prevent non-admin access
    if (currentUser && currentUser.role !== 'admin') {
        router.replace('/dashboard');
        return null;
    }

    return <AdminSettings />;
}
