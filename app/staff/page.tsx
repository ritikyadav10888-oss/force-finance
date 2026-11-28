import {
    and,
    count,
    desc,
    eq,
    gte,
    like,
    lt,
    lte,
    or,
    sql,
    type SQL,
} from "drizzle-orm";
import { Suspense } from "react";

import { BookingList, type PaymentFilter } from "@/components/staff/booking-list";
import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { paymentRecords } from "@/db/model/paymentRecords.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { getCurrentUserForRole } from "@/lib/auth/current-user";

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
    await getCurrentUserForRole("STAFF");

    const params = await searchParams;
    const search = getSingleParam(params.search).trim();
    const startDate = getSingleParam(params.startDate);
    const endDate = getSingleParam(params.endDate);
    const groundParam = getSingleParam(params.ground);
    const groundId = Number(groundParam);
    const selectedGroundId =
        groundParam !== "" && Number.isSafeInteger(groundId) && groundId > 0
            ? groundId
            : null;
    const paymentFilter = parsePaymentFilter(getSingleParam(params.payment));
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
    if (selectedGroundId !== null) {
        filters.push(eq(bookings.turfPlatformId, selectedGroundId));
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

    const [bookingCount, grounds] = await Promise.all([
        db.select({ value: count() }).from(matchingBookingIds).get(),
        db.select({ id: turfPlatform.id, name: turfPlatform.name }).from(turfPlatform).all(),
    ]);

    const totalBookings = bookingCount?.value ?? 0;
    const totalPages = Math.ceil(totalBookings / pageSize);
    const page = totalPages > 0 ? Math.min(requestedPage, totalPages) : 1;

    const paginatedBookings = await db
        .select({
            id: bookings.id,
            name: bookings.name,
            contactNumber: bookings.contactNumber,
            date: bookings.date,
            groundId: bookings.turfPlatformId,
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

    return (
        <BookingList
            bookings={paginatedBookings}
            startDate={startDate}
            endDate={endDate}
            grounds={grounds}
            page={page}
            pageSize={pageSize}
            paymentFilter={paymentFilter}
            search={search}
            selectedGroundId={selectedGroundId}
            totalBookings={totalBookings}
            totalPages={totalPages}
        />
    );
}

function StaffLoading() {
    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
            <p className="text-sm text-slate-600">Loading bookings...</p>
        </main>
    );
}
