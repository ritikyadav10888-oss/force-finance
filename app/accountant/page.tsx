import { Suspense } from "react";

import { AccountantPaymentDashboard } from "@/components/accountant/payment-dashboard";

export default function AccountantPage() {
    return (
        <Suspense fallback={<DashboardLoading />}>
            <AccountantPaymentDashboard />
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
