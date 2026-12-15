import "server-only";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { db } from "@/db";
import { users } from "@/db/model/user.model";
import { userTurfs } from "@/db/model/userTurf.model";
import { getSession } from "@/lib/auth/session";

type UserRole = typeof users.$inferSelect.role;

/** Cookie holding the venue a multi-venue staff login is currently working on. */
export const ACTIVE_VENUE_COOKIE = "activeVenue";

function dashboardPathForRole(role: UserRole): string {
    if (role === "ADMIN") {
        return "/admin";
    }

    return role === "ACCOUNTANT" ? "/accountant" : "/staff";
}

/** A staff login's venues: its main venue first, then any extra venues. */
async function loadStaffVenueIds(userId: number, mainTurfId: number | null): Promise<number[]> {
    let extra: number[] = [];

    try {
        const rows = await db
            .select({ turfId: userTurfs.turfId })
            .from(userTurfs)
            .where(eq(userTurfs.userId, userId))
            .all();
        extra = rows.map((row) => row.turfId);
    } catch (error) {
        // Without the extra-venues table a login simply keeps its main venue.
        console.error("Could not load extra venues for a staff login:", error);
    }

    const ids = mainTurfId === null ? [] : [mainTurfId];
    for (const turfId of extra.sort((a, b) => a - b)) {
        if (!ids.includes(turfId)) ids.push(turfId);
    }
    return ids;
}

/**
 * The signed-in user. For staff, `turfId` is the venue they are working on now (their
 * main venue unless they switched) and `turfIds` lists every venue they may manage.
 * Venues are read from the database, so admin changes apply without signing in again.
 */
export const getCurrentUser = cache(async () => {
    const session = await getSession();

    if (!session) {
        return null;
    }

    const user = await db
        .select({
            id: users.id,
            username: users.username,
            role: users.role,
            mainTurfId: users.turfId,
        })
        .from(users)
        .where(eq(users.id, session.userId))
        .get();

    if (!user) {
        return null;
    }

    const { mainTurfId, ...rest } = user;

    if (user.role !== "STAFF") {
        return { ...rest, turfId: null as number | null, turfIds: [] as number[] };
    }

    const turfIds = await loadStaffVenueIds(user.id, mainTurfId);
    const cookieStore = await cookies();
    const chosen = Number(cookieStore.get(ACTIVE_VENUE_COOKIE)?.value ?? "");
    const turfId = turfIds.includes(chosen) ? chosen : (turfIds[0] ?? null);

    return { ...rest, turfId, turfIds };
});

export async function getCurrentUserForRole(requiredRole: UserRole) {
    const user = await getCurrentUser();

    if (!user) {
        redirect("/");
    }

    if (user.role !== requiredRole) {
        redirect(dashboardPathForRole(user.role));
    }

    return user;
}
