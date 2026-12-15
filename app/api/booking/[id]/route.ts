import { and, eq, gt, inArray, lt, ne, sql } from "drizzle-orm";

import { db } from "@/db";
import { additionalStuffs } from "@/db/model/additionalStuff.model";
import { bookings } from "@/db/model/booking.model";
import { bookingTurfPlatforms } from "@/db/model/bookingTurfPlatform.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { getBookingAccess } from "@/lib/auth/booking-access";
import { createBookingValidator, updateBookingNoteValidator } from "@/validators/booking.validator";
import { formatBookingTime } from "@/lib/bookings/time-format";
import { bumpBookingsVersion } from "@/lib/changes/bookings-version";

class BookingUpdateError extends Error {
    constructor(
        message: string,
        readonly status: number,
    ) {
        super(message);
    }
}

/**
 * Edit a booking: date, time, grounds, customer, platform, ground price and note.
 * The body has the same shape as creating a booking; "total" is the ground price and
 * the booking's additional items are added on top. Staff can only edit their own turf.
 */
export async function PUT(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const { user, turfId, response } = await getBookingAccess();

    if (response || !user) return response;

    const { id } = await params;
    const bookingId = Number(id);

    if (!Number.isSafeInteger(bookingId) || bookingId < 1) {
        return Response.json({ error: "Invalid booking ID." }, { status: 400 });
    }

    let body: unknown;

    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }

    const validation = createBookingValidator.safeParse(body);

    if (!validation.success) {
        return Response.json(
            { error: validation.error.issues[0]?.message ?? "Check the booking details and try again." },
            { status: 400 },
        );
    }

    const values = validation.data;

    try {
        await db.transaction(async (transaction) => {
            const existing = await transaction
                .select({ id: bookings.id, turfId: bookings.turfId, totalAmountPaid: bookings.totalAmountPaid })
                .from(bookings)
                .where(
                    and(
                        eq(bookings.id, bookingId),
                        turfId === null ? undefined : eq(bookings.turfId, turfId),
                    ),
                )
                .get();

            if (!existing) {
                throw new BookingUpdateError("Booking not found.", 404);
            }

            if (existing.turfId === null || values.turfId !== existing.turfId) {
                throw new BookingUpdateError("A booking cannot be moved to another turf.", 400);
            }

            const selectedGrounds = await transaction
                .select({ id: turfPlatform.id })
                .from(turfPlatform)
                .where(
                    and(
                        inArray(turfPlatform.id, values.turfPlatformIds),
                        eq(turfPlatform.turfId, existing.turfId),
                    ),
                )
                .all();

            if (selectedGrounds.length !== values.turfPlatformIds.length) {
                throw new BookingUpdateError("One or more selected grounds do not belong to that turf.", 400);
            }

            // Same overlap rule as creating a booking, ignoring this booking's own slots.
            const clash = await transaction
                .select({
                    groundName: turfPlatform.name,
                    startTime: bookings.startTime,
                    endTime: bookings.endTime,
                })
                .from(bookingTurfPlatforms)
                .innerJoin(bookings, eq(bookings.id, bookingTurfPlatforms.bookingId))
                .innerJoin(turfPlatform, eq(turfPlatform.id, bookingTurfPlatforms.turfPlatformId))
                .where(
                    and(
                        ne(bookings.id, bookingId),
                        eq(bookings.date, values.date),
                        inArray(bookingTurfPlatforms.turfPlatformId, values.turfPlatformIds),
                        lt(bookings.startTime, values.endTime),
                        gt(bookings.endTime, values.startTime),
                    ),
                )
                .get();

            if (clash) {
                throw new BookingUpdateError(
                    `${clash.groundName} is already booked from ${formatBookingTime(clash.startTime)} to ${formatBookingTime(clash.endTime)} on that date.`,
                    409,
                );
            }

            const items = await transaction
                .select({
                    total: sql<number>`coalesce(sum(${additionalStuffs.price} * ${additionalStuffs.quantity}), 0)`,
                })
                .from(additionalStuffs)
                .where(eq(additionalStuffs.bookingId, bookingId))
                .get();
            const additionalTotal = Number(items?.total ?? 0);
            const newTotal = values.total + additionalTotal;
            const amountPaid = existing.totalAmountPaid ?? 0;

            if (newTotal < amountPaid) {
                throw new BookingUpdateError(
                    `The total cannot be less than the ₹${amountPaid.toLocaleString("en-IN")} already paid.`,
                    409,
                );
            }

            await transaction
                .update(bookings)
                .set({
                    date: values.date,
                    startTime: values.startTime,
                    endTime: values.endTime,
                    name: values.name,
                    contactNumber: values.contactNumber,
                    total: newTotal,
                    platform: values.platform,
                    note: values.note || null,
                    paymentStatus: amountPaid >= newTotal ? "PAID" : "PENDING",
                })
                .where(eq(bookings.id, bookingId))
                .run();

            await transaction
                .delete(bookingTurfPlatforms)
                .where(eq(bookingTurfPlatforms.bookingId, bookingId))
                .run();

            await transaction
                .insert(bookingTurfPlatforms)
                .values(values.turfPlatformIds.map((turfPlatformId) => ({ bookingId, turfPlatformId })))
                .run();
        });

        await bumpBookingsVersion();
        return Response.json({ success: true, booking: { id: bookingId } });
    } catch (error) {
        if (error instanceof BookingUpdateError) {
            return Response.json({ error: error.message }, { status: error.status });
        }

        console.error("Failed to update a booking:", error);
        return Response.json({ error: "Failed to update the booking." }, { status: 500 });
    }
}

