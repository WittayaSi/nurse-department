import React, { useEffect, useState } from 'react';
import { dbClient } from '@/lib/db-client';
import { showToast } from './Toast';
import Pagination from './Pagination';
import { usePagination } from '@/hooks/usePagination';
import SweetConfirm from './SweetAlert';

export default function AdminSettings() {
    const [licenseTypes, setLicenseTypes] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [saveLoading, setSaveLoading] = useState(false);
    const [activeTab, setActiveTab] = useState<'licenses' | 'trainings' | 'system' | 'info' | 'logs'>('licenses');

    // Delete Confirmation Modals States
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [licenseTypeIdToDelete, setLicenseTypeIdToDelete] = useState<number | null>(null);

    const [trainingConfirmOpen, setTrainingConfirmOpen] = useState(false);
    const [trainingTypeIdToDelete, setTrainingTypeIdToDelete] = useState<number | null>(null);

    // CRUD state for license types
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
    const [selectedType, setSelectedType] = useState<any>(null);
    const [typeName, setTypeName] = useState('');

    // CRUD state for training types
    const [trainingTypes, setTrainingTypes] = useState<any[]>([]);
    const [trainingLoading, setTrainingLoading] = useState(true);
    const [isTrainingModalOpen, setIsTrainingModalOpen] = useState(false);
    const [trainingModalMode, setTrainingModalMode] = useState<'add' | 'edit'>('add');
    const [selectedTrainingType, setSelectedTrainingType] = useState<any>(null);
    const [trainingTypeName, setTrainingTypeName] = useState('');

    // General app state parameters (System Settings tab)
    const [appName, setAppName] = useState('ระบบข้อมูลแผนกพยาบาลกลุ่มการพยาบาล');
    const [defaultFreezeTime, setDefaultFreezeTime] = useState('16:30');
    const [sessionTimeout, setSessionTimeout] = useState('30 นาที');
    const [maintenanceMode, setMaintenanceMode] = useState(false);
    const [maintenanceMessage, setMaintenanceMessage] = useState('ระบบกำลังปรับปรุงระบบชั่วคราว ขออภัยในความไม่สะดวก');
    const [warningThresholdDays, setWarningThresholdDays] = useState('30');
    const [enable2FA, setEnable2FA] = useState(false);

    // System Logs state
    const [systemLogs, setSystemLogs] = useState<any[]>([]);
    const [logsLoading, setLogsLoading] = useState(false);
    const [logSearchTerm, setLogSearchTerm] = useState('');
    const [logActionFilter, setLogActionFilter] = useState('all');
    const [selectedSysLog, setSelectedSysLog] = useState<any | null>(null);
    const { currentPage: logsPage, itemsPerPage: logsPerPage, setCurrentPage: setLogsPage, setItemsPerPage: setLogsPerPage, resetPage: resetLogsPage } = usePagination(15);

    useEffect(() => {
        fetchLicenseTypes();
        fetchTrainingTypes();
        fetchSystemSettings();
    }, []);

    useEffect(() => {
        if (activeTab === 'logs') {
            fetchSystemLogs();
        }
    }, [activeTab]);

    const fetchSystemLogs = async () => {
        setLogsLoading(true);
        try {
            const data = await dbClient.systemLogs.findMany();
            setSystemLogs(data);
        } catch (e) {
            console.error(e);
            showToast('เกิดข้อผิดพลาดในการโหลดบันทึกการทำงานของระบบ', 'error');
        } finally {
            setLogsLoading(false);
        }
    };

    const fetchSystemSettings = async () => {
        try {
            const settings = await dbClient.systemSettings.findMany();
            if (settings && settings.length > 0) {
                const appNameObj = settings.find((s: any) => s.key === 'appName');
                const freezeTimeObj = settings.find((s: any) => s.key === 'defaultFreezeTime');
                const timeoutObj = settings.find((s: any) => s.key === 'sessionTimeout');
                const maintModeObj = settings.find((s: any) => s.key === 'maintenanceMode');
                const maintMsgObj = settings.find((s: any) => s.key === 'maintenanceMessage');
                const thresholdObj = settings.find((s: any) => s.key === 'warningThresholdDays');
                const twoFactorObj = settings.find((s: any) => s.key === 'enable2FA');

                if (appNameObj) setAppName(appNameObj.value);
                if (freezeTimeObj) setDefaultFreezeTime(freezeTimeObj.value);
                if (timeoutObj) setSessionTimeout(timeoutObj.value);
                if (maintModeObj) setMaintenanceMode(maintModeObj.value === 'true');
                if (maintMsgObj) setMaintenanceMessage(maintMsgObj.value);
                if (thresholdObj) setWarningThresholdDays(thresholdObj.value);
                if (twoFactorObj) setEnable2FA(twoFactorObj.value === 'true');

            }
        } catch (e) {
            console.error('Failed to load system settings', e);
        }
    };

    const fetchLicenseTypes = async () => {
        setLoading(true);
        try {
            const data = await dbClient.licenseTypes.findMany();
            setLicenseTypes(data);
        } catch (e) {
            console.error(e);
            showToast('เกิดข้อผิดพลาดในการโหลดประเภทใบอนุญาต', 'error');
        } finally {
            setLoading(false);
        }
    };

    const fetchTrainingTypes = async () => {
        setTrainingLoading(true);
        try {
            const data = await dbClient.trainingTypes.findMany();
            setTrainingTypes(data);
        } catch (e) {
            console.error(e);
            showToast('เกิดข้อผิดพลาดในการโหลดประเภทการฝึกอบรม', 'error');
        } finally {
            setTrainingLoading(false);
        }
    };

    const handleSeedTrainingDefaults = async () => {
        setSaveLoading(true);
        const defaults = [
            'อบรมภายใน (In-house)',
            'อบรมภายนอก (External)',
            'จัดประชุม/KM (Knowledge Management)',
            'อบรมเฉพาะทาง (Specialty)',
            'อื่นๆ'
        ];

        try {
            let addedCount = 0;
            for (const name of defaults) {
                const exist = trainingTypes.find(t => t.name === name);
                if (!exist) {
                    await dbClient.trainingTypes.create({ name });
                    addedCount++;
                }
            }
            if (addedCount > 0) {
                showToast(`ติดตั้งประเภทการฝึกอบรมเริ่มต้นเรียบร้อย (${addedCount} รายการ)`, 'success');
                await fetchTrainingTypes();
            } else {
                showToast('มีข้อมูลประเภทการอบรมเริ่มต้นอยู่ในระบบครบถ้วนแล้ว', 'info');
            }
        } catch (e) {
            console.error(e);
            showToast('เกิดข้อผิดพลาดในการติดตั้งข้อมูลเริ่มต้น', 'error');
        } finally {
            setSaveLoading(false);
        }
    };

    const handleOpenAddTraining = () => {
        setTrainingModalMode('add');
        setSelectedTrainingType(null);
        setTrainingTypeName('');
        setIsTrainingModalOpen(true);
    };

    const handleOpenEditTraining = (typeObj: any) => {
        setTrainingModalMode('edit');
        setSelectedTrainingType(typeObj);
        setTrainingTypeName(typeObj.name);
        setIsTrainingModalOpen(true);
    };

    const handleSaveSubmitTraining = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!trainingTypeName.trim()) {
            showToast('กรุณาระบุชื่อประเภทการฝึกอบรม', 'warning');
            return;
        }

        setSaveLoading(true);
        try {
            const data = { name: trainingTypeName.trim() };
            if (trainingModalMode === 'add') {
                const exist = trainingTypes.find(t => t.name.toLowerCase() === trainingTypeName.trim().toLowerCase());
                if (exist) {
                    showToast('ชื่อประเภทการอบรมนี้มีอยู่ในระบบแล้ว', 'warning');
                    setSaveLoading(false);
                    return;
                }
                await dbClient.trainingTypes.create(data);
                showToast('เพิ่มประเภทการฝึกอบรมเรียบร้อย', 'success');
            } else {
                await dbClient.trainingTypes.update(selectedTrainingType.id, data);
                showToast('แก้ไขประเภทการฝึกอบรมเรียบร้อย', 'success');
            }
            await fetchTrainingTypes();
            setIsTrainingModalOpen(false);
        } catch (err: any) {
            showToast(err.message || 'บันทึกข้อมูลไม่สำเร็จ', 'error');
        } finally {
            setSaveLoading(false);
        }
    };

    const handleDeleteTraining = (id: number) => {
        setTrainingTypeIdToDelete(id);
        setTrainingConfirmOpen(true);
    };

    const confirmDeleteTrainingType = async () => {
        if (!trainingTypeIdToDelete) return;
        setTrainingConfirmOpen(false);
        try {
            await dbClient.trainingTypes.delete(trainingTypeIdToDelete);
            showToast('ลบประเภทการฝึกอบรมเรียบร้อย', 'success');
            await fetchTrainingTypes();
        } catch (e) {
            showToast('ลบข้อมูลไม่สำเร็จ', 'error');
        } finally {
            setTrainingTypeIdToDelete(null);
        }
    };

    const handleSeedDefaults = async () => {
        setSaveLoading(true);
        const defaults = [
            'ใบอนุญาตประกอบวิชาชีพการพยาบาลและการผดุงครรภ์ชั้นหนึ่ง',
            'ใบประกาศบัตรผู้ช่วยพยาบาล (PN)',
            'ใบรับรองวิทยฐานะพยาบาลเฉพาะทาง',
            'อื่นๆ'
        ];

        try {
            let addedCount = 0;
            for (const name of defaults) {
                const exist = licenseTypes.find(t => t.name === name);
                if (!exist) {
                    await dbClient.licenseTypes.create({ name });
                    addedCount++;
                }
            }
            if (addedCount > 0) {
                showToast(`ติดตั้งประเภทใบอนุญาตเริ่มต้นเรียบร้อย (${addedCount} รายการ)`, 'success');
                await fetchLicenseTypes();
            } else {
                showToast('มีข้อมูลเริ่มต้นพยาบาลอยู่ในระบบครบถ้วนแล้ว', 'info');
            }
        } catch (e) {
            console.error(e);
            showToast('เกิดข้อผิดพลาดในการติดตั้งข้อมูลเริ่มต้น', 'error');
        } finally {
            setSaveLoading(false);
        }
    };

    const handleOpenAdd = () => {
        setModalMode('add');
        setSelectedType(null);
        setTypeName('');
        setIsModalOpen(true);
    };

    const handleOpenEdit = (typeObj: any) => {
        setModalMode('edit');
        setSelectedType(typeObj);
        setTypeName(typeObj.name);
        setIsModalOpen(true);
    };

    const handleSaveSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!typeName.trim()) {
            showToast('กรุณาระบุชื่อประเภทใบอนุญาต', 'warning');
            return;
        }

        setSaveLoading(true);
        try {
            const data = { name: typeName.trim() };
            if (modalMode === 'add') {
                const exist = licenseTypes.find(t => t.name.toLowerCase() === typeName.trim().toLowerCase());
                if (exist) {
                    showToast('ชื่อประเภทใบประกอบนี้มีอยู่ในระบบแล้ว', 'warning');
                    setSaveLoading(false);
                    return;
                }
                await dbClient.licenseTypes.create(data);
                showToast('เพิ่มประเภทใบอนุญาตเรียบร้อย', 'success');
            } else {
                await dbClient.licenseTypes.update(selectedType.id, data);
                showToast('แก้ไขประเภทใบอนุญาตเรียบร้อย', 'success');
            }
            await fetchLicenseTypes();
            setIsModalOpen(false);
        } catch (err: any) {
            showToast(err.message || 'บันทึกข้อมูลไม่สำเร็จ', 'error');
        } finally {
            setSaveLoading(false);
        }
    };

    const handleDelete = (id: number) => {
        setLicenseTypeIdToDelete(id);
        setConfirmOpen(true);
    };

    const confirmDeleteLicenseType = async () => {
        if (!licenseTypeIdToDelete) return;
        setConfirmOpen(false);
        try {
            await dbClient.licenseTypes.delete(licenseTypeIdToDelete);
            showToast('ลบประเภทใบอนุญาตเรียบร้อย', 'success');
            await fetchLicenseTypes();
        } catch (e) {
            showToast('ลบข้อมูลไม่สำเร็จ', 'error');
        } finally {
            setLicenseTypeIdToDelete(null);
        }
    };

    const handleSaveSystem = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaveLoading(true);
        try {
            await dbClient.systemSettings.set('appName', appName);
            await dbClient.systemSettings.set('defaultFreezeTime', defaultFreezeTime);
            await dbClient.systemSettings.set('sessionTimeout', sessionTimeout);
            await dbClient.systemSettings.set('maintenanceMode', maintenanceMode ? 'true' : 'false');
            await dbClient.systemSettings.set('maintenanceMessage', maintenanceMessage);
            await dbClient.systemSettings.set('warningThresholdDays', warningThresholdDays);
            await dbClient.systemSettings.set('enable2FA', enable2FA ? 'true' : 'false');
            showToast('บันทึกการตั้งค่าระบบเรียบร้อย', 'success');

        } catch (err) {
            console.error(err);
            showToast('เกิดข้อผิดพลาดในการบันทึกการตั้งค่า', 'error');
        } finally {
            setSaveLoading(false);
        }
    };

    return (
        <div className="bg-white rounded-3xl p-6 shadow-xs border border-gray-100 relative flex flex-col h-full overflow-hidden">
            {/* Header */}
            <div className="flex justify-between items-center mb-6 pb-4 border-b border-gray-100">
                <div>
                    <h2 className="text-xl font-bold font-sans text-gray-800 flex items-center gap-2">
                        ⚙️ แผงตั้งค่าผู้ดูแลระบบ (Admin Settings)
                    </h2>
                    <p className="text-xs text-gray-400 font-sans mt-0.5">
                        จัดการประเภทใบประกาศ ตัวแปรระบบทั่วไป และสถิติข้อมูลแอปพลิเคชัน
                    </p>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex gap-2 border-b border-gray-150 mb-6">
                <button
                    onClick={() => setActiveTab('licenses')}
                    className={`pb-3 px-4 text-sm font-semibold transition-all -mb-px cursor-pointer font-sans ${activeTab === 'licenses'
                        ? 'border-b-2 border-brand text-brand'
                        : 'text-gray-400 hover:text-gray-600'
                        }`}
                >
                    📜 จัดการประเภทใบอนุญาต
                </button>
                <button
                    onClick={() => setActiveTab('trainings')}
                    className={`pb-3 px-4 text-sm font-semibold transition-all -mb-px cursor-pointer font-sans ${activeTab === 'trainings'
                        ? 'border-b-2 border-brand text-brand'
                        : 'text-gray-400 hover:text-gray-600'
                        }`}
                >
                    📚 จัดการประเภทการฝึกอบรม
                </button>
                <button
                    onClick={() => setActiveTab('system')}
                    className={`pb-3 px-4 text-sm font-semibold transition-all -mb-px cursor-pointer font-sans ${activeTab === 'system'
                        ? 'border-b-2 border-brand text-brand'
                        : 'text-gray-400 hover:text-gray-600'
                        }`}
                >
                    🔧 ตั้งค่าระบบทั่วไป
                </button>
                <button
                    onClick={() => setActiveTab('info')}
                    className={`pb-3 px-4 text-sm font-semibold transition-all -mb-px cursor-pointer font-sans ${activeTab === 'info'
                        ? 'border-b-2 border-brand text-brand'
                        : 'text-gray-400 hover:text-gray-600'
                        }`}
                >
                    🖥️ ข้อมูลระบบและการทำงาน
                </button>
                <button
                    onClick={() => setActiveTab('logs')}
                    className={`pb-3 px-4 text-sm font-semibold transition-all -mb-px cursor-pointer font-sans ${activeTab === 'logs'
                        ? 'border-b-2 border-brand text-brand'
                        : 'text-gray-400 hover:text-gray-600'
                        }`}
                >
                    📜 ประวัติการทำงาน (Audit Logs)
                </button>
            </div>

            {/* Content area */}
            <div className="flex-1 overflow-y-auto pr-1">
                {activeTab === 'licenses' && (
                    <div className="space-y-6">
                        <div className="flex justify-between items-center sm:flex-row flex-col gap-3">
                            <div>
                                <h3 className="text-sm font-bold text-gray-700 font-sans">
                                    รายการประเภทใบประกอบวิชาชีพพยาบาล (License Types)
                                </h3>
                                <p className="text-xs text-gray-400 font-sans">
                                    รายการนี้จะเปิดให้เลือกที่แท็บจัดการใบอนุญาตประจำตัวของพยาบาลแต่ละราย
                                </p>
                            </div>
                            <div className="flex gap-2 w-full sm:w-auto">
                                <button
                                    onClick={handleSeedDefaults}
                                    disabled={saveLoading}
                                    className="w-full sm:w-auto bg-teal-50 hover:bg-teal-100 text-brand border border-teal-200 py-2 px-3 rounded-xl text-xs font-semibold cursor-pointer transition-all flex items-center justify-center gap-1.5"
                                >
                                    🌱 รีเซ็ต/ติดตั้งเริ่มต้น
                                </button>
                                <button
                                    onClick={handleOpenAdd}
                                    className="w-full sm:w-auto bg-brand hover:bg-brand-hover text-white py-2 px-4.5 rounded-xl text-xs font-bold transition-all shadow-md shadow-teal-500/15 cursor-pointer flex items-center justify-center gap-1.5"
                                >
                                    ➕ เพิ่มประเภทใหม่
                                </button>
                            </div>
                        </div>

                        {/* License Types Table */}
                        <div className="border border-gray-100 rounded-2xl overflow-hidden shadow-xs">
                            <table className="min-w-full divide-y divide-gray-100 text-left">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="py-3 px-4 text-xs font-bold text-gray-400 font-sans w-16">ID</th>
                                        <th className="py-3 px-4 text-xs font-bold text-gray-400 font-sans">ชื่อประเภทใบอนุญาต</th>
                                        <th className="py-3 px-4 text-xs font-bold text-gray-400 font-sans w-32 text-right">การจัดการ</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-50">
                                    {loading ? (
                                        <tr>
                                            <td colSpan={3} className="py-8 text-center text-xs text-gray-400 font-sans">
                                                กำลังโหลดประเภทข้อมูล...
                                            </td>
                                        </tr>
                                    ) : licenseTypes.length === 0 ? (
                                        <tr>
                                            <td colSpan={3} className="py-8 text-center text-xs text-gray-400 font-sans">
                                                ไม่มีข้อมูลประเภทใบอนุญาต กรุณากดปุ่ม ➕ เพิ่มประเภทใหม่ หรือ 🌱 รีเซ็ต/ติดตั้งเริ่มต้น
                                            </td>
                                        </tr>
                                    ) : (
                                        licenseTypes.map((type) => (
                                            <tr key={type.id} className="hover:bg-slate-50/40 transition-colors">
                                                <td className="py-3.5 px-4 text-xs font-bold text-gray-500 font-sans">{type.id}</td>
                                                <td className="py-3.5 px-4 text-sm font-semibold text-gray-700 font-sans">{type.name}</td>
                                                <td className="py-3.5 px-4 text-xs text-right">
                                                    <div className="flex justify-end gap-1.5">
                                                        <button
                                                            onClick={() => handleOpenEdit(type)}
                                                            className="p-1 px-2.5 border border-gray-200 hover:border-brand hover:text-brand rounded-lg text-gray-500 hover:bg-teal-50/20 transition-all font-semibold font-sans text-xs cursor-pointer"
                                                        >
                                                            แก้ไข
                                                        </button>
                                                        <button
                                                            onClick={() => handleDelete(type.id)}
                                                            className="p-1 px-2.5 border border-gray-200 hover:border-red-500 hover:text-red-500 rounded-lg text-gray-500 hover:bg-red-50/20 transition-all font-semibold font-sans text-xs cursor-pointer"
                                                        >
                                                            ลบ
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {activeTab === 'trainings' && (
                    <div className="space-y-6">
                        <div className="flex justify-between items-center sm:flex-row flex-col gap-3">
                            <div>
                                <h3 className="text-sm font-bold text-gray-700 font-sans">
                                    รายการประเภทการฝึกอบรม (Training Types)
                                </h3>
                                <p className="text-xs text-gray-400 font-sans">
                                    รายการนี้จะทำหน้าที่แสดงเป็นตัวเลือกเมื่อทำการเพิ่ม/แก้ไข ประวัติการฝึกอบรมสัมมนา
                                </p>
                            </div>
                            <div className="flex gap-2 w-full sm:w-auto">
                                <button
                                    onClick={handleSeedTrainingDefaults}
                                    disabled={saveLoading}
                                    className="w-full sm:w-auto bg-teal-50 hover:bg-teal-100 text-brand border border-teal-200 py-2 px-3 rounded-xl text-xs font-semibold cursor-pointer transition-all flex items-center justify-center gap-1.5"
                                >
                                    🌱 รีเซ็ต/ติดตั้งเริ่มต้น
                                </button>
                                <button
                                    onClick={handleOpenAddTraining}
                                    className="w-full sm:w-auto bg-brand hover:bg-brand-hover text-white py-2 px-4.5 rounded-xl text-xs font-bold transition-all shadow-md shadow-teal-500/15 cursor-pointer flex items-center justify-center gap-1.5"
                                >
                                    ➕ เพิ่มประเภทใหม่
                                </button>
                            </div>
                        </div>

                        {/* Training Types Table */}
                        <div className="border border-gray-100 rounded-2xl overflow-hidden shadow-xs">
                            <table className="min-w-full divide-y divide-gray-100 text-left">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="py-3 px-4 text-xs font-bold text-gray-400 font-sans w-16">ID</th>
                                        <th className="py-3 px-4 text-xs font-bold text-gray-400 font-sans">ชื่อประเภทการฝึกอบรม</th>
                                        <th className="py-3 px-4 text-xs font-bold text-gray-400 font-sans w-32 text-right">การจัดการ</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-50">
                                    {trainingLoading ? (
                                        <tr>
                                            <td colSpan={3} className="py-8 text-center text-xs text-gray-400 font-sans">
                                                กำลังโหลดประเภทข้อมูล...
                                            </td>
                                        </tr>
                                    ) : trainingTypes.length === 0 ? (
                                        <tr>
                                            <td colSpan={3} className="py-8 text-center text-xs text-gray-400 font-sans">
                                                ไม่มีข้อมูลประเภทการฝึกอบรม กรุณากดปุ่ม ➕ เพิ่มประเภทใหม่ หรือ 🌱 รีเซ็ต/ติดตั้งเริ่มต้น
                                            </td>
                                        </tr>
                                    ) : (
                                        trainingTypes.map((type) => (
                                            <tr key={type.id} className="hover:bg-slate-50/40 transition-colors">
                                                <td className="py-3.5 px-4 text-xs font-bold text-gray-500 font-sans">{type.id}</td>
                                                <td className="py-3.5 px-4 text-sm font-semibold text-gray-700 font-sans">{type.name}</td>
                                                <td className="py-3.5 px-4 text-xs text-right">
                                                    <div className="flex justify-end gap-1.5">
                                                        <button
                                                            onClick={() => handleOpenEditTraining(type)}
                                                            className="p-1 px-2.5 border border-gray-200 hover:border-brand hover:text-brand rounded-lg text-gray-500 hover:bg-teal-50/20 transition-all font-semibold font-sans text-xs cursor-pointer"
                                                        >
                                                            แก้ไข
                                                        </button>
                                                        <button
                                                            onClick={() => handleDeleteTraining(type.id)}
                                                            className="p-1 px-2.5 border border-gray-200 hover:border-red-500 hover:text-red-500 rounded-lg text-gray-500 hover:bg-red-50/20 transition-all font-semibold font-sans text-xs cursor-pointer"
                                                        >
                                                            ลบ
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {activeTab === 'system' && (
                    <form onSubmit={handleSaveSystem} className="max-w-xl space-y-5">
                        <div className="space-y-1.5">
                            <label className="block text-sm font-semibold text-gray-700 font-sans">
                                ชื่อหัวข้อแอปพลิเคชันหลัก (App Title Name) *
                            </label>
                            <input
                                type="text"
                                required
                                value={appName}
                                onChange={(e) => setAppName(e.target.value)}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label className="block text-sm font-semibold text-gray-700 font-sans">
                                เวลาล็อกส่งมอบข้อมูลสำหรับหน่วยงาน (Daily Freeze Time Block) *
                            </label>
                            <input
                                type="text"
                                required
                                value={defaultFreezeTime}
                                onChange={(e) => setDefaultFreezeTime(e.target.value)}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none"
                                placeholder="เช่น 16:30"
                            />
                            <p className="text-xs text-gray-400 font-sans">
                                กำหนดเวลาให้ข้อมูลของระบบฝ่ายพยาบาลหยุดแสดงหรือคำนวณการเปลี่ยนแปลงรายวัน
                            </p>
                        </div>

                        <div className="space-y-1.5">
                            <label className="block text-sm font-semibold text-gray-700 font-sans">
                                อายุเซสชันบัญชีผู้ใช้ (Session Timeout) *
                            </label>
                            <select
                                value={sessionTimeout}
                                onChange={(e) => setSessionTimeout(e.target.value)}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-white"
                            >
                                <option value="15 นาที">15 นาที</option>
                                <option value="30 นาที">30 นาที</option>
                                <option value="1 ชั่วโมง">1 ชั่วโมง</option>
                                <option value="8 ชั่วโมง">8 ชั่วโมง</option>
                            </select>
                        </div>

                        <div className="space-y-1.5">
                            <label className="block text-sm font-semibold text-gray-700 font-sans">
                                ช่วงเวลาแจ้งเตือนล่วงก่อนใบประกอบวิชาชีพสิ้นอายุหน่วยงาน (Warning Threshold Days) *
                            </label>
                            <input
                                type="number"
                                required
                                min={1}
                                max={365}
                                value={warningThresholdDays}
                                onChange={(e) => setWarningThresholdDays(e.target.value)}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none focus:ring-4 focus:ring-teal-50"
                                placeholder="เช่น 30"
                            />
                            <p className="text-xs text-gray-400 font-sans">
                                จำนวนวันที่ต้องการส่งคำแจ้งเตือนล่วงหน้าทางข้อความ Telegram (เช่น 30 วันก่อนหมดสัญญาใบประกอบวิชาชีพ)
                            </p>
                        </div>

                        {/* 2FA Option */}
                        <div className="border-t border-gray-100 pt-5 space-y-4">
                            <h4 className="text-sm font-bold text-gray-800 font-sans flex items-center gap-1.5">
                                🔑 ระบบยืนยันตัวตนสองขั้นตอน (Two-Factor Authentication - 2FA)
                            </h4>
                            <div className="flex items-center justify-between bg-slate-50/50 p-4 border border-slate-100 rounded-2xl">
                                <div className="space-y-0.5">
                                    <span className="text-sm font-semibold text-gray-700 font-sans">เปิดปิดการใช้งาน Telegram OTP 2FA</span>
                                    <p className="text-xs text-gray-400 font-sans font-medium text-slate-400">
                                        เมื่อเปิดใช้งาน ผู้ใช้จะต้องยืนยันตัวตนด้วยรหัสสุ่ม 6 หลักผ่านบัญชี Telegram ที่ลงทะเบียนไว้ก่อนเข้าสู่ระบบ
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setEnable2FA(!enable2FA)}
                                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${enable2FA ? 'bg-brand' : 'bg-gray-200'}`}
                                >
                                    <span
                                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${enable2FA ? 'translate-x-5' : 'translate-x-0'}`}
                                    />
                                </button>
                            </div>
                        </div>


                        {/* Maintenance Mode Section */}
                        <div className="border-t border-gray-100 pt-5 space-y-4">
                            <h4 className="text-sm font-bold text-gray-800 font-sans flex items-center gap-1.5">
                                🚧 โหมดปรับปรุงระบบ (Maintenance Mode)
                            </h4>
                            <div className="flex items-center justify-between bg-slate-50/50 p-4 border border-slate-100 rounded-2xl">
                                <div className="space-y-0.5">
                                    <span className="text-sm font-semibold text-gray-700 font-sans">เปิดปิดโหมดปรับปรุงและแก้ไขระบบชั่วคราว</span>
                                    <p className="text-xs text-gray-400 font-sans">
                                        เมื่อเปิดใช้งาน ผู้ใช้ทั่วไปที่ไม่ใช่ Admin จะไม่สามารถใช้งานระบบแดชบอร์ดได้ และจะแสดงการแจ้งเตือน
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setMaintenanceMode(!maintenanceMode)}
                                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${maintenanceMode ? 'bg-brand' : 'bg-gray-200'}`}
                                >
                                    <span
                                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${maintenanceMode ? 'translate-x-5' : 'translate-x-0'}`}
                                    />
                                </button>
                            </div>

                            {maintenanceMode && (
                                <div className="space-y-1.5 animate-fadeIn">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans">
                                        ข้อความแจ้งเตือนผู้ใช้งาน (Maintenance Message)
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={maintenanceMessage}
                                        onChange={(e) => setMaintenanceMessage(e.target.value)}
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none"
                                        placeholder="เช่น ระบบกำลังอยู่ระหว่างการเพิ่มขีดความสามารถ คาดว่าจะกลับมาใช้งานได้ปกติเวลา 10:00 น."
                                    />
                                </div>
                            )}
                        </div>

                        <div className="pt-2">
                            <button
                                type="submit"
                                className="bg-brand hover:bg-brand-hover text-white py-2.5 px-6 rounded-xl text-sm font-bold transition-all shadow-md shadow-teal-500/15 cursor-pointer font-sans"
                            >
                                บันทึกการตั้งค่าระบบ
                            </button>
                        </div>
                    </form>
                )}

                {activeTab === 'info' && (
                    <div className="space-y-6">
                        <section className="bg-slate-50 border border-slate-100 rounded-3xl p-5">
                            <h4 className="text-sm font-bold text-gray-700 mb-3.5 font-sans">🖥️ ข้อมูลสิ่งแวดล้อมระบบนิเวศน์ (System Specs)</h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans text-gray-600">
                                <div className="space-y-1">
                                    <span className="text-gray-400">ชื่อแอป:</span>
                                    <p className="font-bold">Next.js Nursing Dashboard 16.2</p>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-gray-400">ฐานข้อมูล (App DB Dialect):</span>
                                    <p className="font-bold font-mono text-brand">MySQL v8.0+ (Drizzle-ORM)</p>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-gray-400">พอร์ตที่เข้าใช้งาน:</span>
                                    <p className="font-bold font-mono">5566</p>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-gray-400">เครือข่ายภายนอก (Dev Origins):</span>
                                    <p className="font-bold">อนุญาตเฉพาะ IP 172.168.0.252</p>
                                </div>
                            </div>
                        </section>

                        <section className="border border-gray-100 rounded-3xl p-5">
                            <h4 className="text-sm font-bold text-gray-700 mb-3.5 font-sans">📦 สถิติจำนวนข้อมูลฐานข้อมูลสะสม</h4>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                                <div className="p-3 bg-gray-50 rounded-2xl">
                                    <span className="text-[10px] text-gray-400 font-sans block uppercase">กลุ่มใบอนุญาต</span>
                                    <span className="text-lg font-black text-gray-700">{licenseTypes.length}</span>
                                </div>
                                <div className="p-3 bg-gray-50 rounded-2xl">
                                    <span className="text-[10px] text-gray-400 font-sans block uppercase">ระบบบุคลากร</span>
                                    <span className="text-lg font-black text-gray-700">ลื่นไหลปกติ</span>
                                </div>
                                <div className="p-3 bg-gray-50 rounded-2xl">
                                    <span className="text-[10px] text-gray-400 font-sans block uppercase">บริการ API</span>
                                    <span className="text-lg font-black text-brand">ONLINE</span>
                                </div>
                                <div className="p-3 bg-gray-50 rounded-2xl">
                                    <span className="text-[10px] text-gray-400 font-sans block uppercase">รุ่นระบบ</span>
                                    <span className="text-lg font-black text-gray-700 font-mono">2.1.0</span>
                                </div>
                            </div>
                        </section>
                    </div>
                )}

                {activeTab === 'logs' && (
                    <div className="space-y-6">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-50 p-4 border border-slate-100 rounded-2xl">
                            <div>
                                <h3 className="text-sm font-bold text-gray-700 font-sans">
                                    📜 บันทึกผู้ดูแลประวัติการเปลี่ยนแปลง (System Audit Logs)
                                </h3>
                                <p className="text-xs text-gray-400 font-sans mt-0.5">
                                    บันทึกทุกการสร้าง แก้ไข ลบ และการเปลี่ยนสถานะของบุคลากร ใบอนุญาต และการฝึกอบรม
                                </p>
                            </div>
                            <div className="flex items-center gap-3 w-full sm:w-auto">
                                <select
                                    value={logActionFilter}
                                    onChange={(e) => { setLogActionFilter(e.target.value); resetLogsPage(); }}
                                    className="bg-white border border-slate-200 text-slate-700 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-brand shadow-sm font-sans"
                                >
                                    <option value="all">การทำงานทั้งหมด</option>
                                    <option value="CREATE">CREATE (สร้าง)</option>
                                    <option value="UPDATE">UPDATE (แก้ไข)</option>
                                    <option value="DELETE">DELETE (ลบ)</option>
                                    <option value="SET">SET (ตั้งค่าระบบ)</option>
                                </select>
                                <input
                                    type="text"
                                    placeholder="ค้นตามผู้ใช้ หรือข้อมูล..."
                                    value={logSearchTerm}
                                    onChange={(e) => { setLogSearchTerm(e.target.value); resetLogsPage(); }}
                                    className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-semibold focus:border-brand outline-none transition-all shadow-sm font-sans placeholder-slate-400 w-full sm:w-52"
                                />
                            </div>
                        </div>

                        {/* Audit Logs Table */}
                        <div className="border border-slate-100 rounded-2xl overflow-hidden shadow-xs relative">
                            {logsLoading && (
                                <div className="absolute inset-0 bg-white/70 flex flex-col items-center justify-center z-10">
                                    <div className="w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin"></div>
                                    <span className="text-[11px] font-bold text-slate-500 font-sans mt-2">กำลังโหลดบันทึกระบบ...</span>
                                </div>
                            )}

                            <table className="min-w-full divide-y divide-slate-100 text-left text-xs font-sans">
                                <thead className="bg-slate-50/70">
                                    <tr className="text-slate-500 font-bold uppercase tracking-wider">
                                        <th className="py-3 px-4 w-44 font-sans font-bold">วัน/เวลาดำเนินการ</th>
                                        <th className="py-3 px-4 w-40 font-sans font-bold">ผู้กระทำ (Actor)</th>
                                        <th className="py-3 px-4 w-28 text-center font-sans font-bold">Action</th>
                                        <th className="py-3 px-4 w-32 font-sans font-bold">เป้าหมาย (Target)</th>
                                        <th className="py-3 px-4 font-sans font-bold">รายละเอียด (Details)</th>
                                        <th className="py-3 px-4 w-24 text-center font-sans font-bold">Ref ID</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-slate-50 text-slate-700">
                                    {(() => {
                                        const filteredLogs = systemLogs.filter((log: any) => {
                                            const matchesSearch =
                                                log.actor?.toLowerCase().includes(logSearchTerm.toLowerCase()) ||
                                                log.details?.toLowerCase().includes(logSearchTerm.toLowerCase()) ||
                                                log.target?.toLowerCase().includes(logSearchTerm.toLowerCase());
                                            const matchesAction = logActionFilter === 'all' || log.action === logActionFilter;
                                            return matchesSearch && matchesAction;
                                        });

                                        const totalCount = filteredLogs.length;
                                        const startIdx = (logsPage - 1) * logsPerPage;
                                        const paginated = filteredLogs.slice(startIdx, startIdx + logsPerPage);

                                        if (paginated.length === 0) {
                                            return (
                                                <tr>
                                                    <td colSpan={6} className="py-12 text-center text-slate-400 font-semibold font-sans">
                                                        ไม่พบข้อมูลบันทึกตามเงื่อนไขที่เลือก
                                                    </td>
                                                </tr>
                                            );
                                        }

                                        return (
                                            <>
                                                {paginated.map((log: any, idx: number) => {
                                                    let actionBadge = "bg-slate-150 text-slate-700";
                                                    if (log.action === 'CREATE') actionBadge = "bg-blue-50 text-blue-700 border border-blue-150";
                                                    if (log.action === 'UPDATE') actionBadge = "bg-orange-50 text-orange-700 border border-orange-150";
                                                    if (log.action === 'DELETE') actionBadge = "bg-red-50 text-red-700 border border-red-150";
                                                    if (log.action === 'SET') actionBadge = "bg-purple-50 text-purple-700 border border-purple-150";

                                                    return (
                                                        <tr key={log.id || idx} onClick={() => setSelectedSysLog(log)} className="hover:bg-slate-50/70 transition-colors cursor-pointer group">
                                                            <td className="py-3 px-4 whitespace-nowrap font-semibold text-slate-500 font-mono">
                                                                {log.createdAt ? new Date(log.createdAt).toLocaleString('th-TH', {
                                                                    timeZone: 'UTC',
                                                                    year: 'numeric', month: 'short', day: 'numeric',
                                                                    hour: '2-digit', minute: '2-digit', second: '2-digit'
                                                                }) : '-'}
                                                            </td>
                                                            <td className="py-3 px-4 whitespace-nowrap font-bold text-slate-800">
                                                                👤 {log.actor || 'System'}
                                                            </td>
                                                            <td className="py-3 px-4 text-center whitespace-nowrap">
                                                                <span className={`inline-flex px-2 py-0.5 rounded-md text-[9px] font-black uppercase font-sans tracking-wide ${actionBadge}`}>
                                                                    {log.action}
                                                                </span>
                                                            </td>
                                                            <td className="py-3 px-4 whitespace-nowrap font-semibold text-brand font-mono">
                                                                {log.target}
                                                            </td>
                                                            <td className="py-3 px-4 max-w-sm overflow-hidden text-ellipsis font-medium text-slate-655 font-sans leading-relaxed">
                                                                {log.details || '-'}
                                                            </td>
                                                            <td className="py-3 px-4 text-center font-mono font-semibold text-slate-400">
                                                                {log.refId || '-'}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                                {/* Pagination logic wrapper inside same grid */}
                                                {totalCount > logsPerPage && (
                                                    <tr>
                                                        <td colSpan={6} className="py-4 px-4 bg-slate-50/30">
                                                            <div className="flex items-center justify-between">
                                                                <span className="text-[10px] text-slate-400 font-bold font-sans">
                                                                    แสดง {startIdx + 1} - {Math.min(startIdx + logsPerPage, totalCount)} จาก {totalCount} บันทึกการทำงาน
                                                                </span>
                                                                <Pagination
                                                                    currentPage={logsPage}
                                                                    totalItems={totalCount}
                                                                    itemsPerPage={logsPerPage}
                                                                    onPageChange={setLogsPage}
                                                                />
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </>
                                        );
                                    })()}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* Create/Edit Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
                    <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-gray-100 transform duration-300 animate-slide-up">
                        <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-5">
                            <h3 className="text-base font-bold text-gray-800 font-sans">
                                {modalMode === 'add' ? '➕ เพิ่มประเภทใบอนุญาตใหม่' : '✏️ แก้ไขชื่อประเภทใบอนุญาต'}
                            </h3>
                            <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-700 text-lg cursor-pointer">✕</button>
                        </div>

                        <form onSubmit={handleSaveSubmit} className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-gray-700 font-sans">
                                    ชื่อประเภทใบอนุญาต (ไทย) *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={typeName}
                                    onChange={(e) => setTypeName(e.target.value)}
                                    placeholder="เช่น ใบประกาศบัตรผู้ช่วยพยาบาล (PN)"
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={saveLoading}
                                className="w-full bg-brand hover:bg-brand-hover disabled:bg-gray-200 disabled:cursor-not-allowed text-white py-2.5 rounded-xl text-xs font-bold transition-all shadow-md shadow-teal-500/15 cursor-pointer font-sans"
                            >
                                {saveLoading ? 'กำลังบันทึก...' : '💾 บันทึกข้อมูลประเภท'}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Training Create/Edit Modal */}
            {isTrainingModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
                    <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-gray-100 transform duration-300 animate-slide-up">
                        <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-5">
                            <h3 className="text-base font-bold text-gray-800 font-sans">
                                {trainingModalMode === 'add' ? '➕ เพิ่มประเภทการฝึกอบรมใหม่' : '✏️ แก้ไขชื่อประเภทการฝึกอบรม'}
                            </h3>
                            <button onClick={() => setIsTrainingModalOpen(false)} className="text-gray-400 hover:text-gray-700 text-lg cursor-pointer">✕</button>
                        </div>

                        <form onSubmit={handleSaveSubmitTraining} className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-gray-700 font-sans">
                                    ชื่อประเภทการฝึกอบรม (ไทย) *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={trainingTypeName}
                                    onChange={(e) => setTrainingTypeName(e.target.value)}
                                    placeholder="เช่น อบรมศึกษาดูงาน (Study Visit)"
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={saveLoading}
                                className="w-full bg-brand hover:bg-brand-hover disabled:bg-gray-200 disabled:cursor-not-allowed text-white py-2.5 rounded-xl text-xs font-bold transition-all shadow-md shadow-teal-500/15 cursor-pointer font-sans"
                            >
                                {saveLoading ? 'กำลังบันทึก...' : '💾 บันทึกข้อมูลประเภท'}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* System Log Details Modal */}
            {selectedSysLog && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
                    <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 transform duration-300 animate-slide-up">
                        <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-5">
                            <h3 className="text-base font-bold text-gray-800 font-sans">
                                🔍 รายละเอียดบันทึกการทำงานของระบบ
                            </h3>
                            <button onClick={() => setSelectedSysLog(null)} className="text-gray-400 hover:text-gray-700 text-lg cursor-pointer">✕</button>
                        </div>

                        <div className="space-y-4 text-sm font-sans text-left">
                            <div className="grid grid-cols-3 gap-2 border-b border-gray-50 pb-2">
                                <span className="font-semibold text-gray-500">ID บันทึก:</span>
                                <span className="col-span-2 font-mono text-gray-800">{selectedSysLog.id}</span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 border-b border-gray-50 pb-2">
                                <span className="font-semibold text-gray-500">เวลาบันทึก:</span>
                                <span className="col-span-2 text-gray-800">
                                    {selectedSysLog.createdAt ? new Date(selectedSysLog.createdAt).toLocaleString('th-TH', {
                                        timeZone: 'UTC',
                                        year: 'numeric', month: 'long', day: 'numeric',
                                        hour: '2-digit', minute: '2-digit', second: '2-digit'
                                    }) : '-'}
                                </span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 border-b border-gray-50 pb-2">
                                <span className="font-semibold text-gray-500">ผู้ทำรายการ (Actor):</span>
                                <span className="col-span-2 text-gray-800 font-bold">👤 {selectedSysLog.actor || 'System'}</span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 border-b border-gray-50 pb-2">
                                <span className="font-semibold text-gray-500">การกระทำ (Action):</span>
                                <span className="col-span-2">
                                    <span className={`inline-flex px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase font-sans tracking-wide bg-slate-100 text-slate-700`}>
                                        {selectedSysLog.action}
                                    </span>
                                </span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 border-b border-gray-50 pb-2">
                                <span className="font-semibold text-gray-500">เป้าหมาย (Target):</span>
                                <span className="col-span-2 text-brand font-mono font-semibold">{selectedSysLog.target}</span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 border-b border-gray-50 pb-2">
                                <span className="font-semibold text-gray-500">ID อ้างอิง (Ref ID):</span>
                                <span className="col-span-2 font-mono text-gray-800 font-semibold">{selectedSysLog.refId || '-'}</span>
                            </div>
                            <div className="space-y-1.5 pt-2">
                                <span className="block font-semibold text-gray-500">รายละเอียดเพิ่มเติม (Details):</span>
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-slate-700 whitespace-pre-wrap break-all max-h-48 overflow-y-auto leading-relaxed">
                                    {selectedSysLog.details || '-'}
                                </div>
                            </div>
                        </div>

                        <div className="mt-6 flex justify-end">
                            <button
                                onClick={() => setSelectedSysLog(null)}
                                className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer font-sans"
                            >
                                ปิดหน้าต่าง
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* License Type Deletion confirmation modal */}
            <SweetConfirm
                isOpen={confirmOpen}
                title="ยืนยันการลบประเภทใบอนุญาต"
                message="ยืนยันที่จะลบประเภทใบอนุญาตนี้ใช่หรือไม่? การลบนี้อาจส่งผลต่อการจับคู่หน้าจอใบประกอบวิชาชีพ"
                onConfirm={confirmDeleteLicenseType}
                onCancel={() => {
                    setConfirmOpen(false);
                    setLicenseTypeIdToDelete(null);
                }}
            />

            {/* Training Type Deletion confirmation modal */}
            <SweetConfirm
                isOpen={trainingConfirmOpen}
                title="ยืนยันการลบประเภทสัมมนา/อบรม"
                message="ยืนยันที่จะลบประเภทการฝึกอบรมนี้ใช่หรือไม่? การลบนี้อาจส่งผลต่อการแมปของประวัติการอบรม"
                onConfirm={confirmDeleteTrainingType}
                onCancel={() => {
                    setTrainingConfirmOpen(false);
                    setTrainingTypeIdToDelete(null);
                }}
            />
        </div>
    );
}
