import {
    sqliteTable,
    integer,
    text,
} from "drizzle-orm/sqlite-core";
import { turf } from "../model/turf.model"

export const turfPlatform = sqliteTable("tufPlatform", {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),

    turfId: integer("turf_id").references(() => turf.id)
});