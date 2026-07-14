'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import LoginView from '@/components/LoginView';

export default function Home() {
  const { currentUser, currentPersonnel, loading, login } = useAuth();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!loading && currentUser && currentPersonnel) {
      router.replace('/dashboard');
    }
  }, [loading, currentUser, currentPersonnel, router]);

  if (!mounted || loading) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-gray-50/50">
        <div className="w-14 h-14 border-4 border-brand border-t-transparent rounded-full animate-spin"></div>
        <p className="text-sm font-bold text-gray-500 font-sans mt-4">กำลังโหลดข้อมูลระบบ...</p>
      </div>
    );
  }

  if (currentUser && currentPersonnel) {
    return null; // will redirect
  }

  return (
    <LoginView onLoginSuccess={async (user: any) => {
      await login(user);
      router.push('/dashboard');
    }} />
  );
}
