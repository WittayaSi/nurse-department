import React from 'react';

/**
 * TableSkeleton
 * A shimmering placeholder table showing loading animation lines to the user.
 */
export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
    return (
        <div className="w-full animate-pulse space-y-3 font-sans py-2">
            {/* Header placeholder line */}
            <div className="flex gap-4 pb-3 border-b border-gray-100">
                {Array.from({ length: cols }).map((_, i) => (
                    <div key={i} className="h-4 bg-slate-200 rounded-lg flex-1"></div>
                ))}
            </div>
            {/* Rows placeholder lines */}
            {Array.from({ length: rows }).map((_, r) => (
                <div key={r} className="flex gap-4 py-3.5 border-b border-gray-50 items-center">
                    {Array.from({ length: cols }).map((_, c) => (
                        <div key={c} className="h-3.5 bg-slate-100 rounded-lg flex-1"></div>
                    ))}
                </div>
            ))}
        </div>
    );
}

/**
 * CardSkeleton
 * A card loader placeholder with a circular avatar and text blocks.
 */
export function CardSkeleton() {
    return (
        <div className="w-full animate-pulse border border-slate-100 rounded-3xl p-5 space-y-4 bg-white/50">
            <div className="flex items-center gap-4">
                <div className="rounded-full bg-slate-200 h-11 w-11 shadow-sm"></div>
                <div className="flex-1 space-y-2 py-1">
                    <div className="h-4 bg-slate-200 rounded-lg w-1/4"></div>
                    <div className="h-3 bg-slate-100 rounded-lg w-1/2"></div>
                </div>
            </div>
            <div className="space-y-2.5 pt-2">
                <div className="h-3 bg-slate-100 rounded-lg w-full"></div>
                <div className="h-3 bg-slate-100 rounded-lg w-11/12"></div>
                <div className="h-3 bg-slate-100 rounded-lg w-2/3"></div>
            </div>
        </div>
    );
}
