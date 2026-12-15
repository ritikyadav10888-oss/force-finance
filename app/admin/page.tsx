import { Suspense } from "react";

import { AdminPanel } from "@/components/admin/admin-panel";
import { getCurrentUserForRole } from "@/lib/auth/current-user";
import { getTodayDateString, parseDate } from "@/lib/bookings/date-range";
import { getVenueOverview } from "@/lib/bookings/venue-overview";

type SearchParams = { [key: string]: string | string[] | undefined };

export default function AdminPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    return (
        <Suspense fallback={<AdminLoading />}>
            <AdminPageContent searchParams={searchParams} />
        </Suspense>
    );
}

async function AdminPageContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
    await getCurrentUserForRole("ADMIN");

    const params = await searchParams;
    const today = getTodayDateString();
    const date = parseDate(typeof params.date === "string" ? params.date : "") || today;
    const venues = await getVenueOverview(date);

    return <AdminPanel date={date} today={today} venues={venues} />;
}

function AdminLoading() {
    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
            <p className="text-sm text-slate-600">Loading admin tools...</p>
        </main>
    );
}
