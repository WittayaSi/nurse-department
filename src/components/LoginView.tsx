import React, { useState } from 'react';
import { dbClient } from '@/lib/db-client';

interface LoginViewProps {
    onLoginSuccess: (user: any) => void;
}

export default function LoginView({ onLoginSuccess }: LoginViewProps) {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [rememberMe, setRememberMe] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        // Add loading delay to mock real hospital network lag
        await new Promise((resolve) => setTimeout(resolve, 800));

        try {
            const user = await dbClient.users.findUnique(username, password);
            if (user) {
                onLoginSuccess(user);
            } else {
                setError('ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง');
            }
        } catch (err) {
            setError('เกิดข้อผิดพลาดในการเชื่อมต่อระบบ');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-accent-purple via-brand/80 to-accent-blue p-4 relative overflow-hidden">
            {/* Decorative floating blurred bubbles */}
            <div className="absolute top-[-10%] left-[-10%] w-96 h-96 rounded-full bg-white/10 blur-3xl"></div>
            <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 rounded-full bg-black/10 blur-3xl"></div>

            <div className="bg-white rounded-3xl w-full max-w-md p-8 shadow-2xl border border-white/20 relative z-10 transition-all">
                <div className="flex flex-col items-center mb-8">
                    {/* Hospital Logo Emoji container */}
                    <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-brand to-status-lime flex items-center justify-center shadow-lg shadow-teal-500/20 mb-4 transform hover:scale-105 transition-transform duration-300">
                        <span className="text-4xl">🏥</span>
                    </div>
                    <h2 className="text-2xl font-extrabold text-brand tracking-tight font-sans text-center">
                        กลุ่มการพยาบาล
                    </h2>
                    <p className="text-xs text-gray-500 mt-1 uppercase tracking-wider font-semibold font-sans">
                        โรงพยาบาลท่าสองยาง
                    </p>
                </div>

                <div className="bg-blue-50/70 border border-blue-105/45 text-blue-700 text-xs font-semibold font-sans px-4 py-3 rounded-2xl mb-6 flex items-start gap-2.5">
                    <span className="text-sm select-none">💡</span>
                    <div>
                        เข้าใช้งานระบบโดยใช้ Username และ Password เดียวกันกับระบบ HosOffice
                    </div>
                </div>

                {error && (
                    <div className="bg-red-50 text-red-500 border border-red-200 text-sm px-4 py-3 rounded-2xl mb-6 flex items-center gap-2 animate-shake">
                        <span>❌</span> {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="space-y-1.5">
                        <label className="block text-sm font-semibold text-gray-700 font-sans" htmlFor="username">
                            👤 Username
                        </label>
                        <input
                            id="username"
                            type="text"
                            required
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            placeholder="กรอก Username"
                            className="w-full px-4 py-3 rounded-2xl border border-gray-200 focus:border-brand focus:outline-none text-sm transition-all focus:ring-4 focus:ring-teal-100 placeholder-gray-400 bg-gray-50/50"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="block text-sm font-semibold text-gray-700 font-sans" htmlFor="password">
                            🔒 Password
                        </label>
                        <input
                            id="password"
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="กรอก Password"
                            className="w-full px-4 py-3 rounded-2xl border border-gray-200 focus:border-brand focus:outline-none text-sm transition-all focus:ring-4 focus:ring-teal-100 placeholder-gray-400 bg-gray-50/50"
                        />
                    </div>

                    <div className="flex items-center justify-between py-1 text-sm">
                        <label className="flex items-center gap-2 text-gray-600 font-sans select-none cursor-pointer">
                            <input
                                type="checkbox"
                                checked={rememberMe}
                                onChange={(e) => setRememberMe(e.target.checked)}
                                className="w-4 h-4 rounded-sm border-gray-300 text-brand focus:ring-brand cursor-pointer"
                            />
                            จดจำฉันไว้ในระบบ
                        </label>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3.5 bg-gradient-to-r from-brand to-accent-blue text-white hover:from-brand-hover hover:to-accent-blue-hover rounded-2xl font-bold font-sans tracking-wide transition-all shadow-lg hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-teal-100 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-85"
                    >
                        {loading ? (
                            <>
                                <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                กำลังเข้าระบบ...
                            </>
                        ) : (
                            <>
                                เข้าสู่ระบบ ➡️
                            </>
                        )}
                    </button>
                </form>

                <div className="mt-8 text-center text-xs text-gray-400 leading-relaxed font-sans">
                    &copy; 2026 THA SONG YANG HOSPITAL. All Rights Reserved.<br />
                    Developed for Nursing Department Database Management System
                </div>
            </div>
        </div>
    );
}
