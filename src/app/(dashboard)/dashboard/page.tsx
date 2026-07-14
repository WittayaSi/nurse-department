'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import AdminDashboard from '@/components/AdminDashboard';
import HeadDashboard from '@/components/HeadDashboard';
import { useRouter } from 'next/navigation';
import { dbClient } from '@/lib/db-client';

const getExpiryStatus = (expiryDateStr: string) => {
    if (!expiryDateStr) return { text: 'ไม่มีข้อมูล', className: 'text-gray-500 border-gray-100 bg-gray-50', level: 'none', days: 9999 };
    const expiry = new Date(expiryDateStr);
    const today = new Date();
    expiry.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);

    const diffTime = expiry.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
        return { text: `หมดอายุแล้ว ${Math.abs(diffDays)} วัน`, className: 'text-red-700 border-red-200 bg-red-50 text-[10px]', level: 'danger', days: diffDays };
    } else if (diffDays <= 90) {
        return { text: `หมดอายุในอีก ${diffDays} วัน`, className: 'text-amber-700 border-amber-200 bg-amber-50 text-[10px]', level: 'warning', days: diffDays };
    } else {
        return { text: `มีอายุใช้งานอีก ${diffDays} วัน`, className: 'text-emerald-700 border-emerald-200 bg-emerald-50 text-[10px]', level: 'good', days: diffDays };
    }
};

