import React, { useEffect, useState, useRef } from 'react';
import { dbClient } from '@/lib/db-client';

interface HeadDashboardProps {
    ward: string;
}

export default function HeadDashboard({ ward }: HeadDashboardProps) {
    const [stats, setStats] = useState({
        totalNurses: 0,
        genBabyBoomer: 0,
        genX: 0,
        genY: 0,
        genZ: 0,
        genAlpha: 0,
        genBeta: 0,
        isCivilServant: 0,
        isEmployee: 0,
        employmentTypeCounts: {} as Record<string, number>,
        specialtyCounts: {} as Record<string, number>,
        expiredLicensesCount: 0,
        expiringSoonLicensesCount: 0, // < 90 days
        alertLicenses: [] as any[]
    });

    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
        fetchWardStats();
    }, [ward]);

    const fetchWardStats = async () => {
        try {
            const allP = await dbClient.personnel.findMany();
            const allL = await dbClient.licenses.findMany();

            // Filter personnel to this ward (ตึก)
            const wardP = ward === 'all' ? allP : allP.filter((p: any) => p.employmentUnit === ward);

            let bb = 0;
            let gx = 0;
            let gy = 0;
            let gz = 0;
            let ga = 0;
            let gb = 0;
            let civ = 0;
            let emp = 0;
            const empTypes: Record<string, number> = {};
            const specialties: Record<string, number> = {};

            let expiredCount = 0;
            let expiringSoonCount = 0;
            const alerts: any[] = [];

            const today = new Date();

            wardP.forEach((p: any) => {
                // Gen breakdown
                if (p.generation === 'Baby Boomer') bb++;
                else if (p.generation === 'Gen X') gx++;
                else if (p.generation === 'Gen Y') gy++;
                else if (p.generation === 'Gen Z') gz++;
                else if (p.generation === 'Gen Alpha') ga++;
                else if (p.generation === 'Gen Beta') gb++;

                // Civil status
                if (p.employmentType === 'ข้าราชการ') civ++;
                else emp++;

                // Employment status breakdown
                const type = p.employmentType || 'ไม่ระบุ';
                empTypes[type] = (empTypes[type] || 0) + 1;

                // Specialty grouping
                const spec = p.specialty || 'ทั่วไป';
                specialties[spec] = (specialties[spec] || 0) + 1;

                // Check licenses for alerts
                const staffLicenses = allL.filter((l: any) => l.staffId === p.staffId);
                staffLicenses.forEach((l: any) => {
                    const expDate = new Date(l.expiryDate);
                    const diffTime = expDate.getTime() - today.getTime();
                    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

                    if (diffDays <= 0) {
                        expiredCount++;
                        alerts.push({
                            fullname: p.fullname,
                            staffId: p.staffId,
                            licenseNo: l.licenseNo,
                            expiryDate: l.expiryDate,
                            daysLeft: diffDays,
                            status: 'EXPIRED'
                        });
                    } else if (diffDays <= 90) {
                        expiringSoonCount++;
                        alerts.push({
                            fullname: p.fullname,
                            staffId: p.staffId,
                            licenseNo: l.licenseNo,
                            expiryDate: l.expiryDate,
                            daysLeft: diffDays,
                            status: 'EXPIRING_SOON'
                        });
                    }
                });
            });

            setStats({
                totalNurses: wardP.length,
                genBabyBoomer: bb,
                genX: gx,
                genY: gy,
                genZ: gz,
                genAlpha: ga,
                genBeta: gb,
                isCivilServant: civ,
                isEmployee: emp,
                employmentTypeCounts: empTypes,
                specialtyCounts: specialties,
                expiredLicensesCount: expiredCount,
                expiringSoonLicensesCount: expiringSoonCount,
                alertLicenses: alerts
            });

        } catch (e) {
            console.error(e);
        }
    };

    // Draw Generation Doughnut Chart with thicker ring
    useEffect(() => {
        if (!canvasRef.current) return;
        const ctx = canvasRef.current.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, 340, 340);

        const values = [stats.genBabyBoomer, stats.genX, stats.genY, stats.genZ, stats.genAlpha, stats.genBeta];
        const total = values.reduce((a, b) => a + b, 0);

        // Draw simple text if no data exists yet
        if (total === 0) {
            ctx.fillStyle = '#94A3B8';
            ctx.font = '500 14px Kanit, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('ไม่มีข้อมูลสถิติ Generation', 170, 170);
            return;
        }

        const gradientColors = [
            { from: '#673AB7', to: '#9575CD' },
            { from: '#26A69A', to: '#80CBC4' },
            { from: '#0288D1', to: '#4FC3F7' },
            { from: '#FF8A65', to: '#FFCC80' },
            { from: '#AED581', to: '#C5E1A5' },
            { from: '#AB47BC', to: '#CE93D8' }
        ];

        let startAngle = -Math.PI / 2; // Start from top
        const centerX = 170;
        const centerY = 170;
        const radius = 120;
        const innerRadius = 75;

        values.forEach((val, i) => {
            if (val === 0) return;

            const sliceAngle = (val / total) * 2 * Math.PI;

            // Create radial gradient for slice
            const midAngle = startAngle + sliceAngle / 2;
            const gradX = centerX + Math.cos(midAngle) * radius;
            const gradY = centerY + Math.sin(midAngle) * radius;
            const grad = ctx.createLinearGradient(centerX, centerY, gradX, gradY);
            grad.addColorStop(0, gradientColors[i].from);
            grad.addColorStop(1, gradientColors[i].to);
            ctx.fillStyle = grad;

            // Outer Arc
            ctx.beginPath();
            ctx.arc(centerX, centerY, radius, startAngle, startAngle + sliceAngle);
            ctx.arc(centerX, centerY, innerRadius, startAngle + sliceAngle, startAngle, true);
            ctx.closePath();
            ctx.fill();

            // Slice separator
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2.5;
            ctx.stroke();

            startAngle += sliceAngle;
        });

        // Draw total in middle
        ctx.fillStyle = '#1E293B';
        ctx.font = 'bold 36px Kanit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(total.toString(), centerX, centerY + 5);

        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 12px Kanit, sans-serif';
        ctx.fillText('พยาบาลทั้งหมด', centerX, centerY + 26);

    }, [stats]);

    return (
        <div className="space-y-6 animate-fadeIn pb-8">

            {/* Dark header banner */}
            <div className="bg-gradient-to-r from-header-from to-header-to p-5 rounded-3xl text-white shadow-lg border border-slate-800 flex items-center justify-between">
                <div className="space-y-1">
                    <h2 className="text-xl font-extrabold font-sans flex items-center gap-2">
                        🏬 {ward === 'all' ? 'ภาพรวมกลุ่มงานการพยาบาลทั้งหมด' : `ภาพรวมหอผู้ป่วยตึก ${ward}`}
                    </h2>
                    <p className="text-xs text-slate-400 font-sans">
                        แดชบอร์ดกำลังพลและสถานะใบอนุญาตวิชาชีพพยาบาลภายในหอผู้ป่วย
                    </p>
                </div>
                <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-bold bg-brand/10 text-brand border border-brand/20">
                    🟢 ข้อมูลปัจจุบัน
                </span>
            </div>

            {/* Upper Widgets Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">

                {/* Total Ward Nurses */}
                <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-xs relative overflow-hidden flex items-center gap-5 hover:-translate-y-1 hover:shadow-md hover:border-brand/30 transition-all duration-300 group cursor-default">
                    <div className="absolute top-0 right-0 w-20 h-20 bg-gradient-to-bl from-brand/10 to-transparent rounded-bl-full transition-all group-hover:scale-110"></div>
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-brand to-brand/80 text-white flex items-center justify-center text-3xl shadow-md shadow-teal-500/20 group-hover:scale-105 transition-transform duration-300">
                        🩺
                    </div>
                    <div>
                        <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider font-sans">
                            {ward === 'all' ? 'พยาบาลในกลุ่มงานทั้งหมด' : `พยาบาลตึก ${ward}`}
                        </h3>
                        <p className="text-3xl font-black text-gray-800 mt-1 font-sans">
                            {stats.totalNurses} <span className="text-xs font-bold text-gray-400">คน</span>
                        </p>
                    </div>
                </div>

                {/* Civil Servant Status */}
                <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-xs relative overflow-hidden flex items-center gap-5 hover:-translate-y-1 hover:shadow-md hover:border-status-lime/30 transition-all duration-300 group cursor-default">
                    <div className="absolute top-0 right-0 w-20 h-20 bg-gradient-to-bl from-status-lime/10 to-transparent rounded-bl-full transition-all group-hover:scale-110"></div>
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-status-lime to-status-lime/80 text-white flex items-center justify-center text-3xl shadow-md shadow-lime-500/20 group-hover:scale-105 transition-transform duration-300">
                        🎖️
                    </div>
                    <div>
                        <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider font-sans">
                            ข้าราชการ
                        </h3>
                        <p className="text-3xl font-black text-gray-800 mt-1 font-sans">
                            {stats.isCivilServant} / {stats.totalNurses} <span className="text-xs font-bold text-gray-400">คน</span>
                        </p>
                    </div>
                </div>

                {/* Expired License widget */}
                <div className={`rounded-3xl p-6 border relative overflow-hidden flex items-center gap-5 hover:-translate-y-1 hover:shadow-md transition-all duration-300 group cursor-default ${stats.expiredLicensesCount > 0 ? 'bg-red-50/50 border-red-200/60' : 'bg-white border-gray-100'}`}>
                    <div className={`absolute top-0 right-0 w-20 h-20 rounded-bl-full transition-all group-hover:scale-110 ${stats.expiredLicensesCount > 0 ? 'bg-gradient-to-bl from-red-100 to-transparent' : 'bg-gradient-to-bl from-gray-50 to-transparent'}`}></div>
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-3xl shadow-md group-hover:scale-105 transition-transform duration-300 ${stats.expiredLicensesCount > 0 ? 'bg-gradient-to-tr from-status-error to-status-red text-white shadow-red-500/20' : 'bg-gray-100 text-gray-400'}`}>
                        🚨
                    </div>
                    <div>
                        <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider font-sans">
                            ใบอนุญาตหมดอายุ
                        </h3>
                        <p className={`text-3xl font-black mt-1 font-sans ${stats.expiredLicensesCount > 0 ? 'text-status-error' : 'text-gray-800'}`}>
                            {stats.expiredLicensesCount} <span className="text-xs font-bold text-gray-400">ใบ</span>
                        </p>
                    </div>
                </div>

                {/* Expiring soon widget */}
                <div className={`rounded-3xl p-6 border relative overflow-hidden flex items-center gap-5 hover:-translate-y-1 hover:shadow-md transition-all duration-300 group cursor-default ${stats.expiringSoonLicensesCount > 0 ? 'bg-amber-50/50 border-amber-200/60' : 'bg-white border-gray-100'}`}>
                    <div className={`absolute top-0 right-0 w-20 h-20 rounded-bl-full transition-all group-hover:scale-110 ${stats.expiringSoonLicensesCount > 0 ? 'bg-gradient-to-bl from-amber-100 to-transparent' : 'bg-gradient-to-bl from-gray-50 to-transparent'}`}></div>
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-3xl shadow-md group-hover:scale-105 transition-transform duration-300 ${stats.expiringSoonLicensesCount > 0 ? 'bg-gradient-to-tr from-status-warning to-status-amber text-white shadow-amber-500/20' : 'bg-gray-100 text-gray-400'}`}>
                        ⏰
                    </div>
                    <div>
                        <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider font-sans">
                            ใกล้หมดอายุ (ภายใน 90 วัน)
                        </h3>
                        <p className={`text-3xl font-black mt-1 font-sans ${stats.expiringSoonLicensesCount > 0 ? 'text-status-warning' : 'text-gray-800'}`}>
                            {stats.expiringSoonLicensesCount} <span className="text-xs font-bold text-gray-400">ใบ</span>
                        </p>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                {/* Gen Doughnut Chart Card */}
                <div className="bg-white rounded-3xl p-6 shadow-xs border border-gray-100 hover:shadow-md transition-all duration-300 flex flex-col items-center">
                    <div className="flex items-center justify-between w-full border-b border-gray-100 pb-3 mb-4">
                        <h3 className="text-base font-bold text-gray-800 font-sans flex items-center gap-2">
                            🧬 Generation {ward === 'all' ? 'กลุ่มงานทั้งหมด' : `ตึก ${ward}`}
                        </h3>
                        <span className="text-[10px] font-bold text-brand bg-teal-50 px-2.5 py-1 rounded-full font-sans border border-brand/20">
                            กลุ่มอายุ
                        </span>
                    </div>
                    <div className="relative py-4 flex justify-center w-full">
                        <canvas ref={canvasRef} width="340" height="340" className="max-w-full"></canvas>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 w-full text-[10px] sm:text-xs font-sans mt-3 border-t border-gray-50 pt-4">
                        <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-gradient-to-r from-accent-indigo to-accent-indigo-light inline-block"></span> Boomer ({stats.genBabyBoomer})</div>
                        <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-gradient-to-r from-brand to-brand-light inline-block"></span> Gen X ({stats.genX})</div>
                        <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-gradient-to-r from-accent-blue to-accent-blue-light inline-block"></span> Gen Y ({stats.genY})</div>
                        <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-gradient-to-r from-status-orange to-status-orange-light inline-block"></span> Gen Z ({stats.genZ})</div>
                        <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-gradient-to-r from-status-lime to-status-lime inline-block"></span> Alpha ({stats.genAlpha})</div>
                        <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-gradient-to-r from-accent-violet to-accent-violet-light inline-block"></span> Beta ({stats.genBeta})</div>
                    </div>
                </div>

                {/* Employment Type breakdown Card */}
                <div className="bg-white rounded-3xl p-6 shadow-xs border border-gray-100 hover:shadow-md transition-all duration-300 flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
                            <h3 className="text-base font-bold text-gray-800 font-sans flex items-center gap-2">
                                🎖️ ประเภทบุคลากร {ward === 'all' ? 'กลุ่มงานทั้งหมด' : `ตึก ${ward}`}
                            </h3>
                            <span className="text-[10px] font-bold text-accent-blue bg-blue-50 px-2.5 py-1 rounded-full font-sans border border-accent-blue/20">
                                การจ้างงาน
                            </span>
                        </div>

                        <div className="space-y-4 max-h-[200px] overflow-y-auto pr-2">
                            {Object.keys(stats.employmentTypeCounts).length === 0 ? (
                                <div className="text-center text-gray-400 py-10 font-sans text-xs">
                                    ไม่มีข้อมูลประเภทบุคลากรในหอนี้
                                </div>
                            ) : (
                                Object.entries(stats.employmentTypeCounts)
                                    .sort((a, b) => b[1] - a[1])
                                    .map(([name, count], index) => {
                                        const pct = stats.totalNurses > 0 ? Math.round((count / stats.totalNurses) * 100) : 0;
                                        const progressColors = [
                                            'bg-gradient-to-r from-brand to-brand-light',
                                            'bg-gradient-to-r from-accent-blue to-accent-blue-light',
                                            'bg-gradient-to-r from-status-orange to-status-orange-light',
                                            'bg-gradient-to-r from-accent-violet to-accent-violet-light',
                                            'bg-accent-indigo/80'
                                        ];
                                        const fillClass = progressColors[index % progressColors.length];
                                        return (
                                            <div key={name} className="group">
                                                <div className="flex justify-between text-xs font-bold text-gray-700 mb-1.5 font-sans">
                                                    <span className="flex items-center gap-1 font-semibold">📌 {name}</span>
                                                    <span className="text-gray-500 font-medium">{count} คน ({pct}%)</span>
                                                </div>
                                                <div className="w-full bg-slate-50 h-2.5 rounded-full overflow-hidden border border-slate-100">
                                                    <div
                                                        className={`${fillClass} h-full rounded-full transition-all duration-1000 group-hover:opacity-90`}
                                                        style={{ width: `${pct}%` }}
                                                    ></div>
                                                </div>
                                            </div>
                                        );
                                    })
                            )}
                        </div>
                    </div>
                </div>

                {/* Level of Specialty / Competency Card */}
                <div className="bg-white rounded-3xl p-6 shadow-xs border border-gray-100 hover:shadow-md transition-all duration-300 flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
                            <h3 className="text-base font-bold text-gray-800 font-sans flex items-center gap-2">
                                💡 ความเชี่ยวชาญ / ทักษะพิเศษ
                            </h3>
                            <span className="text-[10px] font-bold text-status-orange bg-orange-50 px-2.5 py-1 rounded-full font-sans border border-status-orange/20">
                                ทักษะพยาบาล
                            </span>
                        </div>

                        <div className="space-y-4 max-h-[200px] overflow-y-auto pr-2">
                            {Object.keys(stats.specialtyCounts).length === 0 ? (
                                <div className="text-center text-gray-400 py-10 font-sans">
                                    ไม่มีข้อมูลความเชี่ยวชาญเฉพาะทางในหอนี้
                                </div>
                            ) : (
                                Object.entries(stats.specialtyCounts)
                                    .sort((a, b) => b[1] - a[1])
                                    .map(([name, count], index) => {
                                        const pct = Math.round((count / stats.totalNurses) * 100);
                                        const progressColors = [
                                            'bg-gradient-to-r from-brand to-brand-light',
                                            'bg-gradient-to-r from-accent-blue to-accent-blue-light',
                                            'bg-gradient-to-r from-status-orange to-status-orange-light',
                                            'bg-gradient-to-r from-accent-violet to-accent-violet-light',
                                            'bg-gradient-to-r from-accent-indigo to-accent-indigo-light'
                                        ];
                                        const fillClass = progressColors[index % progressColors.length];
                                        return (
                                            <div key={name} className="group">
                                                <div className="flex justify-between text-xs font-bold text-gray-700 mb-1.5 font-sans">
                                                    <span className="flex items-center gap-1 font-semibold">📌 {name}</span>
                                                    <span className="text-gray-500 font-medium">{count} คน ({pct}%)</span>
                                                </div>
                                                <div className="w-full bg-slate-50 h-2.5 rounded-full overflow-hidden border border-slate-100">
                                                    <div
                                                        className={`${fillClass} h-full rounded-full transition-all duration-1000 group-hover:opacity-90`}
                                                        style={{ width: `${pct}%` }}
                                                    ></div>
                                                </div>
                                            </div>
                                        );
                                    })
                            )}
                        </div>
                    </div>
                </div>

            </div>

            {/* License Expiration Alerts Table */}
            <div className="bg-white rounded-3xl p-6 shadow-xs border border-gray-100 hover:shadow-md transition-all duration-300">
                <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-3">
                    <h3 className="text-base font-bold text-gray-800 font-sans flex items-center gap-2">
                        🔔 การแจ้งเตือนใบอนุญาตวิชาชีพ
                    </h3>
                    {stats.alertLicenses.length > 0 && (
                        <span className="text-[10px] font-bold text-status-error bg-red-50 px-2.5 py-1 rounded-full font-sans border border-red-200 animate-pulse">
                            ⚠ {stats.alertLicenses.length} รายการ
                        </span>
                    )}
                </div>

                {stats.alertLicenses.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                        <span className="text-5xl mb-3">✅</span>
                        <span className="text-gray-500 text-sm font-sans font-semibold">ไม่พบใบอนุญาตหมดอายุ หรือ ใกล้หมดอายุในขณะนี้</span>
                        <span className="text-gray-400 text-xs font-sans mt-1">ใบอนุญาตบุคลากรทุกรายยังมีสถานะปกติ</span>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-sm font-sans min-w-[800px]">
                            <thead>
                                <tr className="border-b border-gray-100 text-gray-400 font-bold text-xs bg-slate-50">
                                    <th className="sticky top-0 z-10 bg-table-header-alt py-3 px-4 rounded-l-xl">ชื่อ-สกุล</th>
                                    <th className="sticky top-0 z-10 bg-table-header-alt py-3 px-4">รหัสบุคลากร</th>
                                    <th className="sticky top-0 z-10 bg-table-header-alt py-3 px-4">เลขที่ใบอนุญาต</th>
                                    <th className="sticky top-0 z-10 bg-table-header-alt py-3 px-4">วันหมดอายุ</th>
                                    <th className="sticky top-0 z-10 bg-table-header-alt py-3 px-4">ระยะเวลาคงเหลือ</th>
                                    <th className="sticky top-0 z-10 bg-table-header-alt py-3 px-4 rounded-r-xl text-center">สถานะ</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {stats.alertLicenses.map((alert, idx) => (
                                    <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                                        <td className="py-3 px-4 font-bold text-gray-700">{alert.fullname}</td>
                                        <td className="py-3 px-4 text-gray-500 font-mono text-xs">{alert.staffId}</td>
                                        <td className="py-3 px-4 font-mono text-gray-500 text-xs">{alert.licenseNo}</td>
                                        <td className="py-3 px-4 text-gray-500">{alert.expiryDate}</td>
                                        <td className="py-3 px-4 font-bold">
                                            {alert.daysLeft <= 0 ? (
                                                <span className="text-status-error">หมดอายุแล้ว !</span>
                                            ) : (
                                                <span className="text-status-warning">เหลืออีก {alert.daysLeft} วัน</span>
                                            )}
                                        </td>
                                        <td className="py-3 px-4 text-center">
                                            {alert.status === 'EXPIRED' ? (
                                                <span className="bg-gradient-to-r from-status-red/10 to-status-error/10 text-status-error text-xs font-bold px-2.5 py-1 rounded-full border border-status-red/30 animate-pulse">
                                                    ⚠️ หมดอายุแล้ว
                                                </span>
                                            ) : (
                                                <span className="bg-gradient-to-r from-amber-50 to-amber-100 text-amber-800 text-xs font-bold px-2.5 py-1 rounded-full border border-amber-200">
                                                    ⚠️ ใกล้หมดอายุ
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

        </div>
    );
}

