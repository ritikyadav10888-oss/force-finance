import { and, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
    AdditionalItemForm,
    RemoveAdditionalItemButton,
} from "@/components/booking/additional-item-form";
import { AutoRefresh } from "@/components/booking/auto-refresh";
import { BookingNoteEditor } from "@/components/booking/booking-note-editor";
import { DeleteBookingButton } from "@/components/booking/delete-booking-button";
import { PaymentRecords } from "@/components/booking/payment-records";
import { db } from "@/db";
import { additionalStuffs } from "@/db/model/additionalStuff.model";
import { bookings } from "@/db/model/booking.model";
import { bookingTurfPlatforms } from "@/db/model/bookingTurfPlatform.model";
import { paymentRecords } from "@/db/model/paymentRecords.model";
import { turf } from "@/db/model/turf.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { users } from "@/db/model/user.model";
import { getCurrentUserForRole } from "@/lib/auth/current-user";
import { formatBookingTime } from "@/lib/bookings/time-format";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
});

export function BookingDetailsPage({
    bookingId,
    role,
}: {
    bookingId: string;
    role: "STAFF" | "ADMIN";
}) {
    return (
        <Suspense fallback={<BookingDetailsFallback />}>
            <BookingDetails bookingId={bookingId} role={role} />
        </Suspense>
    );
}

