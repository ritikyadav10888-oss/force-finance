import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/model/user.model";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { loginValidator } from "@/validators/auth.validators";

export async function POST(request: Request) {
    try {
        const body = await request.json();

        const validation = loginValidator.safeParse(body);

        if (!validation.success) {
            return NextResponse.json(
                { error: "Invalid credentials" },
                { status: 400 }
            );
        }

        const { username, password } = validation.data;

        const user = await db
            .select({
                id: users.id,
                username: users.username,
                password: users.password,
                role: users.role,
                turfId: users.turfId,
            })
            .from(users)
            .where(eq(users.username, username))
            .get();

        if (!user) {
            return NextResponse.json(
                { error: "Invalid username or password" },
                { status: 401 }
            );
        }

        const isValid = await verifyPassword(
            password,
            user.password
        );

        if (!isValid) {
            return NextResponse.json(
                { error: "Invalid username or password" },
                { status: 401 }
            );
        }

        if (user.role === "STAFF" && user.turfId === null) {
            return NextResponse.json(
                { error: "No turf is assigned to this staff account. Contact an administrator." },
                { status: 403 },
            );
        }

        const sessionTurfId = user.role === "STAFF" ? user.turfId : null;
        await createSession(user.id, user.role, sessionTurfId);

        return NextResponse.json({
            role: user.role,
            turfId: sessionTurfId,
        }, {
            status: 203
        }
        );
    } catch {
        return NextResponse.json(
            { error: "Something went wrong" },
            { status: 500 }
        );
    }
}