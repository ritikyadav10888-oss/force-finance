import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { getBookingAccess } from "@/lib/auth/booking-access";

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