async function BookingDetails({
    bookingId: id,
    role,
}: {
    bookingId: string;
    role: "STAFF" | "ADMIN";
}) {
    const user = await getCurrentUserForRole(role);

    if (role === "STAFF" && user.turfId === null) {
        notFound();
    }

    const bookingId = Number(id);

    if (!Number.isInteger(bookingId) || bookingId < 1) {
        notFound();
    }

    const booking = await db
        .select({
            id: bookings.id,
            turfId: bookings.turfId,
            date: bookings.date,
            startTime: bookings.startTime,
            endTime: bookings.endTime,
            name: bookings.name,
            contactNumber: bookings.contactNumber,
            total: bookings.total,
            totalAmountPaid: bookings.totalAmountPaid,
            paymentStatus: bookings.paymentStatus,
            platform: bookings.platform,
            note: bookings.note,
            turfName: turf.name,
            turfAddress: turf.address,
            createdBy: users.username,
        })
        .from(bookings)
        .leftJoin(turf, eq(bookings.turfId, turf.id))
        .leftJoin(users, eq(bookings.userId, users.id))
        .where(
            and(
                eq(bookings.id, bookingId),
                role === "STAFF" && user.turfId !== null
                    ? eq(bookings.turfId, user.turfId)
                    : undefined,
            ),
        )
        .get();

    if (!booking) {
        notFound();
    }

    const [additionalItems, paymentHistory, bookedGrounds] = await Promise.all([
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
                id: sql<number>`rowid`,
                amount: paymentRecords.amount,
                paymentMode: paymentRecords.paymentMode,
                paymentDescription: paymentRecords.paymentDescription,
            })
            .from(paymentRecords)
            .where(eq(paymentRecords.bookingId, bookingId))
            .all(),
        db
            .select({ id: turfPlatform.id, name: turfPlatform.name })
            .from(bookingTurfPlatforms)
            .leftJoin(turfPlatform, eq(bookingTurfPlatforms.turfPlatformId, turfPlatform.id))
            .where(eq(bookingTurfPlatforms.bookingId, bookingId))
            .all(),
    ]);

    const additionalTotal = additionalItems.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0,
    );
    const groundChargesTotal = booking.total - additionalTotal;
    const totalAmountPaid = booking.totalAmountPaid ?? 0;
    const totalAmountToPay = Math.max(0, booking.total - totalAmountPaid);
    const isPaid = totalAmountToPay === 0;
    const durationPerGroundMinutes =
        Math.max(0, timeToMinutes(booking.endTime) - timeToMinutes(booking.startTime));
    const durationMinutes = durationPerGroundMinutes * bookedGrounds.length;
    const durationHours = Math.floor(durationMinutes / 60);
    const remainingDurationMinutes = durationMinutes % 60;
    const durationLabel = [
        durationHours > 0 ? `${durationHours} ${durationHours === 1 ? "hour" : "hours"}` : "",
        remainingDurationMinutes > 0
            ? `${remainingDurationMinutes} ${remainingDurationMinutes === 1 ? "minute" : "minutes"}`
            : "",
    ]
        .filter(Boolean)
        .join(" ") || "0 minutes";
    const durationWithGroundCount =
        `${durationLabel} · ${bookedGrounds.length} ${bookedGrounds.length === 1 ? "ground" : "grounds"}`;
    const bookedGroundNames = bookedGrounds
        .map((ground) => ground.name)
        .filter((name): name is string => name !== null);

    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <AutoRefresh />
            <div className="mx-auto max-w-4xl space-y-6">
                <Link
                    className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
                    href={role === "ADMIN" ? "/admin/bookings" : "/staff"}
                >
                    ← Back to bookings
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
                    <div className="flex flex-wrap items-center gap-3">
                        <span
                            className={
                                isPaid
                                    ? "w-fit rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700"
                                    : "w-fit rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800"
                            }
                        >
                            {isPaid ? "PAID" : "PENDING"}
                        </span>
                        <Link
                            className="rounded-lg border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
                            href={
                                role === "ADMIN"
                                    ? `/admin/bookings/${booking.id}/edit`
                                    : `/staff/booking/${booking.id}/edit`
                            }
                        >
                            Edit booking
                        </Link>
                        <DeleteBookingButton
                            bookingId={booking.id}
                            disabled={isPaid && role !== "ADMIN"}
                            returnTo={role === "ADMIN" ? "/admin/bookings" : "/staff"}
                        />
                    </div>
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
                                booking.contactNumber ? (
                                    <a
                                        className="text-indigo-700 hover:underline"
                                        href={`tel:${booking.contactNumber}`}
                                    >
                                        {booking.contactNumber}
                                    </a>
                                ) : (
                                    <span className="font-normal text-slate-500">Not provided</span>
                                )
                            }
                        />
                    </dl>
                </section>

                <BookingNoteEditor bookingId={booking.id} initialNote={booking.note} />

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 px-6 py-5">
                        <h2 className="text-lg font-bold text-slate-900">Session</h2>
                    </div>
                    <dl className="grid gap-x-8 gap-y-5 px-6 py-6 sm:grid-cols-3">
                        <Detail
                            label="Turf"
                            value={
                                booking.turfName ??
                                (booking.turfId === null ? "Turf deleted" : `Turf #${booking.turfId}`)
                            }
                        />
                        <Detail
                            label="Turf address"
                            value={booking.turfAddress ?? "Not provided"}
                        />
                        <Detail
                            label="Grounds"
                            value={
                                bookedGroundNames.length
                                    ? bookedGroundNames.join(", ")
                                    : "No grounds recorded"
                            }
                        />
                        <Detail label="Date" value={booking.date} />
                        <Detail label="Start time" value={formatBookingTime(booking.startTime)} />
                        <Detail label="End time" value={formatBookingTime(booking.endTime)} />
                        <Detail label="Total duration" value={durationWithGroundCount} />
                        <Detail label="Booking platform" value={booking.platform ?? "GROUNDS"} />
                        <Detail
                            label="Total price (Turf Charges)"
                            value={currencyFormatter.format(groundChargesTotal)}
                        />
                    </dl>
                </section>

                <section className="mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <AdditionalItemForm
                        bookingId={booking.id}
                        isPaid={isPaid}
                        canManagePaidBookings={role === "ADMIN"}
                    />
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
                                            isPaid={isPaid}
                                            canManagePaidBookings={role === "ADMIN"}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                <PaymentRecords
                    bookingId={booking.id}
                    amountPaid={totalAmountPaid}
                    remainingAmount={totalAmountToPay}
                    isPaid={isPaid}
                    canManagePaidBookings={role === "ADMIN"}
                    payments={paymentHistory}
                />

                <section className="overflow-hidden rounded-2xl border border-indigo-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 bg-indigo-50 px-6 py-5">
                        <h2 className="text-lg font-bold text-slate-900">Booking total</h2>
                        <p className="mt-1 text-sm text-slate-600">
                            Complete summary of charges and payments.
                        </p>
                    </div>
                    <dl className="space-y-4 px-6 py-6">
                        <SummaryRow
                            label="Ground charges total"
                            value={currencyFormatter.format(groundChargesTotal)}
                        />
                        <SummaryRow
                            label="Additional items total"
                            value={currencyFormatter.format(additionalTotal)}
                        />
                        <SummaryRow
                            label="Total charges"
                            value={currencyFormatter.format(booking.total)}
                        />
                        <SummaryRow
                            label="Payments received"
                            value={`− ${currencyFormatter.format(totalAmountPaid)}`}
                        />
                        <div className="border-t border-slate-200 pt-4">
                            <div className="flex items-end justify-between gap-4">
                                <dt className="font-semibold text-slate-700">Final amount to pay</dt>
                                <dd
                                    className={
                                        isPaid
                                            ? "text-2xl font-bold text-emerald-700"
                                            : "text-2xl font-bold text-slate-900"
                                    }
                                >
                                    {currencyFormatter.format(totalAmountToPay)}
                                </dd>
                            </div>
                            <p className="mt-2 text-sm text-slate-500">
                                Payment status: {isPaid ? "Paid" : "Pending"}
                            </p>
                        </div>
                        <SummaryRow label="Created by" value={booking.createdBy ?? "Unknown"} />
                    </dl>
                </section>
            </div>
        </main>
    );
}

function timeToMinutes(time: string): number {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-center justify-between gap-4">
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd className="font-semibold text-slate-900">{value}</dd>
        </div>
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
    className,
}: {
    label: string;
    value: React.ReactNode;
    className?: string;
}) {
    return (
        <div className={className}>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
            <dd className="mt-1 font-medium text-slate-900">{value}</dd>
        </div>
    );
}