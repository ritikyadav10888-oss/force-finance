import {
    sqliteTable,
    integer,
    text,
} from "drizzle-orm/sqlite-core";
import { USER_ROLES } from "./constants";
import { turf } from "./turf.model";

export const users = sqliteTable("users", {
    id: integer("id").primaryKey({ autoIncrement: true }),

    username: text("name").unique().notNull(),

    password: text("password").notNull(),

    role: text("role", {
        enum: USER_ROLES,
    }).notNull().default("STAFF"),

    createdAt: integer("createdAt", {
        mode: "timestamp",
    }).notNull().$defaultFn(() => new Date()),

    turfId: integer("turf_id").references(() => turf.id, { onDelete: "set null" }),
});