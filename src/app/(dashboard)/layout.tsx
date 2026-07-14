'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRouter, usePathname } from 'next/navigation';
import LoginView from '@/components/LoginView';
import WardPromptView from '@/components/WardPromptView';
import { dbClient } from '@/lib/db-client';

interface NavItem {
    key: string;
    path: string;
    icon: string;
    label: string;
    roles: string[];
}

const navItems: NavItem[] = [
    { key: 'dashboard', path: '/dashboard', icon: '📊', label: 'แดชบอร์ดวิเคราะห์ข้อมูล', roles: ['admin', 'head', 'nurse'] },
    { key: 'users', path: '/users', icon: '👤', label: 'รายชื่อผู้ใช้งานระบบ', roles: ['admin'] },
    { key: 'personnel', path: '/personnel', icon: '🩺', label: 'ทะเบียนข้อมูลบุคลากร', roles: ['admin', 'head'] },
    { key: 'employment', path: '/employment', icon: '💼', label: 'ข้อมูลการจ้างงาน', roles: ['admin', 'head'] },
    { key: 'licenses', path: '/licenses', icon: '📜', label: 'ใบประกอบวิชาชีพ', roles: ['admin', 'head', 'nurse'] },
    { key: 'alerts', path: '/alerts', icon: '🚨', label: 'เตือนใบอนุญาตใกล้หมดอายุ', roles: ['admin', 'head'] },
    { key: 'trainings', path: '/trainings', icon: '📚', label: 'บันทึกการฝึกอบรม', roles: ['admin', 'head', 'nurse'] },
    { key: 'profile', path: '/profile', icon: '✏️', label: 'แก้ไขข้อมูลส่วนตัว', roles: ['admin', 'head', 'nurse'] },
    { key: 'settings', path: '/settings', icon: '🛠️', label: 'ตั้งค่าระบบพยาบาล', roles: ['admin'] },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    const { currentUser, currentPersonnel, loading, login, logout } = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    const [maintenanceActive, setMaintenanceActive] = useState(false);
    const [maintenanceMsg, setMaintenanceMsg] = useState('');
    const [checkingMaintenance, setCheckingMaintenance] = useState(true);

    useEffect(() => {
        const checkMaint = async () => {
            try {
                const status = await dbClient.systemSettings.findByKey('maintenanceMode');
                const msg = await dbClient.systemSettings.findByKey('maintenanceMessage');
                if (status && status.value === 'true') {
                    setMaintenanceActive(true);
                    setMaintenanceMsg(msg ? msg.value : 'ระบบกำลังปรับปรุงระบบชั่วคราว ขออภัยในความไม่สะดวก');
                } else {
                    setMaintenanceActive(false);
                }
            } catch (err) {
                console.error(err);
            } finally {
                setCheckingMaintenance(false);
            }
        };

        if (currentUser) {
            checkMaint();
        } else {
            setCheckingMaintenance(false);
        }
    }, [currentUser]);

    if (loading || checkingMaintenance) {
        return (
            <div className="flex h-screen w-screen flex-col items-center justify-center bg-gray-50/50">
                <div className="w-14 h-14 border-4 border-brand border-t-transparent rounded-full animate-spin"></div>
                <p className="text-sm font-bold text-gray-500 font-sans mt-4">กำลังโหลดข้อมูลระบบ...</p>
            </div>
        );
    }

    if (!currentUser) {
        return <LoginView onLoginSuccess={async (user: any) => { await login(user); router.push('/dashboard'); }} />;
    }

    if (maintenanceActive && currentUser.role !== 'admin') {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#0F172A] p-6 relative overflow-hidden font-sans">
                {/* Decorative background grid and blurs */}
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-60"></div>
                <div className="absolute -top-40 -left-40 w-96 h-96 bg-brand rounded-full blur-[120px] opacity-20 animate-pulse"></div>
                <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-[#F59E0B] rounded-full blur-[120px] opacity-10"></div>

                <div className="bg-slate-900/60 backdrop-blur-md max-w-lg w-full p-8 rounded-3xl border border-slate-800 text-center relative z-10 shadow-2xl">
                    <div className="relative inline-flex items-center justify-center mb-6">
                        <div className="absolute inset-0 bg-[#F59E0B]/20 rounded-full blur-lg animate-ping duration-1000"></div>
                        <div className="w-16 h-16 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center text-3xl font-extrabold relative shadow-lg">
                            🚧
                        </div>
                    </div>

                    <h2 className="text-2xl font-black text-white font-sans mb-3">อยู่ระหว่างการปรับปรุงแก้ไขระบบ</h2>
                    <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-6">System Maintenance Mode Active</p>

                    <div className="bg-slate-950/60 border border-slate-805 rounded-2xl p-5 mb-8 text-left">
                        <span className="text-[10px] text-amber-500 font-bold uppercase tracking-wider block mb-2">📢 ประกาศจากผู้ดูแลระบบ</span>
                        <p className="text-sm font-medium text-slate-200 leading-relaxed font-sans whitespace-pre-line">
                            {maintenanceMsg}
                        </p>
                    </div>

                    <button
                        onClick={async () => { await logout(); router.push('/'); }}
                        className="w-full bg-slate-850 hover:bg-slate-800 text-slate-300 py-3 rounded-xl text-sm font-bold transition-all shadow-md cursor-pointer flex items-center justify-center gap-2"
                    >
                        🚪 ออกจากระบบ
                    </button>
                </div>
            </div>
        );
    }

    if (!currentPersonnel) {
        return <WardPromptView currentUser={currentUser} onSuccess={() => { router.push('/dashboard'); window.location.reload(); }} />;
    }

    const visibleNavItems = navItems.filter(item => item.roles.includes(currentUser.role));

    const handleNav = (path: string) => {
        router.push(path);
        setIsMobileMenuOpen(false);
    };

    return (
        <div className="flex h-screen bg-surface-bg overflow-hidden font-sans">
            {/* Sidebar Panel - Desktop */}
            <aside className="hidden lg:flex flex-col w-64 bg-sidebar-bg text-slate-300 shrink-0 border-r border-slate-800/40 relative z-20">
                {/* Hospital Brand logo */}
                <div className="bg-sidebar-header p-5 flex items-center gap-3 border-b border-slate-800/40">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand to-brand-light text-white flex items-center justify-center text-lg font-bold shadow-md shadow-teal-500/20">
                        🩺
                    </div>
                    <div>
                        <h1 className="font-black text-sm tracking-wide text-white leading-tight">โรงพยาบาลท่าสองยาง</h1>
                        <p className="text-[9px] text-brand font-bold uppercase tracking-widest mt-0.5">Nursing Department</p>
                    </div>
                </div>

                {/* Current Nurse info badge */}
                <div className="p-4 mx-3 my-4 bg-slate-900/40 rounded-2xl border border-slate-800/50 flex items-center gap-3 transition-colors hover:bg-slate-900/60">
                    <div className="relative">
                        {currentPersonnel.photo ? (
                            <img src={currentPersonnel.photo} alt="Avatar" className="w-10 h-10 rounded-full object-cover border border-brand/30 shadow-sm" />
                        ) : (
                            <div className="w-10 h-10 rounded-full bg-brand/10 text-brand border border-brand/20 flex items-center justify-center text-xs font-bold font-sans">
                                {(() => {
                                    const parts = (currentPersonnel.fullname || '').trim().split(/\s+/);
                                    const getConsonant = (w: string) => {
                                        if (!w) return '';
                                        const char = w.charAt(0);
                                        return ['เ', 'แ', 'โ', 'ใ', 'ไ'].includes(char) ? (w.charAt(1) || char) : char;
                                    };
                                    const first = parts[0] ? getConsonant(parts[0]) : '';
                                    const last = parts[1] ? getConsonant(parts[1]) : '';
                                    return first + (last ? ' ' + last : '');
                                })()}
                            </div>
                        )}
                        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-sidebar-bg rounded-full"></span>
                    </div>
                    <div className="overflow-hidden flex-1">
                        <h4 className="font-bold text-xs truncate text-white leading-snug">{currentPersonnel.fullname}</h4>
                        <p className="text-[10px] text-brand font-bold truncate mt-0.5 uppercase tracking-wide">
                            {currentUser.role === 'admin' ? 'System Administrator' : currentPersonnel.employmentPosition || 'General Staff'}
                        </p>
                    </div>
                </div>

                {/* Navigation items */}
                <nav className="flex-1 px-3 py-1 space-y-1 overflow-y-auto">
                    {visibleNavItems.map(item => {
                        const isActive = pathname === item.path;
                        return (
                            <button
                                key={item.key}
                                onClick={() => handleNav(item.path)}
                                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-sm text-xs font-bold transition-all relative overflow-hidden group cursor-pointer ${isActive
                                    ? 'bg-brand text-white shadow-lg shadow-teal-500/10'
                                    : 'text-slate-400 hover:bg-slate-900/40 hover:text-slate-200 hover:translate-x-1 duration-200'
                                    }`}
                            >
                                {/* Left active accent strip */}
                                {isActive && (
                                    <span className="absolute left-0 top-1/4 bottom-1/4 w-1 bg-white rounded-r-md"></span>
                                )}
                                <span className={`text-base transition-transform duration-200 ${isActive ? 'scale-110' : 'group-hover:scale-110'}`}>{item.icon}</span>
                                <span className="font-sans leading-none">{item.label}</span>
                            </button>
                        );
                    })}
                </nav>

                {/* Sidebar Footer */}
                <div className="p-3 border-t border-slate-800/40 bg-sidebar-header/45">
                    <button
                        onClick={() => { logout(); router.push('/'); }}
                        className="w-full bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-450 py-2.5 px-4 rounded-xl text-xs font-bold tracking-wide transition-all cursor-pointer flex items-center justify-center gap-2 font-sans"
                    >
                        🚪 ออกจากระบบ
                    </button>
                </div>
            </aside>

            {/* Main Container Wrapper */}
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                {/* Mobile Header Bar */}
                <header className="lg:hidden bg-sidebar-bg text-white p-4 flex items-center justify-between shadow-md border-b border-slate-800 relative z-35">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-brand flex items-center justify-center text-base shadow-sm">🩺</div>
                        <span className="font-black text-xs tracking-wide text-white">รพ.ท่าสองยาง กลุ่มการพยาบาล</span>
                    </div>
                    <button
                        onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                        className="text-white focus:outline-none p-1.5 rounded-lg border border-slate-700 bg-slate-850/50 cursor-pointer"
                    >
                        {isMobileMenuOpen ? '✕' : '☰'}
                    </button>
                </header>

                {/* Mobile Drawer Menu */}
                {isMobileMenuOpen && (
                    <div className="lg:hidden absolute inset-x-0 top-[60px] bg-sidebar-bg border-b border-slate-800 text-white z-20 px-4 py-4 space-y-2 shadow-xl transition-all">
                        {visibleNavItems.map(item => {
                            const isActive = pathname === item.path;
                            return (
                                <button
                                    key={item.key}
                                    onClick={() => handleNav(item.path)}
                                    className={`w-full text-left py-2.5 px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 ${isActive ? 'bg-brand text-white shadow-sm' : 'hover:bg-slate-900 text-slate-350'
                                        }`}
                                >
                                    <span>{item.icon}</span> <span>{item.label}</span>
                                </button>
                            );
                        })}
                        <div className="border-t border-slate-800/80 pt-3">
                            <button
                                onClick={() => { logout(); router.push('/'); }}
                                className="w-full bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 py-2.5 rounded-xl text-xs font-bold text-center flex items-center justify-center gap-1.5"
                            >
                                🚪 ออกจากระบบ
                            </button>
                        </div>
                    </div>
                )}

                {/* Global Toolbar Header Bar (Desktop only) */}
                <header className="hidden lg:flex items-center justify-between h-16 bg-white/70 backdrop-blur-md border-b border-slate-100 px-6 shrink-0 relative z-10">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-gray-400 font-sans tracking-wide">หน่วยงาน/ฝ่ายงาน:</span>
                        <span className="text-xs font-black text-brand bg-teal-50/70 px-3.5 py-1.5 rounded-full border border-teal-100 flex items-center gap-1 shadow-2xs">
                            🏢 {currentPersonnel.employmentUnit}
                        </span>
                    </div>
                    <div className="flex items-center gap-3.5">
                        <div className="hidden sm:block text-right">
                            <span className="text-[10px] text-gray-400 block font-bold uppercase tracking-wider">Active Staff</span>
                            <span className="text-sm font-black text-gray-700 font-sans">{currentUser.fullname}</span>
                        </div>
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-50 to-teal-100 border border-teal-200/60 flex items-center justify-center text-xs font-black text-brand font-sans select-none shadow-3xs">
                            {(() => {
                                const parts = (currentUser.fullname || '').trim().split(/\s+/);
                                const getConsonant = (w: string) => {
                                    if (!w) return '';
                                    const char = w.charAt(0);
                                    return ['เ', 'แ', 'โ', 'ใ', 'ไ'].includes(char) ? (w.charAt(1) || char) : char;
                                };
                                const first = parts[0] ? getConsonant(parts[0]) : '';
                                const last = parts[1] ? getConsonant(parts[1]) : '';
                                return first + (last ? ' ' + last : '');
                            })()}
                        </div>
                    </div>
                </header>

                {/* Dynamic Display Area Panel */}
                <main className="flex-1 overflow-hidden p-4 sm:p-6 bg-slate-50/30 flex flex-col">
                    {children}
                </main>
            </div>
        </div>
    );
}
