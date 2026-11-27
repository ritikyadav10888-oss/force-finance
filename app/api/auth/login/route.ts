import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/model/user.model";

import { loginSchema } from "@/schema/auth.schema";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";

export async function POST(request: Request) {
    try {
        const body = await request.json();

        const validation = loginSchema.safeParse(body);

        if (!validation.success) {
            return NextResponse.json(
                { error: "Invalid credentials" },
                { status: 400 }
            );
        }

        const { username, password } = validation.data;

        const user = await db
            .select()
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

        await createSession(user.id, user.role);

        return NextResponse.json({
            message: "Login successful",
            user: {
                id: user.id,
                name: user.username,
                role: user.role,
            },
        });

    } catch {
        return NextResponse.json(
            { error: "Something went wrong" },
            { status: 500 }
        );
    }
}