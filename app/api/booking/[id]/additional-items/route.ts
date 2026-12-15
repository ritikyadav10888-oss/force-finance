import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { additionalStuffs } from "@/db/model/additionalStuff.model";
import { bookings } from "@/db/model/booking.model";
import { paymentRecords } from "@/db/model/paymentRecords.model";
import { PAYMENTMODE } from "@/db/model/constants";
import { getBookingAccess } from "@/lib/auth/booking-access";
import { bumpBookingsVersion } from "@/lib/changes/bookings-version";

const addAdditionalItemValidator = z.object({
    name: z.string().trim().min(1, "Enter an item name.").max(100),
    price: z.number().int().min(0).max(1_000_000),
    quantity: z.number().int().min(1).max(1_000),
    paymentAmount: z.union([
        z.literal(""),
        z.coerce.number().int().positive("Enter a payment greater than zero.").max(1_000_000),
    ]).optional(),
    paymentMode: z.enum(PAYMENTMODE).optional(),
    paymentDescription: z.string().trim().max(500).optional(),
}).refine(
    ({ paymentAmount, paymentDescription }) =>
        (paymentAmount !== undefined && paymentAmount !== "") || !paymentDescription,
    {
        message: "Enter a payment amount to record the payment details.",
        path: ["paymentAmount"],
    },
);

export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const { user, turfId, response } = await getBookingAccess();

    if (response || !user) return response;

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
            { error: validation.error.issues[0]?.message ?? "Enter valid item and payment details." },
            { status: 400 },
        );
    }

    const {
        name,
        price,
        quantity,
        paymentAmount,
        paymentMode,
        paymentDescription,
    } = validation.data;
    const amount = price * quantity;
    const recordedPaymentAmount =
        paymentAmount === undefined || paymentAmount === "" ? 0 : paymentAmount;

    if (!Number.isSafeInteger(amount)) {
        return Response.json({ error: "The item amount is too large." }, { status: 400 });
    }

    try {
        const added = await db.transaction(async (transaction) => {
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

            const updatedTotal = booking.total + amount;

            if (!Number.isSafeInteger(updatedTotal)) {
                return "amount-too-large" as const;
            }

            const updatedAmountPaid = (booking.totalAmountPaid ?? 0) + recordedPaymentAmount;

            if (recordedPaymentAmount > Math.max(0, updatedTotal - (booking.totalAmountPaid ?? 0))) {
                return "exceeds-balance" as const;
            }

            await transaction
                .insert(additionalStuffs)
                .values({ bookingId, name, price, quantity })
                .run();

            if (recordedPaymentAmount > 0) {
                await transaction
                    .insert(paymentRecords)
                    .values({
                        bookingId,
                        amount: recordedPaymentAmount,
                        paymentMode: paymentMode ?? "CASH",
                        paymentDescription: paymentDescription || null,
                    })
                    .run();
            }

            await transaction
                .update(bookings)
                .set({
                    total: updatedTotal,
                    totalAmountPaid: updatedAmountPaid,
                    paymentStatus: updatedAmountPaid >= updatedTotal ? "PAID" : "PENDING",
                })
                .where(
                    and(
                        eq(bookings.id, bookingId),
                        turfId === null ? undefined : eq(bookings.turfId, turfId),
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
                { error: "Staff cannot change items after a booking is paid." },
                { status: 409 },
            );
        }

        if (added === "amount-too-large") {
            return Response.json({ error: "The updated booking total is too large." }, { status: 400 });
        }

        if (added === "exceeds-balance") {
            return Response.json(
                { error: "Payment amount cannot exceed the remaining balance after adding this item." },
                { status: 400 },
            );
        }

        await bumpBookingsVersion();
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
    const { user, turfId, response } = await getBookingAccess();

    if (response || !user) return response;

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
        const removed = await db.transaction(async (transaction) => {
            const booking = await transaction
                .select({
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

            const item = await transaction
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

            await transaction
                .delete(additionalStuffs)
                .where(
                    and(
                        eq(additionalStuffs.bookingId, bookingId),
                        sql`rowid = ${validation.data.itemId}`,
                    ),
                )
                .run();

            const updatedTotal = booking.total - item.price * item.quantity;
            await transaction
                .update(bookings)
                .set({
                    total: updatedTotal,
                    paymentStatus:
                        (booking.totalAmountPaid ?? 0) >= updatedTotal ? "PAID" : "PENDING",
                })
                .where(
                    and(
                        eq(bookings.id, bookingId),
                        turfId === null ? undefined : eq(bookings.turfId, turfId),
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

        await bumpBookingsVersion();
        return Response.json({ success: true });
    } catch (error) {
        console.error("Failed to remove an item from the booking:", error);
        return Response.json({ error: "Failed to remove the item from the booking." }, { status: 500 });
    }
}
