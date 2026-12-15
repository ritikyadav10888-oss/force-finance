import { getCurrentUser } from "@/lib/auth/current-user";
import { getBookingsVersion } from "@/lib/changes/bookings-version";

/**
 * The bookings change counter. Open pages poll it every few seconds and reload only
 * when it moves, so a booking created, edited, paid or deleted on another device
 * shows up quickly. Each check reads a single row.
 */
export async function GET() {
    const user = await getCurrentUser();

    if (!user) {
        return Response.json({ error: "Authentication required." }, { status: 401 });
    }

    const version = await getBookingsVersion();

    return Response.json(
        { version: version === null ? null : String(version) },
        { headers: { "Cache-Control": "no-store" } },
    );
}
