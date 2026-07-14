import React, { useState, useEffect } from 'react';
import { dbClient } from '@/lib/db-client';

interface WardPromptViewProps {
    currentUser: any;
    onSuccess: (personnel?: any) => void;
}

const getUnitDisplayName = (unit: string) => {
    switch (unit) {
        case 'ICU': return 'ICU (วิกฤตผู้ป่วยหนัก)';
        case 'PEDS': return 'PEDS (ตึกเด็ก / กุมารเวชกรรม)';
        case 'MED': return 'MED (ตึกผู้ใหญ่ / อายุรกรรม)';
        case 'SURG': return 'SURG (ตึกศัลยกรรม)';
        case 'OBGYN': return 'OBGYN (ห้องคลอด / สูตินรีเวช)';
        case 'ER': return 'ER (ห้องฉุกเฉิน)';
        case 'OPD': return 'OPD (ผู้ป่วยนอก)';
        case 'IPD': return 'IPD (ผู้ป่วยในทั่วไป)';
        default: return unit;
    }
};

export default function WardPromptView({ currentUser, onSuccess }: WardPromptViewProps) {
    const [hasBaseRecord, setHasBaseRecord] = useState(false);
    const [personnelId, setPersonnelId] = useState<number | null>(null);

    // Form Fields (Base DB fields - Read Only if hasBaseRecord is true)
    const [staffId, setStaffId] = useState('');
    const [fullname, setFullname] = useState('');
    const [age, setAge] = useState<number | ''>('');
    const [birthdate, setBirthdate] = useState('');
    const [gender, setGender] = useState('หญิง');
    const [generation, setGeneration] = useState('Gen Y');
    const [phone, setPhone] = useState('');
    const [employmentPosition, setEmploymentPosition] = useState('พยาบาลวิชาชีพปฏิบัติการ');
    const [employmentUnit, setEmploymentUnit] = useState('ICU');
    const [employmentStart, setEmploymentStart] = useState('');
    const [isCivilServant, setIsCivilServant] = useState(false);

    // App Specific Fields (Editable)
    const [nickname, setNickname] = useState('');
    const [photo, setPhoto] = useState<string | null>(null);
    const [specialty, setSpecialty] = useState('ทั่วไป');

    const [loading, setLoading] = useState(false);
    const [checking, setChecking] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        loadBasePersonnel();
    }, [currentUser]);

    const loadBasePersonnel = async () => {
        if (!currentUser) return;
        setChecking(true);
        try {
            // Find matching personnel by userId
            const p = await dbClient.personnel.findUniqueByUserId(currentUser.id);
            if (p) {
                setHasBaseRecord(true);
                setPersonnelId(p.id);
                setStaffId(p.staffId || '');
                setFullname(p.fullname || currentUser.fullname || '');
                setAge(p.age || '');
                setBirthdate(p.birthdate || '');
                setGender(p.gender || 'หญิง');
                setGeneration(p.generation || 'Gen Y');
                setPhone(p.phone || '');
                setSpecialty(p.specialty || 'ทั่วไป');
                setEmploymentPosition(p.employmentPosition || 'พยาบาลวิชาชีพปฏิบัติการ');
                setEmploymentUnit(p.employmentUnit || 'ICU');
                setEmploymentStart(p.employmentStart || 'ยังไม่กำหนด');
                setIsCivilServant(p.isCivilServant || false);
                setNickname(p.nickname || '');
                setPhoto(p.photo || null);
            } else {
                // No personnel record yet. Set default username info and mock base records
                setFullname(currentUser.fullname || '');
                setStaffId(`STAFF${currentUser.id}`);
                setAge(28);
                setBirthdate('1998-01-01');
                setGender('หญิง');
                setGeneration('Gen Y');
                setPhone('080-000-0000');
                setEmploymentPosition('พยาบาลวิชาชีพปฏิบัติการ');
                setEmploymentUnit('ICU');
                setEmploymentStart('ยังไม่กำหนด');
                setIsCivilServant(false);
                setHasBaseRecord(false);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setChecking(false);
        }
    };

    const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                setPhoto(reader.result as string);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        if (!staffId.trim()) {
            setError('กรุณาระบุรหัสบุคลากร');
            setLoading(false);
            return;
        }

        try {
            if (hasBaseRecord && personnelId !== null) {
                // Update only the app-specific fields on the existing base personnel record
                await dbClient.personnel.update(personnelId, {
                    nickname: nickname.trim() || null,
                    photo: photo,
                    specialty: specialty
                });
            } else {
                // Create new personnel record (safeguard)
                await dbClient.personnel.create({
                    staffId: staffId.trim().toUpperCase(),
                    userId: currentUser.id,
                    fullname: fullname.trim(),
                    nickname: nickname.trim() || null,
                    photo: photo,
                    age: age ? Number(age) : null,
                    birthdate: birthdate || null,
                    gender: gender,
                    generation: generation,
                    phone: phone.trim() || null,
                    specialty: specialty,
                    employmentPosition: employmentPosition,
                    employmentUnit: employmentUnit,
                    employmentStart: employmentStart,
                    isCivilServant: isCivilServant
                });
            }

            onSuccess();
        } catch (err) {
            setError('เกิดข้อผิดพลาดในการลงทะเบียนอุปกรณ์');
        } finally {
            setLoading(false);
        }
    };

    if (checking) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-surface-bg">
                <div className="w-10 h-10 border-4 border-brand border-t-transparent rounded-full animate-spin"></div>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-surface-bg p-4 relative overflow-hidden py-12">
            <div className="bg-white rounded-3xl w-full max-w-2xl p-8 shadow-xl border border-gray-100 animate-slide-up">

                <div className="flex flex-col items-center mb-6 text-center border-b border-gray-100 pb-5">
                    <div className="text-4xl mb-2">📝</div>
                    <h2 className="text-2xl font-bold text-gray-800 font-sans">
                        ข้อมูลการลงทะเบียนครั้งแรก
                    </h2>
                    <p className="text-sm text-gray-500 mt-1 font-sans">
                        สวัสดีคุณ <span className="font-semibold text-brand">{fullname}</span> โปรดกรอกข้อมูลส่วนตัวเพิ่มเติมสำหรับเริ่มใช้งานระบบฝ่ายการพยาบาล
                    </p>
                </div>

                {error && (
                    <div className="bg-red-50 text-red-500 border border-red-200 text-sm px-4 py-3 rounded-2xl mb-6">
                        ⚠️ {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-6">

                    {/* Photo upload section */}
                    <div className="flex items-center gap-4 bg-gray-50/50 p-4 rounded-xl border border-gray-100">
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
                            <h4 className="text-sm font-semibold text-gray-700 font-sans">รูปถ่ายหน้าตรงโรงพยาบาล</h4>
                            <p className="text-xs text-gray-400 font-sans mt-0.5">กดทีกล้องเพื่ออัปโหลดไฟล์ (.jpg, .png)</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {/* Nickname (Editable) */}
                        <div className="space-y-1.5">
                            <label className="block text-sm font-semibold text-gray-700 font-sans">
                                😊 ชื่อเล่น (เรียกใช้ในตึก)
                            </label>
                            <input
                                type="text"
                                value={nickname}
                                onChange={(e) => setNickname(e.target.value)}
                                placeholder="เช่น xxx"
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand focus:outline-none text-sm transition-all focus:ring-4 focus:ring-teal-50"
                            />
                        </div>

                        {/* Age */}
                        <div className="space-y-1.5">
                            <label className="block text-sm font-semibold text-gray-700 font-sans flex items-center gap-1">
                                🎂 อายุ (ปี) <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1 py-0.5 rounded border border-amber-100">🔒 ล็อก</span>
                            </label>
                            <input
                                type="number"
                                disabled={true}
                                value={age}
                                onChange={(e) => setAge(e.target.value === '' ? '' : Number(e.target.value))}
                                placeholder="เช่น 23"
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm disabled:bg-gray-100 disabled:text-gray-400"
                            />
                        </div>

                        {/* Birthdate */}
                        <div className="space-y-1.5">
                            <label className="block text-sm font-semibold text-gray-700 font-sans flex items-center gap-1">
                                📅 วันเดือนปีเกิด <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1 py-0.5 rounded border border-amber-100">🔒 ล็อก</span>
                            </label>
                            <input
                                type="date"
                                disabled={true}
                                value={birthdate}
                                onChange={(e) => setBirthdate(e.target.value)}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm disabled:bg-gray-100 disabled:text-gray-400"
                            />
                        </div>

                        {/* Gender */}
                        <div className="space-y-1.5">
                            <label className="block text-sm font-semibold text-gray-700 font-sans flex items-center gap-1">
                                🚻 เพศ <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1 py-0.5 rounded border border-amber-100">🔒 ล็อก</span>
                            </label>
                            <select
                                disabled={true}
                                value={gender}
                                onChange={(e) => setGender(e.target.value)}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm bg-white disabled:bg-gray-100 disabled:text-gray-400"
                            >
                                <option value="ชาย">ชาย</option>
                                <option value="หญิง">หญิง</option>
                                <option value="อื่นๆ">อื่นๆ</option>
                            </select>
                        </div>

                        {/* Phone */}
                        <div className="space-y-1.5">
                            <label className="block text-sm font-semibold text-gray-700 font-sans flex items-center gap-1">
                                📱 เบอร์โทรศัพท์ <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1 py-0.5 rounded border border-amber-100">🔒 ล็อก</span>
                            </label>
                            <input
                                type="text"
                                disabled={true}
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="เช่น 0631822363"
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm disabled:bg-gray-100 disabled:text-gray-400"
                            />
                        </div>

                        {/* Specialty (Editable) */}
                        <div className="space-y-1.5 md:col-span-2">
                            <label className="block text-sm font-semibold text-gray-700 font-sans">
                                💡 ความเชี่ยวชาญเฉพาะด้าน (Specialty & Competency)
                            </label>
                            <input
                                type="text"
                                value={specialty}
                                onChange={(e) => setSpecialty(e.target.value)}
                                placeholder="เช่น ACLS, เครื่องช่วยหายใจระดับสูง, Critical Care"
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm"
                            />
                        </div>
                    </div>

                    {/* HR employment details list */}
                    <div className="space-y-4 border-t border-gray-150 pt-4">
                        <h3 className="text-sm font-bold text-gray-800 font-sans flex items-center gap-1.5">
                            💼 ข้อมูลทางการจ้างงานโรงพยาบาล (ดึงอัตโนมัติจาก Base DB - ล็อกแก้ไข)
                        </h3>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans">
                            <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                                <span className="text-gray-400 block mb-0.5">ตำแหน่งปฏิบัติงาน</span>
                                <span className="font-bold text-gray-700">{employmentPosition}</span>
                            </div>
                            <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                                <span className="text-gray-400 block mb-0.5">หอผู้ป่วย / สังกัด</span>
                                <span className="font-bold text-brand">{getUnitDisplayName(employmentUnit)}</span>
                            </div>
                            <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                                <span className="text-gray-400 block mb-0.5">วันที่เริ่มเข้าทำงาน</span>
                                <span className="font-bold text-gray-700">{employmentStart || 'ยังไม่กำหนด'}</span>
                            </div>
                            <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 flex items-center gap-2">
                                <div>
                                    <span className="text-gray-400 block mb-0.5">สถานะข้าราชการ</span>
                                    <span className="font-bold text-gray-700">{isCivilServant ? '🎖️ ข้าราชการพลเรือน' : 'พนักงาน/ลูกจ้าง'}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full mt-4 py-3 bg-brand text-white hover:bg-brand-hover rounded-xl font-bold font-sans tracking-wide transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-85 text-sm"
                    >
                        {loading && (
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        )}
                        ลงทะเบียนเริ่มเข้าใช้งานระบบ ➡️
                    </button>
                </form>
            </div>
        </div>
    );
}
