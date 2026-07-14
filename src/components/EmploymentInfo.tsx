import React, { useEffect, useState } from 'react';
import { dbClient } from '@/lib/db-client';
import SearchableStaffSelect from './SearchableStaffSelect';

/**
 * EmploymentInfoProps
 * Interface config properties passed to the EmploymentInfo component.
 */
interface EmploymentInfoProps {
    /** Session storage parameters of current logged-in user / สิทธิ์ผู้ใช้งานที่ทำการเข้าระบบปัจจุบัน */
    currentUser: any;
    /** Profile info metadata linking user to physical nurse / รายละเอียดสารสนเทศบุคลากรผู้ใช้งาน */
    currentPersonnel: any;
}

/**
 * EmploymentInfo
 * View layout component hosting job detail profiles, start dates, tenure calculations
 * and ward placements. Integrates the automated SearchableStaffSelect dropdown list.
 * 
 * ส่วนวิเคราะห์ข้อมูลและแสดงแฟ้มตรวจสอบประวัติการจ้างงาน ตำแหน่ง และสังกัดตึกของบุคลากรกลุ่มการพยาบาล
 */
export default function EmploymentInfo({ currentUser, currentPersonnel }: EmploymentInfoProps) {
    // Array storing list of visible nurses / รายการพยาบาลที่ผู้ใช้มีสิทธิ์สืบค้นและมองเห็น
    const [personnel, setPersonnel] = useState<any[]>([]);
    // Loading overlay status controller / แสดงการหมุนโหลดข้อมูลขณะเรียกคิวรี
    const [loading, setLoading] = useState(false);
    // Selected employee ID / คีย์ระบุตัวพนักงานที่เลือกดูประวัติอยู่
    const [selectedStaffId, setSelectedStaffId] = useState('');


    // Profile fields for viewing
    const [position, setPosition] = useState('');
    const [unit, setUnit] = useState('ICU');
    const [startDate, setStartDate] = useState('');
    const [isCivilServant, setIsCivilServant] = useState(false);
    const [employmentType, setEmploymentType] = useState('ไม่ระบุ');

    useEffect(() => {
        fetchPersonnel();
    }, [currentUser, currentPersonnel]);

    const fetchPersonnel = async () => {
        setLoading(true);
        try {
            const data = await dbClient.personnel.findMany();
            // Filter by ward if user is a Head of Ward
            let filtered = data;
            if (currentUser.role === 'head' && !currentUser.isDepHead && currentPersonnel) {
                filtered = data.filter((p: any) => p.employmentUnit === currentPersonnel.employmentUnit);
            }
            setPersonnel(filtered);

            if (filtered.length > 0) {
                // Check if a staff member was previously selected in this tab session
                const storedStaffId = sessionStorage.getItem('selectedStaffId');

                if (storedStaffId === 'none') {
                    // Explicitly cleared
                    setSelectedStaffId('');
                    setPosition('');
                    setUnit('');
                    setStartDate('');
                    setIsCivilServant(false);
                    setEmploymentType('');
                } else {
                    const storedStaff = storedStaffId ? filtered.find((p: any) => p.staffId === storedStaffId) : null;
                    if (storedStaff) {
                        loadStaffProfile(storedStaff);
                    } else {
                        // Prefill with first staff member
                        loadStaffProfile(filtered[0]);
                    }
                }
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const loadStaffProfile = (staff: any) => {
        setSelectedStaffId(staff.staffId);
        setPosition(staff.employmentPosition || '');
        setUnit(staff.employmentUnit || 'ICU');
        setStartDate(staff.employmentStart || '');
        setIsCivilServant(staff.isCivilServant || false);
        setEmploymentType(staff.employmentType || 'ไม่ระบุ');
    };

    const handleSelectStaff = (staff: any) => {
        loadStaffProfile(staff);
        sessionStorage.setItem('selectedStaffId', staff.staffId);
    };

    const calculateTenure = (dateStr: string) => {
        if (!dateStr) return { totalMonths: 0, text: 'ยังไม่เริ่มงาน' };
        const start = new Date(dateStr);
        const today = new Date();

        let years = today.getFullYear() - start.getFullYear();
        let months = today.getMonth() - start.getMonth();
        let days = today.getDate() - start.getDate();

        if (days < 0) {
            months--;
        }
        if (months < 0) {
            years--;
            months += 12;
        }

        const yearText = years > 0 ? `${years} ปี ` : '';
        const monthText = months > 0 ? `${months} เดือน` : '';

        return {
            totalMonths: years * 12 + months,
            text: (yearText + monthText).trim() || 'ไม่ถึง 1 เดือน'
        };
    };

    const currentStaff = personnel.find(p => p.staffId === selectedStaffId);
    const tenure = currentStaff ? calculateTenure(startDate) : null;

    return (
        <div className="bg-white rounded-3xl p-6 shadow-xs border border-gray-100 relative">
            {loading && (
                <div className="absolute inset-0 bg-white/60 backdrop-blur-xs rounded-3xl z-40 flex items-center justify-center">
                    <div className="w-12 h-12 border-4 border-brand border-t-transparent rounded-full animate-spin"></div>
                </div>
            )}

            {/* Header */}
            <div className="border-b border-gray-100 pb-4 mb-6">
                <h2 className="text-xl font-bold font-sans text-gray-800 flex items-center gap-2">
                    💼 ข้อมูลการจ้างงาน (Employment Information)
                </h2>
                <p className="text-xs text-gray-400 font-sans mt-0.5">
                    ตรวจสอบอายุงาน ตำแหน่ง สังกัดของบุคลากรรายบุคคล
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                {/* Left Side: Select Nurse */}
                <div className="bg-gray-50/50 p-5 rounded-2xl border border-gray-100 flex flex-col gap-4">
                    <h3 className="text-sm font-bold text-gray-700 font-sans">🔎 เลือกบุคลากรพยาบาล</h3>

                    <SearchableStaffSelect
                        personnel={personnel}
                        selectedStaffId={selectedStaffId}
                        onSelectStaff={handleSelectStaff}
                        onClearSelection={() => {
                            setSelectedStaffId('');
                            setPosition('');
                            setUnit('');
                            setStartDate('');
                            setIsCivilServant(false);
                            setEmploymentType('');
                            sessionStorage.setItem('selectedStaffId', 'none');
                        }}
                        placeholder="พิมพ์เพื่อค้นหาชื่อพยาบาล..."
                        inputClassName="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-sans bg-white focus:border-brand focus:outline-none transition-all pr-12"
                        dropdownClassName="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg z-50 py-1 font-sans"
                    />


                    {currentStaff && (
                        <div className="mt-4 border-t border-gray-200 pt-4 flex flex-col items-center text-center">
                            {currentStaff.photo ? (
                                <img src={currentStaff.photo} alt={currentStaff.fullname} className="w-20 h-20 rounded-full object-cover border-2 border-teal-100 shadow-sm" />
                            ) : (
                                <div className="w-20 h-20 rounded-full bg-teal-50 border border-teal-100 flex items-center justify-center text-xl font-extrabold text-brand font-sans select-none">
                                    {(() => {
                                        const parts = (currentStaff.fullname || '').trim().split(/\s+/);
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
                            <h4 className="text-md font-bold text-gray-800 font-sans mt-3">{currentStaff.fullname}</h4>

                            <div className="w-full text-xs font-sans mt-6 text-left">
                                <div className="p-3.5 bg-teal-50/40 rounded-2xl border border-teal-100/50 shadow-xs flex justify-between items-center px-4 py-3">
                                    <span className="text-gray-500 font-semibold font-sans">อายุงานรวมในระบบ</span>
                                    <span className="font-extrabold text-brand text-xs truncate font-sans">{tenure?.text}</span>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Right Side: Read-only Form */}
                <div className="lg:col-span-2">
                    {!currentStaff ? (
                        <div className="text-center text-gray-400 py-16 font-sans">
                            ไม่มีรายชื่อบุคลากรเพื่อแสดงข้อมูลการจ้างงาน
                        </div>
                    ) : (
                        <div className="space-y-5">
                            <h3 className="text-sm font-bold text-gray-700 font-sans flex items-center gap-1.5 border-b border-gray-50 pb-2">
                                📝 รายละเอียดการจ้างงาน: <span className="text-brand">{currentStaff.fullname}</span>
                            </h3>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                {/* Position */}
                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-650 font-sans">
                                        💼 ตำแหน่งงานปัจจุบัน - 🔒 ล็อก
                                    </label>
                                    <input
                                        type="text"
                                        disabled
                                        value={position}
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-150 bg-gray-50 text-gray-400 text-sm cursor-not-allowed"
                                    />
                                </div>

                                {/* Unit */}
                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-655 font-sans">
                                        🏥 หน่วยงาน / ตึก - 🔒 ล็อก
                                    </label>
                                    <input
                                        type="text"
                                        disabled
                                        value={unit}
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-150 bg-gray-50 text-gray-400 text-sm cursor-not-allowed"
                                    />
                                </div>

                                {/* Employment Type */}
                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-655 font-sans">
                                        🎖️ ประเภทการจ้าง - 🔒 ล็อก
                                    </label>
                                    <input
                                        type="text"
                                        disabled
                                        value={employmentType}
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-150 bg-gray-50 text-gray-400 text-sm cursor-not-allowed"
                                    />
                                </div>

                                {/* Start Date */}
                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-655 font-sans">
                                        📅 วันที่เริ่มเข้าทำงานแรกเข้า - 🔒 ล็อก
                                    </label>
                                    <input
                                        type="date"
                                        disabled
                                        value={startDate}
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-150 bg-gray-50 text-gray-400 text-sm cursor-not-allowed"
                                    />
                                </div>

                                {/* Civil Status */}
                                <div className="flex items-end pb-3 select-none">
                                    <label className="flex items-center gap-2 text-sm font-semibold text-gray-400 font-sans cursor-not-allowed">
                                        <input
                                            type="checkbox"
                                            disabled
                                            checked={isCivilServant}
                                            className="w-5 h-5 rounded-md border-gray-300 text-brand cursor-not-allowed opacity-50"
                                        />
                                        ข้าราชการพลเรือน - 🔒 ล็อก
                                    </label>
                                </div>
                            </div>

                            <div className="bg-brand/5 border border-brand/15 rounded-2xl p-4 text-xs text-gray-655 font-sans leading-relaxed">
                                ℹ️ **สูตรคำนวณอายุงาน**: ระบบทำการคำนวณ **อายุงานรวม** ให้โดยอัตโนมัติเป็น (ปี / เดือน) สัมพัทธ์กับวันที่เข้าทำงาน
                            </div>

                            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-800 font-sans flex items-center gap-2.5">
                                🔒 ข้อมูลการจ้างงานทั้งหมดเป็นข้อมูลหลักที่ดึงมาจากระบบ HosOffice บุคลากรหรือหัวหน้าตึกไม่สามารถแก้ไขได้
                            </div>
                        </div>
                    )}
                </div>

            </div>
        </div>
    );
}
