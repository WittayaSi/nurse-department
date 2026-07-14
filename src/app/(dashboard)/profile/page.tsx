'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';
import { dbClient } from '@/lib/db-client';
import { showToast } from '@/components/Toast';
import { validateAndCompressImage } from '@/lib/image-utils';

export default function ProfilePage() {
    const { currentUser, currentPersonnel, refreshPersonnel } = useAuth();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [nickname, setNickname] = useState(currentPersonnel?.nickname || '');
    const [specialty, setSpecialty] = useState(currentPersonnel?.specialty || '');
    const [profilePhoto, setProfilePhoto] = useState<string | null>(currentPersonnel?.photo || null);
    const [profileLoading, setProfileLoading] = useState(false);

    useEffect(() => {
        if (currentPersonnel) {
            setNickname(currentPersonnel.nickname || '');
            setSpecialty(currentPersonnel.specialty || '');
            setProfilePhoto(currentPersonnel.photo || null);
        }
    }, [currentPersonnel]);

    if (!currentUser || !currentPersonnel) return null;

    const handleProfileSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setProfileLoading(true);
        try {
            await dbClient.personnel.update(currentPersonnel.id, {
                nickname: nickname.trim() || null,
                specialty: specialty.trim() || 'ทั่วไป',
                photo: profilePhoto
            });
            await refreshPersonnel();
            showToast('บันทึกข้อมูลส่วนตัวเรียบร้อย', 'success');
        } catch (e) {
            showToast('เกิดข้อผิดพลาดในการบันทึกข้อมูล', 'error');
        } finally {
            setProfileLoading(false);
        }
    };

    const handleProfilePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            try {
                const compressedDataUrl = await validateAndCompressImage(file, {
                    maxSizeMB: 5,
                    maxWidth: 300,
                    maxHeight: 300,
                    quality: 0.7
                });
                setProfilePhoto(compressedDataUrl);
            } catch (err: any) {
                showToast(err.message || 'เกิดข้อผิดพลาดในการประมวลผลรูปภาพ', 'error');
                e.target.value = ''; // Reset file input
            }
        }
    };

    return (
        <div className="overflow-y-auto flex-1 min-h-0 pr-1 pb-10">
            {/* Header */}
            <div className="border-b border-gray-150 pb-4 mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div>
                    <h2 className="text-xl font-bold font-sans text-gray-800 flex items-center gap-2">
                        👤 ข้อมูลส่วนตัวผู้ใช้งาน (My Profile)
                    </h2>
                    <p className="text-xs text-gray-400 font-sans mt-0.5">
                        ตรวจสอบรหัสพนักงาน สังกัด และปรับปรุงรายละเอียดข้อมูลส่วนตัวของท่านในระบบ
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left Side: Avatar Card */}
                <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-xs flex flex-col items-center justify-center text-center space-y-4 group">
                    <div className="relative cursor-pointer" onClick={() => fileInputRef.current?.click()}>
                        <div className="w-28 h-28 rounded-full overflow-hidden border-2 border-gray-100 shadow-md group-hover:scale-105 transition-all duration-300 relative group/photo">
                            {profilePhoto ? (
                                <img src={profilePhoto} alt="Avatar" className="w-full h-full object-cover" />
                            ) : (
                                <div className="w-full h-full bg-slate-50 flex items-center justify-center text-4xl text-slate-400">👩‍⚕️</div>
                            )}
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center text-white opacity-0 group-hover/photo:opacity-100 transition-opacity duration-200 text-xs font-semibold gap-1">
                                <span>เปลี่ยนรูป</span> 📸
                            </div>
                        </div>
                        <input type="file" ref={fileInputRef} accept="image/*" onChange={handleProfilePhotoUpload} className="hidden" />
                    </div>

                    <div className="space-y-1.5 w-full">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${currentPersonnel.employmentType === 'ข้าราชการ'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : currentPersonnel.employmentType === 'ลูกจ้างประจำ'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}>
                            {currentPersonnel.employmentType === 'ข้าราชการ' ? '🎖️' : '🟢'} {currentPersonnel.employmentType || 'พนักงานทั่วไป'}
                        </span>
                        <h3 className="text-lg font-black text-gray-800 font-sans">{currentPersonnel.fullname}</h3>
                        <p className="text-xs text-gray-400 font-sans">
                            สังกัดกลุ่มการพยาบาล โรงพยาบาลท่าสองยาง
                        </p>
                    </div>
                </div>

                {/* Right Side: Form and Metadata */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Editable Form */}
                    <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-xs">
                        <h3 className="text-sm font-bold text-gray-800 font-sans mb-4 flex items-center gap-1.5">
                            ✍️ ข้อมูลที่แก้ไขได้ (Editable Profile Info)
                        </h3>

                        <form onSubmit={handleProfileSave} className="space-y-5">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div className="space-y-1.5">
                                    <label className="block text-xs font-bold text-gray-500 font-sans">ชื่อเล่นพนักงาน (Nickname)</label>
                                    <input
                                        type="text"
                                        value={nickname}
                                        onChange={(e) => setNickname(e.target.value)}
                                        placeholder="เช่น พิม, นนท์"
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none transition-colors"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="block text-xs font-bold text-gray-500 font-sans">ความเชี่ยวชาญเฉพาะด้าน (Specialty)</label>
                                    <input
                                        type="text"
                                        value={specialty}
                                        onChange={(e) => setSpecialty(e.target.value)}
                                        placeholder="เช่น ICU, กุมารเวชศาสตร์, ฝังเข็ม"
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand text-sm focus:outline-none transition-colors"
                                    />
                                </div>
                            </div>

                            <div className="flex justify-end pt-2">
                                <button
                                    type="submit"
                                    disabled={profileLoading}
                                    className="px-6 py-2.5 bg-brand hover:bg-brand-hover text-white font-bold rounded-xl text-sm shadow-md hover:shadow-lg cursor-pointer transition-all flex items-center gap-1.5 font-sans"
                                >
                                    {profileLoading && <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>}
                                    บันทึกการตั้งค่าโปรไฟล์
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* Locked Metadata Section */}
                    <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-xs">
                        <h3 className="text-sm font-bold text-gray-800 font-sans mb-4 flex items-center gap-1.5">
                            🔒 ข้อมูลทางการของบุคลากร (Registered Office Info)
                        </h3>

                        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">

                            {/* Ward */}
                            <div className="bg-slate-50/50 p-4 border border-slate-100 rounded-2xl flex flex-col justify-center space-y-1">
                                <span className="text-[10px] uppercase font-bold text-gray-400 font-sans">สังกัดหอผู้ป่วย</span>
                                <span className="text-sm font-bold text-emerald-800">{currentPersonnel.employmentUnit}</span>
                            </div>

                            {/* Phone */}
                            <div className="bg-slate-50/50 p-4 border border-slate-100 rounded-2xl flex flex-col justify-center space-y-1">
                                <span className="text-[10px] uppercase font-bold text-gray-400 font-sans">เบอร์โทรศัพท์</span>
                                <span className="text-sm font-bold text-gray-700">{currentPersonnel.phone || 'ไม่ระบุ'}</span>
                            </div>

                            {/* Birthdate */}
                            <div className="bg-slate-50/50 p-4 border border-slate-100 rounded-2xl flex flex-col justify-center space-y-1">
                                <span className="text-[10px] uppercase font-bold text-gray-400 font-sans">วันเกิด (Birthdate)</span>
                                <span className="text-sm font-bold text-gray-700">{currentPersonnel.birthdate || 'ไม่ระบุ'}</span>
                            </div>

                            {/* Age */}
                            <div className="bg-slate-50/50 p-4 border border-slate-100 rounded-2xl flex flex-col justify-center space-y-1">
                                <span className="text-[10px] uppercase font-bold text-gray-400 font-sans">อายุปัจจุบัน</span>
                                <span className="text-sm font-bold text-gray-700">{currentPersonnel.age ? `${currentPersonnel.age} ปี` : 'ไม่ระบุ'}</span>
                            </div>

                            {/* Gender */}
                            <div className="bg-slate-50/50 p-4 border border-slate-100 rounded-2xl flex flex-col justify-center space-y-1">
                                <span className="text-[10px] uppercase font-bold text-gray-400 font-sans">เพศ</span>
                                <span className="text-sm font-bold text-gray-700">{currentPersonnel.gender || 'ไม่ระบุ'}</span>
                            </div>
                        </div>

                        <p className="mt-4 text-[10px] text-gray-400 font-sans leading-relaxed flex items-center gap-1.5 pl-0.5">
                            ⚠️ หากมีข้อมูลใดในกล่องข้อมูลพนักงานที่ไม่ถูกต้อง กรุณาติดต่อหัวหน้าฝ่ายการพยาบาลเพื่อดำเนินการแก้ไขในระบบฐานข้อมูล HosOffice
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
