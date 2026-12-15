import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { turf } from "@/db/model/turf.model";
import { users } from "@/db/model/user.model";
import { userTurfs } from "@/db/model/userTurf.model";
import { authorizeAdminApi } from "@/lib/auth/admin-api";

const venuesValidator = z
    .object({
        mainTurfId: z.number().int().positive(),
        turfIds: z.array(z.number().int().positive()).min(1, "Pick at least one venue.").max(50),
    })
    .refine(({ mainTurfId, turfIds }) => turfIds.includes(mainTurfId), {
        message: "The main venue must be one of the ticked venues.",
        path: ["mainTurfId"],
    });

/**
 * Set which venues a staff login manages: a main venue plus any extra venues it can
 * switch to. Body: { mainTurfId, turfIds } where turfIds includes the main venue.
 */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const authorizationError = await authorizeAdminApi();

    if (authorizationError) {
        return authorizationError;
    }

    const { id } = await params;
    const userId = Number(id);

    if (!Number.isSafeInteger(userId) || userId < 1) {
        return Response.json({ error: "Invalid user ID." }, { status: 400 });
    }

    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }

    const validation = venuesValidator.safeParse(body);

    if (!validation.success) {
        return Response.json(
            { error: validation.error.issues[0]?.message ?? "Check the venues and try again." },
            { status: 400 },
        );
    }

    const turfIds = [...new Set(validation.data.turfIds)];
    const { mainTurfId } = validation.data;

    const staff = await db
        .select({ id: users.id, role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .get();

    if (!staff) {
        return Response.json({ error: "User not found." }, { status: 404 });
    }

    if (staff.role !== "STAFF") {
        return Response.json({ error: "Only staff logins manage venues." }, { status: 400 });
    }

    const existingVenues = await db
        .select({ id: turf.id })
        .from(turf)
        .where(inArray(turf.id, turfIds))
        .all();

    if (existingVenues.length !== turfIds.length) {
        return Response.json({ error: "One of those venues no longer exists. Refresh and try again." }, { status: 400 });
    }

    try {
        await db.transaction(async (transaction) => {
            await transaction
                .update(users)
                .set({ turfId: mainTurfId })
                .where(and(eq(users.id, userId), eq(users.role, "STAFF")))
                .run();

            await transaction.delete(userTurfs).where(eq(userTurfs.userId, userId)).run();

            const extraVenues = turfIds.filter((turfId) => turfId !== mainTurfId);
            if (extraVenues.length > 0) {
                await transaction
                    .insert(userTurfs)
                    .values(extraVenues.map((turfId) => ({ userId, turfId })))
                    .run();
            }
        });
    } catch (error) {
        console.error("Failed to update a staff login's venues:", error);
        return Response.json({ error: "Failed to save the venues." }, { status: 500 });
    }

    return Response.json({ success: true, mainTurfId, turfIds });
}
