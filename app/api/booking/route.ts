import { and, asc, eq, gt, inArray, lt, ne } from "drizzle-orm";

import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { bookingTurfPlatforms } from "@/db/model/bookingTurfPlatform.model";
import { paymentRecords } from "@/db/model/paymentRecords.model";
import { turf } from "@/db/model/turf.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createBookingValidator } from "@/validators/booking.validator";
import { formatBookingDate, formatBookingTime } from "@/lib/bookings/time-format";
import { bumpBookingsVersion } from "@/lib/changes/bookings-version";

async function authorizeStaff() {
    const user = await getCurrentUser();

    if (!user) {
        return {
            user: null,
            response: Response.json({ error: "Authentication required." }, { status: 401 }),
        };
    }


    if (user.role !== "STAFF") {
        return {
            user: null,
            response: Response.json({ error: "Staff access required." }, { status: 403 }),
        };
    }

    return { user, response: null };
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

class GroundAlreadyBookedError extends Error {}

export async function GET(request: Request) {
    const searchParams = new URL(request.url).searchParams;
    const user = await getCurrentUser();

    if (!user) {
        return Response.json({ error: "Authentication required." }, { status: 401 });
    }

    // Staff get their own turf. Admins (editing a booking) pass ?turfId=ID.
    let turfId: number;

    if (user.role === "STAFF") {
        if (user.turfId === null) {
            return Response.json({ error: "No turf is assigned to this staff account." }, { status: 403 });
        }
        turfId = user.turfId;
    } else if (user.role === "ADMIN") {
        const requestedTurfId = Number(searchParams.get("turfId") ?? "");
        if (!Number.isSafeInteger(requestedTurfId) || requestedTurfId < 1) {
            return Response.json({ error: "Choose a turf." }, { status: 400 });
        }
        turfId = requestedTurfId;
    } else {
        return Response.json({ error: "Staff or admin access required." }, { status: 403 });
    }

    // With ?date=YYYY-MM-DD, also return which grounds are already booked that day.
    const date = searchParams.get("date");

    if (date !== null && !DATE_PATTERN.test(date)) {
        return Response.json({ error: "Enter a valid booking date." }, { status: 400 });
    }

    // With ?exclude=ID (editing a booking), that booking's own slots are not reported as busy.
    const excludeId = Number(searchParams.get("exclude") ?? "");
    const excludeBooking = Number.isSafeInteger(excludeId) && excludeId > 0 ? excludeId : null;

    const busy = date === null
        ? []
        : await db
            .select({
                turfPlatformId: bookingTurfPlatforms.turfPlatformId,
                startTime: bookings.startTime,
                endTime: bookings.endTime,
            })
            .from(bookingTurfPlatforms)
            .innerJoin(bookings, eq(bookings.id, bookingTurfPlatforms.bookingId))
            .where(
                and(
                    eq(bookings.turfId, turfId),
                    eq(bookings.date, date),
                    excludeBooking === null ? undefined : ne(bookings.id, excludeBooking),
                ),
            )
            .all();

    const [turfs, grounds] = await Promise.all([
        db
            .select({ id: turf.id, name: turf.name })
            .from(turf)
            .where(eq(turf.id, turfId))
            .all(),
        db
            .select({
                id: turfPlatform.id,
                name: turfPlatform.name,
                platformType: turfPlatform.platformType,
                turfId: turfPlatform.turfId,
            })
            .from(turfPlatform)
            .where(eq(turfPlatform.turfId, turfId))
            .all(),
    ]);

    return Response.json({ turfs, grounds, busy });
}

export async function POST(request: Request) {
    const { user, response } = await authorizeStaff();

    if (response || !user) {
        return response;
    }

    if (user.turfId === null) {
        return Response.json({ error: "No turf is assigned to this staff account." }, { status: 403 });
    }
    const turfId = user.turfId;

    let body: unknown;

    try {
        body = await request.json();
    } catch (error) {
        if (error instanceof SyntaxError) {
            return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
        }

        throw error;
    }

    const validation = createBookingValidator.safeParse(body);

    if (!validation.success) {
        return Response.json({ error: "Check the booking details and try again." }, { status: 400 });
    }

    if (validation.data.turfId !== turfId) {
        return Response.json({ error: "You can only create bookings for your assigned turf." }, { status: 403 });
    }

    const selectedGrounds = await db
        .select({ id: turfPlatform.id })
        .from(turfPlatform)
        .where(
            and(
                inArray(turfPlatform.id, validation.data.turfPlatformIds),
                eq(turfPlatform.turfId, turfId),
            ),
        )
        .all();

    if (selectedGrounds.length !== validation.data.turfPlatformIds.length) {
        return Response.json({ error: "One or more selected grounds do not belong to that turf." }, { status: 400 });
    }

    // The main date first, then any extra dates (one booking per date), without repeats.
    const dates = [...new Set([validation.data.date, ...(validation.data.extraDates ?? [])])];

    try {
        const createdBookings = await db.transaction(async (transaction) => {
            // Two time ranges overlap when each one starts before the other ends.
            // Checked inside the transaction so two staff cannot book the same slot at once.
            // With several dates, every date is checked before anything is booked.
            const clash = await transaction
                .select({
                    groundName: turfPlatform.name,
                    date: bookings.date,
                    startTime: bookings.startTime,
                    endTime: bookings.endTime,
                })
                .from(bookingTurfPlatforms)
                .innerJoin(bookings, eq(bookings.id, bookingTurfPlatforms.bookingId))
                .innerJoin(turfPlatform, eq(turfPlatform.id, bookingTurfPlatforms.turfPlatformId))
                .where(
                    and(
                        inArray(bookings.date, dates),
                        inArray(bookingTurfPlatforms.turfPlatformId, validation.data.turfPlatformIds),
                        lt(bookings.startTime, validation.data.endTime),
                        gt(bookings.endTime, validation.data.startTime),
                    ),
                )
                .orderBy(asc(bookings.date))
                .get();

            if (clash) {
                const onDate = dates.length > 1 ? `on ${formatBookingDate(clash.date)}` : "on that date";
                throw new GroundAlreadyBookedError(
                    `${clash.groundName} is already booked from ${formatBookingTime(clash.startTime)} to ${formatBookingTime(clash.endTime)} ${onDate}. Nothing was booked.`,
                );
            }

            const created: { id: number; date: string }[] = [];
            const advance = validation.data.advanceAmount ?? 0;

            for (const date of dates) {
                // An advance already received belongs to the main date's booking.
                const advanceHere = created.length === 0 ? advance : 0;
                const [createdBooking] = await transaction
                    .insert(bookings)
                    .values({
                        turfId,
                        date,
                        startTime: validation.data.startTime,
                        endTime: validation.data.endTime,
                        userId: user.id,
                        name: validation.data.name,
                        contactNumber: validation.data.contactNumber,
                        total: validation.data.total,
                        totalAmountPaid: advanceHere,
                        paymentStatus: advanceHere > 0 && advanceHere >= validation.data.total ? "PAID" : "PENDING",
                        platform: validation.data.platform,
                        note: validation.data.note || null,
                    })
                    .returning({ id: bookings.id })
                    .all();

                if (!createdBooking) {
                    throw new Error("Booking insert returned no row.");
                }

                await transaction
                    .insert(bookingTurfPlatforms)
                    .values(
                        validation.data.turfPlatformIds.map((turfPlatformId) => ({
                            bookingId: createdBooking.id,
                            turfPlatformId,
                        })),
                    )
                    .run();

                if (advanceHere > 0) {
                    await transaction
                        .insert(paymentRecords)
                        .values({
                            bookingId: createdBooking.id,
                            amount: advanceHere,
                            paymentMode: validation.data.advanceMode ?? "UPI",
                            paymentDescription: validation.data.advanceDetails
                                ? `Advance: ${validation.data.advanceDetails}`
                                : "Advance received when booking",
                        })
                        .run();
                }

                created.push({ id: createdBooking.id, date });
            }

            return created;
        });

        await bumpBookingsVersion();
        // "booking" is the main date's booking; "bookings" lists every date created.
        return Response.json({ booking: { id: createdBookings[0].id }, bookings: createdBookings }, { status: 201 });
    } catch (error) {
        if (error instanceof GroundAlreadyBookedError) {
            return Response.json({ error: error.message }, { status: 409 });
        }

        console.error("Failed to create booking:", error);
        return Response.json({ error: "Failed to create booking." }, { status: 500 });
    }
}