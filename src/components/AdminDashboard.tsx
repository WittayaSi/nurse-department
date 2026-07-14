import React, { useEffect, useState, useRef } from 'react';
import { dbClient } from '@/lib/db-client';

export default function AdminDashboard() {
    const [stats, setStats] = useState({
        totalPersonnel: 0,
        registeredNurses: 0,
        nurseAssistants: 0,
        others: 0,
        genBabyBoomer: 0,
        genX: 0,
        genY: 0,
        genZ: 0,
        genAlpha: 0,
        genBeta: 0,
        employmentTypeCounts: {} as Record<string, number>
    });

    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
        fetchStats();
    }, []);

    const fetchStats = async () => {
        try {
            const allP = await dbClient.personnel.findMany();

            let rn = 0;
            let pn = 0;
            let oth = 0;
            let bb = 0;
            let gx = 0;
            let gy = 0;
            let gz = 0;
            let ga = 0;
            let gb = 0;
            const typeCounts: Record<string, number> = {};

            allP.forEach((p: any) => {
                // Role/Position counts
                if (p.employmentPosition?.includes('พยาบาลวิชาชีพ')) {
                    rn++;
                } else if (p.employmentPosition?.includes('ผู้ช่วยพยาบาล') || p.employmentPosition?.includes('PN')) {
                    pn++;
                } else {
                    oth++;
                }

                // Generation
                if (p.generation === 'Baby Boomer') bb++;
                else if (p.generation === 'Gen X') gx++;
                else if (p.generation === 'Gen Y') gy++;
                else if (p.generation === 'Gen Z') gz++;
                else if (p.generation === 'Gen Alpha') ga++;
                else if (p.generation === 'Gen Beta') gb++;

                // Employment Type
                const type = p.employmentType || 'ไม่ระบุ';
                typeCounts[type] = (typeCounts[type] || 0) + 1;
            });

            setStats({
                totalPersonnel: allP.length,
                registeredNurses: rn,
                nurseAssistants: pn,
                others: oth,
                genBabyBoomer: bb,
                genX: gx,
                genY: gy,
                genZ: gz,
                genAlpha: ga,
                genBeta: gb,
                employmentTypeCounts: typeCounts
            });

        } catch (e) {
            console.error(e);
        }
    };

    // Modern HTML Canvas Render for Generation Chart with Linear Gradients
    useEffect(() => {
        if (!canvasRef.current) return;
        const ctx = canvasRef.current.getContext('2d');
        if (!ctx) return;

        // Clear canvas
        ctx.clearRect(0, 0, 500, 305);

        const labels = ['Baby Boomer', 'Gen X', 'Gen Y', 'Gen Z', 'Gen Alpha', 'Gen Beta'];
        const values = [stats.genBabyBoomer, stats.genX, stats.genY, stats.genZ, stats.genAlpha, stats.genBeta];

        // Color gradients configuration
        const gradientColors = [
            { top: '#673AB7', bottom: '#3F51B5' }, // Baby Boomer (Indigo)
            { top: '#26A69A', bottom: '#00695C' }, // Gen X (Teal)
            { top: '#0288D1', bottom: '#01579B' }, // Gen Y (Blue)
            { top: '#FF8A65', bottom: '#D84315' }, // Gen Z (Coral/Orange)
            { top: '#AED581', bottom: '#558B2F' }, // Gen Alpha (Lime)
            { top: '#AB47BC', bottom: '#6A1B9A' }  // Gen Beta (Purple)
        ];

        const maxValue = Math.max(...values, 1);

        // Draw chart bars
        const barWidth = 42;
        const startX = 60;
        const startY = 250;
        const chartHeight = 180;

        // Draw Grid Lines
        ctx.strokeStyle = '#F1F5F9';
        ctx.lineWidth = 1.5;
        for (let i = 0; i <= 4; i++) {
            const y = startY - (chartHeight / 4) * i;
            ctx.beginPath();
            ctx.moveTo(startX - 10, y);
            ctx.lineTo(480, y);
            ctx.stroke();

            // Axis labels (numbers)
            ctx.fillStyle = '#94A3B8';
            ctx.font = '500 11px Kanit, sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText(Math.round((maxValue / 4) * i).toString(), startX - 15, y + 4);
        }

        // Draw bars
        values.forEach((val, index) => {
            const x = startX + index * 68 + 10;
            const height = (val / maxValue) * chartHeight;
            const y = startY - height;

            if (height > 0) {
                // Instantiating linear gradient
                const grad = ctx.createLinearGradient(x, y, x, startY);
                grad.addColorStop(0, gradientColors[index].top);
                grad.addColorStop(1, gradientColors[index].bottom);
                ctx.fillStyle = grad;

                // Draw rounded bar path
                ctx.beginPath();
                ctx.roundRect(x, y, barWidth, height, [10, 10, 0, 0]);
                ctx.fill();

                // Soft bar drop shadow highlight
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
                ctx.lineWidth = 1;
                ctx.stroke();
            }

            // Draw value on top of bar
            ctx.fillStyle = '#1E293B';
            ctx.font = 'bold 12px Kanit, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(val.toString(), x + barWidth / 2, y - 8);

            // Label below bar
            ctx.fillStyle = '#64748B';
            ctx.font = '500 10px Kanit, sans-serif';
            ctx.fillText(labels[index], x + barWidth / 2, startY + 20);
        });

        // Draw bottom baseline
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(startX - 10, startY);
        ctx.lineTo(480, startY);
        ctx.stroke();

    }, [stats]);

    return (
        <div className="space-y-6 animate-fadeIn pb-8">
            {/* Top stats dashboard notification header */}
            <div className="bg-gradient-to-r from-header-from to-header-to p-5 rounded-3xl text-white shadow-lg border border-slate-800 flex items-center justify-between">
                <div className="space-y-1">
                    <h2 className="text-xl font-extrabold font-sans flex items-center gap-2">
                        📈 แดชบอร์ดวิเคราะห์กำลังพลพยาบาล
                    </h2>
                    <p className="text-xs text-slate-400 font-sans">
                        ข้อมูลบูรณาการกลุ่มการพยาบาล โรงพยาบาลท่าสองยาง
                    </p>
                </div>
                <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-bold bg-brand/10 text-brand border border-brand/20">
                    🟢 ดึงข้อมูลสำเร็จ
                </span>
            </div>

            {/* 4 Stats Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">

                {/* Total Personnel Card */}
                <div className="bg-white rounded-3xl p-6.5 shadow-xs border border-gray-100 hover:-translate-y-1 hover:shadow-md hover:border-brand/30 transition-all duration-300 relative overflow-hidden flex items-center gap-5 group cursor-default">
                    <div className="absolute top-0 right-0 w-20 h-20 bg-gradient-to-bl from-brand/10 to-transparent rounded-bl-full transition-all group-hover:scale-110"></div>
                    <div className="w-14 h-14 rounded-2xl bg-teal-50 text-brand flex items-center justify-center text-3xl group-hover:scale-105 transition-transform duration-300">
                        👥
                    </div>
                    <div>
                        <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider font-sans">
                            บุคลากรทั้งหมด
                        </h3>
                        <p className="text-3xl font-black text-gray-800 mt-1 font-sans">
                            {stats.totalPersonnel} <span className="text-xs font-bold text-gray-400">คน</span>
                        </p>
                    </div>
                </div>

                {/* Registered Nurse Card */}
                <div className="bg-white rounded-3xl p-6.5 shadow-xs border border-gray-100 hover:-translate-y-1 hover:shadow-md hover:border-accent-blue/30 transition-all duration-300 relative overflow-hidden flex items-center gap-5 group cursor-default">
                    <div className="absolute top-0 right-0 w-20 h-20 bg-gradient-to-bl from-accent-blue/10 to-transparent rounded-bl-full transition-all group-hover:scale-110"></div>
                    <div className="w-14 h-14 rounded-2xl bg-blue-50 text-accent-blue flex items-center justify-center text-3xl group-hover:scale-105 transition-transform duration-300">
                        👩‍⚕️
                    </div>
                    <div>
                        <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider font-sans">
                            พยาบาลวิชาชีพ
                        </h3>
                        <p className="text-3xl font-black text-gray-800 mt-1 font-sans">
                            {stats.registeredNurses} <span className="text-xs font-bold text-gray-400">คน</span>
                        </p>
                    </div>
                </div>

                {/* Nurse Assistant Card */}
                <div className="bg-white rounded-3xl p-6.5 shadow-xs border border-gray-100 hover:-translate-y-1 hover:shadow-md hover:border-status-orange/30 transition-all duration-300 relative overflow-hidden flex items-center gap-5 group cursor-default">
                    <div className="absolute top-0 right-0 w-20 h-20 bg-gradient-to-bl from-status-orange/10 to-transparent rounded-bl-full transition-all group-hover:scale-110"></div>
                    <div className="w-14 h-14 rounded-2xl bg-orange-50 text-status-orange flex items-center justify-center text-3xl group-hover:scale-105 transition-transform duration-300">
                        👩‍🔬
                    </div>
                    <div>
                        <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider font-sans">
                            ผู้ช่วยพยาบาล (PN/NA)
                        </h3>
                        <p className="text-3xl font-black text-gray-800 mt-1 font-sans">
                            {stats.nurseAssistants} <span className="text-xs font-bold text-gray-400">คน</span>
                        </p>
                    </div>
                </div>

                {/* Others Card */}
                <div className="bg-white rounded-3xl p-6.5 shadow-xs border border-gray-100 hover:-translate-y-1 hover:shadow-md hover:border-status-amber/35 transition-all duration-300 relative overflow-hidden flex items-center gap-5 group cursor-default">
                    <div className="absolute top-0 right-0 w-20 h-20 bg-gradient-to-bl from-status-amber/10 to-transparent rounded-bl-full transition-all group-hover:scale-110"></div>
                    <div className="w-14 h-14 rounded-2xl bg-amber-50 text-status-warning flex items-center justify-center text-3xl group-hover:scale-105 transition-transform duration-300">
                        📂
                    </div>
                    <div>
                        <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider font-sans">
                            บุคลากรอื่นๆ
                        </h3>
                        <p className="text-3xl font-black text-gray-850 mt-1 font-sans">
                            {stats.others} <span className="text-xs font-bold text-gray-400">คน</span>
                        </p>
                    </div>
                </div>

            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Generation Chart Card */}
                <div className="bg-white rounded-3xl p-6 shadow-xs border border-gray-100 hover:shadow-md transition-all duration-300">
                    <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-4">
                        <h3 className="text-lg font-bold text-gray-800 font-sans flex items-center gap-2">
                            📊 สัดส่วนประชากรตาม Generation
                        </h3>
                        <span className="text-[10px] font-bold text-brand bg-teal-50 px-3 py-1 rounded-full font-sans border border-brand/20">
                            จำแนกกลุ่มอายุ
                        </span>
                    </div>

                    <div className="flex justify-center py-2">
                        <div className="relative">
                            <canvas ref={canvasRef} width="500" height="300" className="max-w-full"></canvas>
                        </div>
                    </div>
                </div>

                {/* Employment Status & Civil Servant breakdown */}
                <div className="bg-white rounded-3xl p-6 shadow-xs border border-gray-100 hover:shadow-md transition-all duration-300 flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-4">
                            <h3 className="text-lg font-bold text-gray-800 font-sans flex items-center gap-2">
                                🎖️ ลักษณะการจ้างงานอัตรากำลังคน
                            </h3>
                            <span className="text-[10px] font-bold text-accent-blue bg-blue-50 px-3 py-1 rounded-full font-sans border border-accent-blue/20">
                                อัตราจ้างพยาบาล
                            </span>
                        </div>

                        <div className="space-y-4 my-4 max-h-[220px] overflow-y-auto pr-1">
                            {Object.entries(stats.employmentTypeCounts).length === 0 ? (
                                <div className="text-center text-gray-400 py-10 font-sans text-sm">
                                    ไม่มีข้อมูลสถานะการจ้างงาน
                                </div>
                            ) : (
                                Object.entries(stats.employmentTypeCounts)
                                    .sort((a, b) => b[1] - a[1])
                                    .map(([type, count], index) => {
                                        const pct = stats.totalPersonnel > 0 ? Math.round((count / stats.totalPersonnel) * 100) : 0;

                                        // Premium matching color schemes
                                        const progressColors = [
                                            'bg-gradient-to-r from-brand to-brand-light', // Teal
                                            'bg-gradient-to-r from-accent-blue to-accent-blue-light', // Blue
                                            'bg-gradient-to-r from-status-orange to-status-orange-light', // Coral
                                            'bg-gradient-to-r from-accent-violet to-accent-violet-light', // Purple
                                            'bg-gradient-to-r from-accent-indigo to-accent-indigo-light'  // Indigo
                                        ];
                                        const fillClass = progressColors[index % progressColors.length];

                                        return (
                                            <div key={type} className="group">
                                                <div className="flex justify-between text-xs font-bold text-gray-700 mb-1.5 font-sans">
                                                    <span className="flex items-center gap-1">📌 {type}</span>
                                                    <span className="text-gray-500">{count} คน ({pct}%)</span>
                                                </div>
                                                <div className="w-full bg-slate-50 h-3 rounded-full overflow-hidden border border-slate-100">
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
        </div>
    );
}
