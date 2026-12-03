import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { bookingTurfPlatforms } from "@/db/model/bookingTurfPlatform.model";
import { turf } from "@/db/model/turf.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createBookingValidator } from "@/validators/booking.validator";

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

export async function GET() {
    const { user, response } = await authorizeStaff();

    if (response) {
        return response;
    }

    if (!user || user.turfId === null) {
        return Response.json({ error: "No turf is assigned to this staff account." }, { status: 403 });
    }
    const turfId = user.turfId;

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

    return Response.json({ turfs, grounds });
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

    try {
        const booking = db.transaction((transaction) => {
            const [createdBooking] = transaction
                .insert(bookings)
                .values({
                    turfId,
                    date: validation.data.date,
                    startTime: validation.data.startTime,
                    endTime: validation.data.endTime,
                    userId: user.id,
                    name: validation.data.name,
                    contactNumber: validation.data.contactNumber,
                    total: validation.data.total,
                    paymentStatus: "PENDING",
                    platform: validation.data.platform,
                })
                .returning({ id: bookings.id })
                .all();

            if (!createdBooking) {
                throw new Error("Booking insert returned no row.");
            }

            transaction
                .insert(bookingTurfPlatforms)
                .values(
                    validation.data.turfPlatformIds.map((turfPlatformId) => ({
                        bookingId: createdBooking.id,
                        turfPlatformId,
                    })),
                )
                .run();

            return createdBooking;
        });

        return Response.json({ booking }, { status: 201 });
    } catch (error) {
        console.error("Failed to create booking:", error);
        return Response.json({ error: "Failed to create booking." }, { status: 500 });
    }
}