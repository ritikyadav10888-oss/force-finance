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

    // Include the active venue: switching venue (in any tab) then reloads open pages too.
    const venue = user.role === "STAFF" ? `:venue-${user.turfId ?? "none"}` : "";

    return Response.json(
        { version: version === null ? null : `${version}${venue}` },
        { headers: { "Cache-Control": "no-store" } },
    );
}
