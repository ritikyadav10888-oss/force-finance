import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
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
    const { response } = await authorizeStaff();

    if (response) {
        return response;
    }

    const [turfs, grounds] = await Promise.all([
        db.select({ id: turf.id, name: turf.name }).from(turf).all(),
        db
            .select({
                id: turfPlatform.id,
                name: turfPlatform.name,
                turfId: turfPlatform.turfId,
            })
            .from(turfPlatform)
            .all(),
    ]);

    return Response.json({ turfs, grounds });
}

export async function POST(request: Request) {
    const { user, response } = await authorizeStaff();

    if (response || !user) {
        return response;
    }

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

    const selectedGround = await db
        .select({ id: turfPlatform.id })
        .from(turfPlatform)
        .where(
            and(
                eq(turfPlatform.id, validation.data.turfPlatformId),
                eq(turfPlatform.turfId, validation.data.turfId),
            ),
        )
        .get();

    if (!selectedGround) {
        return Response.json({ error: "The selected ground does not belong to that turf." }, { status: 400 });
    }

    try {
        const [booking] = await db
            .insert(bookings)
            .values({
                turfId: validation.data.turfId,
                turfPlatformId: validation.data.turfPlatformId,
                duration: `${validation.data.duration} hours`,
                date: validation.data.date,
                time: validation.data.time,
                userId: user.id,
                name: validation.data.name,
                contactNumber: validation.data.contactNumber,
                groundPrice: validation.data.groundRate,
                total: Math.round(validation.data.duration * validation.data.groundRate),
                paymentStatus: "PENDING",
            })
            .returning({ id: bookings.id });

        if (!booking) {
            throw new Error("Booking insert returned no row.");
        }

        return Response.json({ booking }, { status: 201 });
    } catch (error) {
        console.error("Failed to create booking:", error);
        return Response.json({ error: "Failed to create booking." }, { status: 500 });
    }
}