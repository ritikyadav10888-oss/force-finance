import { SignJWT, jwtVerify } from "jose";

import { cookies } from "next/headers";
import { USER_ROLES } from "@/db/model/constants";

const secret = process.env.JWT_SECRET;

if (!secret) {
    throw new Error("JWT_SECRET is not configured");
}

const key = new TextEncoder().encode(secret);

const COOKIE_NAME = "session";

export async function createSession(
    userId: number,
    role: (typeof USER_ROLES)[number],
    turfId: number | null,
) {
    const token = await new SignJWT({
        sub: String(userId),
        role,
        turfId,
    })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("30d")
        .sign(key);

    const cookieStore = await cookies();

    cookieStore.set(COOKIE_NAME, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
    });
}

export async function getSession() {
    const cookieStore = await cookies();

    const token = cookieStore.get(COOKIE_NAME)?.value;

    if (!token) return null;

    try {
        const { payload } = await jwtVerify(token, key);

        if (!payload.sub || !/^[1-9]\d*$/.test(payload.sub)) return null;
        const turfId = payload.turfId;

        if (
            turfId !== undefined
            && turfId !== null
            && (typeof turfId !== "number" || !Number.isSafeInteger(turfId) || turfId < 1)
        ) {
            return null;
        }

        return {
            userId: Number(payload.sub),
            turfId: typeof turfId === "number" ? turfId : null,
        };
    } catch {
        return null;
    }
}

export async function deleteSession() {
    const cookieStore = await cookies();

    cookieStore.delete(COOKIE_NAME);
}