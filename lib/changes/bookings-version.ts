import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { changeVersions } from "@/db/model/changeVersion.model";

const BOOKINGS = "bookings";

/**
 * Record that bookings (or their payments, items or grounds) changed. Call after a
 * successful write. Never throws: a missing counter only delays other screens until
 * their periodic refresh, it must not fail the booking itself.
 */
export async function bumpBookingsVersion(): Promise<void> {
    try {
        await db
            .insert(changeVersions)
            .values({ name: BOOKINGS, version: 1 })
            .onConflictDoUpdate({
                target: changeVersions.name,
                set: { version: sql`${changeVersions.version} + 1` },
            })
            .run();
    } catch (error) {
        console.error("Could not record a bookings change:", error);
    }
}

/** The current bookings change counter, or null when it cannot be read. */
export async function getBookingsVersion(): Promise<number | null> {
    try {
        const row = await db
            .select({ version: changeVersions.version })
            .from(changeVersions)
            .where(eq(changeVersions.name, BOOKINGS))
            .get();
        return row?.version ?? 0;
    } catch (error) {
        console.error("Could not read the bookings change counter:", error);
        return null;
    }
}
