import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { getCurrentUser } from "@/lib/auth/current-user";

export async function DELETE(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const user = await getCurrentUser();

    if (!user) {
        return Response.json({ error: "Authentication required." }, { status: 401 });
    }

    if (user.role !== "STAFF") {
        return Response.json({ error: "Staff access required." }, { status: 403 });
    }

    if (user.turfId === null) {
        return Response.json({ error: "No turf is assigned to this staff account." }, { status: 403 });
    }
    const turfId = user.turfId;

    const { id } = await params;
    const bookingId = Number(id);

    if (!Number.isSafeInteger(bookingId) || bookingId < 1) {
        return Response.json({ error: "Invalid booking ID." }, { status: 400 });
    }

    try {
        const deleted = db.transaction((transaction) => {
            const booking = transaction
                .select({
                    id: bookings.id,
                    total: bookings.total,
                    totalAmountPaid: bookings.totalAmountPaid,
                })
                .from(bookings)
                .where(
                    and(
                        eq(bookings.id, bookingId),
                        eq(bookings.turfId, turfId),
                    ),
                )
                .get();

            if (!booking) {
                return "not-found" as const;
            }

            if ((booking.totalAmountPaid ?? 0) >= booking.total) {
                return "paid" as const;
            }

            transaction
                .delete(bookings)
                .where(
                    and(
                        eq(bookings.id, bookingId),
                        eq(bookings.turfId, turfId),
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
