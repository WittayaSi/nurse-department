import { NextResponse } from 'next/server';
import { executeDbServer, verifyActorSession } from '@/lib/db-server';

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { table, action, params } = body;

        if (!table || !action || !Array.isArray(params)) {
            return new NextResponse('Invalid request body structure', { status: 400 });
        }

        const actor = request.headers.get('x-system-actor') || 'system';
        const token = request.headers.get('x-system-token') || '';

        // Exclude authentication and OTP validation queries from session token checks
        const isLoginAction = table === 'users' && (action === 'findUnique' || action === 'verifyOTP');
        if (!isLoginAction) {
            const isValid = await verifyActorSession(actor, token);
            if (!isValid) {
                console.warn(`[Security] Unauthorized access attempt: actor="${actor}" table="${table}" action="${action}"`);
                return new NextResponse('Unauthorized session. Please login again.', { status: 401 });
            }
        }

        const result = await executeDbServer(table, action, params, actor);
        return NextResponse.json(result);
    } catch (e: any) {
        console.error('API Database Error:', e);
        return new NextResponse(e.message || 'Error executing database query', { status: 500 });
    }
}

