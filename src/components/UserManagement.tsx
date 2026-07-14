'use client';

import React, { useEffect, useState, useRef } from 'react';
import { dbClient } from '@/lib/db-client';
import Pagination from './Pagination';
import { usePagination } from '@/hooks/usePagination';

export default function UserManagement() {
    const [users, setUsers] = useState<any[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(false);
    const { currentPage, itemsPerPage, setCurrentPage, setItemsPerPage, resetPage } = usePagination(10);

    const [testingId, setTestingId] = useState<number | null>(null);
    const [toast, setToast] = useState<{ text: string; isError: boolean } | null>(null);

    useEffect(() => {
        fetchUsers();
    }, []);

    const showToast = (text: string, isError = false) => {
        setToast({ text, isError });
        setTimeout(() => setToast(null), 5000);
    };

    const fetchUsers = async () => {
        setLoading(true);
        try {
            const data = await dbClient.users.findMany();
            setUsers(data);
        } catch (e) {
            console.error(e);
            showToast('เกิดข้อผิดพลาดในการโหลดรายชื่อผู้ใช้', true);
        } finally {
            setLoading(false);
        }
    };

    const handleTestTelegramRow = async (userId: number) => {
        setTestingId(userId);
        try {
            const res = await fetch(`/api/cron/telegram-test?userId=${userId}`);
            const data = await res.json();
            if (data.success) {
                showToast('✅ เชื่อมต่อทดสอบสำเร็จแล้ว! ข้อความเตือนถูกส่งเข้า Telegram ของผู้ใช้รายนี้แล้วครับ');
            } else {
                showToast(`❌ ทดสอบล้มเหลว: ${data.error}`, true);
            }
        } catch (err: any) {
            showToast(`❌ เกิดข้อผิดพลาด: ${err.message}`, true);
        } finally {
            setTestingId(null);
        }
    };

    const filteredUsers = users.filter((u) =>
        u.fullname.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.username.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const prevSearchQuery = useRef(searchQuery);
    // Reset to page 1 when search changes only
    useEffect(() => {
        if (prevSearchQuery.current !== searchQuery) {
            prevSearchQuery.current = searchQuery;
            resetPage();
        }
    }, [searchQuery, resetPage]);

    const paginatedUsers = filteredUsers.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    );

    return (
        <div className="bg-white rounded-3xl p-6 shadow-xs border border-gray-100 relative flex flex-col h-full overflow-hidden">

            {/* Toast Notification */}
            {toast && (
                <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-4 rounded-2xl shadow-lg border animate-bounce ${toast.isError
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}>
                    <span className="text-lg">{toast.isError ? '❌' : '🎉'}</span>
                    <span className="text-sm font-semibold font-sans">{toast.text}</span>
                </div>
            )}

            {/* Loading overlay */}
            {loading && (
                <div className="absolute inset-0 bg-white/60 backdrop-blur-xs rounded-3xl z-40 flex items-center justify-center">
                    <div className="w-12 h-12 border-4 border-brand border-t-transparent rounded-full animate-spin"></div>
                </div>
            )}

            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-gray-100">
                <div>
                    <h2 className="text-xl font-bold font-sans text-gray-800 flex items-center gap-2">
                        👤 รายชื่อผู้ใช้งานระบบ
                    </h2>
                    <p className="text-xs text-gray-400 font-sans mt-0.5">
                        ข้อมูลบัญชีผู้ใช้งานจากระบบบุคคลกลาง (HosOffice) — แสดงผลอย่างเดียว (Read-Only)
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <span className="bg-amber-50 text-amber-600 border border-amber-200 text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1.5">
                        🔒 Read-Only จากระบบ HosOffice
                    </span>
                    <button
                        onClick={fetchUsers}
                        className="bg-gray-100 hover:bg-gray-200 text-gray-600 py-2 px-3 rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer font-sans"
                    >
                        🔄 รีเฟรช
                    </button>
                </div>
            </div>

            {/* Search filter */}
            <div className="mb-5">
                <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="🔍 ค้นหาชื่อพนักงาน หรือ Username..."
                    className="w-full sm:max-w-xs px-4 py-2.5 rounded-xl border border-gray-200 focus:border-brand focus:outline-none text-sm transition-all focus:ring-4 focus:ring-teal-50 placeholder-gray-400"
                />
            </div>

            {/* Table grid */}
            <div className="overflow-auto rounded-2xl border border-gray-100 flex-1 min-h-0">
                <table className="w-full border-collapse text-left text-sm font-sans min-w-[700px]">
                    <thead>
                        <tr className="border-b border-gray-100 text-gray-400 font-semibold bg-gray-50">
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">#</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">ชื่อ-นามสกุล</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">Username</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">สิทธิ์การเข้าใช้งาน</th>
                            <th className="sticky top-0 z-10 bg-table-header py-3 px-4">การแจ้งเตือน Telegram</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                        {paginatedUsers.length === 0 ? (
                            <tr>
                                <td colSpan={5} className="py-10 text-center text-gray-400">
                                    ไม่พบข้อมูลผู้ใช้งานระบบ
                                </td>
                            </tr>
                        ) : (
                            paginatedUsers.map((user, idx) => (
                                <tr key={user.id} className="hover:bg-gray-50/50 transition-colors">
                                    <td className="py-3 px-4 text-gray-400 font-mono">{(currentPage - 1) * itemsPerPage + idx + 1}</td>
                                    <td className="py-3 px-4 font-bold text-gray-700">{user.fullname}</td>
                                    <td className="py-3 px-4 font-mono text-gray-500">{user.username}</td>
                                    <td className="py-3 px-4">
                                        {user.role === 'admin' && (
                                            <span className="bg-accent-purple/10 text-accent-purple border border-accent-purple/20 text-xs font-bold px-2.5 py-0.5 rounded-full uppercase">
                                                Admin 👑
                                            </span>
                                        )}
                                        {user.role === 'head' && (
                                            <span className="bg-accent-blue/10 text-accent-blue border border-accent-blue/20 text-xs font-bold px-2.5 py-0.5 rounded-full">
                                                {user.isDepHead ? 'หัวหน้ากลุ่มงาน 🩺' : 'Head (ตึก) 🩺'}
                                            </span>
                                        )}
                                        {user.role === 'nurse' && (
                                            <span className="bg-brand/10 text-brand border border-brand/20 text-xs font-bold px-2.5 py-0.5 rounded-full">
                                                Staff Nurse 👩‍⚕️
                                            </span>
                                        )}
                                    </td>
                                    <td className="py-3 px-4">
                                        {user.hasTelegram ? (
                                            <div className="flex items-center gap-2">
                                                <span className="bg-emerald-50 text-emerald-600 border border-emerald-200 text-xs font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 font-sans">
                                                    📲 พร้อมใช้งาน
                                                </span>
                                                <button
                                                    onClick={() => handleTestTelegramRow(user.id)}
                                                    disabled={testingId === user.id}
                                                    className="bg-sky-50 hover:bg-sky-100 disabled:opacity-50 text-sky-600 border border-sky-200 hover:border-sky-300 text-xs font-bold px-2.5 py-0.5 rounded-full flex items-center gap-0.5 cursor-pointer font-sans transition-all"
                                                    title="คลิกส่งข้อความแจ้งเตือนทดสอบเข้าแชตทันที"
                                                >
                                                    {testingId === user.id ? '⏳ รอนิด' : '⚡ ทดสอบบอต'}
                                                </button>
                                            </div>
                                        ) : (
                                            <span className="bg-gray-50 text-gray-400 border border-gray-200 text-xs font-bold px-2.5 py-0.5 rounded-full font-sans">
                                                ❌ ยังไม่ได้ลงทะเบียน
                                            </span>
                                        )}
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Pagination */}
            <Pagination
                currentPage={currentPage}
                totalItems={filteredUsers.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={setItemsPerPage}
            />

            {/* Info note */}
            {/* <div className="mt-4 bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-600 font-sans flex items-start gap-2">
                <span className="text-base">ℹ️</span>
                <span>การเพิ่ม ลบ หรือแก้ไขบัญชีผู้ใช้งาน กรุณาดำเนินการผ่านระบบบุคคลกลาง (HosOffice) โดยตรง ข้อมูลจะอัปเดตในหน้านี้โดยอัตโนมัติ</span>
            </div> */}
        </div>
    );
}
