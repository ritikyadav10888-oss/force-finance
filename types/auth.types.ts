import { USER_ROLES } from "@/db/model/constants";
import { loginValidator, registerValidator } from "@/validators/auth.validators";
import z from "zod";

export type LoginRequestType = z.infer<typeof loginValidator>
export type RegisterRequestType = z.infer<typeof registerValidator>

export type LoginResponseType = {
    role: typeof USER_ROLES[number]
}
