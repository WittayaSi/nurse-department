'use client';

import React, { useEffect, useState, useCallback } from 'react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
    id: number;
    message: string;
    type: ToastType;
}

let toastIdCounter = 0;
let globalAddToast: ((message: string, type: ToastType) => void) | null = null;

/**
 * Call this from anywhere to show a toast notification.
 * Usage: showToast('บันทึกสำเร็จ', 'success')
 */
export function showToast(message: string, type: ToastType = 'info') {
    if (globalAddToast) {
        globalAddToast(message, type);
    }
}

const iconMap: Record<ToastType, string> = {
    success: '✅',
    error: '❌',
    warning: '⚠️',
    info: 'ℹ️',
};

const styleMap: Record<ToastType, string> = {
    success: 'bg-gradient-to-r from-brand to-status-success text-white border-brand/30 shadow-teal-500/20',
    error: 'bg-gradient-to-r from-status-error to-red-900 text-white border-red-400/30 shadow-red-500/20',
    warning: 'bg-gradient-to-r from-status-warning to-amber-900 text-white border-amber-400/30 shadow-amber-500/20',
    info: 'bg-gradient-to-r from-accent-blue to-blue-900 text-white border-blue-400/30 shadow-blue-500/20',
};

export default function ToastProvider() {
    const [toasts, setToasts] = useState<ToastItem[]>([]);

    const addToast = useCallback((message: string, type: ToastType) => {
        const id = ++toastIdCounter;
        setToasts(prev => [...prev, { id, message, type }]);

        // Auto-dismiss after 3 seconds
        setTimeout(() => {
            setToasts(prev => prev.filter(t => t.id !== id));
        }, 3000);
    }, []);

    // Register global callback
    useEffect(() => {
        globalAddToast = addToast;
        return () => { globalAddToast = null; };
    }, [addToast]);

    if (toasts.length === 0) return null;

    return (
        <div className="fixed top-5 right-5 z-[9999] flex flex-col gap-3 pointer-events-none">
            {toasts.map(toast => (
                <div
                    key={toast.id}
                    className={`pointer-events-auto flex items-center gap-3 px-5 py-3.5 rounded-2xl border shadow-lg backdrop-blur-sm font-sans text-sm font-bold animate-slideIn ${styleMap[toast.type]}`}
                >
                    <span className="text-lg">{iconMap[toast.type]}</span>
                    <span>{toast.message}</span>
                    <button
                        onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}
                        className="ml-2 opacity-60 hover:opacity-100 transition-opacity cursor-pointer text-white text-xs font-bold"
                    >
                        ✕
                    </button>
                </div>
            ))}
        </div>
    );
}
