import {
    and,
    count,
    desc,
    eq,
    gte,
    inArray,
    like,
    lt,
    lte,
    or,
    sql,
    type SQL,
} from "drizzle-orm";
import { Suspense } from "react";

import { AutoRefresh } from "@/components/booking/auto-refresh";

import { BookingList, type PaymentFilter } from "@/components/staff/booking-list";
import { BookingSummaryCards } from "@/components/booking/booking-summary-cards";
import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { bookingTurfPlatforms } from "@/db/model/bookingTurfPlatform.model";
import { paymentRecords } from "@/db/model/paymentRecords.model";
import { turf } from "@/db/model/turf.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { AVAILABLEPLATFORMS } from "@/db/model/constants";
import { getCurrentUserForRole } from "@/lib/auth/current-user";
import { getBookingDateRange } from "@/lib/bookings/date-range";
import { parseGroundIds } from "@/lib/bookings/ground-filter";
import { getBookingSummary } from "@/lib/bookings/get-booking-summary";

const DEFAULT_PAGE_SIZE = 10;
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

type AdminSearchParams = {
    [key: string]: string | string[] | undefined;
};

function getSingleParam(value: string | string[] | undefined): string {
    return typeof value === "string" ? value : "";
}

function parsePage(value: string): number {
    const page = Number(value);
    return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

function parsePageSize(value: string): number {
    const pageSize = Number(value);
    return PAGE_SIZE_OPTIONS.includes(pageSize as (typeof PAGE_SIZE_OPTIONS)[number])
        ? pageSize
        : DEFAULT_PAGE_SIZE;
}

function parsePaymentFilter(value: string): PaymentFilter {
    if (value === "PAID" || value === "UNPAID") {
        return value;
    }

    return "ALL";
}

export default function AdminBookingsPage({
    searchParams,
}: {
    searchParams: Promise<AdminSearchParams>;
}) {
    return (
        <Suspense fallback={<BookingsLoading />}>
            <AdminBookingsContent searchParams={searchParams} />
        </Suspense>
    );
}

async function AdminBookingsContent({
    searchParams,
}: {
    searchParams: Promise<AdminSearchParams>;
}) {
    await getCurrentUserForRole("ADMIN");

    const params = await searchParams;
    const search = getSingleParam(params.search).trim();
    const { startDate, endDate } = getBookingDateRange(
        getSingleParam(params.startDate),
        getSingleParam(params.endDate),
    );
    const selectedGroundIds = parseGroundIds(getSingleParam(params.ground));
    const paymentFilter = parsePaymentFilter(getSingleParam(params.payment));
    const platformValue = getSingleParam(params.platform);
    const selectedPlatform =
        AVAILABLEPLATFORMS.find((platform) => platform === platformValue) ?? "ALL";
    const requestedPage = parsePage(getSingleParam(params.page));
    const pageSize = parsePageSize(getSingleParam(params.limit));

    const filters: SQL[] = [];

    if (search) {
        const searchCondition = or(
            like(bookings.name, `%${search}%`),
            sql`cast(${bookings.id} as text) like ${`%${search}%`}`,
        );
        if (searchCondition) filters.push(searchCondition);
    }
    if (startDate) filters.push(gte(bookings.date, startDate));
    if (endDate) filters.push(lte(bookings.date, endDate));
    if (selectedGroundIds.length > 0) {
        filters.push(
            inArray(
                bookings.id,
                db
                    .select({ bookingId: bookingTurfPlatforms.bookingId })
                    .from(bookingTurfPlatforms)
                    .where(inArray(bookingTurfPlatforms.turfPlatformId, selectedGroundIds)),
            ),
        );
    }
    if (selectedPlatform !== "ALL") {
        filters.push(eq(bookings.platform, selectedPlatform));
    }

    const paidAmount = sql<number>`coalesce(sum(${paymentRecords.amount}), 0)`;
    const paymentCondition =
        paymentFilter === "PAID"
            ? gte(paidAmount, bookings.total)
            : paymentFilter === "UNPAID"
              ? lt(paidAmount, bookings.total)
              : undefined;

    const matchingBookingIds = db
        .select({ id: bookings.id })
        .from(bookings)
        .leftJoin(paymentRecords, eq(paymentRecords.bookingId, bookings.id))
        .where(filters.length ? and(...filters) : undefined)
        .groupBy(bookings.id)
        .having(paymentCondition)
        .as("matching_bookings");

    const [bookingCount, grounds, summary] = await Promise.all([
        db.select({ value: count() }).from(matchingBookingIds).get(),
        db
            .select({
                id: turfPlatform.id,
                name: turfPlatform.name,
                turfName: turf.name,
            })
            .from(turfPlatform)
            .leftJoin(turf, eq(turfPlatform.turfId, turf.id))
            .all(),
        getBookingSummary(filters, paymentCondition),
    ]);

    const totalBookings = bookingCount?.value ?? 0;
    const totalPages = Math.ceil(totalBookings / pageSize);
    const page = totalPages > 0 ? Math.min(requestedPage, totalPages) : 1;

    const paginatedBookings = await db
        .select({
            id: bookings.id,
            name: bookings.name,
            contactNumber: bookings.contactNumber,
            note: bookings.note,
            date: bookings.date,
            total: bookings.total,
            amountPaid: paidAmount,
            turfName: turf.name,
        })
        .from(bookings)
        .leftJoin(paymentRecords, eq(paymentRecords.bookingId, bookings.id))
        .leftJoin(turf, eq(bookings.turfId, turf.id))
        .where(filters.length ? and(...filters) : undefined)
        .groupBy(bookings.id)
        .having(paymentCondition)
        .orderBy(desc(bookings.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .all();
    const bookingGrounds = paginatedBookings.length
        ? await db
              .select({
                  bookingId: bookingTurfPlatforms.bookingId,
                  name: turfPlatform.name,
              })
              .from(bookingTurfPlatforms)
              .innerJoin(turfPlatform, eq(bookingTurfPlatforms.turfPlatformId, turfPlatform.id))
              .where(inArray(bookingTurfPlatforms.bookingId, paginatedBookings.map(({ id }) => id)))
              .all()
        : [];
    const groundNamesByBooking = new Map<number, string[]>();
    for (const ground of bookingGrounds) {
        const names = groundNamesByBooking.get(ground.bookingId) ?? [];
        names.push(ground.name);
        groundNamesByBooking.set(ground.bookingId, names);
    }
    const bookingsWithGrounds = paginatedBookings.map((booking) => ({
        ...booking,
        groundName: groundNamesByBooking.get(booking.id)?.join(", ") ?? null,
    }));

    return (
        <>
            <AutoRefresh />
            <div className="bg-slate-100 px-4 pt-8 sm:px-6">
                <div className="mx-auto max-w-360">
                    <BookingSummaryCards summary={summary} startDate={startDate} endDate={endDate} />
                </div>
            </div>
            <BookingList
                bookings={bookingsWithGrounds}
                managedTurf={{
                    name: "All turfs",
                    address: "Review and manage bookings across every turf.",
                    groundCount: grounds.length,
                    headingLabel: "All turfs",
                    description: "This dashboard shows bookings and grounds across every turf.",
                }}
                startDate={startDate}
                endDate={endDate}
                grounds={grounds.map((ground) => ({
                    id: ground.id,
                    name: ground.name,
                    turfName: ground.turfName ?? undefined,
                }))}
                page={page}
                pageSize={pageSize}
                paymentFilter={paymentFilter}
                search={search}
                selectedGroundIds={selectedGroundIds}
                selectedPlatform={selectedPlatform}
                totalBookings={totalBookings}
                totalPages={totalPages}
                basePath="/admin/bookings"
                bookingDetailBasePath="/admin/bookings"
            />
        </>
    );
}

function BookingsLoading() {
    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
            <p className="text-sm text-slate-600">Loading bookings...</p>
        </main>
    );
}
