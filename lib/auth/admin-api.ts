import "server-only";

import { getCurrentUser } from "@/lib/auth/current-user";

export async function authorizeAdminApi(): Promise<Response | null> {
    const user = await getCurrentUser();

    if (!user) {
        return Response.json({ error: "Authentication required." }, { status: 401 });
    }

    if (user.role !== "ADMIN") {
        return Response.json({ error: "Admin access required." }, { status: 403 });
    }

    return null;
}