/** Update the booking note. Staff can only edit bookings of their own turf. */
export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const { user, turfId, response } = await getBookingAccess();

    if (response || !user) return response;

    const { id } = await params;
    const bookingId = Number(id);

    if (!Number.isSafeInteger(bookingId) || bookingId < 1) {
        return Response.json({ error: "Invalid booking ID." }, { status: 400 });
    }

    let body: unknown;

    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Invalid request body." }, { status: 400 });
    }

    const validation = updateBookingNoteValidator.safeParse(body);

    if (!validation.success) {
        return Response.json(
            { error: validation.error.issues[0]?.message ?? "Invalid note." },
            { status: 400 },
        );
    }

    try {
        const updated = await db
            .update(bookings)
            .set({ note: validation.data.note || null })
            .where(
                and(
                    eq(bookings.id, bookingId),
                    turfId === null ? undefined : eq(bookings.turfId, turfId),
                ),
            )
            .returning({ id: bookings.id, note: bookings.note })
            .all();

        if (updated.length === 0) {
            return Response.json({ error: "Booking not found." }, { status: 404 });
        }

        await bumpBookingsVersion();
        return Response.json({ success: true, note: updated[0].note });
    } catch (error) {
        console.error("Failed to update the booking note:", error);
        return Response.json({ error: "Failed to update the note." }, { status: 500 });
    }
}

export async function DELETE(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const { user, turfId, response } = await getBookingAccess();

    if (response || !user) return response;

    const { id } = await params;
    const bookingId = Number(id);

    if (!Number.isSafeInteger(bookingId) || bookingId < 1) {
        return Response.json({ error: "Invalid booking ID." }, { status: 400 });
    }

    try {
        const deleted = await db.transaction(async (transaction) => {
            const booking = await transaction
                .select({
                    id: bookings.id,
                    total: bookings.total,
                    totalAmountPaid: bookings.totalAmountPaid,
                })
                .from(bookings)
                .where(
                    and(
                        eq(bookings.id, bookingId),
                        turfId === null ? undefined : eq(bookings.turfId, turfId),
                    ),
                )
                .get();

            if (!booking) {
                return "not-found" as const;
            }

            if (user.role !== "ADMIN" && (booking.totalAmountPaid ?? 0) >= booking.total) {
                return "paid" as const;
            }

            await transaction
                .delete(bookings)
                .where(
                    and(
                        eq(bookings.id, bookingId),
                        turfId === null ? undefined : eq(bookings.turfId, turfId),
                    ),
                )
                .run();

            return "deleted" as const;
        });

        if (deleted === "not-found") {
            return Response.json({ error: "Booking not found." }, { status: 404 });
        }

        if (deleted === "paid") {
            return Response.json(
                { error: "Paid bookings cannot be deleted." },
                { status: 409 },
            );
        }

        await bumpBookingsVersion();
        return Response.json({ success: true });
    } catch (error) {
        console.error("Failed to delete a booking:", error);
        return Response.json({ error: "Failed to delete the booking." }, { status: 500 });
    }
}
