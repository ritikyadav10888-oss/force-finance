import { db } from "@/db";
import { turf } from "@/db/model/turf.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { and, eq } from "drizzle-orm";
import { authorizeAdminApi } from "@/lib/auth/admin-api";
import { createGroundValidator } from "@/validators/admin/create-ground.validator";
import { bumpBookingsVersion } from "@/lib/changes/bookings-version";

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

    const validation = createGroundValidator.safeParse(body);

    if (!validation.success) {
        return Response.json(
            { error: "Enter a ground name, select a turf, and choose a ground type." },
            { status: 400 },
        );
    }

    try {
        const selectedTurf = await db
            .select({ id: turf.id })
            .from(turf)
            .where(eq(turf.id, validation.data.turfId))
            .get();

        if (!selectedTurf) {
            return Response.json({ error: "Turf not found." }, { status: 404 });
        }

        const existingPlatform = await db
            .select({ id: turfPlatform.id })
            .from(turfPlatform)
            .where(
                and(
                    eq(turfPlatform.turfId, validation.data.turfId),
                    eq(turfPlatform.name, validation.data.name),
                ),
            )
            .get();

        if (existingPlatform) {
            return Response.json(
                { error: "A ground with this name already exists for the selected turf." },
                { status: 409 },
            );
        }

        const [createdPlatform] = await db
            .insert(turfPlatform)
            .values({
                name: validation.data.name,
                platformType: validation.data.platformType,
                turfId: validation.data.turfId,
            })
            .returning();

        if (!createdPlatform) {
            throw new Error("Platform insert returned no row.");
        }

        await bumpBookingsVersion();
        return Response.json({ platform: createdPlatform }, { status: 201 });
    } catch (error) {
        console.error("Failed to create platform:", error);
        return Response.json({ error: "Failed to create platform." }, { status: 500 });
    }
}
