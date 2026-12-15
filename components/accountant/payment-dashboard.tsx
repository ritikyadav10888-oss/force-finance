import { and, count, desc, eq, gte, inArray, lte, sql, type SQL } from "drizzle-orm";
import Link from "next/link";

import { AutoRefresh } from "@/components/booking/auto-refresh";

import { db } from "@/db";
import { BookingSummaryCards } from "@/components/booking/booking-summary-cards";
import { bookings } from "@/db/model/booking.model";
import { AVAILABLEPLATFORMS } from "@/db/model/constants";
import { paymentRecords } from "@/db/model/paymentRecords.model";
import { turf } from "@/db/model/turf.model";
import { getCurrentUserForRole } from "@/lib/auth/current-user";
import { formatBookingTime } from "@/lib/bookings/time-format";
import { getBookingDateRange } from "@/lib/bookings/date-range";
import { getBookingSummary } from "@/lib/bookings/get-booking-summary";
import { AccountantBookingFilters } from "@/components/accountant/accountant-booking-filters";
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
    startTime: string;
    endTime: string;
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

type DashboardSearchParams = {
    [key: string]: string | string[] | undefined;
};

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
const DEFAULT_PAGE_SIZE = 10;

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
});

function getSingleParam(value: string | string[] | undefined): string {
    return typeof value === "string" ? value : "";
}

