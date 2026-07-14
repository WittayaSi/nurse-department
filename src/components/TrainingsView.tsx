import React, { useEffect, useState, useRef } from 'react';
import { dbClient } from '@/lib/db-client';
import SweetConfirm from './SweetAlert';
import * as XLSX from 'xlsx';
import Pagination from './Pagination';
import { showToast } from './Toast';
import { usePagination } from '@/hooks/usePagination';

interface TrainingsViewProps {
    currentUser: any;
    currentPersonnel: any;
}

export default function TrainingsView({ currentUser, currentPersonnel }: TrainingsViewProps) {
    const [trainings, setTrainings] = useState<any[]>([]);
    const [personnel, setPersonnel] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [saveLoading, setSaveLoading] = useState(false);

    // Selector for admin/head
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
    const [selectedTraining, setSelectedTraining] = useState<any | null>(null);

    // Form Fields
    const [courseName, setCourseName] = useState('');
    const [institute, setInstitute] = useState('');
    const [trainingDate, setTrainingDate] = useState('');
    const [expiryDate, setExpiryDate] = useState('');
    const [hours, setHours] = useState<number | string>('');
    const [cneu, setCneu] = useState<number | string>('');
    const [trainingType, setTrainingType] = useState('อบรมภายใน (In-house)');
    const [cost, setCost] = useState<number | string>('');
    const [certificateFile, setCertificateFile] = useState<string>(''); // Base64
    const [certificateName, setCertificateName] = useState<string>(''); // Filename
    const [customTrainingType, setCustomTrainingType] = useState('');
    const [dbTrainingTypes, setDbTrainingTypes] = useState<any[]>([]);

    // Standalone delete state
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [trainingToDelete, setTrainingToDelete] = useState<any | null>(null);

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
            const types = await dbClient.trainingTypes.findMany();
            setDbTrainingTypes(types);

            let filteredP = allP;
            if (currentUser.role === 'head' && !currentUser.isDepHead && currentPersonnel) {
                filteredP = allP.filter((p: any) => p.employmentUnit === currentPersonnel.employmentUnit);
            }
            setPersonnel(filteredP);

            if (!isAdminOrHead && currentPersonnel) {
                setSelectedStaffId(currentPersonnel.staffId);
                await fetchTrainings(currentPersonnel.staffId);
            } else if (filteredP.length > 0) {
                // Check if a staff member was previously selected in this tab session
                const storedStaffId = sessionStorage.getItem('selectedStaffId');

                if (storedStaffId === 'none') {
                    // Explicitly cleared by user previously: keep selection empty
                    setSelectedStaffId('');
                    setSearchTerm('');
                    setTrainings([]);
                } else {
                    const storedStaff = storedStaffId ? filteredP.find((p: any) => p.staffId === storedStaffId) : null;
                    if (storedStaff) {
                        setSelectedStaffId(storedStaff.staffId);
                        setSearchTerm(storedStaff.fullname);
                        await fetchTrainings(storedStaff.staffId);
                    } else {
                        // Default to first personnel for admin/head
                        setSelectedStaffId(filteredP[0].staffId);
                        setSearchTerm(filteredP[0].fullname);
                        await fetchTrainings(filteredP[0].staffId);
                    }
                }
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const fetchTrainings = async (staffId: string) => {
        if (!staffId) return;
        try {
            const data = await dbClient.trainings.findByStaffId(staffId);
            setTrainings(data);
        } catch (e) {
            console.error(e);
        }
    };

    const handleSelectStaff = async (staff: any) => {
        setSelectedStaffId(staff.staffId);
        setSearchTerm(staff.fullname);
        setIsOpen(false);
        setLoading(true);
        await fetchTrainings(staff.staffId);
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
        await fetchTrainings(sId);
        setLoading(false);
    };

    const handleOpenAdd = () => {
        setModalMode('add');
        setSelectedTraining(null);
        setCourseName('');
        setInstitute('');
        setTrainingDate('');
        setExpiryDate('');
        setHours('');
        setCneu('');
        setTrainingType('อบรมภายใน (In-house)');
        setCost('');
        setCertificateFile('');
        setCertificateName('');
        setCustomTrainingType('');
        setIsModalOpen(true);
    };

    const handleOpenEdit = (t: any) => {
        setModalMode('edit');
        setSelectedTraining(t);
        setCourseName(t.courseName);
        setInstitute(t.institute);
        setTrainingDate(t.trainingDate);
        setExpiryDate(t.expiryDate || '');
        setHours(t.hours !== null && t.hours !== undefined ? t.hours : '');
        setCneu(t.cneu !== null && t.cneu !== undefined ? t.cneu : '');
        setCost(t.cost !== null && t.cost !== undefined ? t.cost : '');
        setCertificateFile(t.certificateFile || '');
        setCertificateName(t.certificateName || '');

        const standardTypes = [
            'อบรมภายใน (In-house)',
            'อบรมภายนอก (External)',
            'จัดประชุม/KM (Knowledge Management)',
            'อบรมเฉพาะทาง (Specialty)'
        ];
        const matchedType = dbTrainingTypes.find(type => type.id === t.trainingTypeId || type.name === t.trainingType);
        if (matchedType && matchedType.name !== 'อื่นๆ') {
            setTrainingType(matchedType.name);
            setCustomTrainingType('');
        } else if (t.trainingType) {
            setTrainingType('อื่นๆ');
            setCustomTrainingType(t.trainingType);
        } else {
            setTrainingType('อบรมภายใน (In-house)');
            setCustomTrainingType('');
        }

        setIsModalOpen(true);
    };

    const handleSaveSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaveLoading(true);

        if (!selectedStaffId) {
            showToast('ไม่พบรหัสบุคลากรในการเชื่อมโยงประวัติฝึกอบรม', 'warning');
            setSaveLoading(false);
            return;
        }

        try {
            let selectedTypeObj = dbTrainingTypes.find(
                type => type.name.toLowerCase() === trainingType.toLowerCase()
            );

            let finalTrainingTypeId = selectedTypeObj ? selectedTypeObj.id : null;
            let finalTrainingTypeName = trainingType;

            if (trainingType === 'อื่นๆ') {
                const customName = customTrainingType.trim();
                if (!customName) {
                    showToast('โปรดระบุประเภทการฝึกอบรมอื่นๆ', 'warning');
                    setSaveLoading(false);
                    return;
                }

                // Check if this custom name is actually already in dbTrainingTypes list
                const existingCustomType = dbTrainingTypes.find(
                    type => type.name.toLowerCase() === customName.toLowerCase()
                );

                if (existingCustomType) {
                    finalTrainingTypeId = existingCustomType.id;
                    finalTrainingTypeName = existingCustomType.name;
                } else {
                    // Create new training type in DB on-the-fly!
                    const newType = await dbClient.trainingTypes.create({ name: customName });

                    // Add it to our local state so future forms can see it
                    setDbTrainingTypes(prev => [...prev, newType]);
                    finalTrainingTypeId = newType.id;
                    finalTrainingTypeName = newType.name;
                }
            }

            const fields = {
                staffId: selectedStaffId,
                courseName: courseName.trim(),
                institute: institute.trim(),
                trainingDate: trainingDate,
                expiryDate: expiryDate || null,
                hours: hours !== '' ? Number(hours) : null,
                cneu: cneu !== '' ? String(cneu) : null,
                trainingTypeId: finalTrainingTypeId,
                cost: cost !== '' ? Number(cost) : null,
                certificateFile: certificateFile || null,
                certificateName: certificateName || null,
                licenseTypeId: null
            };

            if (modalMode === 'add') {
                await dbClient.trainings.create(fields);
            } else {
                await dbClient.trainings.update(selectedTraining.id, fields);
            }

            await fetchTrainings(selectedStaffId);
            showToast('บันทึกประวัติการพัฒนาบุคลากรเรียบร้อย', 'success');
            setTimeout(() => {
                setIsModalOpen(false);
                setSaveLoading(false);
            }, 1200);
        } catch (err) {
            showToast('เกิดข้อผิดพลาดในการบันทึกประวัติการพัฒนาบุคลากร', 'error');
            setSaveLoading(false);
        }
    };

    const triggerDelete = (t: any) => {
        setTrainingToDelete(t);
        setConfirmOpen(true);
    };

    const confirmDelete = async () => {
        setConfirmOpen(false);
        setLoading(true);
        await new Promise((resolve) => setTimeout(resolve, 500));
        try {
            if (trainingToDelete) {
                await dbClient.trainings.delete(trainingToDelete.id);
            }
            await fetchTrainings(selectedStaffId);
            showToast('ลบข้อมูลประวัติการฝึกอบรมเรียบร้อย', 'success');
        } catch (e) {
            showToast('เกิดข้อผิดพลาดในการลบข้อมูล', 'error');
        } finally {
            setLoading(false);
            setTrainingToDelete(null);
        }
    };

    // Export to Excel using XLSX package
    const handleExportExcel = () => {
        if (trainings.length === 0) {
            showToast('ไม่มีข้อมูลบันทึกการฝึกอบรมสำหรับนำออก', 'warning');
            return;
        }
        const staff = personnel.find(p => p.staffId === selectedStaffId);
        const staffName = staff ? staff.fullname : selectedStaffId;

        const exportData = trainings.map((t, index) => ({
            'ลำดับที่': index + 1,
            'รหัสพนักงาน': t.staffId,
            'ชื่อพนักงาน': staffName,
            'หลักสูตรที่เข้าจัดฝึกอบรม': t.courseName,
            'หน่วยงานที่จัด/สถาบัน': t.institute,
            'ประเภทการอบรม': t.trainingType || 'อบรมภายใน',
            'จำนวนชั่วโมง': t.hours !== null && t.hours !== undefined ? `${t.hours} ชั่วโมง` : '-',
            'หน่วยคะแนน CNEU': t.cneu !== null && t.cneu !== undefined ? Number(t.cneu) : '-',
            'งบประมาณ': t.cost !== null && t.cost !== undefined ? `${t.cost} บาท` : '-',
            'วันที่เข้ารับการอบรม': t.trainingDate,
            'วันที่ประกาศเกียรติบัตรหมดอายุ': t.expiryDate || 'ไม่มีหมดอายุ'
        }));

        const worksheet = XLSX.utils.json_to_sheet(exportData);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'ประวัติการอบรมพนักงาน');

        // Auto-fit columns
        const max_len = exportData.reduce((acc, row) => {
            Object.keys(row).forEach((key) => {
                const val = (row as any)[key] ? (row as any)[key].toString() : '';
                acc[key] = Math.max(acc[key] || 10, val.length + 5);
            });
            return acc;
        }, {} as Record<string, number>);

        worksheet['!cols'] = Object.keys(max_len).map(key => ({ wch: max_len[key] }));

        XLSX.writeFile(workbook, `ประวัติการฝึกอบรม_${selectedStaffId}.xlsx`);
    };

    // Reset pagination to page 1 on staff change
    const isFirstRender = useRef(true);
    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }
        resetPage();
    }, [selectedStaffId, resetPage]);

    const paginatedTrainings = trainings.slice(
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
                        📚 ประวัติการฝึกอบรมและการพัฒนาบุคลากร
                    </h2>
                    <p className="text-xs text-gray-400 font-sans mt-0.5">
                        บันทึกประวัติการอบรมเฉพาะทาง ทัศนศึกษา แลกเปลี่ยนวิทยฐานะ และการสะสมชั่วโมงพยาบาล
                    </p>
                </div>

                <div className="flex flex-wrap gap-2.5 items-center justify-end w-full sm:w-auto">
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
                                            setTrainings([]);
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
                        onClick={handleExportExcel}
                        className="border border-brand hover:bg-teal-50 text-brand py-2 px-3.5 rounded-xl text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer font-sans"
                    >
                        📊 นำออก Excel (.xlsx)
                    </button>

                    <button
                        onClick={handleOpenAdd}
                        disabled={!selectedStaffId}
                        className="bg-brand hover:bg-brand-hover text-white py-2.5 px-4 rounded-xl text-xs font-semibold shadow-md hover:shadow-lg transition-all flex items-center gap-1.5 cursor-pointer font-sans disabled:opacity-50"
                    >
                        ➕ เพิ่มบันทึกอบรม
                    </button>
                </div>
            </div>

            <h3 className="text-sm font-bold text-gray-800 font-sans mb-3 text-left">
                {isAdminOrHead ? (
                    <>
                        📋 ข้อมูลการฝึกอบรมของ: <span className="text-brand font-extrabold">{selectedStaffId ? (selectedPersonnelDetails?.fullname || '') : 'กรุณาเลือกบุคลากร'}</span>
                    </>
                ) : (
                    <>📋 ข้อมูลการฝึกอบรมของฉัน</>
                )}
            </h3>

            <div className="overflow-auto rounded-2xl border border-gray-100 flex-1 min-h-0">
                <table className="w-full border-collapse text-left text-sm font-sans min-w-[800px]">
                    <thead>
                        <tr className="border-b border-gray-100 text-gray-400 font-semibold bg-gray-50">
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">หลักสูตร / หัวข้อการอบรม</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">หน่วยงานผู้จัด / สถาบัน</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">ประเภทอบรม</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4 text-center">ชั่วโมง</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4 text-center">CNEU</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4 text-right">งบประมาณ</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">วันที่รับการอบรม</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">วันที่หมดอายุ (ถ้ามี)</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4 text-center">การจัดการ</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                        {!selectedStaffId && isAdminOrHead ? (
                            <tr>
                                <td colSpan={9} className="py-10 text-center text-gray-400 font-semibold font-sans">
                                    🔍 กรุณาเลือกบุคลากรเพื่อแสดงข้อมูลการฝึกอบรม
                                </td>
                            </tr>
                        ) : paginatedTrainings.length === 0 ? (
                            <tr>
                                <td colSpan={9} className="py-10 text-center text-gray-400">
                                    ไม่พบรายงานประวัติการเข้ารับการอบรม
                                </td>
                            </tr>
                        ) : (
                            paginatedTrainings.map((t) => (
                                <tr key={t.id} className="hover:bg-gray-50/50 transition-colors">
                                    <td className="py-3 px-4 text-gray-700">
                                        <div className="font-bold">{t.courseName}</div>
                                        <div className="flex flex-col gap-0.5 items-start mt-0.5">
                                            {t.certificateFile && (
                                                <a
                                                    href={t.certificateFile}
                                                    download={t.certificateName || 'certificate'}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:text-brand-hover hover:underline"
                                                    onClick={(e) => {
                                                        // Allow new window viewport open if it's application/pdf or image
                                                        if (t.certificateFile.startsWith('data:application/pdf') || t.certificateFile.startsWith('data:image/')) {
                                                            // Let default target="_blank" happen but don't force download on double click
                                                        }
                                                    }}
                                                >
                                                    <span>📎 ใบประกาศ: {t.certificateName || 'ดูไฟล์แนบ'}</span>
                                                </a>
                                            )}
                                        </div>
                                    </td>
                                    <td className="py-3 px-4 text-gray-650">{t.institute}</td>
                                    <td className="py-3 px-4 text-xs font-semibold text-gray-600">
                                        <span className={`px-2 py-0.5 rounded-full ${t.trainingType?.includes('ภายใน') ? 'bg-teal-50 text-teal-800 border border-teal-100' :
                                            t.trainingType?.includes('ภายนอก') ? 'bg-blue-50 text-blue-800 border border-blue-100' :
                                                t.trainingType?.includes('KM') ? 'bg-amber-50 text-amber-800 border border-amber-100' :
                                                    'bg-slate-50 text-slate-800 border border-slate-100'
                                            }`}>
                                            {t.trainingType || 'อบรมภายใน'}
                                        </span>
                                    </td>
                                    <td className="py-3 px-4 text-center font-semibold text-gray-700">{t.hours !== null && t.hours !== undefined ? `${t.hours}ชม.` : '-'}</td>
                                    <td className="py-3 px-4 text-center font-bold text-indigo-650">{t.cneu !== null && t.cneu !== undefined ? Number(t.cneu) : '-'}</td>
                                    <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-600">{t.cost !== null && t.cost !== undefined ? `${t.cost.toLocaleString()} ฿` : '-'}</td>
                                    <td className="py-3 px-4 text-gray-500">{t.trainingDate}</td>
                                    <td className="py-3 px-4 text-gray-500">{t.expiryDate || 'ไม่มีวันหมดอายุ'}</td>
                                    <td className="py-3 px-4 text-center">
                                        <div className="flex gap-1 justify-center">
                                            <button
                                                onClick={() => handleOpenEdit(t)}
                                                className="p-1.5 border border-gray-200 hover:border-brand hover:text-brand rounded-lg text-gray-500 hover:bg-brand/5 transition-all text-xs"
                                            >
                                                ✏️
                                            </button>
                                            <button
                                                onClick={() => triggerDelete(t)}
                                                className="p-1.5 border border-gray-200 hover:border-status-error hover:text-status-error rounded-lg text-gray-500 hover:bg-red-50/30 transition-all text-xs"
                                            >
                                                🗑️
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Pagination Controls */}
            <Pagination
                currentPage={currentPage}
                totalItems={trainings.length}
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
                                {modalMode === 'add' ? '➕ เพิ่มบันทึกอบรมสัมมนา' : '✏️ แก้ไขบันทึกการอบรม'}
                            </h3>
                            <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-700 text-lg cursor-pointer">✕</button>
                        </div>

                        <form onSubmit={handleSaveSubmit} className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="block text-sm font-semibold text-gray-700 font-sans">
                                    ชื่อหัวข้ออบรมหลักสูตร *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={courseName}
                                    onChange={(e) => setCourseName(e.target.value)}
                                    placeholder="เช่น การอบรมช่วยวิกฤต ACLS 2026"
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-sm font-semibold text-gray-700 font-sans">
                                    สถาบันที่จัดสร้างการอบรม *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={institute}
                                    onChange={(e) => setInstitute(e.target.value)}
                                    placeholder="เช่น คณะแพทยศาสตร์ มหาวิทยาลัยเชียงใหม่"
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-sm font-semibold text-gray-700 font-sans">
                                    วันที่เข้ารับการอบรมสัมมนา *
                                </label>
                                <input
                                    type="date"
                                    required
                                    value={trainingDate}
                                    onChange={(e) => setTrainingDate(e.target.value)}
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5 col-span-2">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans">
                                        ประเภทการฝึกอบรม *
                                    </label>
                                    <select
                                        value={trainingType}
                                        onChange={(e) => setTrainingType(e.target.value)}
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-brand"
                                    >
                                        {/* Generate option lists from DB seed values, except Others which we append explicitly at the bottom */}
                                        {dbTrainingTypes
                                            .filter((t: any) => t.name !== 'อื่นๆ')
                                            .map((t: any) => (
                                                <option key={t.id} value={t.name}>{t.name}</option>
                                            ))
                                        }
                                        <option value="อื่นๆ">อื่นๆ (ระบุพิเศษ)</option>
                                    </select>
                                </div>

                                {trainingType === 'อื่นๆ' && (
                                    <div className="space-y-1.5 col-span-2 animate-fadeIn animate-duration-200">
                                        <label className="block text-sm font-semibold text-brand font-sans">
                                            ระบุประเภทการฝึกอบรมอื่นๆ *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={customTrainingType}
                                            onChange={(e) => setCustomTrainingType(e.target.value)}
                                            placeholder="โปรดระบุประเภทการฝึกอบรม (เช่น อบรมศึกษาดูงาน)"
                                            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none"
                                        />
                                    </div>
                                )}

                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans">
                                        จำนวนชั่วโมง
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={hours}
                                        onChange={(e) => setHours(e.target.value)}
                                        placeholder="เช่น 8"
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans">
                                        หน่วยคะแนน CNEU
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min={0}
                                        value={cneu}
                                        onChange={(e) => setCneu(e.target.value)}
                                        placeholder="เช่น 5"
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans">
                                        งบประมาณ (บาท)
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={cost}
                                        onChange={(e) => setCost(e.target.value)}
                                        placeholder="เช่น 1500"
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans">
                                        วันหมดอายุ (ถ้ามี)
                                    </label>
                                    <input
                                        type="date"
                                        value={expiryDate}
                                        onChange={(e) => setExpiryDate(e.target.value)}
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none"
                                    />
                                </div>

                                {/* File Attachment Upload */}
                                <div className="space-y-1.5 col-span-2">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans">
                                        ใบประกาศนียบัตร / ใบรับรอง (ไฟล์แนบ)
                                    </label>
                                    <div className="flex items-center gap-3">
                                        <label className="flex-1 flex flex-col items-center justify-center border border-dashed border-gray-300 rounded-xl py-3 px-4 bg-gray-50/50 hover:bg-brand/5 hover:border-brand transition-all cursor-pointer">
                                            <span className="text-xs text-gray-500 font-sans font-semibold text-center truncate w-full max-w-[280px]">
                                                {certificateName ? `📄 ${certificateName}` : '📁 เลือกไฟล์ (PDF, PNG, JPG)'}
                                            </span>
                                            <input
                                                type="file"
                                                className="hidden"
                                                accept="application/pdf,image/*"
                                                onChange={(e) => {
                                                    const file = e.target.files?.[0];
                                                    if (file) {
                                                        if (file.size > 5 * 1024 * 1024) {
                                                            showToast('ขนาดไฟล์ต้องไม่เกิน 5MB', 'warning');
                                                            return;
                                                        }
                                                        setCertificateName(file.name);
                                                        const reader = new FileReader();
                                                        reader.onload = (event) => {
                                                            if (event.target?.result) {
                                                                setCertificateFile(event.target.result as string);
                                                                showToast('อัปโหลดไฟล์เรียบร้อย', 'success');
                                                            }
                                                        };
                                                        reader.readAsDataURL(file);
                                                    }
                                                }}
                                            />
                                        </label>
                                        {certificateName && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setCertificateName('');
                                                    setCertificateFile('');
                                                }}
                                                className="px-3 py-3 border border-red-200 hover:border-red-500 rounded-xl text-red-500 hover:bg-red-50 transition-all font-sans text-xs font-bold shrink-0 cursor-pointer"
                                            >
                                                ลบไฟล์
                                            </button>
                                        )}
                                    </div>
                                </div>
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

            {/* Standalone SweetConfirm */}
            <SweetConfirm
                isOpen={confirmOpen}
                title="⚠️ ยืนยันการลบประวัติการอบรม?"
                message={`ต้องการลบข้อมูลประวัติหลักสูตร '${trainingToDelete?.courseName}' ออกจากฐานข้อมูลหรือไม่? การกระทำนี้ไม่สามารถแก้ไขกู้คืนได้!`}
                confirmText="ยืนยันการลบ"
                cancelText="ยกเลิก"
                onConfirm={confirmDelete}
                onCancel={() => setConfirmOpen(false)}
            />
        </div>
    );
}
