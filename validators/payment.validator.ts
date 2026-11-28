import { z } from "zod";

import { PAYMENTMODE } from "@/db/model/constants";

export const createPaymentValidator = z.object({
    amount: z.number().int().positive().max(1_000_000),
    paymentMode: z.enum(PAYMENTMODE),
    paymentDescription: z.string().trim().max(500),
});

export const createPaymentFormValidator = createPaymentValidator.extend({
    amount: z.coerce
        .number<string>()
        .int("Enter an amount in whole rupees.")
        .positive("Enter an amount greater than zero.")
        .max(1_000_000, "Amount cannot exceed ₹1,000,000."),
});

export type CreatePaymentFormInput = z.input<typeof createPaymentFormValidator>;
export type CreatePaymentFormValues = z.infer<typeof createPaymentFormValidator>;
