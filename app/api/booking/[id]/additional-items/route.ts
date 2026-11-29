import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { additionalStuffs } from "@/db/model/additionalStuff.model";
import { bookings } from "@/db/model/booking.model";
import { getCurrentUser } from "@/lib/auth/current-user";

const addAdditionalItemValidator = z.object({
    name: z.string().trim().min(1, "Enter an item name.").max(100),
    price: z.number().int().min(0).max(1_000_000),
    quantity: z.number().int().min(1).max(1_000),
});

export async function POST(
    request: Request,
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

    if (!Number.isInteger(bookingId) || bookingId < 1) {
        return Response.json({ error: "Invalid booking ID." }, { status: 400 });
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

    const validation = addAdditionalItemValidator.safeParse(body);

    if (!validation.success) {
        return Response.json(
            { error: "Enter a valid item name, price, and quantity." },
            { status: 400 },
        );
    }

    const { name, price, quantity } = validation.data;
    const amount = price * quantity;

    if (!Number.isSafeInteger(amount)) {
        return Response.json({ error: "The item amount is too large." }, { status: 400 });
    }

    try {
        const added = db.transaction((transaction) => {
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
                .insert(additionalStuffs)
                .values({ bookingId, name, price, quantity })
                .run();

            const updatedTotal = booking.total + amount;
            transaction
                .update(bookings)
                .set({
                    total: updatedTotal,
                    paymentStatus: (booking.totalAmountPaid ?? 0) >= updatedTotal ? "PAID" : "PENDING",
                })
                .where(
                    and(
                        eq(bookings.id, bookingId),
                        eq(bookings.turfId, turfId),
                    ),
                )
                .run();

            return "added" as const;
        });

        if (added === "not-found") {
            return Response.json({ error: "Booking not found." }, { status: 404 });
        }

        if (added === "paid") {
            return Response.json(
                { error: "Items cannot be changed after a booking is paid." },
                { status: 409 },
            );
        }

        return Response.json({ success: true }, { status: 201 });
    } catch (error) {
        console.error("Failed to add an item to the booking:", error);
        return Response.json({ error: "Failed to add the item to the booking." }, { status: 500 });
    }
}

const removeAdditionalItemValidator = z.object({
    itemId: z.number().int().positive(),
});

export async function DELETE(
    request: Request,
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

    if (!Number.isInteger(bookingId) || bookingId < 1) {
        return Response.json({ error: "Invalid booking ID." }, { status: 400 });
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

    const validation = removeAdditionalItemValidator.safeParse(body);

    if (!validation.success) {
        return Response.json({ error: "Invalid additional item." }, { status: 400 });
    }

    try {
        const removed = db.transaction((transaction) => {
            const booking = transaction
                .select({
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

            const item = transaction
                .select({
                    price: additionalStuffs.price,
                    quantity: additionalStuffs.quantity,
                })
                .from(additionalStuffs)
                .where(
                    and(
                        eq(additionalStuffs.bookingId, bookingId),
                        sql`rowid = ${validation.data.itemId}`,
                    ),
                )
                .get();

            if (!item) {
                return "not-found" as const;
            }

            transaction
                .delete(additionalStuffs)
                .where(
                    and(
                        eq(additionalStuffs.bookingId, bookingId),
                        sql`rowid = ${validation.data.itemId}`,
                    ),
                )
                .run();

            const updatedTotal = booking.total - item.price * item.quantity;
            transaction
                .update(bookings)
                .set({
                    total: updatedTotal,
                    paymentStatus:
                        (booking.totalAmountPaid ?? 0) >= updatedTotal ? "PAID" : "PENDING",
                })
                .where(
                    and(
                        eq(bookings.id, bookingId),
                        eq(bookings.turfId, turfId),
                    ),
                )
                .run();

            return "removed" as const;
        });

        if (removed === "not-found") {
            return Response.json({ error: "Additional item not found." }, { status: 404 });
        }

        if (removed === "paid") {
            return Response.json(
                { error: "Items cannot be changed after a booking is paid." },
                { status: 409 },
            );
        }

        return Response.json({ success: true });
    } catch (error) {
        console.error("Failed to remove an item from the booking:", error);
        return Response.json({ error: "Failed to remove the item from the booking." }, { status: 500 });
    }
}
