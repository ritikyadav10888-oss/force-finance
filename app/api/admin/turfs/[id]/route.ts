import { eq } from "drizzle-orm";

import { db } from "@/db";
import { turf } from "@/db/model/turf.model";
import { authorizeAdminApi } from "@/lib/auth/admin-api";
import { createTurfValidator } from "@/validators/admin/create-turf.validator";
import { bumpBookingsVersion } from "@/lib/changes/bookings-version";

function parseId(value: string): number | null {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function isUniqueConstraintError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "SQLITE_CONSTRAINT_UNIQUE"
    );
}

export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const authorizationError = await authorizeAdminApi();
    if (authorizationError) return authorizationError;

    const id = parseId((await params).id);
    if (id === null) {
        return Response.json({ error: "Invalid turf ID." }, { status: 400 });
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

    const validation = createTurfValidator.safeParse(body);
    if (!validation.success) {
        return Response.json(
            { error: "Enter a turf name (up to 100 characters) and a valid address." },
            { status: 400 },
        );
    }

    try {
        const [updatedTurf] = await db
            .update(turf)
            .set({
                name: validation.data.name,
                address: validation.data.address || null,
            })
            .where(eq(turf.id, id))
            .returning();

        if (!updatedTurf) {
            return Response.json({ error: "Turf not found." }, { status: 404 });
        }

        await bumpBookingsVersion();
        return Response.json({ turf: updatedTurf });
    } catch (error) {
        if (isUniqueConstraintError(error)) {
            return Response.json({ error: "A turf with this name already exists." }, { status: 409 });
        }

        console.error("Failed to update turf:", error);
        return Response.json({ error: "Failed to update turf." }, { status: 500 });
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
        return Response.json({ error: "Invalid turf ID." }, { status: 400 });
    }

    try {
        const [deletedTurf] = await db
            .delete(turf)
            .where(eq(turf.id, id))
            .returning({ id: turf.id });

        if (!deletedTurf) {
            return Response.json({ error: "Turf not found." }, { status: 404 });
        }

        await bumpBookingsVersion();
        return Response.json({ success: true });
    } catch (error) {
        console.error("Failed to delete turf:", error);
        return Response.json({ error: "Failed to delete turf." }, { status: 500 });
    }
}
