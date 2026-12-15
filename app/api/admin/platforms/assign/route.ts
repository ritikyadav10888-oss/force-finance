import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { turf } from "@/db/model/turf.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { authorizeAdminApi } from "@/lib/auth/admin-api";
import { bumpBookingsVersion } from "@/lib/changes/bookings-version";

const assignPlatformSchema = z.object({
    platformId: z.number().int().positive(),
    turfId: z.number().int().positive(),
});

export async function POST(request: Request) {
    const authorizationError = await authorizeAdminApi();

    if (authorizationError) {
        return authorizationError;
    }

    let body: unknown;

    try {
        body = await request.json();
    } catch (error) {
        if (error instanceof SyntaxError) {
            return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
        }

        throw error;
    }

    const validation = assignPlatformSchema.safeParse(body);

    if (!validation.success) {
        return Response.json({ error: "Select an available platform and a turf." }, { status: 400 });
    }

    const turfExists = await db
        .select({ id: turf.id })
        .from(turf)
        .where(eq(turf.id, validation.data.turfId))
        .get();

    if (!turfExists) {
        return Response.json({ error: "Turf not found." }, { status: 404 });
    }

    const [assignedPlatform] = await db
        .update(turfPlatform)
        .set({ turfId: validation.data.turfId })
        .where(
            and(
                eq(turfPlatform.id, validation.data.platformId),
                isNull(turfPlatform.turfId),
            ),
        )
        .returning();

    if (assignedPlatform) {
        await bumpBookingsVersion();
        return Response.json({ platform: assignedPlatform });
    }

    const existingPlatform = await db
        .select({ id: turfPlatform.id })
        .from(turfPlatform)
        .where(eq(turfPlatform.id, validation.data.platformId))
        .get();

    if (!existingPlatform) {
        return Response.json({ error: "Platform not found." }, { status: 404 });
    }

    return Response.json({ error: "Platform is already assigned to a turf." }, { status: 409 });
}
