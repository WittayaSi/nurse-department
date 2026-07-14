import React from 'react';

interface SweetConfirmProps {
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    onConfirm: () => void;
    onCancel: () => void;
}

export default function SweetConfirm({
    isOpen,
    title,
    message,
    confirmText = 'ยืนยัน',
    cancelText = 'ยกเลิก',
    onConfirm,
    onCancel,
}: SweetConfirmProps) {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs transition-all animate-fade-in">
            <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-gray-100 transform scale-100 transition-all duration-300 animate-scale-up">
                <div className="flex flex-col items-center text-center">
                    {/* Warning Icon emoji */}
                    <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center text-3xl mb-4 animate-bounce">
                        ⚠️
                    </div>

                    <h3 className="text-xl font-semibold text-gray-900 mb-2 font-sans">
                        {title}
                    </h3>
                    <p className="text-gray-500 text-sm mb-6 leading-relaxed">
                        {message}
                    </p>

                    <div className="flex w-full gap-3">
                        <button
                            onClick={onCancel}
                            className="flex-1 py-2.5 px-4 rounded-xl border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-50 transition-colors focus:outline-none cursor-pointer"
                        >
                            {cancelText}
                        </button>
                        <button
                            onClick={onConfirm}
                            className="flex-1 py-2.5 px-4 rounded-xl bg-status-error text-white text-sm font-medium hover:bg-red-800 shadow-md hover:shadow-lg transition-all focus:outline-none cursor-pointer"
                        >
                            {confirmText}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
