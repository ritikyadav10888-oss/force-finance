import { integer, primaryKey, sqliteTable } from "drizzle-orm/sqlite-core";

import { turf } from "./turf.model";
import { users } from "./user.model";

/**
 * Extra venues a staff login (e.g. a manager) can switch to, besides users.turf_id
 * (their main venue). A login's venues = its main venue plus these rows.
 */
export const userTurfs = sqliteTable(
    "user_turfs",
    {
        userId: integer("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        turfId: integer("turf_id")
            .notNull()
            .references(() => turf.id, { onDelete: "cascade" }),
    },
    (table) => [primaryKey({ columns: [table.userId, table.turfId] })],
);
