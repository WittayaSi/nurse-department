'use client';

import { useAuth } from '@/context/AuthContext';
import EmploymentInfo from '@/components/EmploymentInfo';

export default function EmploymentPage() {
    const { currentUser, currentPersonnel } = useAuth();
    if (!currentUser || !currentPersonnel) return null;
    return (
        <div className="overflow-y-auto flex-1 min-h-0 pr-1">
            <EmploymentInfo currentUser={currentUser} currentPersonnel={currentPersonnel} />
        </div>
    );
}
