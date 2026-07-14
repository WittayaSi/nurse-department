import React, { useEffect, useState } from 'react';
import { dbClient } from '@/lib/db-client';
import { showToast } from './Toast';
import Pagination from './Pagination';
import { usePagination } from '@/hooks/usePagination';

interface AlertsViewProps {
    currentUser: any;
    currentPersonnel: any;
}

export default function AlertsView({ currentUser, currentPersonnel }: AlertsViewProps) {
    const [alerts, setAlerts] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedWard, setSelectedWard] = useState('all');
    const [wards, setWards] = useState<string[]>([]);
    const [sendingLine, setSendingLine] = useState(false);

    const { currentPage, itemsPerPage, setCurrentPage, setItemsPerPage, resetPage } = usePagination(10);

    const isAdmin = currentUser.role === 'admin';
    const isHead = currentUser.role === 'head';

    useEffect(() => {
        fetchAlerts();
    }, [currentUser, currentPersonnel]);

    const fetchAlerts = async () => {
        setLoading(true);
        try {
            const data = await dbClient.licenses.findAlerts();

            // Calculate remaining days
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const processed = data.map((item: any) => {
                let remainingDays = 0;
                if (item.expiryDate) {
                    const exp = new Date(item.expiryDate);
                    exp.setHours(0, 0, 0, 0);
                    const diffTime = exp.getTime() - today.getTime();
                    remainingDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                }
                return {
                    ...item,
                    remainingDays,
                };
            });

            // Filter only expiring within 90 days or already expired
            const filteredAlerts = processed.filter((item: any) => item.remainingDays <= 90);

            // Sort: Expired or soonest expiring first
            filteredAlerts.sort((a: any, b: any) => a.remainingDays - b.remainingDays);

            setAlerts(filteredAlerts);

            // Extract unique wards for filter
            const uniqueWards: string[] = Array.from(
                new Set(processed.map((item: any) => item.employmentUnit).filter(Boolean))
            );
            setWards(uniqueWards);

            // Pre-set selected ward for Head of Ward (and not the division head)
            if (isHead && !currentUser?.isDepHead && currentPersonnel?.employmentUnit) {
                setSelectedWard(currentPersonnel.employmentUnit);
            }
        } catch (err) {
            console.error('Error fetching alerts:', err);
            showToast('เกิดข้อผิดพลาดในการโหลดข้อมูลแจ้งเตือน', 'error');
        } finally {
            setLoading(false);
        }
    };

    // Filter alerts based on search and selected ward
    const displayedAlerts = alerts.filter((item: any) => {
        const matchesSearch =
            item.fullname?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            item.licenseNo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            item.licenseTypeName?.toLowerCase().includes(searchTerm.toLowerCase());

        const matchesWard = selectedWard === 'all' || item.employmentUnit === selectedWard;

        return matchesSearch && matchesWard;
    });

    // Pagination
    const totalItems = displayedAlerts.length;
    const startIndex = (currentPage - 1) * itemsPerPage;
    const paginatedAlerts = displayedAlerts.slice(startIndex, startIndex + itemsPerPage);

    // Stats calculations
    const expiredCount = alerts.filter(item => item.remainingDays < 0).length;
    const criticalCount = alerts.filter(item => item.remainingDays >= 0 && item.remainingDays <= 30).length;
    const warningCount = alerts.filter(item => item.remainingDays > 30 && item.remainingDays <= 90).length;
    const totalAlertsCount = alerts.length;

    // Ward filtered stats (for current sub-display)
    const wardFilteredAlerts = alerts.filter(item => selectedWard === 'all' || item.employmentUnit === selectedWard);
    const wardExpired = wardFilteredAlerts.filter(item => item.remainingDays < 0).length;
    const wardCritical = wardFilteredAlerts.filter(item => item.remainingDays >= 0 && item.remainingDays <= 30).length;
    const wardWarning = wardFilteredAlerts.filter(item => item.remainingDays > 30 && item.remainingDays <= 90).length;

    const handleSendLineAlert = () => {
        setSendingLine(true);
        setTimeout(() => {
            setSendingLine(false);
            const targetScope = selectedWard === 'all' ? 'กลุ่มการพยาบาลส่วนกลาง' : `กลุ่มหอผู้ป่วย ${selectedWard}`;
            showToast(`จำลองการส่งรายงานการแจ้งเตือนไปยัง ${targetScope} ทาง LINE Notify สำเร็จแล้ว!`, 'success');
        }, 1200);
    };

    const handleExcelExport = () => {
        // Mock exporting data
        showToast('กำลังเตรียมไฟล์ข้อมูล... ดาวน์โหลดรายงานสำเร็จ', 'success');
    };

    // Helper for rendering initial text fallback
    const getInitials = (fullname: string) => {
        if (!fullname) return 'N';
        const rawParts = fullname.split(/\s+/).filter(Boolean);
        const stripVowels = (str: string) => {
            return str.replace(/^[เแโใไ]+/g, '');
        };
        const first = rawParts[0] ? stripVowels(rawParts[0])[0] : '';
        const last = rawParts[1] ? stripVowels(rawParts[1])[0] : '';
        return `${first || ''}${last || ''}`.toUpperCase() || 'N';
    };

    return (
        <div className="flex-1 flex flex-col overflow-hidden">
            {/* Header & Main Actions */}
            <div className="bg-white border-b border-gray-200/80 px-6 py-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 shrink-0 shadow-sm relative z-10">
                <div>
                    <h2 className="text-xl font-bold bg-gradient-to-r from-slate-900 to-slate-700 bg-clip-text text-transparent font-sans">
                        🚨 บอร์ดแจ้งเตือนใบอนุญาตใกล้หมดอายุส่วนกลาง
                    </h2>
                    <p className="text-xs text-gray-500 font-medium mt-1 font-sans">
                        ระบบแสดงภาพรวมใบประกอบวิชาชีพพยาบาลที่กำลังจะหมดอายุภายใน 90 วัน เพื่อความครอบคลุมในการวางแผนบุคลากร
                    </p>
                </div>
                {/* <div className="flex items-center gap-3 shrink-0">
                    <button
                        onClick={handleSendLineAlert}
                        disabled={sendingLine || displayedAlerts.length === 0}
                        className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 font-sans transition-all text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-emerald-500/10 cursor-pointer flex items-center gap-2"
                    >
                        {sendingLine ? (
                            <>
                                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                กำลังส่งการแจ้งเตือน...
                            </>
                        ) : (
                            <>💬 แจ้งเตือนผ่าน LINE Group</>
                        )}
                    </button>
                    <button
                        onClick={handleExcelExport}
                        disabled={displayedAlerts.length === 0}
                        className="bg-slate-800 hover:bg-slate-700 disabled:bg-slate-350 text-white font-sans transition-all px-4 py-2.5 rounded-xl text-xs font-bold shadow-md cursor-pointer flex items-center gap-2"
                    >
                        📥 ส่งออกข้อมูล (.CSV)
                    </button>
                </div> */}
            </div>

            {/* Dashboard Content Grid */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">

                {/* Stats Widget Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4 relative overflow-hidden group">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-slate-50 rounded-full translate-x-8 -translate-y-8 transition-transform group-hover:scale-110"></div>
                        <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-xl shadow-inner relative z-10">📋</div>
                        <div className="relative z-10">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">แจ้งเตือนทั้งหมด</span>
                            <span className="text-2xl font-black text-slate-800 mt-0.5 block">{totalAlertsCount} รายการ</span>
                        </div>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-red-100 shadow-sm flex items-center gap-4 relative overflow-hidden group">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-red-50/50 rounded-full translate-x-8 -translate-y-8 transition-transform group-hover:scale-110"></div>
                        <div className="w-12 h-12 rounded-xl bg-red-50 flex items-center justify-center text-xl shadow-inner relative z-10">❌</div>
                        <div className="relative z-10">
                            <span className="text-[10px] text-red-500 font-bold uppercase tracking-wider block">หมดอายุแล้ว ({selectedWard === 'all' ? 'ระบบหลัก' : selectedWard})</span>
                            <span className={`text-2xl font-black mt-0.5 block ${wardExpired > 0 ? 'text-red-600 animate-pulse' : 'text-slate-850'}`}>
                                {wardExpired} รายการ
                            </span>
                        </div>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-amber-100 shadow-sm flex items-center gap-4 relative overflow-hidden group">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-amber-50/50 rounded-full translate-x-8 -translate-y-8 transition-transform group-hover:scale-110"></div>
                        <div className="w-12 h-12 rounded-xl bg-amber-50 flex items-center justify-center text-xl shadow-inner relative z-10">⚠️</div>
                        <div className="relative z-10">
                            <span className="text-[10px] text-amber-600 font-bold uppercase tracking-wider block">วิกฤต (&lt; 30 วัน)</span>
                            <span className="text-2xl font-black text-amber-600 mt-0.5 block">{wardCritical} รายการ</span>
                        </div>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-yellow-100 shadow-sm flex items-center gap-4 relative overflow-hidden group">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-yellow-50/40 rounded-full translate-x-8 -translate-y-8 transition-transform group-hover:scale-110"></div>
                        <div className="w-12 h-12 rounded-xl bg-yellow-50 flex items-center justify-center text-xl shadow-inner relative z-10">🔔</div>
                        <div className="relative z-10">
                            <span className="text-[10px] text-yellow-600 font-bold uppercase tracking-wider block">ตักเตือน (30-90 วัน)</span>
                            <span className="text-2xl font-black text-amber-500 mt-0.5 block">{wardWarning} รายการ</span>
                        </div>
                    </div>
                </div>

                {/* Filter and Table Panel Card */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden flex flex-col">
                    {/* Controls Bar */}
                    <div className="p-5 border-b border-gray-100 flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-slate-50/30">
                        {/* Wards Filtering */}
                        <div className="flex items-center gap-3 w-full md:w-auto">
                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider font-sans whitespace-nowrap">
                                หอผู้ป่วย (Ward):
                            </label>
                            {isHead && !currentUser?.isDepHead ? (
                                <span className="bg-brand-surface text-brand px-3 py-1.5 rounded-lg text-xs font-extrabold font-sans border border-brand-muted">
                                    {currentPersonnel?.employmentUnit || 'ไม่พบหอผู้ป่วย'}
                                </span>
                            ) : (
                                <select
                                    value={selectedWard}
                                    onChange={(e) => { setSelectedWard(e.target.value); resetPage(); }}
                                    className="bg-white border border-slate-200 text-slate-800 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-brand shadow-sm font-sans"
                                >
                                    <option value="all">ทั้งหมด ทุกหอผู้ป่วย</option>
                                    {wards.map((w, idx) => (
                                        <option key={idx} value={w}>{w}</option>
                                    ))}
                                </select>
                            )}
                        </div>

                        {/* Search Input bar */}
                        <div className="relative w-full md:w-80">
                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-xs">🔍</span>
                            <input
                                type="text"
                                placeholder="ค้นหาชื่อพยาบาล เลขที่ หรือใบอนุญาต..."
                                value={searchTerm}
                                onChange={(e) => { setSearchTerm(e.target.value); resetPage(); }}
                                className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-xs font-semibold focus:border-brand focus:ring-1 focus:ring-brand/30 outline-none transition-all shadow-sm font-sans placeholder-slate-400"
                            />
                        </div>
                    </div>

                    {/* Table View */}
                    <div className="overflow-x-auto relative min-h-[300px]">
                        {loading ? (
                            <div className="absolute inset-0 bg-white/70 flex flex-col items-center justify-center z-10 transition-all">
                                <div className="w-10 h-10 border-4 border-brand border-t-transparent rounded-full animate-spin"></div>
                                <span className="text-xs font-bold text-gray-500 font-sans mt-3">กำลังประมวลผลข้อมูล...</span>
                            </div>
                        ) : null}

                        {totalItems === 0 && !loading ? (
                            <div className="text-center py-16 px-4">
                                <div className="text-4xl mb-3">🎉</div>
                                <h3 className="text-sm font-bold text-slate-700 font-sans">ไม่มีการแจ้งเตือนสิทธิ์หมดอายุ</h3>
                                <p className="text-xs text-slate-400 font-medium font-sans mt-1">ใบประกอบวิชาชีพของบุคลากรทางการพยาบาลทุกคนมีความครอบคลุมมากกว่า 90 วัน</p>
                            </div>
                        ) : (
                            <table className="w-full border-collapse text-left text-xs font-sans">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold uppercase tracking-wider sticky top-0 z-10">
                                        <th className="px-5 py-4 whitespace-nowrap font-sans font-bold">บุคลากรทางการพยาบาล</th>
                                        <th className="px-5 py-4 whitespace-nowrap font-sans font-bold">กลุ่มงาน / หอผู้ป่วย</th>
                                        <th className="px-5 py-4 whitespace-nowrap font-sans font-bold">ประเภทสิทธิ์อนุญาต</th>
                                        <th className="px-5 py-4 whitespace-nowrap font-sans font-bold text-center">ใบอนุญาตเลขที่</th>
                                        <th className="px-5 py-4 whitespace-nowrap font-sans font-bold text-center">วันหมดสิทธิ์</th>
                                        <th className="px-5 py-4 whitespace-nowrap font-sans font-bold text-center">ระยะเวลาคงเหลือ</th>
                                        <th className="px-5 py-4 whitespace-nowrap font-sans font-bold text-center">สถานะการทำงาน</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-slate-700">
                                    {paginatedAlerts.map((item: any, idx: number) => {
                                        const isExpired = item.remainingDays < 0;
                                        const isCritical = item.remainingDays >= 0 && item.remainingDays <= 30;

                                        let badgeColor = "bg-yellow-50 text-amber-600 border border-yellow-250";
                                        let badgeText = `เหลือ ${item.remainingDays} วัน`;

                                        if (isExpired) {
                                            badgeColor = "bg-red-50 text-red-600 border border-red-200 animate-pulse";
                                            badgeText = `หมดอายุ ${Math.abs(item.remainingDays)} วัน`;
                                        } else if (isCritical) {
                                            badgeColor = "bg-amber-50 text-amber-700 border border-amber-250";
                                        }

                                        return (
                                            <tr key={item.id || idx} className="hover:bg-slate-50/50 transition-colors">
                                                <td className="px-5 py-4 whitespace-nowrap">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-8 h-8 rounded-lg bg-teal-50 text-brand border border-teal-150 flex items-center justify-center text-xs font-black shadow-sm font-sans shrink-0 uppercase">
                                                            {getInitials(item.fullname)}
                                                        </div>
                                                        <div>
                                                            <span className="font-bold text-slate-800 text-sm font-sans block">{item.fullname}</span>
                                                            <span className="text-[10px] text-gray-500 font-bold tracking-wider font-sans uppercase block mt-0.5">STAFF ID: {item.staffId}</span>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4 whitespace-nowrap font-semibold text-slate-500 font-sans">
                                                    🏢 {item.employmentUnit}
                                                </td>
                                                <td className="px-5 py-4 whitespace-nowrap font-semibold text-slate-700 font-sans">
                                                    {item.licenseTypeName || 'ไม่พบประเภทสิทธิ์'}
                                                </td>
                                                <td className="px-5 py-4 whitespace-nowrap text-center font-mono font-bold text-slate-650 text-xs tracking-wider">
                                                    {item.licenseNo || '-'}
                                                </td>
                                                <td className="px-5 py-4 whitespace-nowrap text-center font-bold text-slate-600">
                                                    {item.expiryDate ? new Date(item.expiryDate).toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric' }) : '-'}
                                                </td>
                                                <td className="px-5 py-4 whitespace-nowrap text-center">
                                                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase font-sans tracking-wide ${badgeColor}`}>
                                                        {badgeText}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-4 whitespace-nowrap text-center">
                                                    {isExpired ? (
                                                        <span className="bg-red-100 text-red-800 border border-red-200 px-2 py-0.5 rounded text-[9px] font-black uppercase font-sans">
                                                            ควรระงับปฏิบัติหน้าที่
                                                        </span>
                                                    ) : (
                                                        <span className="bg-green-50 text-emerald-700 border border-green-200 px-2 py-0.5 rounded text-[9px] font-black uppercase font-sans">
                                                            ปกติ
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* Pagination Bar */}
                    {totalItems > 0 ? (
                        <div className="p-5 border-t border-slate-100 flex items-center justify-between shrink-0 bg-slate-50/20">
                            <span className="text-slate-400 font-semibold text-[11px] font-sans">
                                แสดง {startIndex + 1} - {Math.min(startIndex + itemsPerPage, totalItems)} จากทั้งหมด {totalItems} รายการแจ้งเตือน
                            </span>
                            <Pagination
                                currentPage={currentPage}
                                totalItems={totalItems}
                                itemsPerPage={itemsPerPage}
                                onPageChange={setCurrentPage}
                            />
                        </div>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
