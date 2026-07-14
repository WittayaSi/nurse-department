import React, { useState, useEffect } from 'react';
import { showToast } from './Toast';

/**
 * TrainingFormModalProps
 * Configuration interface settings for the TrainingFormModal component.
 */
interface TrainingFormModalProps {
    /** Toggle state controlling whether the modal window is shown / สถานะเปิด/ปิดโมดอล */
    isOpen: boolean;
    /** Defines whether modal adds a new training log or updates an existing one / โหมดการใส่ข้อมูล (เพิ่ม หรือ แก้ไข) */
    mode: 'add' | 'edit';
    /** Close request callback handler / ฟังก์ชันปิดโมดอล */
    onClose: () => void;
    /** Array list of standard training type options retrieved from the database / รายการประเภทเทรนนิ่งจากระบบฐานข้อมูล */
    dbTrainingTypes: any[];
    /** Pre-loaded training record details for edit mode / ข้อมูลการอบรมเดิมกรอกนำร่องเมื่อต้องการแก้ไข */
    initialTraining: any | null;
    /** Async submit handler for training object field values / ฟังก์ชันทำงานเมื่อเซฟและส่งบันทึกข้อมูลหลักสูตร */
    onSubmit: (fields: {
        courseName: string;
        institute: string;
        trainingDate: string;
        expiryDate: string;
        hours: number | string;
        cneu: number | string;
        trainingType: string;
        customTrainingType: string;
        cost: number | string;
        certificateFile: string;
        certificateName: string;
    }) => Promise<void>;
}

/**
 * TrainingFormModal
 * Reusable modal block rendering inputs to log training, seminars, and courses.
 * Includes score fields (CNEU credits, training hours, cost) and document attachment file-reader handlers.
 * 
 * โมดอลกรอกรายละเอียดข้อบันทึกอบรมสะสม CNEU พร้อมรองรับไฟล์แนบเกียรติบัตร
 */
export default function TrainingFormModal({
    isOpen,
    mode,
    onClose,
    dbTrainingTypes,
    initialTraining,
    onSubmit
}: TrainingFormModalProps) {
    // Form field states / ตัวเก็บค่าข้อมูลฟิลด์อินพุตในโมดอล
    const [courseName, setCourseName] = useState('');
    const [institute, setInstitute] = useState('');
    const [trainingDate, setTrainingDate] = useState('');
    const [expiryDate, setExpiryDate] = useState('');
    const [hours, setHours] = useState<number | string>('');
    const [cneu, setCneu] = useState<number | string>('');
    const [trainingType, setTrainingType] = useState('อบรมภายใน (In-house)');
    const [cost, setCost] = useState<number | string>('');
    // Base64 string payload of the uploaded certificate file / ไฟล์เกียรติบัตรแปลงรูปเป็น Base64
    const [certificateFile, setCertificateFile] = useState<string>(''); // Base64
    // Raw filename of the uploaded certificate file / ชื่อไฟล์ที่แนบ
    const [certificateName, setCertificateName] = useState<string>(''); // Filename
    const [customTrainingType, setCustomTrainingType] = useState('');
    const [saveLoading, setSaveLoading] = useState(false);


    useEffect(() => {
        if (isOpen) {
            if (mode === 'edit' && initialTraining) {
                setCourseName(initialTraining.courseName || '');
                setInstitute(initialTraining.institute || '');
                setTrainingDate(initialTraining.trainingDate || '');
                setExpiryDate(initialTraining.expiryDate || '');
                setHours(initialTraining.hours !== null && initialTraining.hours !== undefined ? initialTraining.hours : '');
                setCneu(initialTraining.cneu !== null && initialTraining.cneu !== undefined ? initialTraining.cneu : '');
                setCost(initialTraining.cost !== null && initialTraining.cost !== undefined ? initialTraining.cost : '');
                setCertificateFile(initialTraining.certificateFile || '');
                setCertificateName(initialTraining.certificateName || '');

                const matchedType = dbTrainingTypes.find(type => type.id === initialTraining.trainingTypeId || type.name === initialTraining.trainingType);
                if (matchedType && matchedType.name !== 'อื่นๆ') {
                    setTrainingType(matchedType.name);
                    setCustomTrainingType('');
                } else if (initialTraining.trainingType) {
                    setTrainingType('อื่นๆ');
                    setCustomTrainingType(initialTraining.trainingType);
                } else {
                    setTrainingType('อบรมภายใน (In-house)');
                    setCustomTrainingType('');
                }
            } else {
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
            }
        }
    }, [isOpen, mode, initialTraining, dbTrainingTypes]);

    if (!isOpen) return null;

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // 1. Course name trimming and check
        const cleanCourseName = courseName.trim();
        if (!cleanCourseName) {
            showToast('กรุณากรอกหลักสูตร/หัวข้อการอบรม', 'warning');
            return;
        }

        // 2. Training date trimming and check
        if (!trainingDate) {
            showToast('กรุณาระบุวันที่รับการอบรม', 'warning');
            return;
        }

        // 3. Hours validation: should be a non-negative number
        if (hours) {
            const parsedHours = Number(hours);
            if (isNaN(parsedHours) || parsedHours < 0) {
                showToast('จำนวนชั่วโมงต้องเป็นตัวเลขที่เป็นบวกหรือศูนย์', 'warning');
                return;
            }
        }

        // 4. CNEU validation: should be a non-negative number
        if (cneu) {
            const parsedCneu = Number(cneu);
            if (isNaN(parsedCneu) || parsedCneu < 0) {
                showToast('จำนวนหน่วยคะแนน CNEU ต้องเป็นตัวเลขที่เป็นบวกหรือศูนย์', 'warning');
                return;
            }
        }

        // 5. Cost validation: should be a non-negative number if entered
        if (cost) {
            const parsedCost = Number(cost);
            if (isNaN(parsedCost) || parsedCost < 0) {
                showToast('งบประมาณค่าใช้จ่ายต้องเป็นตัวเลขที่เป็นบวกหรือศูนย์', 'warning');
                return;
            }
        }

        // 6. Date range verification
        if (trainingDate && expiryDate) {
            const trDate = new Date(trainingDate);
            const expDate = new Date(expiryDate);
            if (expDate <= trDate) {
                showToast('วันหมดอายุการรับรองต้องอยู่หลังวันที่รับการอบรม', 'warning');
                return;
            }
        }

        setSaveLoading(true);
        try {
            await onSubmit({
                courseName: cleanCourseName,
                institute: institute.trim(),
                trainingDate,
                expiryDate,
                hours: hours ? String(Number(hours)) : '',
                cneu: cneu ? String(Number(cneu)) : '',
                trainingType,
                customTrainingType: customTrainingType.trim(),
                cost: cost ? String(Number(cost)) : '',
                certificateFile,
                certificateName
            });
        } finally {
            setSaveLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-100 transform duration-300 animate-slide-up">
                <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-5">
                    <h3 className="text-lg font-bold text-gray-800 font-sans">
                        {mode === 'add' ? '➕ เพิ่มบันทึกอบรมสัมมนา' : '✏️ แก้ไขบันทึกการอบรม'}
                    </h3>
                    <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-700 text-lg cursor-pointer">✕</button>
                </div>

                <form onSubmit={handleFormSubmit} className="space-y-4">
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
                            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none"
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
                            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none"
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
                            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none"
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
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none"
                            >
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
                            <div className="space-y-1.5 col-span-2 animate-fadeIn">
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
                            onClick={onClose}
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
    );
}
