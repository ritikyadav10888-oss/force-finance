import { asc } from "drizzle-orm";
import { Suspense } from "react";

import { GroundSchedule } from "@/components/booking/ground-schedule";
import { db } from "@/db";
import { turf } from "@/db/model/turf.model";
import { getCurrentUserForRole } from "@/lib/auth/current-user";
import { getTodayDateString, parseDate } from "@/lib/bookings/date-range";
import { getDaySchedule } from "@/lib/bookings/schedule";

type SearchParams = { [key: string]: string | string[] | undefined };

export default function AdminSchedulePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    return (
        <Suspense fallback={<p className="p-6 text-sm text-slate-600">Loading schedule...</p>}>
            <AdminScheduleContent searchParams={searchParams} />
        </Suspense>
    );
}

async function AdminScheduleContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
    await getCurrentUserForRole("ADMIN");

    const params = await searchParams;
    const today = getTodayDateString();
    const date = parseDate(typeof params.date === "string" ? params.date : "") || today;
    const createdId = Number(typeof params.created === "string" ? params.created : "");
    const highlightBookingId = Number.isSafeInteger(createdId) && createdId > 0 ? createdId : undefined;

    const turfs = await db.select({ id: turf.id, name: turf.name }).from(turf).orderBy(asc(turf.name)).all();

    if (turfs.length === 0) {
        return (
            <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
                <p className="mx-auto max-w-3xl rounded-2xl bg-white p-6 text-slate-700 shadow-sm">
                    Create a turf first to see its schedule.
                </p>
            </main>
        );
    }

    const requestedTurfId = Number(typeof params.turf === "string" ? params.turf : "");
    const selectedTurf = turfs.find((option) => option.id === requestedTurfId) ?? turfs[0];
    const schedule = await getDaySchedule(selectedTurf.id, date);

    return (
        <GroundSchedule
            basePath="/admin/schedule"
            bookingDetailBasePath="/admin/bookings"
            bookings={schedule.bookings}
            date={date}
            groups={schedule.groups}
            highlightBookingId={highlightBookingId}
            selectedTurfId={selectedTurf.id}
            today={today}
            turfName={selectedTurf.name ?? `Turf ${selectedTurf.id}`}
            turfOptions={turfs}
        />
    );
}
