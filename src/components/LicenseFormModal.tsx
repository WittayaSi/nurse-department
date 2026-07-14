import React, { useState, useEffect } from 'react';

interface LicenseFormModalProps {
    isOpen: boolean;
    mode: 'add' | 'edit';
    onClose: () => void;
    onSubmit: (fields: {
        licenseNo: string;
        licenseTypeId: number | string;
        customLicenseType: string;
        issueDate: string;
        expiryDate: string;
    }) => Promise<void>;
    availableTypes: any[];
    initialLicense?: any | null;
}

export default function LicenseFormModal({
    isOpen,
    mode,
    onClose,
    onSubmit,
    availableTypes,
    initialLicense
}: LicenseFormModalProps) {
    const [licenseNo, setLicenseNo] = useState('');
    const [licenseTypeId, setLicenseTypeId] = useState<number | string>('');
    const [customLicenseType, setCustomLicenseType] = useState('');
    const [issueDate, setIssueDate] = useState('');
    const [expiryDate, setExpiryDate] = useState('');
    const [saveLoading, setSaveLoading] = useState(false);

    // Initialize/Reset form states when open/close or initialLicense changes
    useEffect(() => {
        if (isOpen) {
            if (mode === 'edit' && initialLicense) {
                setLicenseNo(initialLicense.licenseNo || '');
                setLicenseTypeId(initialLicense.licenseTypeId || '');
                setCustomLicenseType('');
                setIssueDate(initialLicense.issueDate || '');
                setExpiryDate(initialLicense.expiryDate || '');
            } else {
                setLicenseNo('');
                setLicenseTypeId(availableTypes.length > 0 ? availableTypes[0].id : '');
                setCustomLicenseType('');
                setIssueDate('');
                setExpiryDate('');
            }
        }
    }, [isOpen, mode, initialLicense, availableTypes]);

    if (!isOpen) return null;

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaveLoading(true);
        try {
            await onSubmit({
                licenseNo,
                licenseTypeId,
                customLicenseType,
                issueDate,
                expiryDate
            });
        } finally {
            setSaveLoading(false);
        }
    };

    const otherType = availableTypes.find(t => t.name === 'อื่นๆ');
    const isOtherSelected = otherType && Number(licenseTypeId) === otherType.id;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-100 transform duration-300 animate-slide-up">
                <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-5">
                    <h3 className="text-lg font-bold text-gray-800 font-sans">
                        {mode === 'add' ? '➕ เพิ่มใบประกอบวิชาชีพใหม่' : '✏️ แก้ไขใบประกอบวิชาชีพ'}
                    </h3>
                    <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-700 text-lg cursor-pointer">✕</button>
                </div>

                <form onSubmit={handleFormSubmit} className="space-y-4">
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
                            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="block text-sm font-semibold text-gray-700 font-sans">
                            ประเภทใบอนุญาต *
                        </label>
                        <select
                            value={licenseTypeId}
                            onChange={(e) => setLicenseTypeId(Number(e.target.value))}
                            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none"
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

                    {isOtherSelected && (
                        <div className="space-y-1.5 animate-fadeIn">
                            <label className="block text-sm font-semibold text-gray-750 font-sans text-brand">
                                ระบุประเภทใบอนุญาตอื่นๆ *
                            </label>
                            <input
                                type="text"
                                required
                                value={customLicenseType}
                                onChange={(e) => setCustomLicenseType(e.target.value)}
                                placeholder="โปรดระบุประเภทใบอนุญาต"
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none"
                            />
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <label className="block text-sm font-semibold text-gray-770 font-sans">
                            วันที่ออกใบอนุญาต *
                        </label>
                        <input
                            type="date"
                            required
                            value={issueDate}
                            onChange={(e) => setIssueDate(e.target.value)}
                            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="block text-sm font-semibold text-gray-770 font-sans">
                            วันที่ใบประกอบหมดอายุ *
                        </label>
                        <input
                            type="date"
                            required
                            value={expiryDate}
                            onChange={(e) => setExpiryDate(e.target.value)}
                            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none"
                        />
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
