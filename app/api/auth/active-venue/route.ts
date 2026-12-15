import { cookies } from "next/headers";

import { ACTIVE_VENUE_COOKIE, getCurrentUser } from "@/lib/auth/current-user";

/** Switch the venue a multi-venue staff login is working on. Body: { turfId }. */
export async function POST(request: Request) {
    const user = await getCurrentUser();

    if (!user) {
        return Response.json({ error: "Authentication required." }, { status: 401 });
    }

    if (user.role !== "STAFF") {
        return Response.json({ error: "Only staff logins switch venues." }, { status: 403 });
    }

    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }

    const turfId =
        typeof body === "object" && body !== null && "turfId" in body ? Number(body.turfId) : Number.NaN;

    if (!user.turfIds.includes(turfId)) {
        return Response.json({ error: "You do not manage that venue." }, { status: 403 });
    }

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_VENUE_COOKIE, String(turfId), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
    });

    return Response.json({ success: true, turfId });
}
