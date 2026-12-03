import {
    sqliteTable,
    integer,
    text,
} from "drizzle-orm/sqlite-core";
import { turf } from "../model/turf.model"
import { TURFPLATFORMTYPE } from "./constants";

export const turfPlatform = sqliteTable("tufPlatform", {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    platformType: text("platform_type", {
        enum: TURFPLATFORMTYPE
    }).notNull().default("CRICKET"),
    turfId: integer("turf_id").references(() => turf.id, { onDelete: "cascade" })
});