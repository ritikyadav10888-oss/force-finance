import { eq, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
    AdditionalItemForm,
    RemoveAdditionalItemButton,
} from "@/components/booking/additional-item-form";
import { db } from "@/db";
import { additionalStuffs } from "@/db/model/additionalStuff.model";
import { bookings } from "@/db/model/booking.model";
import { paymentRecords } from "@/db/model/paymentRecords.model";
import { turf } from "@/db/model/turf.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { users } from "@/db/model/user.model";
import { getCurrentUserForRole } from "@/lib/auth/current-user";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
});

export default function BookingDetailsPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    return (
        <Suspense fallback={<BookingDetailsFallback />}>
            <BookingDetails params={params} />
        </Suspense>
    );
}

async function BookingDetails({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    await getCurrentUserForRole("STAFF");

    const { id } = await params;
    const bookingId = Number(id);

    if (!Number.isInteger(bookingId) || bookingId < 1) {
        notFound();
    }

    const booking = await db
        .select({
            id: bookings.id,
            turfId: bookings.turfId,
            turfPlatformId: bookings.turfPlatformId,
            duration: bookings.duration,
            date: bookings.date,
            time: bookings.time,
            name: bookings.name,
            contactNumber: bookings.contactNumber,
            groundPrice: bookings.groundPrice,
            total: bookings.total,
            totalAmountPaid: bookings.totalAmountPaid,
            paymentStatus: bookings.paymentStatus,
            turfName: turf.name,
            turfAddress: turf.address,
            groundName: turfPlatform.name,
            createdBy: users.username,
        })
        .from(bookings)
        .leftJoin(turf, eq(bookings.turfId, turf.id))
        .leftJoin(turfPlatform, eq(bookings.turfPlatformId, turfPlatform.id))
        .leftJoin(users, eq(bookings.userId, users.id))
        .where(eq(bookings.id, bookingId))
        .get();

    if (!booking) {
        notFound();
    }

    const [additionalItems, paymentHistory] = await Promise.all([
        db
            .select({
            id: sql<number>`rowid`,
            name: additionalStuffs.name,
            price: additionalStuffs.price,
            quantity: additionalStuffs.quantity,
            })
            .from(additionalStuffs)
            .where(eq(additionalStuffs.bookingId, bookingId))
            .all(),
        db
            .select({
                paymentMode: paymentRecords.paymentMode,
                paymentDescription: paymentRecords.paymentDescription,
            })
            .from(paymentRecords)
            .where(eq(paymentRecords.bookingId, bookingId))
            .all(),
    ]);

    const additionalTotal = additionalItems.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0,
    );
    const totalAmountPaid = booking.totalAmountPaid ?? 0;
    const totalAmountToPay = booking.total - totalAmountPaid;

    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <div className="mx-auto max-w-4xl space-y-6">
                <Link
                    className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
                    href="/staff/pending-booking"
                >
                    ← Back to pending bookings
                </Link>

                <header className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                        <p className="text-sm font-semibold uppercase tracking-widest text-indigo-600">
                            Booking #{booking.id}
                        </p>
                        <h1 className="mt-2 text-3xl font-bold text-slate-900">
                            Booking details
                        </h1>
                    </div>
                    <span
                        className={
                            booking.paymentStatus === "PAID"
                                ? "w-fit rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700"
                                : "w-fit rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800"
                        }
                    >
                        {booking.paymentStatus ?? "PENDING"}
                    </span>
                </header>

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 px-6 py-5">
                        <h2 className="text-lg font-bold text-slate-900">Customer</h2>
                    </div>
                    <dl className="grid gap-x-8 gap-y-5 px-6 py-6 sm:grid-cols-2">
                        <Detail label="Name" value={booking.name} />
                        <Detail
                            label="Contact number"
                            value={
                                <a
                                    className="text-indigo-700 hover:underline"
                                    href={`tel:${booking.contactNumber}`}
                                >
                                    {booking.contactNumber}
                                </a>
                            }
                        />
                    </dl>
                </section>

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 px-6 py-5">
                        <h2 className="text-lg font-bold text-slate-900">Session</h2>
                    </div>
                    <dl className="grid gap-x-8 gap-y-5 px-6 py-6 sm:grid-cols-2">
                        <Detail label="Turf" value={booking.turfName ?? `Turf #${booking.turfId}`} />
                        <Detail label="Turf address" value={booking.turfAddress ?? "Not provided"} />
                        <Detail label="Ground" value={booking.groundName ?? `Ground #${booking.turfPlatformId}`} />
                        <Detail label="Date" value={booking.date} />
                        <Detail label="Time" value={booking.time} />
                        <Detail label="Duration" value={booking.duration} />
                    </dl>
                </section>

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 px-6 py-5">
                        <h2 className="text-lg font-bold text-slate-900">Payment</h2>
                    </div>
                    <dl className="grid gap-x-8 gap-y-5 px-6 py-6 sm:grid-cols-2">
                        <Detail label="Ground price" value={currencyFormatter.format(booking.groundPrice)} />
                        <Detail label="Additional items" value={currencyFormatter.format(additionalTotal)} />
                        <Detail label="Booking total" value={currencyFormatter.format(booking.total)} />
                        <Detail label="Total amount paid" value={currencyFormatter.format(totalAmountPaid)} />
                        <Detail label="Total amount to pay" value={currencyFormatter.format(totalAmountToPay)} />
                        <Detail label="Payment status" value={booking.paymentStatus ?? "PENDING"} />
                        <Detail label="Created by" value={booking.createdBy ?? "Unknown"} />
                    </dl>

                    {paymentHistory.length > 0 ? (
                        <div className="border-t border-slate-100 px-6 py-5">
                            <h3 className="font-semibold text-slate-900">Payment history</h3>
                            <div className="mt-3 space-y-2">
                                {paymentHistory.map((payment, index) => (
                                    <div
                                        className="flex flex-col gap-1 rounded-lg bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                                        key={`${payment.paymentMode}-${index}`}
                                    >
                                        <span className="font-medium text-slate-800">{payment.paymentMode}</span>
                                        <span className="text-sm text-slate-600">
                                            {payment.paymentDescription || "No description"}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : null}
                </section>

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
                        <h2 className="text-lg font-bold text-slate-900">Additional items</h2>
                        <AdditionalItemForm bookingId={booking.id} />
                    </div>
                    {additionalItems.length === 0 ? (
                        <p className="px-6 py-6 text-sm text-slate-500">No additional items purchased.</p>
                    ) : (
                        <div className="divide-y divide-slate-100 px-6">
                            {additionalItems.map((item) => (
                                <div
                                    className="flex items-center justify-between gap-4 py-4"
                                    key={item.id}
                                >
                                    <div>
                                        <p className="font-medium text-slate-900">{item.name}</p>
                                        <p className="mt-1 text-sm text-slate-500">
                                            Quantity: {item.quantity} × {currencyFormatter.format(item.price)}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <p className="font-semibold text-slate-900">
                                            {currencyFormatter.format(item.price * item.quantity)}
                                        </p>
                                        <RemoveAdditionalItemButton
                                            bookingId={booking.id}
                                            itemId={item.id}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}

function BookingDetailsFallback() {
    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <div className="mx-auto max-w-4xl space-y-6">
                <div className="h-5 w-44 animate-pulse rounded bg-slate-200" />
                <div className="mt-6 flex items-center justify-between">
                    <div className="space-y-3">
                        <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
                        <div className="h-9 w-52 animate-pulse rounded bg-slate-200" />
                    </div>
                    <div className="h-7 w-20 animate-pulse rounded-full bg-slate-200" />
                </div>
                {[0, 1, 2].map((section) => (
                    <div
                        className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white shadow-sm"
                        key={section}
                    />
                ))}
            </div>
        </main>
    );
}

function Detail({
    label,
    value,
}: {
    label: string;
    value: React.ReactNode;
}) {
    return (
        <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
            <dd className="mt-1 font-medium text-slate-900">{value}</dd>
        </div>
    );
}