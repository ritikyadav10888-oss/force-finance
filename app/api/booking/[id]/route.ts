import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { getBookingAccess } from "@/lib/auth/booking-access";
import { updateBookingNoteValidator } from "@/validators/booking.validator";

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

        return Response.json({ success: true });
    } catch (error) {
        console.error("Failed to delete a booking:", error);
        return Response.json({ error: "Failed to delete the booking." }, { status: 500 });
    }
}
