import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { paymentRecords } from "@/db/model/paymentRecords.model";
import { getCurrentUser } from "@/lib/auth/current-user";
import { bumpBookingsVersion } from "@/lib/changes/bookings-version";

const markPaymentsAsReviewedValidator = z.object({
    bookingId: z.number().int().positive(),
    paymentIds: z
        .array(z.number().int().positive())
        .min(1)
        .max(500)
        .refine((paymentIds) => new Set(paymentIds).size === paymentIds.length),
});

export async function POST(request: Request) {
    const user = await getCurrentUser();

    if (!user) {
        return Response.json({ error: "Authentication required." }, { status: 401 });
    }

    if (user.role !== "ACCOUNTANT") {
        return Response.json({ error: "Accountant access required." }, { status: 403 });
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

    const validation = markPaymentsAsReviewedValidator.safeParse(body);

    if (!validation.success) {
        return Response.json({ error: "Select valid payment records to process." }, { status: 400 });
    }

    try {
        const result = await db.transaction(async (transaction) => {
            const selectedPayments = await transaction
                .select({
                    bookingId: paymentRecords.bookingId,
                    status: paymentRecords.accountantReviewStatus,
                })
                .from(paymentRecords)
                .where(inArray(sql<number>`paymentRecords.rowid`, validation.data.paymentIds))
                .all();

            if (
                selectedPayments.length !== validation.data.paymentIds.length
                || selectedPayments.some((payment) => payment.bookingId !== validation.data.bookingId)
                || selectedPayments.some((payment) => payment.status !== "PENDING_REVIEW")
            ) {
                return false;
            }

            await transaction
                .update(paymentRecords)
                .set({ accountantReviewStatus: "REVIEWED" })
                .where(
                    and(
                        inArray(sql<number>`paymentRecords.rowid`, validation.data.paymentIds),
                        eq(paymentRecords.accountantReviewStatus, "PENDING_REVIEW"),
                    ),
                )
                .run();

            return true;
        });

        if (!result) {
            return Response.json(
                {
                    error: "One or more selected payments do not belong to this booking or are no longer pending review. Refresh and try again.",
                },
                { status: 409 },
            );
        }

        await bumpBookingsVersion();
        return Response.json({ success: true });
    } catch (error) {
        console.error("Failed to process accountant payment reviews:", error);
        return Response.json(
            { error: "Failed to process the selected payments." },
            { status: 500 },
        );
    }
}
