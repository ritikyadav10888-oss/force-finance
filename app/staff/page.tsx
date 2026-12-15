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

type StaffSearchParams = {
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

export default function StaffPage({
    searchParams,
}: {
    searchParams: Promise<StaffSearchParams>;
}) {
    return (
        <Suspense fallback={<StaffLoading />}>
            <StaffPageContent searchParams={searchParams} />
        </Suspense>
    );
}

async function StaffPageContent({
    searchParams,
}: {
    searchParams: Promise<StaffSearchParams>;
}) {
    const user = await getCurrentUserForRole("STAFF");

    if (user.turfId === null) {
        return <MissingTurfAssignment />;
    }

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
    filters.push(eq(bookings.turfId, user.turfId));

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

    const [bookingCount, managedTurf, grounds, summary] = await Promise.all([
        db.select({ value: count() }).from(matchingBookingIds).get(),
        db
            .select({ name: turf.name, address: turf.address })
            .from(turf)
            .where(eq(turf.id, user.turfId))
            .get(),
        db
            .select({ id: turfPlatform.id, name: turfPlatform.name })
            .from(turfPlatform)
            .where(eq(turfPlatform.turfId, user.turfId))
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
        })
        .from(bookings)
        .leftJoin(paymentRecords, eq(paymentRecords.bookingId, bookings.id))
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
                    name: managedTurf?.name ?? `Turf ${user.turfId}`,
                    address: managedTurf?.address,
                    groundCount: grounds.length,
                    headingLabel: "Your managed turf",
                    description: "This dashboard shows bookings and grounds for your assigned turf.",
                }}
                startDate={startDate}
                endDate={endDate}
                grounds={grounds}
                page={page}
                pageSize={pageSize}
                paymentFilter={paymentFilter}
                search={search}
                selectedGroundIds={selectedGroundIds}
                selectedPlatform={selectedPlatform}
                totalBookings={totalBookings}
                totalPages={totalPages}
            />
        </>
    );
}

function MissingTurfAssignment() {
    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <section className="mx-auto max-w-3xl rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
                <h1 className="text-xl font-bold text-slate-900">Turf assignment required</h1>
                <p className="mt-2 text-sm text-slate-600">
                    Sign out and back in after an administrator assigns your turf.
                </p>
            </section>
        </main>
    );
}

function StaffLoading() {
    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
            <p className="text-sm text-slate-600">Loading bookings...</p>
        </main>
    );
}
