import { desc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { paymentRecords } from "@/db/model/paymentRecords.model";
import { turf } from "@/db/model/turf.model";
import { getCurrentUserForRole } from "@/lib/auth/current-user";
import {
    PaymentReviewAction,
    PaymentReviewCheckbox,
    PaymentReviewSelectionProvider,
} from "@/components/accountant/payment-review-selection";

type AccountantBooking = {
    id: number;
    customerName: string;
    turfName: string | null;
    date: string;
    time: string;
    duration: string;
    totalAmount: number;
    paymentStatus: "PAID" | "PENDING" | null;
    payments: {
        id: number;
        amount: number;
        paymentMode: string;
        description: string | null;
        accountantReviewStatus: "PENDING_REVIEW" | "REVIEWED";
    }[];
};

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
});

export async function AccountantPaymentDashboard() {
    const user = await getCurrentUserForRole("ACCOUNTANT");

    const rows = db
        .select({
            paymentId: sql<number | null>`paymentRecords.rowid`,
            bookingId: bookings.id,
            customerName: bookings.name,
            turfName: turf.name,
            date: bookings.date,
            time: bookings.time,
            duration: bookings.duration,
            totalAmount: bookings.total,
            paymentStatus: bookings.paymentStatus,
            paymentAmount: paymentRecords.amount,
            paymentMode: paymentRecords.paymentMode,
            paymentDescription: paymentRecords.paymentDescription,
            accountantReviewStatus: paymentRecords.accountantReviewStatus,
        })
        .from(bookings)
        .leftJoin(paymentRecords, eq(paymentRecords.bookingId, bookings.id))
        .leftJoin(turf, eq(bookings.turfId, turf.id))
        .orderBy(desc(bookings.id))
        .all();

    const bookingsById = new Map<number, AccountantBooking>();

    for (const row of rows) {
        let booking = bookingsById.get(row.bookingId);

        if (!booking) {
            booking = {
                id: row.bookingId,
                customerName: row.customerName,
                turfName: row.turfName,
                date: row.date,
                time: row.time,
                duration: row.duration,
                totalAmount: row.totalAmount,
                paymentStatus: row.paymentStatus,
                payments: [],
            };
            bookingsById.set(row.bookingId, booking);
        }

        if (
            row.paymentAmount !== null
            && row.paymentMode !== null
            && row.accountantReviewStatus !== null
            && row.paymentId !== null
        ) {
            booking.payments.push({
                id: row.paymentId,
                amount: row.paymentAmount,
                paymentMode: row.paymentMode,
                description: row.paymentDescription,
                accountantReviewStatus: row.accountantReviewStatus,
            });
        }
    }

    const groupedBookings = [...bookingsById.values()];

    return (
        <PaymentReviewSelectionProvider>
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <div className="mx-auto max-w-6xl space-y-6">
                <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                    <p className="text-sm font-semibold uppercase tracking-widest text-indigo-600">
                        Finance
                    </p>
                    <h1 className="mt-2 text-3xl font-bold text-slate-900">
                        Accountant dashboard
                    </h1>
                    <p className="mt-2 text-slate-600">
                        Review bookings and all recorded payments grouped by booking.
                    </p>
                    <p className="mt-4 text-sm text-slate-500">
                        Signed in as{" "}
                        <span className="font-medium text-slate-700">{user.username}</span>
                    </p>
                </header>

                <PaymentReviewAction />

                {groupedBookings.length === 0 ? (
                    <section className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center shadow-sm">
                        <p className="font-semibold text-slate-900">No bookings found</p>
                        <p className="mt-1 text-sm text-slate-500">
                            Booking and payment records will appear here.
                        </p>
                    </section>
                ) : (
                    <div className="space-y-5">
                        {groupedBookings.map((booking) => (
                            <section
                                aria-labelledby={`booking-${booking.id}`}
                                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                                key={booking.id}
                            >
                                <div className="border-b border-slate-100 p-5 sm:p-6">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h2
                                            className="text-lg font-bold text-slate-900"
                                            id={`booking-${booking.id}`}
                                        >
                                            <span className="block">Booking #{booking.id}</span>
                                            <span className="mt-1 block text-sm font-medium text-slate-600">
                                                {booking.customerName}
                                            </span>
                                            <span className="mt-1 block text-sm font-medium text-indigo-700">
                                                {booking.turfName ?? "Turf unavailable"}
                                            </span>
                                        </h2>
                                        <div className="text-right">
                                            <span
                                                className={
                                                    booking.paymentStatus === "PAID"
                                                        ? "inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"
                                                        : "inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700"
                                                }
                                            >
                                                {booking.paymentStatus === "PAID" ? "Paid" : "Unpaid"}
                                            </span>
                                            <p className="mt-2 text-sm font-semibold text-slate-900">
                                                Total: {currencyFormatter.format(booking.totalAmount)}
                                            </p>
                                        </div>
                                    </div>
                                    <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                                        <BookingDetail label="Date" value={booking.date} />
                                        <BookingDetail label="Time" value={booking.time} />
                                        <BookingDetail label="Duration" value={booking.duration} />
                                        <BookingDetail
                                            label="Total amount"
                                            value={currencyFormatter.format(booking.totalAmount)}
                                        />
                                    </dl>
                                </div>

                                <div className="p-5 sm:p-6">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h3 className="font-semibold text-slate-900">
                                            Payment records ({booking.payments.length})
                                        </h3>
                                        <p className="text-sm font-semibold text-slate-900">
                                            Total received:{" "}
                                            {currencyFormatter.format(
                                                booking.payments.reduce(
                                                    (total, payment) => total + payment.amount,
                                                    0,
                                                ),
                                            )}
                                        </p>
                                    </div>
                                    {booking.payments.length === 0 ? (
                                        <p className="mt-3 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-500">
                                            No payments recorded for this booking.
                                        </p>
                                    ) : (
                                        <div className="mt-3">
                                            <ul className="space-y-3 sm:hidden">
                                                {booking.payments.map((payment, index) => (
                                                    <li
                                                        className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                                                        key={`${booking.id}-payment-mobile-${index}`}
                                                    >
                                                        <div className="flex items-start justify-between gap-3">
                                                            {payment.accountantReviewStatus === "PENDING_REVIEW" && (
                                                                <PaymentReviewCheckbox paymentId={payment.id} />
                                                            )}
                                                            <div>
                                                                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                                                                    Amount
                                                                </p>
                                                                <p className="mt-1 text-lg font-bold text-slate-900">
                                                                    {currencyFormatter.format(payment.amount)}
                                                                </p>
                                                            </div>
                                                            <ReviewStatusBadge
                                                                status={payment.accountantReviewStatus}
                                                            />
                                                        </div>
                                                        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                                                            <div>
                                                                <dt className="text-xs font-medium text-slate-500">
                                                                    Payment mode
                                                                </dt>
                                                                <dd className="mt-1 wrap-break-word text-slate-800">
                                                                    {payment.paymentMode}
                                                                </dd>
                                                            </div>
                                                            <div className="col-span-2">
                                                                <dt className="text-xs font-medium text-slate-500">
                                                                    Description
                                                                </dt>
                                                                <dd className="mt-1 wrap-break-word text-slate-800">
                                                                    {payment.description || "—"}
                                                                </dd>
                                                            </div>
                                                        </dl>
                                                    </li>
                                                ))}
                                            </ul>

                                            <div className="hidden overflow-x-auto sm:block">
                                                <table className="w-full text-left text-sm">
                                                    <thead className="text-xs uppercase tracking-wide text-slate-500">
                                                        <tr>
                                                            <th className="px-3 py-2 font-semibold">Amount</th>
                                                            <th className="px-3 py-2 font-semibold">Payment mode</th>
                                                            <th className="px-3 py-2 font-semibold">Description</th>
                                                            <th className="px-3 py-2 font-semibold">Accountant review</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100">
                                                        {booking.payments.map((payment, index) => (
                                                            <tr key={`${booking.id}-payment-desktop-${index}`}>
                                                                <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-900">
                                                                    {currencyFormatter.format(payment.amount)}
                                                                </td>
                                                                <td className="whitespace-nowrap px-3 py-3 text-slate-700">
                                                                    {payment.paymentMode}
                                                                </td>
                                                                <td className="px-3 py-3 text-slate-700">
                                                                    {payment.description || "—"}
                                                                </td>
                                                                <td className="whitespace-nowrap px-3 py-3">
                                                                    <div className="flex items-center gap-2">
                                                                        {payment.accountantReviewStatus === "PENDING_REVIEW" && (
                                                                            <PaymentReviewCheckbox
                                                                                paymentId={payment.id}
                                                                            />
                                                                        )}
                                                                        <ReviewStatusBadge
                                                                            status={payment.accountantReviewStatus}
                                                                        />
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </section>
                        ))}
                    </div>
                )}
            </div>
        </main>
        </PaymentReviewSelectionProvider>
    );
}

function BookingDetail({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {label}
            </dt>
            <dd className="mt-1 font-medium text-slate-800">{value}</dd>
        </div>
    );
}

function ReviewStatusBadge({
    status,
}: {
    status: "PENDING_REVIEW" | "REVIEWED";
}) {
    return (
        <span
            className={
                status === "REVIEWED"
                    ? "inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"
                    : "inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700"
            }
        >
            {status === "REVIEWED" ? "Reviewed" : "Pending accountant review"}
        </span>
    );
}
