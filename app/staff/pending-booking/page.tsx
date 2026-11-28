import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";

import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { getCurrentUserForRole } from "@/lib/auth/current-user";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
});

export default function PendingBookingsPage() {
    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <div className="mx-auto max-w-6xl space-y-8">
                <header>
                    <a
                        className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
                        href="/staff"
                    >
                        ← Staff dashboard
                    </a>
                    <p className="mt-6 text-sm font-semibold uppercase tracking-widest text-indigo-600">
                        Staff
                    </p>
                    <h1 className="mt-2 text-3xl font-bold text-slate-900">
                        Pending bookings
                    </h1>
                    <p className="mt-2 text-slate-600">
                        Review bookings with an outstanding payment.
                    </p>
                </header>

                <Suspense fallback={<p className="text-sm text-slate-600">Loading pending bookings...</p>}>
                    <PendingBookingCards />
                </Suspense>
            </div>
        </main>
    );
}

async function PendingBookingCards() {
    await getCurrentUserForRole("STAFF");

    const pendingBookings = await db
        .select({
            id: bookings.id,
            name: bookings.name,
            contactNumber: bookings.contactNumber,
            total: bookings.total,
        })
        .from(bookings)
        .where(eq(bookings.paymentStatus, "PENDING"))
        .orderBy(desc(bookings.id))
        .all();

    if (pendingBookings.length === 0) {
        return (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                There are no pending bookings.
            </div>
        );
    }

    return (
        <section aria-label="Pending bookings" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pendingBookings.map((booking) => (
                <article
                    className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                    key={booking.id}
                >
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                Booking ID
                            </p>
                            <h2 className="mt-1 text-lg font-bold text-slate-900">
                                #{booking.id}
                            </h2>
                        </div>
                        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                            Pending
                        </span>
                    </div>

                    <div className="mt-5 space-y-3">
                        <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                                Customer
                            </p>
                            <p className="mt-1 font-medium text-slate-900">{booking.name}</p>
                        </div>
                        <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                                Contact number
                            </p>
                            <a
                                className="mt-1 inline-block text-sm text-indigo-700 hover:underline"
                                href={`tel:${booking.contactNumber}`}
                            >
                                {booking.contactNumber}
                            </a>
                        </div>
                    </div>

                    <div className="mt-5 border-t border-slate-100 pt-4">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                            Total amount to be paid
                        </p>
                        <p className="mt-1 text-2xl font-bold text-slate-900">
                            {currencyFormatter.format(booking.total ?? 0)}
                        </p>
                        <Link
                            className="mt-4 inline-flex rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                            href={`/staff/pending-booking/${booking.id}`}
                        >
                            View full details
                        </Link>
                    </div>
                </article>
            ))}
        </section>
    );
}
