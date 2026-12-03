import {
    integer,
    primaryKey,
    sqliteTable,
} from "drizzle-orm/sqlite-core";

import { bookings } from "./booking.model";
import { turfPlatform } from "./turfPlatform.model";

export const bookingTurfPlatforms = sqliteTable(
    "booking_turf_platforms",
    {
        bookingId: integer("booking_id")
            .notNull()
            .references(() => bookings.id, { onDelete: "cascade" }),
        turfPlatformId: integer("turf_platform_id")
            .references(() => turfPlatform.id, { onDelete: "set null" }),
    },
    (table) => [primaryKey({ columns: [table.bookingId, table.turfPlatformId] })],
);
