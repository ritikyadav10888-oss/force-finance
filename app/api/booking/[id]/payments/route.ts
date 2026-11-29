import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { bookings } from "@/db/model/booking.model";
import { paymentRecords } from "@/db/model/paymentRecords.model";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createPaymentValidator } from "@/validators/payment.validator";

const removePaymentValidator = z.object({
    paymentId: z.number().int().positive(),
});

async function authorizeStaff() {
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

    return user;
}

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
    const user = await authorizeStaff();

    if (user instanceof Response) {
        return user;
    }
    if (user.turfId === null) {
        return Response.json({ error: "No turf is assigned to this staff account." }, { status: 403 });
    }
    const turfId = user.turfId;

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
        const result = db.transaction((transaction) => {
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

            const updatedAmountPaid = (booking.totalAmountPaid ?? 0) + validation.data.amount;

            if (updatedAmountPaid > booking.total) {
                return "exceeds-balance" as const;
            }

            transaction
                .insert(paymentRecords)
                .values({
                    bookingId,
                    amount: validation.data.amount,
                    paymentMode: validation.data.paymentMode,
                    paymentDescription: validation.data.paymentDescription || null,
                })
                .run();

            transaction
                .update(bookings)
                .set({
                    totalAmountPaid: updatedAmountPaid,
                    paymentStatus: updatedAmountPaid >= booking.total ? "PAID" : "PENDING",
                })
                .where(
                    and(
                        eq(bookings.id, bookingId),
                        eq(bookings.turfId, turfId),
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
                { error: "Payments cannot be changed after a booking is paid." },
                { status: 409 },
            );
        }

        if (result === "exceeds-balance") {
            return Response.json(
                { error: "Payment amount cannot exceed the remaining balance." },
                { status: 400 },
            );
        }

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
    const user = await authorizeStaff();

    if (user instanceof Response) {
        return user;
    }
    if (user.turfId === null) {
        return Response.json({ error: "No turf is assigned to this staff account." }, { status: 403 });
    }
    const turfId = user.turfId;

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
        const result = db.transaction((transaction) => {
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

            const payment = transaction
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

            transaction
                .delete(paymentRecords)
                .where(
                    and(
                        eq(paymentRecords.bookingId, bookingId),
                        sql`rowid = ${validation.data.paymentId}`,
                    ),
                )
                .run();

            transaction
                .update(bookings)
                .set({
                    totalAmountPaid: updatedAmountPaid,
                    paymentStatus: updatedAmountPaid >= booking.total ? "PAID" : "PENDING",
                })
                .where(
                    and(
                        eq(bookings.id, bookingId),
                        eq(bookings.turfId, turfId),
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
                { error: "Payments cannot be changed after a booking is paid." },
                { status: 409 },
            );
        }

        return Response.json({ success: true });
    } catch (error) {
        console.error("Failed to remove a booking payment:", error);
        return Response.json({ error: "Failed to remove the payment." }, { status: 500 });
    }
}
