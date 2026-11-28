import { z } from "zod";

export const createGroundValidator = z.object({
    name: z.string().trim().min(1, "Ground name is required.").max(100),
    turfId: z.coerce.number().int().positive("Select a turf."),
});

export type CreateGroundFormValues = z.infer<typeof createGroundValidator>;
export type CreateGroundFormInput = z.input<typeof createGroundValidator>;
