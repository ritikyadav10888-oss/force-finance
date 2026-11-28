import { z } from "zod";

export const createBookingValidator = z.object({
    turfId: z.coerce.number<string>().int().positive("Select a turf."),
    turfPlatformId: z.coerce.number<string>().int().positive("Select a ground."),
    duration: z.coerce
        .number<string>()
        .positive("Duration must be greater than zero.")
        .multipleOf(0.5, "Duration must be in half-hour increments.")
        .max(24, "Duration cannot exceed 24 hours."),
    date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid booking date.")
        .refine((value) => {
            const [year, month, day] = value.split("-").map(Number);
            const date = new Date(Date.UTC(year, month - 1, day));
            return (
                date.getUTCFullYear() === year &&
                date.getUTCMonth() === month - 1 &&
                date.getUTCDate() === day
            );
        }, "Enter a valid booking date."),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid booking time."),
    name: z.string().trim().min(1, "Customer name is required.").max(100),
    contactNumber: z
        .string()
        .trim()
        .min(7, "Enter a valid contact number.")
        .max(20, "Contact number is too long.")
        .regex(/^[+\d][\d\s()-]*$/, "Enter a valid contact number."),
    groundRate: z.coerce
        .number<string>()
        .nonnegative("Ground rate cannot be negative.")
        .max(1_000_000, "Ground rate is too high."),
});

export type CreateBookingFormInput = z.input<typeof createBookingValidator>;
export type CreateBookingFormValues = z.infer<typeof createBookingValidator>;
