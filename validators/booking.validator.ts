import { z } from "zod";

import { AVAILABLEPLATFORMS } from "@/db/model/constants";

export const BOOKING_NOTE_MAX_LENGTH = 500;

const noteField = z
    .string()
    .trim()
    .max(BOOKING_NOTE_MAX_LENGTH, `Note can be at most ${BOOKING_NOTE_MAX_LENGTH} characters.`)
    .optional();

export const updateBookingNoteValidator = z.object({
    note: z
        .string()
        .trim()
        .max(BOOKING_NOTE_MAX_LENGTH, `Note can be at most ${BOOKING_NOTE_MAX_LENGTH} characters.`),
});

/** Most extra dates one request may book on top of the main date. */
export const MAX_EXTRA_BOOKING_DATES = 60;

const bookingDate = z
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
    }, "Enter a valid booking date.");

export const createBookingValidator = z.object({
    turfId: z.coerce.number<string>().int().positive("Select a turf."),
    turfPlatformIds: z
        .array(z.coerce.number<string>().int().positive("Select a valid ground."))
        .min(1, "Select at least one ground."),
    date: bookingDate,
    // Creating only: book the same customer, time and grounds on these dates too
    // (one booking per date). Ignored when editing a booking.
    extraDates: z
        .array(bookingDate)
        .max(MAX_EXTRA_BOOKING_DATES, `At most ${MAX_EXTRA_BOOKING_DATES} extra dates at once.`)
        .optional(),
    // Half-hour clock slots (HH:00 or HH:30). Venues stay open until 2am: a night's
    // late slots stay on the booking date as 24:00-26:00 (12am-2am the next morning).
    startTime: z
        .string()
        .regex(/^([01]\d|2[0-5]):(00|30)$/, "Choose a start time on the hour or half hour."),
    endTime: z
        .string()
        .regex(/^(([01]\d|2[0-5]):(00|30)|26:00)$/, "Choose an end time on the hour or half hour (latest 2am)."),
    name: z.string().trim().min(1, "Customer name is required.").max(100),
    // Optional: leave blank when the customer did not share a number.
    contactNumber: z
        .string()
        .trim()
        .max(20, "Contact number is too long.")
        .refine(
            (value) => value === "" || (value.length >= 7 && /^[+\d][\d\s()-]*$/.test(value)),
            "Enter a valid contact number or leave it blank.",
        )
        .optional()
        .default(""),
    total: z.coerce
        .number<string>()
        .int("Total price must be a whole amount.")
        .nonnegative("Total price cannot be negative.")
        .max(1_000_000, "Total price is too high."),
    platform: z.string().min(1, "Select a booking platform.").pipe(z.enum(AVAILABLEPLATFORMS)),
    note: noteField,
}).refine(
    ({ startTime, endTime }) => startTime < endTime,
    {
        message: "End time must be later than start time.",
        path: ["endTime"],
    },
).refine(
    ({ turfPlatformIds }) => new Set(turfPlatformIds).size === turfPlatformIds.length,
    {
        message: "Each ground can only be selected once.",
        path: ["turfPlatformIds"],
    },
);

export type CreateBookingFormInput = z.input<typeof createBookingValidator>;
export type CreateBookingFormValues = z.infer<typeof createBookingValidator>;
