import { z } from "zod";

export const createUserValidator = z.object({
    username: z.string().trim().min(1, "Username is required.").max(100),
    password: z.string().min(8, "Password must be at least 8 characters.").max(72),
    role: z.enum(["STAFF", "ACCOUNTANT"]),
});

const turfId = z
    .union([
        z.literal(""),
        z.string()
            .regex(/^\d+$/, "Select a valid turf.")
            .transform(Number),
        z.number().int().positive(),
    ])
    .nullable()
    .optional()
    .transform((value) => value === "" || value == null ? null : value);

export const createAdminUserValidator = createUserValidator
    .extend({ turfId })
    .refine(
        ({ role, turfId }) => role === "STAFF" ? turfId !== null : turfId === null,
        {
            message: "Select a turf for staff users. Accountants cannot manage turfs.",
            path: ["turfId"],
        },
    );

export type CreateUserFormInput = z.input<typeof createAdminUserValidator>;
export type CreateUserFormValues = z.infer<typeof createAdminUserValidator>;
