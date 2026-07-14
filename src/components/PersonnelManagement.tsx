import React, { useEffect, useState, useRef } from 'react';
import { dbClient } from '@/lib/db-client';
import SweetConfirm from './SweetAlert';
import Pagination from './Pagination';
import { usePagination } from '@/hooks/usePagination';
import { useAuth } from '@/context/AuthContext';
import { showToast } from '@/components/Toast';
import { validateAndCompressImage } from '@/lib/image-utils';

export default function PersonnelManagement() {
    const { currentUser, currentPersonnel } = useAuth();
    const [personnel, setPersonnel] = useState<any[]>([]);
    const [users, setUsers] = useState<any[]>([]);
    const [licenses, setLicenses] = useState<any[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(false);
    const [saveLoading, setSaveLoading] = useState(false);

    // URL Query Pagination Hook
    const { currentPage, itemsPerPage, setCurrentPage, setItemsPerPage, resetPage } = usePagination(10);

    // Modal control
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
    const [selectedP, setSelectedP] = useState<any | null>(null);

    // Form Fields
    const [staffId, setStaffId] = useState('');
    const [userId, setUserId] = useState<number | ''>('');
    const [fullname, setFullname] = useState('');
    const [nickname, setNickname] = useState('');
    const [photo, setPhoto] = useState<string | null>(null);
    const [age, setAge] = useState<number | ''>('');
    const [birthdate, setBirthdate] = useState('');
    const [gender, setGender] = useState('หญิง');
    const [generation, setGeneration] = useState('Gen Y');
    const [phone, setPhone] = useState('');
    const [specialty, setSpecialty] = useState('');
    const [employmentPosition, setEmploymentPosition] = useState('พยาบาลวิชาชีพปฏิบัติการ');
    const [employmentUnit, setEmploymentUnit] = useState('ICU');
    const [employmentType, setEmploymentType] = useState('ไม่ระบุ');
    const [employmentStart, setEmploymentStart] = useState('');
    const [isCivilServant, setIsCivilServant] = useState(false);

    // Lock condition for Base DB fields (always read-only)
    const isBaseFieldDisabled = true;

    useEffect(() => {
        fetchData();
    }, []);

    const getLicenseStatus = (pStaffId: string) => {
        const staffLicenses = licenses.filter(lic => lic.staffId === pStaffId);
        if (staffLicenses.length === 0) {
            return { text: 'ไม่มีใบประกอบวิชาชีพ', color: 'bg-red-50 text-red-700 border-red-100/60 font-semibold' };
        }

        // Find license with minimum days left (closest to expiration / already expired)
        let minDays = Infinity;
        const today = new Date();

        staffLicenses.forEach(lic => {
            const exp = new Date(lic.expiryDate);
            const diff = exp.getTime() - today.getTime();
            const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
            if (days < minDays) {
                minDays = days;
            }
        });

        if (minDays <= 0) {
            return {
                text: `หมดอายุแล้ว (${Math.abs(minDays)} วัน)`,
                color: 'bg-red-105 text-status-error border-red-200 font-bold'
            };
        } else if (minDays <= 90) {
            return {
                text: `เหลือ ${minDays} วัน (ใกล้หมด)`,
                color: 'bg-amber-100 text-amber-800 border-amber-200 font-bold animate-pulse'
            };
        } else {
            return {
                text: `เหลือ ${minDays} วัน`,
                color: 'bg-teal-50 text-teal-800 border-teal-100/60 font-semibold'
            };
        }
    };

    const fetchData = async () => {
        setLoading(true);
        try {
            const pData = await dbClient.personnel.findMany();
            const uData = await dbClient.users.findMany();
            const lData = await dbClient.licenses.findMany();
            // Filter by ward if user is a Head of Ward (and not the division head)
            let filteredP = pData;
            if (currentUser?.role === 'head' && !currentUser?.isDepHead && currentPersonnel) {
                filteredP = pData.filter((p: any) => p.employmentUnit === currentPersonnel.employmentUnit);
            }
            setPersonnel(filteredP);
            setUsers(uData);
            setLicenses(lData);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleOpenAdd = () => {
        setModalMode('add');
        setSelectedP(null);
        setStaffId('');
        setUserId('');
        setFullname('');
        setNickname('');
        setPhoto(null);
        setAge('');
        setBirthdate('');
        setGender('หญิง');
        setGeneration('Gen Y');
        setPhone('');
        setSpecialty('ทั่วไป');
        setEmploymentPosition('พยาบาลวิชาชีพปฏิบัติการ');
        setEmploymentUnit('ICU');
        setEmploymentType('ไม่ระบุ');
        setEmploymentStart('ยังไม่กำหนด');
        setIsCivilServant(false);
        setIsModalOpen(true);
    };

    const handleOpenEdit = (p: any) => {
        setModalMode('edit');
        setSelectedP(p);
        setStaffId(p.staffId);
        setUserId(p.userId || '');
        setFullname(p.fullname);
        setNickname(p.nickname || '');
        setPhoto(p.photo || null);
        setAge(p.age || '');
        setBirthdate(p.birthdate || '');
        setGender(p.gender || 'หญิง');
        setGeneration(p.generation || 'Gen Y');
        setPhone(p.phone || '');
        setSpecialty(p.specialty || 'ทั่วไป');
        setEmploymentPosition(p.employmentPosition || 'พยาบาลวิชาชีพปฏิบัติการ');
        setEmploymentUnit(p.employmentUnit || 'ICU');
        setEmploymentType(p.employmentType || 'ไม่ระบุ');
        setEmploymentStart(p.employmentStart || 'ยังไม่กำหนด');
        setIsCivilServant(p.isCivilServant || false);
        setIsModalOpen(true);
    };

    const handleUserChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
        const val = e.target.value;
        const uId = val ? Number(val) : '';
        setUserId(uId);

        if (uId) {
            // Find base personnel details linked to this user in base DB
            const existing = await dbClient.personnel.findUniqueByUserId(Number(uId));
            const usr = users.find(u => u.id === uId);
            if (existing) {
                // Pre-populate with base records
                setStaffId(existing.staffId || '');
                setFullname(existing.fullname || '');
                setAge(existing.age || '');
                setBirthdate(existing.birthdate || '');
                setGender(existing.gender || 'หญิง');
                setGeneration(existing.generation || 'Gen Y');
                setPhone(existing.phone || '');
                setEmploymentPosition(existing.employmentPosition || 'พยาบาลวิชาชีพปฏิบัติการ');
                setEmploymentUnit(existing.employmentUnit || 'ICU');
                setEmploymentType(existing.employmentType || 'ไม่ระบุ');
                setEmploymentStart(existing.employmentStart || 'ยังไม่กำหนด');
                setIsCivilServant(existing.isCivilServant || false);
                setNickname(existing.nickname || '');
                setPhoto(existing.photo || null);
                setSpecialty(existing.specialty || 'ทั่วไป');
            } else if (usr) {
                // Preheat default base values for new link from Base DB as requested by user
                // e.g. Staff ID generated automatically: STAFF01
                setStaffId(`STAFF${usr.id.toString().padStart(2, '0')}`);
                setFullname(usr.fullname);
                setAge(28);
                setBirthdate('1998-01-01');
                setGender('หญิง');
                setGeneration('Gen Y');
                setPhone('080-000-0000');
                setEmploymentPosition('พยาบาลวิชาชีพปฏิบัติการ');
                setEmploymentUnit('ICU');
                setEmploymentType('ไม่ระบุ');
                setEmploymentStart('ยังไม่กำหนด');
                setIsCivilServant(false);
                setNickname('');
                setPhoto(null);
                setSpecialty('ทั่วไป');
            }
        } else {
            // Reset to default empty values
            setStaffId('');
            setFullname('');
            setAge('');
            setBirthdate('');
            setGender('หญิง');
            setGeneration('Gen Y');
            setPhone('');
            setEmploymentPosition('พยาบาลวิชาชีพปฏิบัติการ');
            setEmploymentUnit('ICU');
            setEmploymentType('ไม่ระบุ');
            setEmploymentStart('ยังไม่กำหนด');
            setIsCivilServant(false);
            setNickname('');
            setPhoto(null);
            setSpecialty('ทั่วไป');
        }
    };

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            try {
                const compressedDataUrl = await validateAndCompressImage(file, {
                    maxSizeMB: 5,
                    maxWidth: 300,
                    maxHeight: 300,
                    quality: 0.7
                });
                setPhoto(compressedDataUrl);
            } catch (err: any) {
                showToast(err.message || 'เกิดข้อผิดพลาดในการประมวลผลรูปภาพ', 'error');
                e.target.value = ''; // Reset file input
            }
        }
    };

    const handleSaveSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaveLoading(true);

        if (!userId) {
            showToast('กรุณาเลือกบัญชีผู้ใช้ Base DB เพื่อดึงข้อมูลประวัติบุคลากร', 'warning');
            setSaveLoading(false);
            return;
        }

        if (!staffId.trim()) {
            showToast('กรุณากรอกรหัสบุคลากร', 'warning');
            setSaveLoading(false);
            return;
        }

        try {
            const fields = {
                staffId: staffId.trim().toUpperCase(),
                userId: userId ? Number(userId) : null,
                fullname: fullname.trim(),
                nickname: nickname.trim() || null,
                photo: photo,
                age: age ? Number(age) : null,
                birthdate: birthdate || null,
                gender: gender,
                generation: generation,
                phone: phone.trim() || null,
                specialty: specialty.trim() || 'ทั่วไป',
                employmentPosition: employmentPosition,
                employmentUnit: employmentUnit,
                employmentStart: employmentStart,
                isCivilServant: isCivilServant
            };

            if (modalMode === 'add') {
                const exist = personnel.find(p => p.staffId.toLowerCase() === staffId.trim().toLowerCase());
                if (exist) {
                    showToast('รหัสบุคลากรนี้มีอยู่ในระบบแล้ว', 'warning');
                    setSaveLoading(false);
                    return;
                }
                await dbClient.personnel.create(fields);
            } else {
                await dbClient.personnel.update(selectedP.id, fields);
            }

            fetchData();
            showToast('บันทึกข้อมูลบุคลากรเรียบร้อย', 'success');
            setTimeout(() => {
                setIsModalOpen(false);
                setSaveLoading(false);
            }, 1200);
        } catch (err) {
            showToast('เกิดข้อผิดพลาดในการบันทึกข้อมูล', 'error');
            setSaveLoading(false);
        }
    };



    const filteredP = personnel.filter((p) =>
        p.fullname.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.staffId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.nickname && p.nickname.toLowerCase().includes(searchQuery.toLowerCase()))
    );

    const prevSearchQuery = useRef(searchQuery);
    // Reset pagination to page 1 on search filter change
    useEffect(() => {
        if (prevSearchQuery.current !== searchQuery) {
            prevSearchQuery.current = searchQuery;
            resetPage();
        }
    }, [searchQuery, resetPage]);

    const paginatedP = filteredP.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    );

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
                        🩺 จัดการประวัติและข้อมูลบุคลากร
                    </h2>
                    <p className="text-xs text-gray-400 font-sans mt-0.5">
                        จัดการโปรไฟล์ ข้อมูลเฉพาะทาง และรายละเอียดการทำงานของบุคลากร (ข้อมูลประวัติหลักจาก HosOffice จะถูกล็อกการแก้ไข)
                    </p>
                </div>
            </div>

            {/* Filter and search */}
            <div className="mb-5">
                <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="🔍 ค้นหารหัส, ชื่อ-สกุล หรือชื่อเล่นพนักงาน..."
                    className="w-full sm:max-w-xs px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand focus:outline-none text-sm transition-all focus:ring-4 focus:ring-teal-50 placeholder-gray-400"
                />
            </div>

            {/* Table grid */}
            <div className="overflow-auto rounded-2xl border border-gray-100 flex-1 min-h-0">
                <table className="w-full border-collapse text-left text-sm font-sans min-w-[900px]">
                    <thead>
                        <tr className="border-b border-gray-100 text-gray-400 font-semibold bg-gray-50">
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">รูปถ่าย</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">ชื่อ-นามสกุล</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">เพศ/อายุ</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">Generation</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">ตำแหน่ง/หน่วยงาน/การจ้าง</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">ความเชี่ยวชาญพิเศษ</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">ใบประกอบวิชาชีพ</th>
                            {(currentUser?.role === 'admin' || currentUser?.role === 'head') && (
                                <th className="sticky top-0 z-10 bg-table-header py-3 px-4 text-center">การจัดการ</th>
                            )}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                        {paginatedP.length === 0 ? (
                            <tr>
                                <td colSpan={(currentUser?.role === 'admin' || currentUser?.role === 'head') ? 8 : 7} className="py-10 text-center text-gray-400">
                                    ไม่พบรหัสหรือประวัติบุคลากรพยาบาลในตาราง
                                </td>
                            </tr>
                        ) : (
                            paginatedP.map((p) => (
                                <tr key={p.id} className="hover:bg-gray-55/50 transition-colors">
                                    <td className="py-3 px-4">
                                        {p.photo ? (
                                            <img
                                                src={p.photo}
                                                alt={p.fullname}
                                                loading="lazy"
                                                className="w-10 h-10 rounded-full object-cover border border-gray-100"
                                            />
                                        ) : (
                                            <div className="w-10 h-10 rounded-full bg-teal-50 border border-teal-100 flex items-center justify-center text-xs font-bold text-brand font-sans select-none">
                                                {(() => {
                                                    const parts = (p.fullname || '').trim().split(/\s+/);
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
                                    </td>
                                    <td className="py-3 px-4">
                                        <span className="font-bold text-gray-800">{p.fullname}</span>
                                        {p.nickname && <span className="text-gray-400 text-xs ml-1.5 font-medium">({p.nickname})</span>}
                                    </td>
                                    <td className="py-3 px-4 text-gray-500">
                                        {p.gender || '-'} / {p.age ? `${p.age} ปี` : '-'}
                                    </td>
                                    <td className="py-3 px-4">
                                        {p.generation === 'Gen Z' && <span className="bg-status-orange/10 text-status-orange text-xs font-semibold px-2 py-0.5 rounded-full">Gen Z</span>}
                                        {p.generation === 'Gen Y' && <span className="bg-accent-blue/10 text-accent-blue text-xs font-semibold px-2 py-0.5 rounded-full">Gen Y</span>}
                                        {p.generation === 'Gen X' && <span className="bg-brand/10 text-brand text-xs font-semibold px-2 py-0.5 rounded-full">Gen X</span>}
                                        {p.generation === 'Baby Boomer' && <span className="bg-accent-purple/10 text-accent-purple text-xs font-semibold px-2 py-0.5 rounded-full text-white">Boomer</span>}
                                        {p.generation === 'Gen Alpha' && <span className="bg-status-lime/10 text-status-lime text-xs font-semibold px-2 py-0.5 rounded-full text-teal-850">Alpha</span>}
                                        {p.generation === 'Gen Beta' && <span className="bg-accent-violet/10 text-accent-violet text-xs font-semibold px-2 py-0.5 rounded-full text-accent-violet">Beta</span>}
                                    </td>
                                    <td className="py-3 px-4">
                                        <div className="text-gray-700 font-medium text-xs">{p.employmentPosition}</div>
                                        <div className="flex flex-col gap-0.5 mt-0.5">
                                            <span className="text-gray-400 text-[10px] font-semibold">{p.employmentUnit}</span>
                                            <span className="inline-block text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-100/60 w-fit">{p.employmentType || 'ไม่ระบุ'}</span>
                                        </div>
                                    </td>
                                    <td className="py-3 px-4 text-gray-500">{p.specialty || 'ทั่วไป'}</td>
                                    <td className="py-3 px-4">
                                        {(() => {
                                            const licStatus = getLicenseStatus(p.staffId);
                                            return (
                                                <span className={`inline-block text-[10px] px-2.5 py-1 rounded-full border ${licStatus.color}`}>
                                                    {licStatus.text}
                                                </span>
                                            );
                                        })()}
                                    </td>
                                    {(currentUser?.role === 'admin' || currentUser?.role === 'head') && (
                                        <td className="py-3 px-4 text-center">
                                            <div className="flex gap-1 justify-center">
                                                <button
                                                    onClick={() => handleOpenEdit(p)}
                                                    className="p-2 border border-gray-200 hover:border-brand hover:text-brand rounded-xl text-gray-500 hover:bg-brand/5 transition-all text-xs"
                                                >
                                                    ✏️
                                                </button>
                                            </div>
                                        </td>
                                    )}
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Pagination Controls */}
            <Pagination
                currentPage={currentPage}
                totalItems={filteredP.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={setItemsPerPage}
            />

            {/* Edit / Add Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs overflow-y-auto">
                    <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-gray-100 my-8 max-h-[85vh] flex flex-col overflow-hidden">
                        <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-5 shrink-0">
                            <h3 className="text-lg font-bold text-gray-800 font-sans">
                                {modalMode === 'add' ? '➕ เพิ่มประวัติบุคลากรใหม่' : '✏️ แก้ไขประวัติบุคลากร'}
                            </h3>
                            <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-700 text-lg cursor-pointer">✕</button>
                        </div>

                        <form onSubmit={handleSaveSubmit} className="flex-1 overflow-y-auto space-y-5 pr-1.5 scrollbar-thin">
                            {/* Photo upload section (Editable) */}
                            <div className="flex items-center gap-4 bg-gray-50/50 p-4 rounded-2xl border border-gray-100">
                                <div className="relative">
                                    {photo ? (
                                        <img src={photo} alt="Preview" className="w-16 h-16 rounded-full object-cover border" />
                                    ) : (
                                        <div className="w-16 h-16 rounded-full bg-teal-50 border flex items-center justify-center text-2xl">📸</div>
                                    )}
                                    <input
                                        type="file"
                                        accept="image/*"
                                        onChange={handlePhotoUpload}
                                        className="absolute inset-0 opacity-0 cursor-pointer"
                                    />
                                </div>
                                <div>
                                    <h4 className="text-sm font-semibold text-gray-700 font-sans">รูปถ่ายข้าราชการ/พยาบาล</h4>
                                    <p className="text-xs text-gray-400 font-sans mt-0.5">กดที่กล้องเพื่ออัปโหลดไฟล์ (.jpg, .png)</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                {/* Account link */}
                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans">เชื่อมสิทธิ์บัญชีผู้ใช้ Base DB {modalMode === 'edit' && <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1 py-0.5 rounded border border-amber-100">🔒ล็อก</span>}</label>
                                    <select
                                        disabled={modalMode === 'edit'}
                                        value={userId}
                                        onChange={handleUserChange}
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm bg-white disabled:bg-gray-100 disabled:text-gray-400"
                                    >
                                        <option value="">-- ไม่เชื่อมโยงบัญชีผู้ใช้ --</option>
                                        {users.map(u => (
                                            <option key={u.id} value={u.id}>{u.fullname} ({u.username})</option>
                                        ))}
                                    </select>
                                </div>

                                {/* Staff ID */}
                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans flex items-center gap-1">
                                        รหัสพนักงาน (Staff ID) {isBaseFieldDisabled && <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1 py-0.5 rounded border border-amber-100">🔒ล็อก</span>}
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        disabled={isBaseFieldDisabled}
                                        value={staffId}
                                        onChange={(e) => setStaffId(e.target.value)}
                                        placeholder="เช่น PEDS01"
                                        className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:border-brand text-sm disabled:bg-gray-100 disabled:text-gray-400"
                                    />
                                </div>

                                {/* Name */}
                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans flex items-center gap-1">
                                        ชื่อ - สกุล {isBaseFieldDisabled && <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1 py-0.5 rounded border border-amber-100">🔒ล็อก</span>}
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        disabled={isBaseFieldDisabled}
                                        value={fullname}
                                        onChange={(e) => setFullname(e.target.value)}
                                        placeholder="เช่น นายมะละกอ นามสมมุติ"
                                        className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:border-brand text-sm disabled:bg-gray-100 disabled:text-gray-400"
                                    />
                                </div>

                                {/* Nickname (Editable) */}
                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans">ชื่อเล่น</label>
                                    <input
                                        type="text"
                                        value={nickname}
                                        onChange={(e) => setNickname(e.target.value)}
                                        placeholder="เช่น กอ"
                                        className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:border-brand text-sm"
                                    />
                                </div>

                                {/* Age */}
                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans flex items-center gap-1">
                                        อายุ (ปี) {isBaseFieldDisabled && <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1 py-0.5 rounded border border-amber-100">🔒ล็อก</span>}
                                    </label>
                                    <input
                                        type="number"
                                        disabled={isBaseFieldDisabled}
                                        value={age}
                                        onChange={(e) => setAge(e.target.value === '' ? '' : Number(e.target.value))}
                                        placeholder="เช่น 23"
                                        className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:border-brand text-sm disabled:bg-gray-100 disabled:text-gray-400"
                                    />
                                </div>

                                {/* Birthdate */}
                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans flex items-center gap-1">
                                        วันเดือนปีเกิด {isBaseFieldDisabled && <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1 py-0.5 rounded border border-amber-100">🔒ล็อก</span>}
                                    </label>
                                    <input
                                        type="date"
                                        disabled={isBaseFieldDisabled}
                                        value={birthdate}
                                        onChange={(e) => setBirthdate(e.target.value)}
                                        className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:border-brand text-sm disabled:bg-gray-100 disabled:text-gray-400"
                                    />
                                </div>

                                {/* Gender */}
                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans flex items-center gap-1">
                                        เพศ {isBaseFieldDisabled && <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1 py-0.5 rounded border border-amber-100">🔒ล็อก</span>}
                                    </label>
                                    <select
                                        disabled={isBaseFieldDisabled}
                                        value={gender}
                                        onChange={(e) => setGender(e.target.value)}
                                        className="w-full px-4 py-2 rounded-xl border border-gray-200 text-sm bg-white disabled:bg-gray-100 disabled:text-gray-400"
                                    >
                                        <option value="ชาย">ชาย</option>
                                        <option value="หญิง">หญิง</option>
                                        <option value="อื่นๆ">อื่นๆ</option>
                                    </select>
                                </div>

                                {/* Phone */}
                                <div className="space-y-1.5">
                                    <label className="block text-sm font-semibold text-gray-700 font-sans flex items-center gap-1">
                                        เบอร์โทรศัพท์ {isBaseFieldDisabled && <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1 py-0.5 rounded border border-amber-100">🔒ล็อก</span>}
                                    </label>
                                    <input
                                        type="text"
                                        disabled={isBaseFieldDisabled}
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        placeholder="เช่น 0631822363"
                                        className="w-full px-4 py-2 rounded-xl border border-gray-200 text-sm disabled:bg-gray-100 disabled:text-gray-400"
                                    />
                                </div>
                            </div>

                            {/* Gen choices */}
                            <div className="space-y-2">
                                <label className="block text-sm font-semibold text-gray-700 font-sans flex items-center gap-1">
                                    Generation {isBaseFieldDisabled && <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1 py-0.5 rounded border border-amber-100">🔒ล็อก</span>}
                                </label>
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                                    {['Baby Boomer', 'Gen X', 'Gen Y', 'Gen Z', 'Gen Alpha', 'Gen Beta'].map((gen) => (
                                        <button
                                            key={gen}
                                            disabled={isBaseFieldDisabled}
                                            type="button"
                                            onClick={() => setGeneration(gen)}
                                            className={`py-2 px-3 rounded-xl border text-center text-[10px] sm:text-xs font-bold font-sans cursor-pointer transition-all disabled:opacity-60 disabled:cursor-not-allowed ${generation === gen
                                                ? 'bg-brand text-white border-brand'
                                                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                                                }`}
                                        >
                                            {gen}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Specialty (Editable) */}
                            <div className="space-y-1.5">
                                <label className="block text-sm font-semibold text-gray-700 font-sans">ความเชี่ยวชาญเฉพาะทาง (Specialty & Competency)</label>
                                <input
                                    type="text"
                                    value={specialty}
                                    onChange={(e) => setSpecialty(e.target.value)}
                                    placeholder="เช่น การช่วยชีพขั้นสูง (ACLS), วิกฤตบำบัดทารกแรกเกิด"
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm"
                                />
                            </div>

                            {/* Employment */}
                            <div className="border-t border-gray-150 pt-4 space-y-4">
                                <h4 className="text-sm font-bold text-gray-800 font-sans">💼 รายละเอียดการจ้างงาน (ล็อกข้อมูลเมื่อเชื่อมโยง HosOffice)</h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                        <label className="text-xs font-semibold text-gray-650 font-sans">ตำแหน่งงาน</label>
                                        <input
                                            type="text"
                                            disabled={true}
                                            value={employmentPosition}
                                            className="w-full px-4 py-2 rounded-xl border text-sm bg-gray-100 text-gray-400 font-sans"
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <label className="text-xs font-semibold text-gray-650 font-sans">หอผู้ป่วย / หน่วยงาน</label>
                                        <input
                                            type="text"
                                            disabled={true}
                                            value={employmentUnit}
                                            className="w-full px-4 py-2 rounded-xl border text-sm bg-gray-100 text-gray-400 font-sans"
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <label className="text-xs font-semibold text-gray-650 font-sans flex items-center gap-1">
                                            วันที่เริ่มเข้าทำงาน {isBaseFieldDisabled && <span className="text-[10px] font-bold">🔒</span>}
                                        </label>
                                        <input
                                            type="text"
                                            disabled={true}
                                            value={employmentStart}
                                            className="w-full px-4 py-2 rounded-xl border text-sm bg-gray-100 text-gray-400 font-sans"
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <label className="text-xs font-semibold text-gray-650 font-sans">ประเภทการจ้าง</label>
                                        <input
                                            type="text"
                                            disabled={true}
                                            value={employmentType}
                                            className="w-full px-4 py-2 rounded-xl border text-sm bg-gray-100 text-gray-400"
                                        />
                                    </div>

                                    <div className="flex items-end pb-2">
                                        <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 font-sans select-none cursor-pointer disabled:opacity-60">
                                            <input
                                                type="checkbox"
                                                disabled={isBaseFieldDisabled}
                                                checked={isCivilServant}
                                                onChange={(e) => setIsCivilServant(e.target.checked)}
                                                className="w-4 h-4 rounded text-brand cursor-pointer disabled:cursor-not-allowed"
                                            />
                                            ข้าราชการพลเรือน
                                        </label>
                                    </div>
                                </div>
                            </div>

                            <div className="flex gap-3 pt-4 border-t border-gray-100 justify-end">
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
                                    className="px-5 py-2.5 text-sm bg-brand hover:bg-brand-hover text-white font-bold rounded-xl shadow-md hover:ring-4 hover:ring-teal-100 cursor-pointer flex items-center gap-1.5"
                                >
                                    {saveLoading && (
                                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                    )}
                                    {modalMode === 'add' ? 'บันทึกประวัติ' : 'อัปเดตประวัติ'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

        </div>
    );
}
