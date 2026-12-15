import { and, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CreateBookingForm } from "@/components/staff/create-booking-form";
import { db } from "@/db";
import { additionalStuffs } from "@/db/model/additionalStuff.model";
import { bookings } from "@/db/model/booking.model";
import { bookingTurfPlatforms } from "@/db/model/bookingTurfPlatform.model";
import { turf } from "@/db/model/turf.model";
import { getCurrentUserForRole } from "@/lib/auth/current-user";

type Role = "STAFF" | "ADMIN";

/** Edit-booking page shared by staff (own turf only) and admin (any turf). */
export function EditBookingPage({ params, role }: { params: Promise<{ id: string }>; role: Role }) {
    return (
        <Suspense
            fallback={
                <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
                    <p className="text-sm text-slate-600">Loading booking...</p>
                </main>
            }
        >
            <EditBookingContent params={params} role={role} />
        </Suspense>
    );
}

async function EditBookingContent({ params, role }: { params: Promise<{ id: string }>; role: Role }) {
    const user = await getCurrentUserForRole(role);
    const { id } = await params;
    const bookingId = Number(id);

    if ((role === "STAFF" && user.turfId === null) || !Number.isSafeInteger(bookingId) || bookingId < 1) {
        notFound();
    }

    const booking = await db
        .select({
            id: bookings.id,
            turfId: bookings.turfId,
            turfName: turf.name,
            date: bookings.date,
            startTime: bookings.startTime,
            endTime: bookings.endTime,
            name: bookings.name,
            contactNumber: bookings.contactNumber,
            total: bookings.total,
            platform: bookings.platform,
            note: bookings.note,
        })
        .from(bookings)
        .leftJoin(turf, eq(turf.id, bookings.turfId))
        .where(
            and(
                eq(bookings.id, bookingId),
                role === "STAFF" && user.turfId !== null ? eq(bookings.turfId, user.turfId) : undefined,
            ),
        )
        .get();

    if (!booking || booking.turfId === null) {
        notFound();
    }

    const [links, items] = await Promise.all([
        db
            .select({ groundId: bookingTurfPlatforms.turfPlatformId })
            .from(bookingTurfPlatforms)
            .where(eq(bookingTurfPlatforms.bookingId, booking.id))
            .all(),
        db
            .select({
                total: sql<number>`coalesce(sum(${additionalStuffs.price} * ${additionalStuffs.quantity}), 0)`,
            })
            .from(additionalStuffs)
            .where(eq(additionalStuffs.bookingId, booking.id))
            .get(),
    ]);

    const additionalTotal = Number(items?.total ?? 0);
    const detailBasePath = role === "ADMIN" ? "/admin/bookings" : "/staff/booking";

    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <div className="mx-auto max-w-3xl space-y-8">
                <header>
                    <Link
                        className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
                        href={`${detailBasePath}/${booking.id}`}
                    >
                        ← Back to booking
                    </Link>
                    <p className="mt-6 text-sm font-semibold uppercase tracking-widest text-indigo-600">
                        {role === "ADMIN" ? `Admin · ${booking.turfName ?? `Turf ${booking.turfId}`}` : "Staff"}
                    </p>
                    <h1 className="mt-2 text-3xl font-bold text-slate-900">Edit booking #{booking.id}</h1>
                    <p className="mt-2 text-slate-600">
                        Change the date, time, grounds or customer details. Payments and additional items stay as
                        they are.
                    </p>
                </header>
                <CreateBookingForm
                    detailBasePath={detailBasePath}
                    editBooking={{
                        id: booking.id,
                        turfId: booking.turfId,
                        groundIds: links
                            .map((link) => link.groundId)
                            .filter((groundId): groundId is number => groundId !== null),
                        date: booking.date,
                        startTime: booking.startTime,
                        endTime: booking.endTime,
                        name: booking.name,
                        contactNumber: booking.contactNumber,
                        groundCharges: Math.max(0, booking.total - additionalTotal),
                        additionalTotal,
                        platform: booking.platform ?? "GROUNDS",
                        note: booking.note,
                    }}
                />
            </div>
        </main>
    );
}
