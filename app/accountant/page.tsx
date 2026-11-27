import { Suspense } from "react";

import { RoleDashboard } from "@/components/role-dashboard";

export default function AccountantPage() {
    return (
        <Suspense fallback={<DashboardLoading />}>
            <RoleDashboard role="ACCOUNTANT" />
        </Suspense>
    );
}

function DashboardLoading() {
    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
            <p className="text-sm text-slate-600">Loading your account...</p>
        </main>
    );
}
