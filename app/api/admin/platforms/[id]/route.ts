import { and, eq, ne } from "drizzle-orm";

import { db } from "@/db";
import { turf } from "@/db/model/turf.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { authorizeAdminApi } from "@/lib/auth/admin-api";
import { updateGroundValidator } from "@/validators/admin/create-ground.validator";
import { bumpBookingsVersion } from "@/lib/changes/bookings-version";

function parseId(value: string): number | null {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const authorizationError = await authorizeAdminApi();
    if (authorizationError) return authorizationError;

    const id = parseId((await params).id);
    if (id === null) {
        return Response.json({ error: "Invalid ground ID." }, { status: 400 });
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

    const validation = updateGroundValidator.safeParse(body);
    if (!validation.success) {
        return Response.json(
            { error: "Enter a ground name and choose a ground type." },
            { status: 400 },
        );
    }

    try {
        if (validation.data.turfId !== null) {
            const selectedTurf = await db
                .select({ id: turf.id })
                .from(turf)
                .where(eq(turf.id, validation.data.turfId))
                .get();
            if (!selectedTurf) {
                return Response.json({ error: "Turf not found." }, { status: 404 });
            }

            const duplicate = await db
                .select({ id: turfPlatform.id })
                .from(turfPlatform)
                .where(
                    and(
                        eq(turfPlatform.turfId, validation.data.turfId),
                        eq(turfPlatform.name, validation.data.name),
                        ne(turfPlatform.id, id),
                    ),
                )
                .get();
            if (duplicate) {
                return Response.json(
                    { error: "A ground with this name already exists for the selected turf." },
                    { status: 409 },
                );
            }
        }

        const [updatedPlatform] = await db
            .update(turfPlatform)
            .set({
                name: validation.data.name,
                platformType: validation.data.platformType,
                turfId: validation.data.turfId,
            })
            .where(eq(turfPlatform.id, id))
            .returning();

        if (!updatedPlatform) {
            return Response.json({ error: "Ground not found." }, { status: 404 });
        }

        await bumpBookingsVersion();
        return Response.json({ platform: updatedPlatform });
    } catch (error) {
        console.error("Failed to update ground:", error);
        return Response.json({ error: "Failed to update ground." }, { status: 500 });
    }
}

export async function DELETE(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const authorizationError = await authorizeAdminApi();
    if (authorizationError) return authorizationError;

    const id = parseId((await params).id);
    if (id === null) {
        return Response.json({ error: "Invalid ground ID." }, { status: 400 });
    }

    try {
        const [deletedPlatform] = await db
            .delete(turfPlatform)
            .where(eq(turfPlatform.id, id))
            .returning({ id: turfPlatform.id });

        if (!deletedPlatform) {
            return Response.json({ error: "Ground not found." }, { status: 404 });
        }

        await bumpBookingsVersion();
        return Response.json({ success: true });
    } catch (error) {
        console.error("Failed to delete ground:", error);
        return Response.json({ error: "Failed to delete ground." }, { status: 500 });
    }
}
