import React, { useEffect, useState, useRef } from 'react';
import { dbClient } from '@/lib/db-client';

interface EmploymentInfoProps {
    currentUser: any;
    currentPersonnel: any;
}

export default function EmploymentInfo({ currentUser, currentPersonnel }: EmploymentInfoProps) {
    const [personnel, setPersonnel] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedStaffId, setSelectedStaffId] = useState('');

    // Searchable dropdown state
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [focusedIndex, setFocusedIndex] = useState(0);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    // Profile fields for viewing
    const [position, setPosition] = useState('');
    const [unit, setUnit] = useState('ICU');
    const [startDate, setStartDate] = useState('');
    const [isCivilServant, setIsCivilServant] = useState(false);
    const [employmentType, setEmploymentType] = useState('ไม่ระบุ');

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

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
                    setSearchTerm('');
                    setPosition('');
                    setUnit('');
                    setStartDate('');
                    setIsCivilServant(false);
                    setEmploymentType('');
                } else {
                    const storedStaff = storedStaffId ? filtered.find((p: any) => p.staffId === storedStaffId) : null;
                    if (storedStaff) {
                        loadStaffProfile(storedStaff);
                        setSearchTerm(storedStaff.fullname);
                    } else {
                        // Prefill with first staff member
                        loadStaffProfile(filtered[0]);
                        setSearchTerm(filtered[0].fullname);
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
        setSearchTerm(staff.fullname);
        setIsOpen(false);
        sessionStorage.setItem('selectedStaffId', staff.staffId);
    };

    const getFilteredPersonnel = () => {
        return personnel.filter(p =>
            (p.fullname || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (p.nickname || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (p.staffId || '').toLowerCase().includes(searchTerm.toLowerCase())
        );
    };

    const handleStaffChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const sId = e.target.value;
        const staff = personnel.find(p => p.staffId === sId);
        if (staff) {
            loadStaffProfile(staff);
        }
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
    const unitTenure = currentStaff && unit ? tenure : { text: 'ไม่ได้ระบุแผนก' };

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

                    <div className="relative font-sans" ref={dropdownRef}>
                        <div className="relative">
                            <input
                                ref={inputRef}
                                type="text"
                                value={isOpen ? searchTerm : (personnel.find(p => p.staffId === selectedStaffId)?.fullname || '')}
                                onChange={(e) => {
                                    setSearchTerm(e.target.value);
                                    setFocusedIndex(0);
                                }}
                                onFocus={(e) => {
                                    setSearchTerm(personnel.find(p => p.staffId === selectedStaffId)?.fullname || '');
                                    setIsOpen(true);
                                    setFocusedIndex(0);
                                    setTimeout(() => {
                                        e.target.select();
                                    }, 50);
                                }}
                                onKeyDown={(e) => {
                                    const filtered = getFilteredPersonnel();
                                    if (e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        setFocusedIndex(prev => Math.min(prev + 1, filtered.length - 1));
                                    } else if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        setFocusedIndex(prev => Math.max(prev - 1, 0));
                                    } else if (e.key === 'Enter') {
                                        e.preventDefault();
                                        if (filtered[focusedIndex]) {
                                            handleSelectStaff(filtered[focusedIndex]);
                                        }
                                    } else if (e.key === 'Escape') {
                                        setIsOpen(false);
                                    }
                                }}
                                placeholder="พิมพ์เพื่อค้นหาชื่อพยาบาล..."
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-sans bg-white focus:border-brand focus:outline-none transition-all pr-12"
                            />
                            {Boolean(isOpen ? searchTerm : selectedStaffId) && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setSearchTerm('');
                                        setSelectedStaffId('');
                                        setPosition('');
                                        setUnit('');
                                        setStartDate('');
                                        setIsCivilServant(false);
                                        setEmploymentType('');
                                        setFocusedIndex(0);
                                        setIsOpen(false);
                                        sessionStorage.setItem('selectedStaffId', 'none');
                                    }}
                                    className="absolute right-9 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-650 text-xs px-1 cursor-pointer font-bold animate-fadeIn"
                                >
                                    ✕
                                </button>
                            )}
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400 text-xs">
                                🔍
                            </div>
                        </div>

                        {isOpen && (
                            <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg z-50 py-1 font-sans">
                                {getFilteredPersonnel().length === 0 ? (
                                    <div className="px-4 py-2.5 text-xs text-gray-400">ไม่พบรายชื่อบุคลากร</div>
                                ) : (
                                    getFilteredPersonnel().map((p, idx) => (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => handleSelectStaff(p)}
                                            onMouseEnter={() => setFocusedIndex(idx)}
                                            className={`w-full text-left px-4 py-2 text-xs hover:bg-brand/5 hover:text-brand font-semibold transition-colors flex items-center justify-between border-l-2 ${idx === focusedIndex ? 'bg-teal-50/50 border-brand text-brand' : 'border-transparent text-gray-700'}`}
                                        >
                                            <span>
                                                {p.fullname}
                                                {p.nickname ? <span className="text-gray-400 font-medium ml-1.5">({p.nickname})</span> : ''}
                                            </span>
                                            <span className="text-[10px] text-gray-400 font-mono font-normal">ID: {p.staffId}</span>
                                        </button>
                                    ))
                                )}
                            </div>
                        )}
                    </div>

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