function parsePositiveInteger(value: string): number | null {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function parsePageSize(value: string): number {
    const parsed = Number(value);
    return PAGE_SIZE_OPTIONS.includes(parsed as (typeof PAGE_SIZE_OPTIONS)[number])
        ? parsed
        : DEFAULT_PAGE_SIZE;
}

function getVisiblePages(currentPage: number, totalPages: number): Array<number | "ellipsis"> {
    if (totalPages <= 7) {
        return Array.from({ length: totalPages }, (_, index) => index + 1);
    }

    const pages = new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
    const sortedPages = [...pages]
        .filter((page) => page > 0 && page <= totalPages)
        .sort((left, right) => left - right);
    const visiblePages: Array<number | "ellipsis"> = [];

    sortedPages.forEach((page, index) => {
        if (index > 0 && page - sortedPages[index - 1] > 1) {
            visiblePages.push("ellipsis");
        }
        visiblePages.push(page);
    });

    return visiblePages;
}

export async function AccountantPaymentDashboard({
    searchParams,
}: {
    searchParams: Promise<DashboardSearchParams>;
}) {
    const user = await getCurrentUserForRole("ACCOUNTANT");
    const params = await searchParams;
    const turfId = parsePositiveInteger(getSingleParam(params.turf));
    const bookingId = parsePositiveInteger(getSingleParam(params.bookingId));
    const { startDate, endDate } = getBookingDateRange(
        getSingleParam(params.startDate),
        getSingleParam(params.endDate),
    );
    const platformValue = getSingleParam(params.platform);
    const platform =
        AVAILABLEPLATFORMS.find((availablePlatform) => availablePlatform === platformValue) ?? "ALL";
    const pageSize = parsePageSize(getSingleParam(params.limit));
    const requestedPage = parsePositiveInteger(getSingleParam(params.page)) ?? 1;
    const filters: SQL[] = [];

    if (turfId !== null) {
        filters.push(eq(bookings.turfId, turfId));
    }
    if (bookingId !== null) {
        filters.push(eq(bookings.id, bookingId));
    }
    if (startDate) {
        filters.push(gte(bookings.date, startDate));
    }
    if (endDate) {
        filters.push(lte(bookings.date, endDate));
    }
    if (platform !== "ALL") {
        filters.push(eq(bookings.platform, platform));
    }

    const whereCondition = filters.length ? and(...filters) : undefined;
    const [turfs, bookingCount, summary] = await Promise.all([
        db.select({ id: turf.id, name: turf.name }).from(turf).orderBy(turf.name).all(),
        db.select({ value: count() }).from(bookings).where(whereCondition).get(),
        getBookingSummary(filters),
    ]);

    const totalBookings = bookingCount?.value ?? 0;
    const totalPages = Math.ceil(totalBookings / pageSize);
    const page = totalPages > 0 ? Math.min(requestedPage, totalPages) : 1;
    const bookingRows = await db
        .select({
            bookingId: bookings.id,
            customerName: bookings.name,
            turfName: turf.name,
            date: bookings.date,
            startTime: bookings.startTime,
            endTime: bookings.endTime,
            totalAmount: bookings.total,
            paymentStatus: bookings.paymentStatus,
        })
        .from(bookings)
        .leftJoin(turf, eq(bookings.turfId, turf.id))
        .where(whereCondition)
        .orderBy(desc(bookings.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .all();

    const bookingsById = new Map<number, AccountantBooking>();

    for (const row of bookingRows) {
        bookingsById.set(row.bookingId, { ...row, id: row.bookingId, payments: [] });
    }

    const paymentRows = bookingRows.length
        ? await db
            .select({
                id: sql<number>`paymentRecords.rowid`,
                bookingId: paymentRecords.bookingId,
                amount: paymentRecords.amount,
                paymentMode: paymentRecords.paymentMode,
                description: paymentRecords.paymentDescription,
                accountantReviewStatus: paymentRecords.accountantReviewStatus,
            })
            .from(paymentRecords)
            .where(inArray(paymentRecords.bookingId, bookingRows.map((booking) => booking.bookingId)))
            .all()
        : [];

    for (const payment of paymentRows) {
        bookingsById.get(payment.bookingId)?.payments.push({
            id: payment.id,
            amount: payment.amount,
            paymentMode: payment.paymentMode,
            description: payment.description,
            accountantReviewStatus: payment.accountantReviewStatus,
        });
    }

    const groupedBookings = [...bookingsById.values()];
    const firstBooking = totalBookings === 0 ? 0 : (page - 1) * pageSize + 1;
    const lastBooking = Math.min(page * pageSize, totalBookings);
    const visiblePages = getVisiblePages(page, totalPages);

    function pageHref(targetPage: number): string {
        const query = new URLSearchParams();
        if (turfId !== null) query.set("turf", String(turfId));
        if (bookingId !== null) query.set("bookingId", String(bookingId));
        if (startDate) query.set("startDate", startDate);
        if (endDate) query.set("endDate", endDate);
        if (platform !== "ALL") query.set("platform", platform);
        query.set("limit", String(pageSize));
        query.set("page", String(targetPage));
        return `/accountant?${query.toString()}`;
    }

    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <AutoRefresh />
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

                <BookingSummaryCards
                    summary={summary}
                    startDate={startDate}
                    endDate={endDate}
                />

                <AccountantBookingFilters
                    turfs={turfs}
                    turfId={turfId}
                    bookingId={bookingId}
                    startDate={startDate}
                    endDate={endDate}
                    platform={platform}
                    pageSize={pageSize}
                />

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-slate-600">
                        Showing {firstBooking}-{lastBooking} of {totalBookings} bookings
                    </p>
                    {totalPages > 1 && (
                        <nav aria-label="Booking pages" className="flex flex-wrap items-center gap-1">
                            {page > 1 ? (
                                <Link
                                    className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-white"
                                    href={pageHref(page - 1)}
                                >
                                    Previous
                                </Link>
                            ) : (
                                <span className="cursor-not-allowed rounded-lg px-3 py-2 text-sm text-slate-400">
                                    Previous
                                </span>
                            )}
                            {visiblePages.map((pageNumber, index) => pageNumber === "ellipsis" ? (
                                <span aria-hidden="true" className="px-2 text-slate-400" key={`ellipsis-${index}`}>
                                    …
                                </span>
                            ) : (
                                <Link
                                    aria-current={pageNumber === page ? "page" : undefined}
                                    className={`min-w-10 rounded-lg px-3 py-2 text-center text-sm font-medium ${
                                        pageNumber === page
                                            ? "bg-indigo-600 text-white"
                                            : "text-slate-700 hover:bg-white"
                                    }`}
                                    href={pageHref(pageNumber)}
                                    key={pageNumber}
                                >
                                    {pageNumber}
                                </Link>
                            ))}
                            {page < totalPages ? (
                                <Link
                                    className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-white"
                                    href={pageHref(page + 1)}
                                >
                                    Next
                                </Link>
                            ) : (
                                <span className="cursor-not-allowed rounded-lg px-3 py-2 text-sm text-slate-400">
                                    Next
                                </span>
                            )}
                        </nav>
                    )}
                </div>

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
                            <PaymentReviewSelectionProvider bookingId={booking.id} key={booking.id}>
                                <section
                                    aria-labelledby={`booking-${booking.id}`}
                                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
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
                                        <BookingDetail label="Start time" value={formatBookingTime(booking.startTime)} />
                                        <BookingDetail label="End time" value={formatBookingTime(booking.endTime)} />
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
                                    <div className="border-t border-slate-100 p-5 sm:p-6">
                                        <PaymentReviewAction />
                                    </div>
                                </section>
                            </PaymentReviewSelectionProvider>
                        ))}
                    </div>
                )}
            </div>
        </main>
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