export default function DashboardPage() {
    const { currentUser, currentPersonnel } = useAuth();
    const router = useRouter();

    const [licenses, setLicenses] = useState<any[]>([]);
    const [trainings, setTrainings] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (currentPersonnel?.staffId) {
            fetchDashboardData(currentPersonnel.staffId);
        }
    }, [currentPersonnel]);

    const fetchDashboardData = async (staffId: string) => {
        setLoading(true);
        try {
            const [licData, trData] = await Promise.all([
                dbClient.licenses.findByStaffId(staffId),
                dbClient.trainings.findByStaffId(staffId)
            ]);
            setLicenses(licData || []);
            setTrainings(trData || []);
        } catch (err) {
            console.error('Failed to load dashboard data:', err);
        } finally {
            setLoading(false);
        }
    };

    if (!currentUser || !currentPersonnel) return null;

    const renderContent = () => {
        if (currentUser.role === 'admin') return <AdminDashboard />;
        if (currentUser.role === 'head') return <HeadDashboard ward={currentUser.isDepHead ? 'all' : currentPersonnel.employmentUnit} />;

        // Calculations for stats
        const totalCneu = trainings.reduce((sum, t) => sum + (t.cneu ? parseFloat(t.cneu) : 0), 0);
        const totalHours = trainings.reduce((sum, t) => sum + (t.hours ? Number(t.hours) : 0), 0);
        const totalLicenses = licenses.length;

        // Find nearest expiry license
        let nearestExpiry = { text: 'ยังไม่มีข้อมูลใบอนุญาต', className: 'text-gray-400 border-gray-100 bg-gray-50 text-[10px]', level: 'none', days: 9999 };
        if (licenses.length > 0) {
            let minDays = 99999;
            licenses.forEach(lic => {
                const stat = getExpiryStatus(lic.expiryDate);
                if (stat.days < minDays) {
                    minDays = stat.days;
                    nearestExpiry = stat;
                }
            });
        }

        // Sort trainings by date to show the 3 most recent
        const recentTrainings = [...trainings]
            .sort((a, b) => new Date(b.trainingDate).getTime() - new Date(a.trainingDate).getTime())
            .slice(0, 3);

        const cneuProgressPercent = Math.min(100, Math.round((totalCneu / 50) * 100));

        if (loading) {
            return (
                <div className="flex flex-col items-center justify-center h-64 space-y-4">
                    <div className="w-12 h-12 border-4 border-brand border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-sm font-semibold text-gray-500 font-sans">กำลังเตรียมแผงข้อมูลส่วนตัว...</p>
                </div>
            );
        }

        return (
            <div className="space-y-6 animate-fadeIn pb-10">
                {/* Premium Welcome Banner */}
                <div className="relative overflow-hidden bg-gradient-to-br from-[#1E293B] via-[#0F172A] to-[#1E293B] p-6 sm:p-8 rounded-3xl text-white shadow-xl border border-slate-800 hover:shadow-2xl transition-all duration-300 group">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-brand/10 rounded-bl-full blur-3xl group-hover:bg-brand/15 transition-all duration-500"></div>
                    <div className="absolute -bottom-8 -left-8 w-48 h-48 bg-status-lime/5 rounded-tr-full blur-2xl"></div>

                    <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
                        <div className="space-y-2">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase bg-brand/10 text-brand border border-brand/20">
                                🏥 กลุ่มการพยาบาล โรงพยาบาลท่าสองยาง
                            </span>
                            <h2 className="text-xl sm:text-3xl font-extrabold font-sans tracking-tight text-white leading-tight">
                                ยินดีต้อนรับกลับสู่ระบบ <span className="bg-gradient-to-r from-brand to-status-lime bg-clip-text text-transparent">คุณ{currentPersonnel.fullname}</span>! 👋
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-400 font-sans max-w-2xl leading-relaxed">
                                ประจำหน่วยงานปฏิบัติการ <span className="text-brand font-bold">“{currentPersonnel.employmentUnit}”</span>
                            </p>
                        </div>
                        <div className="shrink-0 flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-tr from-brand to-status-lime text-white text-3xl shadow-lg shadow-teal-500/20 animate-wiggle">
                            👩‍⚕️
                        </div>
                    </div>
                </div>

                {/* Dashboard Stats Box */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* License Stats Card */}
                    <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-44 relative overflow-hidden group">
                        <div className="flex justify-between items-start">
                            <div className="space-y-2">
                                <span className="text-xs text-gray-400 font-sans font-bold tracking-wide uppercase">🩺 ใบประกอบวิชาชีพ (Professional Licenses)</span>
                                <h3 className="text-3xl font-black text-gray-800 font-sans leading-none">
                                    {totalLicenses} <span className="text-sm font-semibold text-gray-500">ฉบับ</span>
                                </h3>
                            </div>
                            <div className="w-12 h-12 bg-teal-50 text-brand rounded-2xl flex items-center justify-center text-2xl font-bold shadow-xs">
                                📜
                            </div>
                        </div>

                        {/* Middle status section */}
                        <div className="my-2 space-y-2">
                            <div className="flex justify-between items-center text-xs">
                                <span className="text-gray-500 font-sans">สถานะใบอนุญาตใบใกล้สุด:</span>
                                <span className={`px-2.5 py-0.5 rounded-full border ${nearestExpiry.className} font-extrabold font-sans`}>
                                    {nearestExpiry.text}
                                </span>
                            </div>

                            {/* License progress line */}
                            <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                <div
                                    className={`h-full rounded-full transition-all duration-700 ${nearestExpiry.level === 'danger' ? 'bg-status-error' :
                                        nearestExpiry.level === 'warning' ? 'bg-status-warning' :
                                            nearestExpiry.level === 'good' ? 'bg-emerald-500' : 'bg-gray-300'
                                        }`}
                                    style={{ width: `${licenses.length > 0 ? (nearestExpiry.level === 'good' ? 100 : nearestExpiry.level === 'warning' ? 50 : 20) : 0}%` }}
                                ></div>
                            </div>
                        </div>
                        <div className="absolute bottom-0 left-0 right-0 h-1 bg-brand scale-x-0 group-hover:scale-x-100 transition-transform duration-300 originating-left"></div>
                    </div>

                    {/* Trainings Stats Card */}
                    <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between h-44 relative overflow-hidden group">
                        <div className="flex justify-between items-start">
                            <div className="space-y-2">
                                <span className="text-xs text-gray-400 font-sans font-bold tracking-wide uppercase">🎓 การพัฒนาสะสม (Accrued Trainings)</span>
                                <h3 className="text-3xl font-black text-gray-800 font-sans leading-none">
                                    {trainings.length} <span className="text-sm font-semibold text-gray-500">กิจกรรม</span>
                                </h3>
                            </div>
                            <div className="w-12 h-12 bg-blue-50 text-blue-500 rounded-2xl flex items-center justify-center text-2xl font-bold shadow-xs">
                                📚
                            </div>
                        </div>

                        {/* Middle progress section */}
                        <div className="my-2 space-y-2">
                            <div className="flex justify-between items-center text-xs">
                                <span className="text-gray-500 font-sans">สะสมเวลารวมอบรม:</span>
                                <span className="text-xs font-bold text-blue-600 font-sans px-2.5 py-0.5 bg-blue-50/50 rounded-full border border-blue-100">
                                    {totalHours} ชั่วโมง
                                </span>
                            </div>

                            {/* Training annual target progress bar */}
                            {(() => {
                                const annualTarget = 20; // 20 hours target per year
                                const progress = Math.min(100, Math.round((totalHours / annualTarget) * 100));
                                return (
                                    <div className="space-y-1">
                                        <div className="flex justify-between text-[10px] text-gray-400 font-semibold font-sans">
                                            <span>เป้าหมายสะสมรายปี: {annualTarget} ชั่วโมง</span>
                                            <span>{progress}%</span>
                                        </div>
                                        <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                            <div className="h-full bg-gradient-to-r from-blue-400 to-indigo-500 rounded-full transition-all duration-700" style={{ width: `${progress}%` }}></div>
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>
                        <div className="absolute bottom-0 left-0 right-0 h-1 bg-blue-500 scale-x-0 group-hover:scale-x-100 transition-transform duration-300 originating-left"></div>
                    </div>
                </div>

                {/* Grid Section for Activity and Actions */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Recent Timeline */}
                    <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-xs lg:col-span-2">
                        <h3 className="text-sm font-bold text-gray-800 font-sans mb-4 flex items-center gap-1.5">
                            ⏳ ประวัติการฝึกอบรมล่าสุด (Recent Training Logs)
                        </h3>

                        {recentTrainings.length === 0 ? (
                            <div className="border border-dashed border-gray-100 rounded-2xl py-8 text-center px-4 space-y-3">
                                <p className="text-xs text-gray-400 font-sans leading-relaxed">
                                    ยังไม่พบบันทึกกิจกรรมการพัฒนาวิชาชีพสะสมของคุณในระบบ
                                </p>
                                <button
                                    onClick={() => router.push('/trainings')}
                                    className="px-4 py-1.5 border border-brand text-brand hover:bg-brand hover:text-white rounded-xl text-xs font-semibold transition-all cursor-pointer font-sans"
                                >
                                    ✍️ บันทึกการฝึกอบรมแรก
                                </button>
                            </div>
                        ) : (
                            <div className="relative pl-6 border-l-2 border-slate-50 space-y-6">
                                {recentTrainings.map((trn, idx) => (
                                    <div key={trn.id} className="relative group/item">
                                        {/* Dot indicator */}
                                        <span className="absolute -left-[31px] top-1.5 w-4 h-4 rounded-full border-2 border-white bg-brand/80 ring-4 ring-teal-50 group-hover/item:bg-teal-600 transition-all duration-200"></span>

                                        <div className="space-y-1">
                                            <span className="text-[10px] text-gray-400 font-mono display-block">{trn.trainingDate}</span>
                                            <h4 className="text-xs sm:text-sm font-bold text-gray-700 font-sans leading-tight group-hover/item:text-brand transition-colors">{trn.courseName}</h4>
                                            <p className="text-[11px] text-gray-500 font-sans">
                                                🏫 {trn.institute} | <span className="bg-slate-50 border border-slate-100 text-gray-500 px-1.5 py-0.5 rounded-full text-[9px] font-bold">{trn.trainingType}</span>
                                            </p>
                                            <div className="flex gap-2 pt-1">
                                                {trn.cneu && (
                                                    <span className="bg-amber-50 text-amber-600 border border-amber-100 px-2 py-0.5 rounded-md text-[9px] font-bold font-sans">
                                                        🌟 {trn.cneu} CNEU
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Quick Shortcuts */}
                    <div className="bg-slate-50/50 border border-gray-100 rounded-3xl p-6 flex flex-col justify-between">
                        <div className="space-y-4">
                            <h3 className="text-sm font-bold text-gray-850 font-sans">
                                ⚡ เมนูทางลัดด่วน (Quick Menus)
                            </h3>
                            <p className="text-xs text-gray-400 font-sans leading-relaxed">
                                ทางลัดเข้าจัดการข้อมูลประวัติการทำงาน ใบประกอบโรคศิลปะ และประวัติพัฒนาตนเองโดยตรง
                            </p>
                        </div>

                        <div className="space-y-3 mt-5">
                            <button
                                onClick={() => router.push('/licenses')}
                                className="w-full bg-white hover:bg-brand/5 border border-gray-100 hover:border-brand/30 py-3 px-4 rounded-2xl flex items-center justify-between text-xs font-semibold text-gray-700 transition-all font-sans group hover:scale-[1.02] hover:-translate-y-0.5 shadow-xs shrink-0 cursor-pointer"
                            >
                                <span className="flex items-center gap-2">
                                    <span className="text-base group-hover:scale-110 transition-transform">🩺</span>
                                    ข้อมูลใบประกอบวิชาชีพ
                                </span>
                                <span className="text-gray-300 group-hover:text-brand transition-colors">➡️</span>
                            </button>

                            <button
                                onClick={() => router.push('/trainings')}
                                className="w-full bg-white hover:bg-blue-50/20 border border-gray-100 hover:border-blue-500/20 py-3 px-4 rounded-2xl flex items-center justify-between text-xs font-semibold text-gray-700 transition-all font-sans group hover:scale-[1.02] hover:-translate-y-0.5 shadow-xs shrink-0 cursor-pointer"
                            >
                                <span className="flex items-center gap-2">
                                    <span className="text-base group-hover:scale-110 transition-transform">📚</span>
                                    ประวัติพัฒนาสะสม (Trainings)
                                </span>
                                <span className="text-gray-300 group-hover:text-blue-500 transition-colors">➡️</span>
                            </button>

                            <button
                                onClick={() => router.push('/profile')}
                                className="w-full bg-white hover:bg-slate-100/50 border border-gray-100 hover:border-gray-300 py-3 px-4 rounded-2xl flex items-center justify-between text-xs font-semibold text-gray-700 transition-all font-sans group hover:scale-[1.02] hover:-translate-y-0.5 shadow-xs shrink-0 cursor-pointer"
                            >
                                <span className="flex items-center gap-2">
                                    <span className="text-base group-hover:scale-110 transition-transform">👤</span>
                                    ข้อมูลส่วนตัวผู้ใช้งาน
                                </span>
                                <span className="text-gray-300 group-hover:text-gray-500 transition-colors">➡️</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="overflow-y-auto flex-1 min-h-0 pr-1">
            {renderContent()}
        </div>
    );
}
