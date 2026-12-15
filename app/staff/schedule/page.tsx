import { eq } from "drizzle-orm";
import { Suspense } from "react";

import { GroundSchedule } from "@/components/booking/ground-schedule";
import { db } from "@/db";
import { turf } from "@/db/model/turf.model";
import { getCurrentUserForRole } from "@/lib/auth/current-user";
import { getTodayDateString, parseDate } from "@/lib/bookings/date-range";
import { getDaySchedule } from "@/lib/bookings/schedule";

type SearchParams = { [key: string]: string | string[] | undefined };

export default function StaffSchedulePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    return (
        <Suspense fallback={<p className="p-6 text-sm text-slate-600">Loading schedule...</p>}>
            <StaffScheduleContent searchParams={searchParams} />
        </Suspense>
    );
}

async function StaffScheduleContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const user = await getCurrentUserForRole("STAFF");

    if (user.turfId === null) {
        return (
            <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
                <p className="mx-auto max-w-3xl rounded-2xl bg-white p-6 text-slate-700 shadow-sm">
                    No turf is assigned to this staff account yet.
                </p>
            </main>
        );
    }

    const params = await searchParams;
    const today = getTodayDateString();
    const date = parseDate(typeof params.date === "string" ? params.date : "") || today;
    const createdId = Number(typeof params.created === "string" ? params.created : "");
    const highlightBookingId = Number.isSafeInteger(createdId) && createdId > 0 ? createdId : undefined;

    const [managedTurf, schedule] = await Promise.all([
        db.select({ name: turf.name }).from(turf).where(eq(turf.id, user.turfId)).get(),
        getDaySchedule(user.turfId, date),
    ]);

    return (
        <GroundSchedule
            basePath="/staff/schedule"
            bookingDetailBasePath="/staff/booking"
            bookings={schedule.bookings}
            date={date}
            groups={schedule.groups}
            highlightBookingId={highlightBookingId}
            today={today}
            turfName={managedTurf?.name ?? `Turf ${user.turfId}`}
        />
    );
}
