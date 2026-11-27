import { z } from "zod";


export const loginSchema = z.object({
    username: z.string().nonempty(),
    password: z.string().min(1).max(72),
});