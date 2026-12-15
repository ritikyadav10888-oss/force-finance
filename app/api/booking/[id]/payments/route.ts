import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { paymentRecords } from "@/db/model/paymentRecords.model";
import { getBookingAccess } from "@/lib/auth/booking-access";
import { createPaymentValidator } from "@/validators/payment.validator";
import { bumpBookingsVersion } from "@/lib/changes/bookings-version";

const removePaymentValidator = z.object({
    paymentId: z.number().int().positive(),
});

async function readJson(request: Request): Promise<unknown | Response> {
    try {
        return await request.json();
    } catch (error) {
        if (error instanceof SyntaxError) {
            return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
        }

        throw error;
    }
}

function parseBookingId(id: string): number | Response {
    const bookingId = Number(id);

    return Number.isInteger(bookingId) && bookingId > 0
        ? bookingId
        : Response.json({ error: "Invalid booking ID." }, { status: 400 });
}

export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const { user, turfId, response } = await getBookingAccess();

    if (response || !user) return response;

    const bookingId = parseBookingId((await params).id);

    if (bookingId instanceof Response) {
        return bookingId;
    }

    const body = await readJson(request);

    if (body instanceof Response) {
        return body;
    }

    const validation = createPaymentValidator.safeParse(body);

    if (!validation.success) {
        return Response.json(
            { error: "Enter a valid payment amount, method, and description." },
            { status: 400 },
        );
    }

    try {
        const result = await db.transaction(async (transaction) => {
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

            const updatedAmountPaid = (booking.totalAmountPaid ?? 0) + validation.data.amount;

            if (updatedAmountPaid > booking.total) {
                return "exceeds-balance" as const;
            }

            await transaction
                .insert(paymentRecords)
                .values({
                    bookingId,
                    amount: validation.data.amount,
                    paymentMode: validation.data.paymentMode,
                    paymentDescription: validation.data.paymentDescription || null,
                })
                .run();

            await transaction
                .update(bookings)
                .set({
                    totalAmountPaid: updatedAmountPaid,
                    paymentStatus: updatedAmountPaid >= booking.total ? "PAID" : "PENDING",
                })
                .where(
                    and(
                        eq(bookings.id, bookingId),
                        turfId === null ? undefined : eq(bookings.turfId, turfId),
                    ),
                )
                .run();

            return "created" as const;
        });

        if (result === "not-found") {
            return Response.json({ error: "Booking not found." }, { status: 404 });
        }

        if (result === "paid") {
            return Response.json(
                { error: "Staff cannot change payments after a booking is paid." },
                { status: 409 },
            );
        }

        if (result === "exceeds-balance") {
            return Response.json(
                { error: "Payment amount cannot exceed the remaining balance." },
                { status: 400 },
            );
        }

        await bumpBookingsVersion();
        return Response.json({ success: true }, { status: 201 });
    } catch (error) {
        console.error("Failed to record a booking payment:", error);
        return Response.json({ error: "Failed to record the payment." }, { status: 500 });
    }
}

export async function DELETE(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const { user, turfId, response } = await getBookingAccess();

    if (response || !user) return response;

    const bookingId = parseBookingId((await params).id);

    if (bookingId instanceof Response) {
        return bookingId;
    }

    const body = await readJson(request);

    if (body instanceof Response) {
        return body;
    }

    const validation = removePaymentValidator.safeParse(body);

    if (!validation.success) {
        return Response.json({ error: "Invalid payment record." }, { status: 400 });
    }

    try {
        const result = await db.transaction(async (transaction) => {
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

            const payment = await transaction
                .select({ amount: paymentRecords.amount })
                .from(paymentRecords)
                .where(
                    and(
                        eq(paymentRecords.bookingId, bookingId),
                        sql`rowid = ${validation.data.paymentId}`,
                    ),
                )
                .get();

            if (!payment) {
                return "not-found" as const;
            }

            const updatedAmountPaid = Math.max(
                0,
                (booking.totalAmountPaid ?? 0) - payment.amount,
            );

            await transaction
                .delete(paymentRecords)
                .where(
                    and(
                        eq(paymentRecords.bookingId, bookingId),
                        sql`rowid = ${validation.data.paymentId}`,
                    ),
                )
                .run();

            await transaction
                .update(bookings)
                .set({
                    totalAmountPaid: updatedAmountPaid,
                    paymentStatus: updatedAmountPaid >= booking.total ? "PAID" : "PENDING",
                })
                .where(
                    and(
                        eq(bookings.id, bookingId),
                        turfId === null ? undefined : eq(bookings.turfId, turfId),
                    ),
                )
                .run();

            return "deleted" as const;
        });

        if (result === "not-found") {
            return Response.json({ error: "Payment record not found." }, { status: 404 });
        }

        if (result === "paid") {
            return Response.json(
                { error: "Staff cannot change payments after a booking is paid." },
                { status: 409 },
            );
        }

        await bumpBookingsVersion();
        return Response.json({ success: true });
    } catch (error) {
        console.error("Failed to remove a booking payment:", error);
        return Response.json({ error: "Failed to remove the payment." }, { status: 500 });
    }
}
