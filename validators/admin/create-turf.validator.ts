import { z } from "zod";

export const createTurfValidator = z.object({
    name: z.string().trim().min(1, "Turf name is required.").max(100),
    address: z.string().trim().max(250).default(""),
});

export type CreateTurfFormValues = z.infer<typeof createTurfValidator>;
export type CreateTurfFormInput = z.input<typeof createTurfValidator>;
