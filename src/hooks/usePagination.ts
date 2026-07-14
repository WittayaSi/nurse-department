'use client';

import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { useCallback, useState, useEffect, useRef } from 'react';

/**
 * Hook that syncs pagination state with URL query params (?page=1&perPage=10)
 * Uses hybrid local state + router replace to ensure instant synchronous UI rendering.
 */
export function usePagination(defaultPerPage = 10) {
    const searchParams = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();

    // Initialize local state from current search params
    const initialPage = Number(searchParams.get('page')) || 1;
    const initialPerPage = Number(searchParams.get('perPage')) || defaultPerPage;

    const [currentPage, setCurrentPageState] = useState(initialPage);
    const [itemsPerPage, setItemsPerPageState] = useState(initialPerPage);

    // Keep searchParams in ref to avoid recreating setParams on every URL change
    const searchParamsRef = useRef(searchParams);
    useEffect(() => {
        searchParamsRef.current = searchParams;
    }, [searchParams]);

    // Keep itemsPerPage in ref to avoid recreating setCurrentPage/resetPage on state change
    const itemsPerPageRef = useRef(itemsPerPage);
    useEffect(() => {
        itemsPerPageRef.current = itemsPerPage;
    }, [itemsPerPage]);

    // Synchronize local state with search params changes (e.g. navigation/clicks)
    useEffect(() => {
        const rawPage = searchParams.get('page');
        const rawPerPage = searchParams.get('perPage');
        const urlPage = rawPage ? Number(rawPage) : 1;
        const urlPerPage = rawPerPage ? Number(rawPerPage) : defaultPerPage;

        console.log('[usePagination] Effect sync:', { urlPage, urlPerPage, rawPage, rawPerPage });

        setCurrentPageState(urlPage);
        setItemsPerPageState(urlPerPage);
    }, [searchParams, defaultPerPage]);

    const setParams = useCallback((page: number, perPage: number) => {
        console.log('[usePagination] setParams called:', { page, perPage });

        // Immediate local state update for synconous UI feedback
        setCurrentPageState(page);
        setItemsPerPageState(perPage);

        // Enqueue the Next.js router URL query parameters sync
        const params = new URLSearchParams(searchParamsRef.current.toString());
        params.set('page', String(page));
        params.set('perPage', String(perPage));
        const newUrl = `${pathname}?${params.toString()}`;
        console.log('[usePagination] router.replace to:', newUrl);
        router.replace(newUrl, { scroll: false });
    }, [router, pathname]);

    const setCurrentPage = useCallback((page: number) => {
        setParams(page, itemsPerPageRef.current);
    }, [setParams]);

    const setItemsPerPage = useCallback((perPage: number) => {
        setParams(1, perPage); // Always reset to page 1 on perPage change
    }, [setParams]);

    const resetPage = useCallback(() => {
        setParams(1, itemsPerPageRef.current);
    }, [setParams]);

    return { currentPage, itemsPerPage, setCurrentPage, setItemsPerPage, resetPage };
}
