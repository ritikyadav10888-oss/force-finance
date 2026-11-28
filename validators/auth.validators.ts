import { z } from "zod";
export const loginValidator = z.object({
    username: z.string().nonempty(),
    password: z.string().min(1).max(72),
});


export const registerValidator = z.object({
    username: z.string(),
    password: z.string(),
    role: z.string()
})