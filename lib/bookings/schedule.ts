import { and, asc, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { bookingTurfPlatforms } from "@/db/model/bookingTurfPlatform.model";
import { paymentRecords } from "@/db/model/paymentRecords.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";

export type ScheduleBooking = {
    id: number;
    name: string;
    startTime: string;
    endTime: string;
    total: number;
    amountPaid: number;
    platform: string | null;
    note: string | null;
    groundIds: number[];
};

export type ScheduleGround = {
    id: number;
    name: string;
};

export type ScheduleGroundGroup = {
    label: string;
    grounds: ScheduleGround[];
};

/** "Turf 3" -> "Turf", "Mitti Wicket 1" -> "Mitti Wicket", "T-2" -> "T". */
export function groupLabel(groundName: string): string {
    const label = groundName.replace(/[\s-]*\d+\s*$/, "").trim();
    return label || groundName;
}

/** Natural sort so "Turf 10" comes after "Turf 9". */
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/**
 * Loads one turf's grounds (grouped like the Excel sheets: Turf / Mitti Wicket / ...)
 * and every booking on that date with the grounds it uses.
 */
export async function getDaySchedule(turfId: number, date: string) {
    const grounds = await db
        .select({ id: turfPlatform.id, name: turfPlatform.name })
        .from(turfPlatform)
        .where(eq(turfPlatform.turfId, turfId))
        .all();

    // Sections appear in the order their grounds were added (e.g. Turf before Mitti Wicket);
    // grounds inside a section are in natural order (Turf 1, Turf 2, ... Turf 10).
    grounds.sort((a, b) => a.id - b.id);

    const groups: ScheduleGroundGroup[] = [];
    for (const ground of grounds) {
        const label = groupLabel(ground.name);
        const group = groups.find((existing) => existing.label === label);
        if (group) {
            group.grounds.push(ground);
        } else {
            groups.push({ label, grounds: [ground] });
        }
    }

    for (const group of groups) {
        group.grounds.sort((a, b) => collator.compare(a.name, b.name));
    }

    const dayBookings = await db
        .select({
            id: bookings.id,
            name: bookings.name,
            startTime: bookings.startTime,
            endTime: bookings.endTime,
            total: bookings.total,
            platform: bookings.platform,
            note: bookings.note,
            amountPaid: sql<number>`coalesce(sum(${paymentRecords.amount}), 0)`,
        })
        .from(bookings)
        .leftJoin(paymentRecords, eq(paymentRecords.bookingId, bookings.id))
        .where(and(eq(bookings.turfId, turfId), eq(bookings.date, date)))
        .groupBy(bookings.id)
        .orderBy(asc(bookings.startTime))
        .all();

    const links = dayBookings.length
        ? await db
              .select({
                  bookingId: bookingTurfPlatforms.bookingId,
                  groundId: bookingTurfPlatforms.turfPlatformId,
              })
              .from(bookingTurfPlatforms)
              .where(inArray(bookingTurfPlatforms.bookingId, dayBookings.map(({ id }) => id)))
              .all()
        : [];

    const scheduleBookings: ScheduleBooking[] = dayBookings.map((booking) => ({
        ...booking,
        groundIds: links
            .filter((link) => link.bookingId === booking.id && link.groundId !== null)
            .map((link) => link.groundId as number),
    }));

    return { groups, bookings: scheduleBookings };
}
