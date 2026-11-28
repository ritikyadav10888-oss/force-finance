import { db } from "@/db";
import { users } from "@/db/model/user.model";
import { authorizeAdminApi } from "@/lib/auth/admin-api";
import { hashPassword } from "@/lib/auth/password";
import type { RegisterRequestType } from "@/types/auth.types";
import { createUserValidator } from "@/validators/admin/create-user.validator";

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

    const validation = createUserValidator.safeParse(body);

    if (!validation.success) {
        return Response.json(
            { error: "Enter a username, a password of at least 8 characters, and a valid role." },
            { status: 400 },
        );
    }

    const registerRequest: RegisterRequestType = validation.data;

    if (Buffer.byteLength(registerRequest.password, "utf8") > 72) {
        return Response.json(
            { error: "Password must be no more than 72 bytes." },
            { status: 400 },
        );
    }

    try {
        const hashedPassword = await hashPassword(registerRequest.password);
        const [createdUser] = await db
            .insert(users)
            .values({
                username: registerRequest.username,
                password: hashedPassword,
                role: validation.data.role,
            })
            .returning({
                id: users.id,
                username: users.username,
                role: users.role,
                createdAt: users.createdAt,
            });

        if (!createdUser) {
            throw new Error("User insert returned no row.");
        }

        return Response.json({ user: createdUser }, { status: 201 });
    } catch (error) {
        if (isUniqueConstraintError(error)) {
            return Response.json({ error: "Username is already taken." }, { status: 409 });
        }

        console.error("Failed to register user:", error);
        return Response.json({ error: "Failed to register user." }, { status: 500 });
    }
}