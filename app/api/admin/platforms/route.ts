import { db } from "@/db";
import { turf } from "@/db/model/turf.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { eq } from "drizzle-orm";
import { authorizeAdminApi } from "@/lib/auth/admin-api";
import { createGroundValidator } from "@/validators/admin/create-ground.validator";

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
            { error: "Enter a ground name and select a turf." },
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

        const [createdPlatform] = await db
            .insert(turfPlatform)
            .values({ name: validation.data.name, turfId: validation.data.turfId })
            .returning();

        if (!createdPlatform) {
            throw new Error("Platform insert returned no row.");
        }

        return Response.json({ platform: createdPlatform }, { status: 201 });
    } catch (error) {
        console.error("Failed to create platform:", error);
        return Response.json({ error: "Failed to create platform." }, { status: 500 });
    }
}
