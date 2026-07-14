import React, { useEffect, useState, useRef } from 'react';
import { dbClient } from '@/lib/db-client';
import SweetConfirm from './SweetAlert';
import Pagination from './Pagination';
import { usePagination } from '@/hooks/usePagination';
import { showToast } from './Toast';
import SearchableStaffSelect from './SearchableStaffSelect';
import LicenseFormModal from './LicenseFormModal';
import { TableSkeleton } from './Skeleton';

/**
 * LicensesViewProps
 * Configuration parameters for the LicensesView component page view.
 */
interface LicensesViewProps {
    /** Session account info of logged-in user / สถานะบัญชีล็อกอินปัจจุบัน */
    currentUser: any;
    /** Connected profile record for checking organizational unit/ward / ประวัติพยาบาลที่เชื่อมเพื่อตรวจสอบตึก */
    currentPersonnel: any;
}

/**
 * LicensesView
 * Dashboard view module to display, search, add, edit, and delete nurse licensure records.
 * 
 * หน้าต่างสำหรับตรวจสอบและจัดการใบประกอบสัมโพธิกรรมสภาการพยาบาลของพยาบาลในตึก
 */
export default function LicensesView({ currentUser, currentPersonnel }: LicensesViewProps) {
    // Array backing matching license records / รายการทะเบียนใบประกอบวิชาชีพที่ดึงมาแสดงตามสิทธิ์
    const [licenses, setLicenses] = useState<any[]>([]);
    // Visible personnel to toggle between under search dropdown / รายชื่อพยาบาลที่คัดกรองตามหอผู้ป่วย
    const [personnel, setPersonnel] = useState<any[]>([]);
    // Query loading spinner indicator state / สถานะวงกลมหมุนตอนเรียกข้อมูล
    const [loading, setLoading] = useState(false);

    // Filter focus ID variable for admin select dropdown search / รหัสพนักงานที่เลือกคัดกรอง
    const [selectedStaffId, setSelectedStaffId] = useState('');


    // URL Query Pagination Hook
    const { currentPage, itemsPerPage, setCurrentPage, setItemsPerPage, resetPage } = usePagination(5);

    // Add / Edit Modal States
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
    const [selectedLicense, setSelectedLicense] = useState<any | null>(null);
    const [availableTypes, setAvailableTypes] = useState<any[]>([]);

    // Standalone delete confirm state
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [licenseToDelete, setLicenseToDelete] = useState<any | null>(null);

    const isAdminOrHead = currentUser.role === 'admin' || currentUser.role === 'head';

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
                    setLicenses([]);
                } else {
                    const storedStaff = storedStaffId ? filteredP.find((p: any) => p.staffId === storedStaffId) : null;
                    if (storedStaff) {
                        setSelectedStaffId(storedStaff.staffId);
                        await fetchLicenses(storedStaff.staffId);
                    } else {
                        // Default to first personnel for admin/head
                        setSelectedStaffId(filteredP[0].staffId);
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
        setLoading(true);
        await fetchLicenses(staff.staffId);
        setLoading(false);
        sessionStorage.setItem('selectedStaffId', staff.staffId);
    };

    const handleOpenAdd = () => {
        setModalMode('add');
        setSelectedLicense(null);
        setIsModalOpen(true);
    };

    const handleOpenEdit = (lic: any) => {
        setModalMode('edit');
        setSelectedLicense(lic);
        setIsModalOpen(true);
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
            {loading && !selectedStaffId && (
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
                        <SearchableStaffSelect
                            personnel={personnel}
                            selectedStaffId={selectedStaffId}
                            onSelectStaff={handleSelectStaff}
                            onClearSelection={() => {
                                setSelectedStaffId('');
                                setLicenses([]);
                                sessionStorage.setItem('selectedStaffId', 'none');
                            }}
                        />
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
                        {loading && selectedStaffId ? (
                            <tr>
                                <td colSpan={6} className="py-6 px-4">
                                    <TableSkeleton rows={4} cols={6} />
                                </td>
                            </tr>
                        ) : !selectedStaffId && isAdminOrHead ? (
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
            <LicenseFormModal
                isOpen={isModalOpen}
                mode={modalMode}
                onClose={() => setIsModalOpen(false)}
                availableTypes={availableTypes}
                initialLicense={selectedLicense}
                onSubmit={async (fields) => {
                    if (!selectedStaffId) {
                        showToast('ไม่พบรหัสบุคลากรในการผูกข้อมูลใบอนุญาต', 'warning');
                        return;
                    }
                    try {
                        let finalLicenseTypeId = Number(fields.licenseTypeId);
                        const otherType = availableTypes.find(t => t.name === 'อื่นๆ');
                        const isOtherSelected = otherType && Number(fields.licenseTypeId) === otherType.id;

                        if (isOtherSelected) {
                            const cleanedCustomName = fields.customLicenseType.trim();
                            if (!cleanedCustomName) {
                                showToast('โปรดระบุประเภทใบอนุญาตอื่นๆ', 'warning');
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

                        const saveFields = {
                            staffId: selectedStaffId,
                            licenseNo: fields.licenseNo.trim(),
                            licenseTypeId: finalLicenseTypeId,
                            issueDate: fields.issueDate,
                            expiryDate: fields.expiryDate
                        };

                        if (modalMode === 'add') {
                            await dbClient.licenses.create(saveFields);
                        } else {
                            await dbClient.licenses.update(selectedLicense.id, saveFields);
                        }

                        await fetchLicenses(selectedStaffId);
                        showToast('บันทึกข้อมูลใบอนุญาตประกอบวิชาชีพเรียบร้อย', 'success');
                        setTimeout(() => {
                            setIsModalOpen(false);
                        }, 1200);
                    } catch (err) {
                        showToast('เกิดข้อผิดพลาดในการบันทึกใบอนุญาตประกอบวิชาชีพ', 'error');
                        throw err;
                    }
                }}
            />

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
