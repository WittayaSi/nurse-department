import React, { useState, useRef, useEffect } from 'react';

/**
 * SearchableStaffSelectProps
 * Interface defining properties passed to the SearchableStaffSelect component.
 */
interface SearchableStaffSelectProps {
    /** List of all personnel records pulled from database / รายการบุคลากรทั้งหมด */
    personnel: any[];
    /** The staff ID of the currently selected individual / ID พนักงานที่เลือกอยู่ */
    selectedStaffId: string;
    /** Callback triggered when a staff member is selected / ฟังก์ชันทำงานเมื่อกดเลือกพนักงาน */
    onSelectStaff: (staff: any) => void;
    /** Optional callback when the selection is cleared / ฟังก์ชันเมื่อกดล้างการเลือก */
    onClearSelection?: () => void;
    /** Input placeholder text / ข้อความแสดงในช่อง Input */
    placeholder?: string;
    /** Tailwind CSS customization class for input field / คลาส CSS ปรับแต่งช่องกรอกข้อมูล */
    inputClassName?: string;
    /** Tailwind CSS custom class for the dropdown container / คลาส CSS ปรับแต่งกล่องรายการเลือก */
    dropdownClassName?: string;
}

/**
 * SearchableStaffSelect
 * A reusable dropdown input select component with fuzzy search filtering (by fullname, nickname, ID),
 * alongside accessibility controls (keyboard navigation via ArrowUp, ArrowDown, Enter, Escape).
 * 
 * ส่วนประกอบของอินพุตตัวกรองพนักงานที่พิมพ์ค้นล่วงหน้าได้ (ค้นจากชื่อเล่น ชื่อจริง หรือ รหัสพนักงาน) 
 * พร้อมกับการรองรับการใช้งานผ่านคีย์บอร์ด
 */
export default function SearchableStaffSelect({
    personnel,
    selectedStaffId,
    onSelectStaff,
    onClearSelection,
    placeholder = 'พิมพ์ชื่อเพื่อค้นพยาบาล...',
    inputClassName = "px-3 py-2 pr-8 rounded-xl border border-gray-200 text-xs font-semibold font-sans bg-white focus:border-brand focus:outline-none w-full",
    dropdownClassName = "absolute right-0 mt-1 max-h-60 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg z-50 py-1 font-sans w-56"
}: SearchableStaffSelectProps) {
    // Dropdown visibility state / สถานะเปิด/ปิดกล่องตัวเลือก
    const [isOpen, setIsOpen] = useState(false);
    // User filter search input value / คำค้นหาที่ผู้ใช้กำลังพิมพ์
    const [searchTerm, setSearchTerm] = useState('');
    // The currently active item index during keyboard navigation / ดัชนีตัวเลือกที่ไฮไลต์อยู่ขณะนำทางด้วยคีย์บอร์ด
    const [focusedIndex, setFocusedIndex] = useState(0);
    // Ref points to container to handle click outside/ Ref สำหรับตรวจจับการคลิกนอกกรอบเพื่อปิดกล่อง
    const dropdownRef = useRef<HTMLDivElement>(null);
    // Ref points to the text input itself/ Ref ชี้ไปยังช่องอินพุตพิมพ์
    const inputRef = useRef<HTMLInputElement>(null);


    const selectedStaff = personnel.find(p => p.staffId === selectedStaffId);

    // Sync input field value when dropdown is closed or selection changes
    useEffect(() => {
        if (!isOpen) {
            setSearchTerm(selectedStaff ? selectedStaff.fullname : '');
        }
    }, [selectedStaffId, isOpen, selectedStaff]);

    // Handle click outside to close dropdown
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

    const getFilteredPersonnel = () => {
        const term = searchTerm.toLowerCase();
        return personnel.filter(p =>
            (p.fullname || '').toLowerCase().includes(term) ||
            (p.nickname || '').toLowerCase().includes(term) ||
            (p.staffId || '').toLowerCase().includes(term)
        );
    };

    const handleSelect = (staff: any) => {
        onSelectStaff(staff);
        setIsOpen(false);
    };

    const handleClear = (e: React.MouseEvent) => {
        e.stopPropagation();
        setSearchTerm('');
        if (onClearSelection) {
            onClearSelection();
        }
        setFocusedIndex(0);
        setIsOpen(false);
    };

    const filtered = getFilteredPersonnel();

    return (
        <div className="relative font-sans text-left w-full" ref={dropdownRef}>
            <div className="relative">
                <input
                    ref={inputRef}
                    type="text"
                    value={isOpen ? searchTerm : (selectedStaff?.fullname || '')}
                    onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setFocusedIndex(0);
                    }}
                    onFocus={(e) => {
                        setSearchTerm(selectedStaff?.fullname || '');
                        setIsOpen(true);
                        setFocusedIndex(0);
                        setTimeout(() => {
                            e.target.select();
                        }, 50);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            setFocusedIndex(prev => Math.min(prev + 1, filtered.length - 1));
                        } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            setFocusedIndex(prev => Math.max(prev - 1, 0));
                        } else if (e.key === 'Enter') {
                            e.preventDefault();
                            if (filtered[focusedIndex]) {
                                handleSelect(filtered[focusedIndex]);
                            }
                        } else if (e.key === 'Escape') {
                            setIsOpen(false);
                        }
                    }}
                    placeholder={placeholder}
                    className={inputClassName}
                />
                {Boolean(isOpen ? searchTerm : selectedStaffId) && (
                    <button
                        type="button"
                        onClick={handleClear}
                        className="absolute right-7 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-650 text-xs px-1 cursor-pointer font-bold animate-fadeIn"
                    >
                        ✕
                    </button>
                )}
                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400 text-xs">
                    🔍
                </div>
            </div>

            {isOpen && (
                <div className={dropdownClassName}>
                    {filtered.length === 0 ? (
                        <div className="px-4 py-2.5 text-xs text-gray-400">ไม่พบรายชื่อบุคลากร</div>
                    ) : (
                        filtered.map((p, idx) => (
                            <button
                                key={p.id}
                                type="button"
                                onClick={() => handleSelect(p)}
                                onMouseEnter={() => setFocusedIndex(idx)}
                                className={`w-full text-left px-4 py-2 text-xs hover:bg-brand/5 hover:text-brand font-semibold transition-colors flex items-center justify-between border-l-2 ${idx === focusedIndex ? 'bg-teal-50/50 border-brand text-brand' : 'border-transparent text-gray-700'}`}
                            >
                                <span>
                                    {p.fullname}
                                    {p.nickname ? <span className="text-gray-400 font-medium ml-1.5">({p.nickname})</span> : ''}
                                </span>
                                {/* <span className="text-[10px] text-gray-400 font-mono font-normal">ID: {p.staffId}</span> */}
                            </button>
                        ))
                    )}
                </div>
            )}
        </div>
    );
}
