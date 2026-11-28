import { z } from "zod";

export const createUserValidator = z.object({
    username: z.string().trim().min(1, "Username is required.").max(100),
    password: z.string().min(8, "Password must be at least 8 characters.").max(72),
    role: z.enum(["STAFF", "ACCOUNTANT"]),
});

export type CreateUserFormValues = z.infer<typeof createUserValidator>;
