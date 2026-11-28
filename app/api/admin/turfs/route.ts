import { db } from "@/db";
import { turf } from "@/db/model/turf.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { authorizeAdminApi } from "@/lib/auth/admin-api";
import { createTurfValidator } from "@/validators/admin/create-turf.validator";

function isUniqueConstraintError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "SQLITE_CONSTRAINT_UNIQUE"
    );
}

export async function GET() {
    const authorizationError = await authorizeAdminApi();

    if (authorizationError) {
        return authorizationError;
    }

    const turfs = await db.select().from(turf).all();
    const platforms = await db.select().from(turfPlatform).all();

    return Response.json({ turfs, platforms });
}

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

    const validation = createTurfValidator.safeParse(body);

    if (!validation.success) {
        return Response.json(
            { error: "Enter a turf name (up to 100 characters) and a valid address." },
            { status: 400 },
        );
    }

    try {
        const [createdTurf] = await db
            .insert(turf)
            .values({
                name: validation.data.name,
                address: validation.data.address || null,
            })
            .returning();

        if (!createdTurf) {
            throw new Error("Turf insert returned no row.");
        }

        return Response.json({ turf: createdTurf }, { status: 201 });
    } catch (error) {
        if (isUniqueConstraintError(error)) {
            return Response.json({ error: "A turf with this name already exists." }, { status: 409 });
        }

        console.error("Failed to create turf:", error);
        return Response.json({ error: "Failed to create turf." }, { status: 500 });
    }
}
