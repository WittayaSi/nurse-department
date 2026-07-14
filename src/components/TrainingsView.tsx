import React, { useEffect, useState, useRef } from 'react';
import { dbClient } from '@/lib/db-client';
import SweetConfirm from './SweetAlert';
import * as XLSX from 'xlsx';
import Pagination from './Pagination';
import { showToast } from './Toast';
import { usePagination } from '@/hooks/usePagination';
import SearchableStaffSelect from './SearchableStaffSelect';
import TrainingFormModal from './TrainingFormModal';
import { TableSkeleton } from './Skeleton';

/**
 * TrainingsViewProps
 * Configuration parameters for the TrainingsView component page view.
 */
interface TrainingsViewProps {
    /** Session account info of logged-in user / สถานะบัญชีล็อกอินปัจจุบัน */
    currentUser: any;
    /** Connected profile record for checking organizational unit/ward / ประวัติพยาบาลที่เชื่อมเพื่อตรวจสอบตึก */
    currentPersonnel: any;
}

/**
 * TrainingsView
 * Dashboard view module to display, search, add, edit, and delete training activities.
 * Also supports exporting training logs to Excel files via the xlsx library.
 * 
 * หน้าต่างสำหรับตรวจสอบและจัดการประวัติการอบรมเก็บชั่วโมงพัฒนาวิชาชีพ CNEU และชั่วโมงการอบรมสะสมของพยาบาลในตึก
 */
export default function TrainingsView({ currentUser, currentPersonnel }: TrainingsViewProps) {
    // Array backing matching training log entries / รายการเกียรติบัตรการอบรมสะสมชั่วโมงที่ดึงมาแสดงตามสิทธิ์
    const [trainings, setTrainings] = useState<any[]>([]);
    // Visible personnel under ward / รายชื่อพยาบาลที่ผู้ใช้งานสิทธิ์มีสิทธิ์ตรวจประเมิน
    const [personnel, setPersonnel] = useState<any[]>([]);
    // Query loading spinner indicator state / สถานะวงกลมหมุนตอนเรียกสืบค้นข้อมูล
    const [loading, setLoading] = useState(false);

    // Selector for admin/head to target a nurse / รหัสพนักงานที่แอดมินเลือกคัดกรองตรวจดูประวัติ
    const [selectedStaffId, setSelectedStaffId] = useState('');


    // URL Query Pagination Hook
    const { currentPage, itemsPerPage, setCurrentPage, setItemsPerPage, resetPage } = usePagination(5);

    // Add / Edit Modal States
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
    const [selectedTraining, setSelectedTraining] = useState<any | null>(null);
    const [dbTrainingTypes, setDbTrainingTypes] = useState<any[]>([]);

    // Standalone delete state
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [trainingToDelete, setTrainingToDelete] = useState<any | null>(null);

    const isAdminOrHead = currentUser.role === 'admin' || currentUser.role === 'head';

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
                    setTrainings([]);
                } else {
                    const storedStaff = storedStaffId ? filteredP.find((p: any) => p.staffId === storedStaffId) : null;
                    if (storedStaff) {
                        setSelectedStaffId(storedStaff.staffId);
                        await fetchTrainings(storedStaff.staffId);
                    } else {
                        // Default to first personnel for admin/head
                        setSelectedStaffId(filteredP[0].staffId);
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
        setLoading(true);
        await fetchTrainings(staff.staffId);
        setLoading(false);
        sessionStorage.setItem('selectedStaffId', staff.staffId);
    };

    const handleOpenAdd = () => {
        setModalMode('add');
        setSelectedTraining(null);
        setIsModalOpen(true);
    };

    const handleOpenEdit = (t: any) => {
        setModalMode('edit');
        setSelectedTraining(t);
        setIsModalOpen(true);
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
            'ประเภทการอบรม': t.trainingType || 'อบรมภายใน / ภายนอก',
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
            {loading && !selectedStaffId && (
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
                        <SearchableStaffSelect
                            personnel={personnel}
                            selectedStaffId={selectedStaffId}
                            onSelectStaff={handleSelectStaff}
                            onClearSelection={() => {
                                setSelectedStaffId('');
                                setTrainings([]);
                                sessionStorage.setItem('selectedStaffId', 'none');
                            }}
                        />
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
                        {loading && selectedStaffId ? (
                            <tr>
                                <td colSpan={9} className="py-6 px-4">
                                    <TableSkeleton rows={4} cols={9} />
                                </td>
                            </tr>
                        ) : !selectedStaffId && isAdminOrHead ? (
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
            <TrainingFormModal
                isOpen={isModalOpen}
                mode={modalMode}
                onClose={() => setIsModalOpen(false)}
                dbTrainingTypes={dbTrainingTypes}
                initialTraining={selectedTraining}
                onSubmit={async (fields) => {
                    if (!selectedStaffId) {
                        showToast('ไม่พบรหัสบุคลากรในการเชื่อมโยงประวัติฝึกอบรม', 'warning');
                        return;
                    }

                    try {
                        let selectedTypeObj = dbTrainingTypes.find(
                            type => type.name.toLowerCase() === fields.trainingType.toLowerCase()
                        );

                        let finalTrainingTypeId = selectedTypeObj ? selectedTypeObj.id : null;

                        if (fields.trainingType === 'อื่นๆ') {
                            const customName = fields.customTrainingType.trim();
                            if (!customName) {
                                showToast('โปรดระบุประเภทการฝึกอบรมอื่นๆ', 'warning');
                                return;
                            }

                            // Check if this custom name is actually already in dbTrainingTypes list
                            const existingCustomType = dbTrainingTypes.find(
                                type => type.name.toLowerCase() === customName.toLowerCase()
                            );

                            if (existingCustomType) {
                                finalTrainingTypeId = existingCustomType.id;
                            } else {
                                // Create new training type in DB on-the-fly!
                                const newType = await dbClient.trainingTypes.create({ name: customName });

                                // Add it to our local state so future forms can see it
                                setDbTrainingTypes(prev => [...prev, newType]);
                                finalTrainingTypeId = newType.id;
                            }
                        }

                        const saveFields = {
                            staffId: selectedStaffId,
                            courseName: fields.courseName.trim(),
                            institute: fields.institute.trim(),
                            trainingDate: fields.trainingDate,
                            expiryDate: fields.expiryDate || null,
                            hours: fields.hours !== '' ? Number(fields.hours) : null,
                            cneu: fields.cneu !== '' ? String(fields.cneu) : null,
                            trainingTypeId: finalTrainingTypeId,
                            cost: fields.cost !== '' ? Number(fields.cost) : null,
                            certificateFile: fields.certificateFile || null,
                            certificateName: fields.certificateName || null,
                            licenseTypeId: null
                        };

                        if (modalMode === 'add') {
                            await dbClient.trainings.create(saveFields);
                        } else {
                            await dbClient.trainings.update(selectedTraining.id, saveFields);
                        }

                        await fetchTrainings(selectedStaffId);
                        showToast('บันทึกประวัติการพัฒนาบุคลากรเรียบร้อย', 'success');
                        setTimeout(() => {
                            setIsModalOpen(false);
                        }, 1200);
                    } catch (err) {
                        showToast('เกิดข้อผิดพลาดในการบันทึกประวัติการพัฒนาบุคลากร', 'error');
                        throw err;
                    }
                }}
            />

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
