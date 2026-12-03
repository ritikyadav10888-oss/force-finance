import { and, eq, sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { bookingTurfPlatforms } from "@/db/model/bookingTurfPlatform.model";
import { paymentRecords } from "@/db/model/paymentRecords.model";

export type BookingSummary = {
    bookingCount: number;
    amountCollected: number;
    pendingAmount: number;
    bookedMinutes: number;
};

export async function getBookingSummary(
    filters: SQL[],
    paymentCondition?: SQL,
): Promise<BookingSummary> {
    const paidAmount = sql<number>`coalesce(sum(${paymentRecords.amount}), 0)`;
    const bookedMinutes = sql<number>`(
        (
            (
                cast(substr(${bookings.endTime}, 1, 2) as integer) * 60
                + cast(substr(${bookings.endTime}, 4, 2) as integer)
                - cast(substr(${bookings.startTime}, 1, 2) as integer) * 60
                - cast(substr(${bookings.startTime}, 4, 2) as integer)
                + 1440
            ) % 1440
        ) * (
            select count(*)
            from ${bookingTurfPlatforms}
            where ${bookingTurfPlatforms.bookingId} = ${bookings.id}
        )
    )`;

    const perBooking = db
        .select({
            total: bookings.total,
            amountCollected: paidAmount.as("amount_collected"),
            bookedMinutes: bookedMinutes.as("booked_minutes"),
        })
        .from(bookings)
        .leftJoin(paymentRecords, eq(paymentRecords.bookingId, bookings.id))
        .where(filters.length > 0 ? and(...filters) : undefined)
        .groupBy(bookings.id)
        .having(paymentCondition)
        .as("booking_summary");

    const summary = await db
        .select({
            bookingCount: sql<number>`count(*)`,
            amountCollected: sql<number>`coalesce(sum(${perBooking.amountCollected}), 0)`,
            pendingAmount: sql<number>`coalesce(sum(max(${perBooking.total} - ${perBooking.amountCollected}, 0)), 0)`,
            bookedMinutes: sql<number>`coalesce(sum(${perBooking.bookedMinutes}), 0)`,
        })
        .from(perBooking)
        .get();

    return {
        bookingCount: summary?.bookingCount ?? 0,
        amountCollected: summary?.amountCollected ?? 0,
        pendingAmount: summary?.pendingAmount ?? 0,
        bookedMinutes: summary?.bookedMinutes ?? 0,
    };
}
