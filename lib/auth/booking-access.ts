import { getCurrentUser } from "@/lib/auth/current-user";

export async function getBookingAccess() {
    const user = await getCurrentUser();

    if (!user) {
        return {
            user: null,
            turfId: null,
            response: Response.json({ error: "Authentication required." }, { status: 401 }),
        };
    }

    if (user.role !== "STAFF" && user.role !== "ADMIN") {
        return {
            user: null,
            turfId: null,
            response: Response.json({ error: "Staff or admin access required." }, { status: 403 }),
        };
    }

    if (user.role === "STAFF" && user.turfId === null) {
        return {
            user: null,
            turfId: null,
            response: Response.json({ error: "No turf is assigned to this staff account." }, { status: 403 }),
        };
    }

    return {
        user,
        turfId: user.role === "STAFF" ? user.turfId : null,
        response: null,
    };
}
