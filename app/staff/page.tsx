import { desc, eq, sql } from "drizzle-orm";
import { Suspense } from "react";

import { BookingList } from "@/components/staff/booking-list";
import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { paymentRecords } from "@/db/model/paymentRecords.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { getCurrentUserForRole } from "@/lib/auth/current-user";

export default function StaffPage() {
    return (
        <Suspense fallback={<StaffLoading />}>
            <StaffPageContent />
        </Suspense>
    );
}

async function StaffPageContent() {
    await getCurrentUserForRole("STAFF");

    const [allBookings, grounds] = await Promise.all([
        db
            .select({
                id: bookings.id,
                name: bookings.name,
                contactNumber: bookings.contactNumber,
                date: bookings.date,
                groundId: bookings.turfPlatformId,
                total: bookings.total,
                amountPaid: sql<number>`coalesce(sum(${paymentRecords.amount}), 0)`,
            })
            .from(bookings)
            .leftJoin(paymentRecords, eq(paymentRecords.bookingId, bookings.id))
            .groupBy(bookings.id)
            .orderBy(desc(bookings.id))
            .all(),
        db.select({ id: turfPlatform.id, name: turfPlatform.name }).from(turfPlatform).all(),
    ]);

    return <BookingList bookings={allBookings} grounds={grounds} />;
}

function StaffLoading() {
    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
            <p className="text-sm text-slate-600">Loading bookings...</p>
        </main>
    );
}
