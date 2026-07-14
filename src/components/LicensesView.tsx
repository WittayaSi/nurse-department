import React, { useEffect, useState, useRef } from 'react';
import { dbClient } from '@/lib/db-client';
import SweetConfirm from './SweetAlert';
import Pagination from './Pagination';
import { usePagination } from '@/hooks/usePagination';
import { showToast } from './Toast';

interface LicensesViewProps {
    currentUser: any;
    currentPersonnel: any;
}

export default function LicensesView({ currentUser, currentPersonnel }: LicensesViewProps) {
    const [licenses, setLicenses] = useState<any[]>([]);
    const [personnel, setPersonnel] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [saveLoading, setSaveLoading] = useState(false);

    // If admin/head, they can select a staff member to display
    const [selectedStaffId, setSelectedStaffId] = useState('');

    // Searchable dropdown state
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [focusedIndex, setFocusedIndex] = useState(0);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    // URL Query Pagination Hook
    const { currentPage, itemsPerPage, setCurrentPage, setItemsPerPage, resetPage } = usePagination(5);

    // Add / Edit Modal States
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
    const [selectedLicense, setSelectedLicense] = useState<any | null>(null);

    // Form Fields
    const [licenseNo, setLicenseNo] = useState('');
    const [licenseTypeId, setLicenseTypeId] = useState<number | string>('');
    const [customLicenseType, setCustomLicenseType] = useState('');
    const [issueDate, setIssueDate] = useState('');
    const [expiryDate, setExpiryDate] = useState('');
    const [availableTypes, setAvailableTypes] = useState<any[]>([]);

    // Standalone delete confirm state
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [licenseToDelete, setLicenseToDelete] = useState<any | null>(null);

    const isAdminOrHead = currentUser.role === 'admin' || currentUser.role === 'head';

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
        fetchInitialData();
    }, [currentUser, currentPersonnel]);

    const fetchInitialData = async () => {
        setLoading(true);
        try {
            const allP = await dbClient.personnel.findMany();

            try {
                const types = await dbClient.licenseTypes.findMany();
                if (types && types.length > 0) {
                    setAvailableTypes(types);
                    setLicenseTypeId(types[0].id);
                }
            } catch (err) {
                console.error('Error fetching dynamic license types, using fallback', err);
            }

            // If head (and not division head), only show personnel from their own ward
            let filteredP = allP;
            if (currentUser.role === 'head' && !currentUser.isDepHead && currentPersonnel) {
                filteredP = allP.filter((p: any) => p.employmentUnit === currentPersonnel.employmentUnit);
            }
            setPersonnel(filteredP);

            if (!isAdminOrHead && currentPersonnel) {
                setSelectedStaffId(currentPersonnel.staffId);
                await fetchLicenses(currentPersonnel.staffId);
            } else if (filteredP.length > 0) {
                // Check if a staff member was previously selected in this tab session
                const storedStaffId = sessionStorage.getItem('selectedStaffId');

                if (storedStaffId === 'none') {
                    // Explicitly cleared by user previously: keep selection empty
                    setSelectedStaffId('');
                    setSearchTerm('');
                    setLicenses([]);
                } else {
                    const storedStaff = storedStaffId ? filteredP.find((p: any) => p.staffId === storedStaffId) : null;
                    if (storedStaff) {
                        setSelectedStaffId(storedStaff.staffId);
                        setSearchTerm(storedStaff.fullname);
                        await fetchLicenses(storedStaff.staffId);
                    } else {
                        // Default to first personnel for admin/head
                        setSelectedStaffId(filteredP[0].staffId);
                        setSearchTerm(filteredP[0].fullname);
                        await fetchLicenses(filteredP[0].staffId);
                    }
                }
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const fetchLicenses = async (staffId: string) => {
        if (!staffId) return;
        try {
            const data = await dbClient.licenses.findByStaffId(staffId);
            setLicenses(data);
        } catch (e) {
            console.error(e);
        }
    };

    const handleSelectStaff = async (staff: any) => {
        setSelectedStaffId(staff.staffId);
        setSearchTerm(staff.fullname);
        setIsOpen(false);
        setLoading(true);
        await fetchLicenses(staff.staffId);
        setLoading(false);
        sessionStorage.setItem('selectedStaffId', staff.staffId);
    };

    const getFilteredPersonnel = () => {
        return personnel.filter(p =>
            (p.fullname || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (p.nickname || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (p.staffId || '').toLowerCase().includes(searchTerm.toLowerCase())
        );
    };

    const handleStaffChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
        const sId = e.target.value;
        setSelectedStaffId(sId);
        setLoading(true);
        await fetchLicenses(sId);
        setLoading(false);
    };

    const handleOpenAdd = () => {
        setModalMode('add');
        setSelectedLicense(null);
        setLicenseNo('');
        setLicenseTypeId(availableTypes.length > 0 ? availableTypes[0].id : '');
        setCustomLicenseType('');
        setIssueDate('');
        setExpiryDate('');
        setIsModalOpen(true);
    };

    const handleOpenEdit = (lic: any) => {
        setModalMode('edit');
        setSelectedLicense(lic);
        setLicenseNo(lic.licenseNo);
        setLicenseTypeId(lic.licenseTypeId || '');
        setCustomLicenseType('');
        setIssueDate(lic.issueDate);
        setExpiryDate(lic.expiryDate);
        setIsModalOpen(true);
    };

    const handleSaveSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaveLoading(true);

        if (!selectedStaffId) {
            showToast('ไม่พบรหัสบุคลากรในการผูกข้อมูลใบอนุญาต', 'warning');
            setSaveLoading(false);
            return;
        }

        try {
            let finalLicenseTypeId = Number(licenseTypeId);
            const otherType = availableTypes.find(t => t.name === 'อื่นๆ');
            const isOtherSelected = otherType && Number(licenseTypeId) === otherType.id;

            if (isOtherSelected) {
                const cleanedCustomName = customLicenseType.trim();
                if (!cleanedCustomName) {
                    showToast('โปรดระบุประเภทใบอนุญาตอื่นๆ', 'warning');
                    setSaveLoading(false);
                    return;
                }

                // Check if this type name already exists in availableTypes (case-insensitive)
                const existingType = availableTypes.find(
                    t => t.name.toLowerCase() === cleanedCustomName.toLowerCase()
                );

                if (existingType) {
                    finalLicenseTypeId = existingType.id;
                } else {
                    const newTypeObj = await dbClient.licenseTypes.create({ name: cleanedCustomName });
                    if (newTypeObj && newTypeObj.id) {
                        finalLicenseTypeId = newTypeObj.id;
                        // Refresh availableTypes list dynamically
                        const updatedTypes = await dbClient.licenseTypes.findMany();
                        setAvailableTypes(updatedTypes);
                    } else {
                        throw new Error('Failed to create custom license type');
                    }
                }
            }

            const fields = {
                staffId: selectedStaffId,
                licenseNo: licenseNo.trim(),
                licenseTypeId: finalLicenseTypeId,
                issueDate: issueDate,
                expiryDate: expiryDate
            };

            if (modalMode === 'add') {
                await dbClient.licenses.create(fields);
            } else {
                await dbClient.licenses.update(selectedLicense.id, fields);
            }

            await fetchLicenses(selectedStaffId);
            showToast('บันทึกข้อมูลใบอนุญาตประกอบวิชาชีพเรียบร้อย', 'success');
            setTimeout(() => {
                setIsModalOpen(false);
                setSaveLoading(false);
            }, 1200);
        } catch (err) {
            showToast('เกิดข้อผิดพลาดในการบันทึกใบอนุญาตประกอบวิชาชีพ', 'error');
            setSaveLoading(false);
        }
    };

    const triggerDelete = (lic: any) => {
        setLicenseToDelete(lic);
        setConfirmOpen(true);
    };

    const confirmDelete = async () => {
        setConfirmOpen(false);
        setLoading(true);
        await new Promise((resolve) => setTimeout(resolve, 500));
        try {
            if (licenseToDelete) {
                await dbClient.licenses.delete(licenseToDelete.id);
            }
            await fetchLicenses(selectedStaffId);
            showToast('ลบข้อมูลใบอนุญาตประกอบวิชาชีพเรียบร้อย', 'success');
        } catch (e) {
            showToast('เกิดข้อผิดพลาดในการลบข้อมูล', 'error');
        } finally {
            setLoading(false);
            setLicenseToDelete(null);
        }
    };

    // Helper: Remaining Days and Badge Color
    const getExpiryStatus = (expiryDateStr: string) => {
        const today = new Date();
        const exp = new Date(expiryDateStr);
        const diff = exp.getTime() - today.getTime();
        const days = Math.ceil(diff / (1000 * 60 * 60 * 24));

        if (days <= 0) {
            return {
                text: `หมดอายุแล้ว (${Math.abs(days)} วัน)`,
                className: 'bg-status-red/15 text-status-error border-status-red/30',
                alert: true
            };
        } else if (days <= 90) {
            return {
                text: `หมดอายุใน ${days} วัน`,
                className: 'bg-status-orange/10 text-status-warning border-status-orange/20 animate-pulse',
                alert: true
            };
        } else if (days <= 365) {
            return {
                text: `คงเหลือ ${days} วัน`,
                className: 'bg-status-amber/10 text-status-warning border-status-amber/25',
                alert: false
            };
        } else {
            return {
                text: `คงเหลือ ${days} วัน`,
                className: 'bg-brand/10 text-brand border-brand/20',
                alert: false
            };
        }
    };

    // Reset pagination to page 1 on staff selection change
    const isFirstRender = useRef(true);
    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }
        resetPage();
    }, [selectedStaffId, resetPage]);

    const paginatedLicenses = licenses.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    );

    const selectedPersonnelDetails = personnel.find(p => p.staffId === selectedStaffId);

    return (
        <div className="bg-white rounded-3xl p-6 shadow-xs border border-gray-100 relative flex flex-col h-full overflow-hidden">
            {loading && (
                <div className="absolute inset-0 bg-white/60 backdrop-blur-xs rounded-3xl z-40 flex items-center justify-center">
                    <div className="w-12 h-12 border-4 border-brand border-t-transparent rounded-full animate-spin"></div>
                </div>
            )}

            {/* Header controls */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-gray-100">
                <div>
                    <h2 className="text-xl font-bold font-sans text-gray-800 flex items-center gap-2">
                        📜 ใบอนุญาตประกอบวิชาชีพพยาบาล
                    </h2>
                    <p className="text-xs text-gray-400 font-sans mt-0.5">
                        {isAdminOrHead
                            ? 'จัดการและตรวจสอบอายุใบอนุญาตประกอบวิชาชีพวิชาการพยาบาลของบุคลากรรายบุคคล'
                            : 'แก้ไขและเพิ่มข้อมูลใบอนุญาตประกอบวิชาชีพการพยาบาลของตัวท่านเอง'}
                    </p>
                </div>

                <div className="flex gap-3 w-full sm:w-auto justify-end">
                    {/* Header Switcher for Admin/Head */}
                    {isAdminOrHead && (
                        <div className="relative font-sans text-left min-w-[200px]" ref={dropdownRef}>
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
                                    placeholder="พิมพ์ชื่อเพื่อค้นพยาบาล..."
                                    className="px-3 py-2 pr-8 rounded-xl border border-gray-200 text-xs font-semibold font-sans bg-white focus:border-brand focus:outline-none w-full"
                                />
                                {Boolean(isOpen ? searchTerm : selectedStaffId) && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setSearchTerm('');
                                            setSelectedStaffId('');
                                            setLicenses([]);
                                            setFocusedIndex(0);
                                            setIsOpen(false);
                                            sessionStorage.setItem('selectedStaffId', 'none');
                                        }}
                                        className="absolute right-7 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-650 text-xs px-1 cursor-pointer font-bold animate-fadeIn"
                                    >
                                        ✕
                                    </button>
                                )}
                                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400 text-[10px]">
                                    🔍
                                </div>
                            </div>

                            {isOpen && (
                                <div className="absolute right-0 mt-1 max-h-60 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg z-50 py-1 font-sans w-56">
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
                    )}

                    <button
                        onClick={handleOpenAdd}
                        disabled={!selectedStaffId}
                        className="bg-brand hover:bg-brand-hover text-white py-2.5 px-4 rounded-xl text-xs font-semibold shadow-md hover:shadow-lg transition-all flex items-center gap-1 cursor-pointer font-sans disabled:opacity-50"
                    >
                        ➕ เพิ่มใบประกอบวิชาชีพ
                    </button>
                </div>
            </div>

            <h3 className="text-sm font-bold text-gray-800 font-sans mb-3 text-left">
                {isAdminOrHead ? (
                    <>
                        📋 ข้อมูลใบประกอบวิชาชีพของ: <span className="text-brand font-extrabold">{selectedStaffId ? (selectedPersonnelDetails?.fullname || '') : 'กรุณาเลือกบุคลากร'}</span>
                    </>
                ) : (
                    <>📋 ข้อมูลใบประกอบวิชาชีพของฉัน</>
                )}
            </h3>

            <div className="overflow-auto rounded-2xl border border-gray-100 flex-1 min-h-0">
                <table className="w-full border-collapse text-left text-sm font-sans min-w-[850px]">
                    <thead>
                        <tr className="border-b border-gray-100 text-gray-400 font-semibold bg-gray-50">
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">เลขที่ใบอนุญาต</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">ประเภทใบประกาศ</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">วันที่ออก</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">วันหมดอายุ</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">สถานะคงเหลือ</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4 text-center">การจัดการ</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                        {!selectedStaffId && isAdminOrHead ? (
                            <tr>
                                <td colSpan={6} className="py-10 text-center text-gray-400 font-semibold font-sans">
                                    🔍 กรุณาเลือกบุคลากรเพื่อแสดงข้อมูลใบประกอบวิชาชีพ
                                </td>
                            </tr>
                        ) : paginatedLicenses.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="py-10 text-center text-gray-400">
                                    ไม่พบข้อมูลใบประกอบวิชาชีพใดๆ
                                </td>
                            </tr>
                        ) : (
                            paginatedLicenses.map((lic) => {
                                const status = getExpiryStatus(lic.expiryDate);
                                return (
                                    <tr key={lic.id} className="hover:bg-gray-50/50 transition-colors">
                                        <td className="py-3 px-4 font-mono font-bold text-gray-700">{lic.licenseNo}</td>
                                        <td className="py-3 px-4 text-gray-600">{lic.licenseType}</td>
                                        <td className="py-3 px-4 text-gray-500">{lic.issueDate}</td>
                                        <td className="py-3 px-4 text-gray-500">{lic.expiryDate}</td>
                                        <td className="py-3 px-4">
                                            <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${status.className}`}>
                                                {status.alert ? '⚠️ ' : '✅ '} {status.text}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4 text-center">
                                            <div className="flex gap-1 justify-center">
                                                <button
                                                    onClick={() => handleOpenEdit(lic)}
                                                    className="p-1.5 border border-gray-200 hover:border-brand hover:text-brand rounded-lg text-gray-500 hover:bg-brand/5 transition-all text-xs"
                                                    title="แก้ไขใบประกอบ"
                                                >
                                                    ✏️
                                                </button>
                                                <button
                                                    onClick={() => triggerDelete(lic)}
                                                    className="p-1.5 border border-gray-200 hover:border-status-error hover:text-status-error rounded-lg text-gray-500 hover:bg-red-50/30 transition-all text-xs"
                                                    title="ลบใบประกอบ"
                                                >
                                                    🗑️
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {/* Pagination Controls */}
            <Pagination
                currentPage={currentPage}
                totalItems={licenses.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={setItemsPerPage}
            />

            {/* Edit / Add Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
                    <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-100 transform duration-300 animate-slide-up">
                        <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-5">
                            <h3 className="text-lg font-bold text-gray-800 font-sans">
                                {modalMode === 'add' ? '➕ เพิ่มใบประกอบวิชาชีพใหม่' : '✏️ แก้ไขใบประกอบวิชาชีพ'}
                            </h3>
                            <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-700 text-lg cursor-pointer">✕</button>
                        </div>

                        <form onSubmit={handleSaveSubmit} className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="block text-sm font-semibold text-gray-700 font-sans">
                                    เลขที่ใบอนุญาต (License No.) *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={licenseNo}
                                    onChange={(e) => setLicenseNo(e.target.value)}
                                    placeholder="เช่น 6721351104"
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-sm font-semibold text-gray-700 font-sans">
                                    ประเภทใบอนุญาต *
                                </label>
                                <select
                                    value={licenseTypeId}
                                    onChange={(e) => setLicenseTypeId(Number(e.target.value))}
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-white"
                                >
                                    {availableTypes.length > 0 ? (
                                        <>
                                            {availableTypes
                                                .filter((t) => t.name !== 'อื่นๆ')
                                                .map((t) => (
                                                    <option key={t.id} value={t.id}>{t.name}</option>
                                                ))
                                            }
                                            {availableTypes
                                                .filter((t) => t.name === 'อื่นๆ')
                                                .map((t) => (
                                                    <option key={t.id} value={t.id}>{t.name}</option>
                                                ))
                                            }
                                        </>
                                    ) : (
                                        <>
                                            <option value={1}>ใบอนุญาตพยาบาลและการผดุงครรภ์</option>
                                            <option value={2}>ใบอนุญาตผู้ช่วยพยาบาล (PN)</option>
                                            <option value={3}>ใบประกอบพยาบาลเฉพาะทาง</option>
                                            <option value={4}>อื่นๆ</option>
                                        </>
                                    )}
                                </select>
                            </div>

                            {(() => {
                                const otherType = availableTypes.find(t => t.name === 'อื่นๆ');
                                const isOtherSelected = otherType && Number(licenseTypeId) === otherType.id;
                                if (!isOtherSelected) return null;
                                return (
                                    <div className="space-y-1.5 animate-fadeIn">
                                        <label className="block text-sm font-semibold text-gray-700 font-sans">
                                            ระบุประเภทใบอนุญาตอื่นๆ *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={customLicenseType}
                                            onChange={(e) => setCustomLicenseType(e.target.value)}
                                            placeholder="โปรดระบุประเภทใบอนุญาต"
                                            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm"
                                        />
                                    </div>
                                );
                            })()}

                            <div className="space-y-1.5">
                                <label className="block text-sm font-semibold text-gray-700 font-sans">
                                    วันที่ออกใบอนุญาต *
                                </label>
                                <input
                                    type="date"
                                    required
                                    value={issueDate}
                                    onChange={(e) => setIssueDate(e.target.value)}
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-sm font-semibold text-gray-700 font-sans">
                                    วันที่ใบประกอบหมดอายุ *
                                </label>
                                <input
                                    type="date"
                                    required
                                    value={expiryDate}
                                    onChange={(e) => setExpiryDate(e.target.value)}
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm"
                                />
                            </div>

                            <div className="flex gap-3 pt-4 justify-end">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="px-4 py-2 text-sm border border-gray-200 text-gray-500 rounded-xl hover:bg-gray-50 cursor-pointer"
                                >
                                    ยกเลิก
                                </button>
                                <button
                                    type="submit"
                                    disabled={saveLoading}
                                    className="px-5 py-2.5 text-sm bg-brand hover:bg-brand-hover text-white font-bold rounded-xl shadow-md hover:shadow-lg transition-all cursor-pointer font-sans"
                                >
                                    {saveLoading ? 'กำลังบันทึก...' : 'บันทึก'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* SweetConfirm check deletes */}
            <SweetConfirm
                isOpen={confirmOpen}
                title="⚠️ ยืนยันการลบใบประกอบวิชาชีพ?"
                message={`ต้องการลบใบประกอบวิชาชีพพยาบาลเลขที่ ID '${licenseToDelete?.licenseNo}' หรือไม่? การกระทำนี้ไม่สามารถกู้กลับได้!`}
                confirmText="ยืนยันการลบ"
                cancelText="ยกเลิก"
                onConfirm={confirmDelete}
                onCancel={() => setConfirmOpen(false)}
            />
        </div>
    );
}
