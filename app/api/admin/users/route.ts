import { eq } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/model/user.model";
import { turf } from "@/db/model/turf.model";
import { authorizeAdminApi } from "@/lib/auth/admin-api";
import { hashPassword } from "@/lib/auth/password";
import { createAdminUserValidator } from "@/validators/admin/create-user.validator";

class TurfUnavailableError extends Error {}

function isUniqueConstraintError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "SQLITE_CONSTRAINT_UNIQUE"
    );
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

    const validation = createAdminUserValidator.safeParse(body);

    if (!validation.success) {
        return Response.json(
            { error: "Enter a username, a password of at least 8 characters, a valid role, and select an available turf for staff users." },
            { status: 400 },
        );
    }

    if (Buffer.byteLength(validation.data.password, "utf8") > 72) {
        return Response.json(
            { error: "Password must be no more than 72 bytes." },
            { status: 400 },
        );
    }

    try {
        const hashedPassword = await hashPassword(validation.data.password);
        const createdUser = await db.transaction(async (transaction) => {
            if (validation.data.turfId !== null) {
                const selectedTurf = await transaction
                    .select({ id: turf.id })
                    .from(turf)
                    .where(eq(turf.id, validation.data.turfId))
                    .get();

                if (!selectedTurf) {
                    throw new TurfUnavailableError();
                }
            }

            const [user] = await transaction
                .insert(users)
                .values({
                    username: validation.data.username,
                    password: hashedPassword,
                    role: validation.data.role,
                    turfId: validation.data.turfId,
                })
                .returning({
                    id: users.id,
                    username: users.username,
                    role: users.role,
                    createdAt: users.createdAt,
                })
                .all();

            if (!user) {
                throw new Error("User insert returned no row.");
            }

            return user;
        });

        return Response.json({ user: createdUser }, { status: 201 });
    } catch (error) {
        if (error instanceof TurfUnavailableError) {
            return Response.json(
                { error: "That turf is no longer available. Refresh and try again." },
                { status: 409 },
            );
        }

        if (isUniqueConstraintError(error)) {
            return Response.json({ error: "Username is already taken." }, { status: 409 });
        }

        console.error("Failed to create user:", error);
        return Response.json({ error: "Failed to create user." }, { status: 500 });
    }
}
