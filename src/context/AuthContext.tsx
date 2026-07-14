'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { dbClient } from '@/lib/db-client';

/**
 * AuthContextType
 * Defines the core structure, methods and state values exposed by the AuthContext provider.
 * โครงสร้างข้อมูลและฟังก์ชันที่ส่งออกผ่านระบบบริบทการยืนยันตัวตน (Authentication Context)
 */
interface AuthContextType {
    /** Stored user credentials (id, username, loginTime) / ข้อมูลบัญชีผู้ใช้ปัจจุบันที่ล็อกอินผ่านระบบ */
    currentUser: any | null;
    /** Connected detailed nurse personnel record / ข้อมูลโปรไฟล์พยาบาลที่ผูกกับบัญชีผู้ใช้เพื่อแสดงตึก/สังกัด */
    currentPersonnel: any | null;
    /** Loading status when pulling states on boot/refresh / สถานะกำลังดึงหรือรีเฟรชข้อมูลเซสชัน */
    loading: boolean;
    /** Triggers authentication login event payload / ฟังก์ชันสำหรับล็อกอิน */
    login: (user: any) => Promise<void>;
    /** Ends current login session and clears client storage / ฟังก์ชันล้างข้อมูลออกจากเซลชันและล็อกเอาต์ */
    logout: () => void;
    /** Refreshes currentPersonnel profile properties / คิวรีอัปเดตประวัติหน้าตึกเมื่อมีการเปลี่ยนแปลประวัติ */
    refreshPersonnel: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

/**
 * useAuth
 * Custom hook to easily access login status and session actions.
 * ฮุกช่วยเข้าถึงสิทธิ์ล็อกอินและข้อมูลผู้ใช้ปัจจุบันอย่างรวดเร็ว
 */
export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used within AuthProvider');
    return ctx;
}


const parseTimeoutToMs = (str: string): number => {
    switch (str) {
        case '15 นาที': return 15 * 60 * 1000;
        case '30 นาที': return 30 * 60 * 1000;
        case '1 ชั่วโมง': return 1 * 60 * 60 * 1000;
        case '8 ชั่วโมง': return 8 * 60 * 60 * 1000;
        default: return 8 * 60 * 60 * 1000; // default to 8 hours
    }
};

// Activity-based session key
const LAST_ACTIVITY_KEY = 'user_last_activity';

function touchActivity() {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [currentUser, setCurrentUser] = useState<any | null>(null);
    const [currentPersonnel, setCurrentPersonnel] = useState<any | null>(null);
    const [loading, setLoading] = useState(true);
    const timeoutMsRef = useRef<number>(8 * 60 * 60 * 1000);

    useEffect(() => {
        initAuth();
    }, []);

    // ---------------------------------------------------------------
    // Idle-based session expiration: listen for user activity events
    // and periodically check if session has been idle too long.
    // ---------------------------------------------------------------
    useEffect(() => {
        if (!currentUser) return;

        // Touch activity immediately when user is confirmed logged in
        touchActivity();

        // Throttle: update lastActivity at most once per 30 seconds
        let lastTouchTime = Date.now();
        const THROTTLE_MS = 30_000;

        const handleActivity = () => {
            const now = Date.now();
            if (now - lastTouchTime > THROTTLE_MS) {
                lastTouchTime = now;
                touchActivity();
            }
        };

        // Listen for common user interaction events
        const events: (keyof WindowEventMap)[] = ['mousedown', 'keydown', 'touchstart', 'scroll', 'mousemove'];
        events.forEach(ev => window.addEventListener(ev, handleActivity, { passive: true }));

        // Periodic check every 30 seconds to see if session has gone idle
        const checkInterval = setInterval(() => {
            const lastActivity = Number(localStorage.getItem(LAST_ACTIVITY_KEY) || '0');
            if (lastActivity > 0 && (Date.now() - lastActivity) >= timeoutMsRef.current) {
                // Session idle timeout reached — auto logout
                console.info('[Auth] Session expired due to inactivity');
                doLogout();
            }
        }, 30_000);

        return () => {
            events.forEach(ev => window.removeEventListener(ev, handleActivity));
            clearInterval(checkInterval);
        };
    }, [currentUser]);

    const doLogout = useCallback(() => {
        localStorage.removeItem('user_session');
        localStorage.removeItem(LAST_ACTIVITY_KEY);
        setCurrentUser(null);
        setCurrentPersonnel(null);
    }, []);

    const initAuth = async () => {
        setLoading(true);
        try {
            const stored = localStorage.getItem('user_session');
            if (stored) {
                const u = JSON.parse(stored);

                // Fetch session timeout configuration dynamically from systemSettings table
                let timeoutMs = 8 * 60 * 60 * 1000; // default 8 hours fallback
                try {
                    const settings = await dbClient.systemSettings.findMany();
                    if (settings && settings.length > 0) {
                        const timeoutObj = settings.find((s: any) => s.key === 'sessionTimeout');
                        if (timeoutObj && timeoutObj.value) {
                            timeoutMs = parseTimeoutToMs(timeoutObj.value);
                        }
                    }
                } catch (dbErr) {
                    console.error('Failed to get sessionTimeout setting from database, using fallback:', dbErr);
                }
                timeoutMsRef.current = timeoutMs;

                // Check idle-based expiration using lastActivity timestamp
                const lastActivity = Number(localStorage.getItem(LAST_ACTIVITY_KEY) || u.loginTime || '0');
                const currentTime = Date.now();

                if (lastActivity > 0 && (currentTime - lastActivity) < timeoutMs) {
                    // Session still valid — renew activity timestamp
                    touchActivity();
                    setCurrentUser(u);
                    const p = await dbClient.personnel.findUniqueByUserId(u.id);
                    if (p) setCurrentPersonnel(p);
                } else {
                    // Session expired due to inactivity
                    localStorage.removeItem('user_session');
                    localStorage.removeItem(LAST_ACTIVITY_KEY);
                    setCurrentUser(null);
                    setCurrentPersonnel(null);
                }
            }
        } catch (e) {
            console.error('[AuthInfo] Session verification failed, clearing session:', e);
            localStorage.removeItem('user_session');
            localStorage.removeItem(LAST_ACTIVITY_KEY);
            setCurrentUser(null);
            setCurrentPersonnel(null);
        } finally {
            setLoading(false);
        }
    };

    const login = useCallback(async (user: any) => {
        const sessionData = { ...user, loginTime: Date.now() };
        localStorage.setItem('user_session', JSON.stringify(sessionData));
        touchActivity(); // Initialize activity timestamp on login
        setCurrentUser(sessionData);
        try {
            const p = await dbClient.personnel.findUniqueByUserId(user.id);
            if (p) setCurrentPersonnel(p);
        } catch (e) {
            console.error(e);
        }
    }, []);

    const logout = useCallback(() => {
        doLogout();
    }, [doLogout]);

    const refreshPersonnel = useCallback(async () => {
        if (!currentUser) return;
        try {
            const p = await dbClient.personnel.findUniqueByUserId(currentUser.id);
            if (p) setCurrentPersonnel(p);
        } catch (e) {
            console.error(e);
        }
    }, [currentUser]);

    return (
        <AuthContext.Provider value={{ currentUser, currentPersonnel, loading, login, logout, refreshPersonnel }}>
            {children}
        </AuthContext.Provider>
    );
}

