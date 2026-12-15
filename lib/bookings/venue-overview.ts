import { asc, count, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { bookingTurfPlatforms } from "@/db/model/bookingTurfPlatform.model";
import { turf } from "@/db/model/turf.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { groupLabel } from "@/lib/bookings/schedule";

/** Bookable hours per ground per day: 6am to 2am the next morning. */
export const OPEN_HOURS_PER_GROUND = 20;

export type VenueFacility = {
    /** "Turf", "Badminton", "Pickleball", "Mitti Wicket", ... */
    label: string;
    groundCount: number;
    /** Distinct bookings on the selected date that use at least one of these grounds. */
    bookingCount: number;
    /** Ground-hours booked on the selected date (2 grounds for 3 hours = 6). */
    bookedHours: number;
};

export type VenueOverview = {
    id: number;
    name: string;
    address: string | null;
    facilities: VenueFacility[];
    groundIds: number[];
    groundCount: number;
    bookingCount: number;
    bookingTotal: number;
};

function toMinutes(time: string): number {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
}

/**
 * Every venue with its facilities ("Turf 6 · Badminton 4 · Pickleball 2") and,
 * for the given date, how many bookings and booked hours each facility has.
 */
export async function getVenueOverview(date: string): Promise<VenueOverview[]> {
    const [venues, grounds, dayLinks, dayTotals] = await Promise.all([
        db
            .select({ id: turf.id, name: turf.name, address: turf.address })
            .from(turf)
            .orderBy(asc(turf.name))
            .all(),
        db
            .select({ id: turfPlatform.id, name: turfPlatform.name, turfId: turfPlatform.turfId })
            .from(turfPlatform)
            .orderBy(asc(turfPlatform.id))
            .all(),
        db
            .select({
                bookingId: bookings.id,
                groundId: bookingTurfPlatforms.turfPlatformId,
                startTime: bookings.startTime,
                endTime: bookings.endTime,
            })
            .from(bookingTurfPlatforms)
            .innerJoin(bookings, eq(bookings.id, bookingTurfPlatforms.bookingId))
            .where(eq(bookings.date, date))
            .all(),
        db
            .select({
                turfId: bookings.turfId,
                bookingCount: count(),
                bookingTotal: sql<number>`coalesce(sum(${bookings.total}), 0)`,
            })
            .from(bookings)
            .where(eq(bookings.date, date))
            .groupBy(bookings.turfId)
            .all(),
    ]);

    return venues.map((venue) => {
        const venueGrounds = grounds.filter((ground) => ground.turfId === venue.id);
        const facilities: (VenueFacility & { groundIds: Set<number>; bookingIds: Set<number> })[] = [];

        // Facilities appear in the order their grounds were added (Turf before Badminton, ...).
        for (const ground of venueGrounds) {
            const label = groupLabel(ground.name);
            let facility = facilities.find((existing) => existing.label === label);
            if (!facility) {
                facility = {
                    label,
                    groundCount: 0,
                    bookingCount: 0,
                    bookedHours: 0,
                    groundIds: new Set(),
                    bookingIds: new Set(),
                };
                facilities.push(facility);
            }
            facility.groundCount += 1;
            facility.groundIds.add(ground.id);
        }

        for (const link of dayLinks) {
            if (link.groundId === null) continue;
            const facility = facilities.find((existing) => existing.groundIds.has(link.groundId as number));
            if (!facility) continue;
            facility.bookingIds.add(link.bookingId);
            facility.bookedHours += Math.max(0, toMinutes(link.endTime) - toMinutes(link.startTime)) / 60;
        }

        const totals = dayTotals.find((row) => row.turfId === venue.id);

        return {
            id: venue.id,
            name: venue.name ?? `Venue ${venue.id}`,
            address: venue.address,
            groundIds: venueGrounds.map((ground) => ground.id),
            groundCount: venueGrounds.length,
            bookingCount: totals?.bookingCount ?? 0,
            bookingTotal: Number(totals?.bookingTotal ?? 0),
            facilities: facilities.map(({ label, groundCount, bookedHours, bookingIds }) => ({
                label,
                groundCount,
                bookedHours,
                bookingCount: bookingIds.size,
            })),
        };
    });
}
