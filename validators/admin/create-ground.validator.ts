import { z } from "zod";

import { TURFPLATFORMTYPE } from "@/db/model/constants";

export const createGroundValidator = z.object({
    name: z.string().trim().min(1, "Ground name is required.").max(100),
    turfId: z.coerce.number().int().positive("Select a turf."),
    platformType: z.string().min(1, "Select a ground type.").pipe(z.enum(TURFPLATFORMTYPE)),
});

export const updateGroundValidator = z.object({
    name: z.string().trim().min(1, "Ground name is required.").max(100),
    turfId: z.preprocess(
        (value) => value === "" || value === null ? null : value,
        z.coerce.number().int().positive("Select a turf.").nullable(),
    ),
    platformType: z.string().min(1, "Select a ground type.").pipe(z.enum(TURFPLATFORMTYPE)),
});

export type CreateGroundFormValues = z.infer<typeof createGroundValidator>;
export type CreateGroundFormInput = z.input<typeof createGroundValidator>;
export type UpdateGroundFormValues = z.infer<typeof updateGroundValidator>;
export type UpdateGroundFormInput = z.input<typeof updateGroundValidator>;
