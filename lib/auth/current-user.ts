import "server-only";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";

import { db } from "@/db";
import { users } from "@/db/model/user.model";
import { getSession } from "@/lib/auth/session";

type UserRole = typeof users.$inferSelect.role;

function dashboardPathForRole(role: UserRole): string {
    if (role === "ADMIN") {
        return "/admin";
    }

    return role === "ACCOUNTANT" ? "/accountant" : "/staff";
}

export async function getCurrentUser() {
    const session = await getSession();

    if (!session) {
        return null;
    }

    const user = await db
        .select({
            id: users.id,
            username: users.username,
            role: users.role,
        })
        .from(users)
        .where(eq(users.id, session.userId))
        .get();

    return user ? { ...user, turfId: session.turfId } : null;
}

export async function getCurrentUserForRole(requiredRole: UserRole) {
    const user = await getCurrentUser();

    if (!user) {
        redirect("/");
    }

    if (user.role !== requiredRole) {
        redirect(dashboardPathForRole(user.role));
    }

    return user;
}
