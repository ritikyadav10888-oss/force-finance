import {
    sqliteTable,
    integer,
    text,
} from "drizzle-orm/sqlite-core";
import { turf } from "./turf.model";
import { turfPlatform } from "./turfPlatform.model";
import { users } from "./user.model";
import { PAYMENTMODE, PAYMENTSTATUS } from "./constants";

export const bookings = sqliteTable("bookings", {
    id: integer("id").primaryKey({ autoIncrement: true }),
    turfId: integer("turf_id").notNull().references(() => turf.id),
    turfPlatformId: integer("turf_platform_id").notNull().references(() => turfPlatform.id),
    duration: text().notNull(),
    date: text().notNull(),
    userId: integer("user_id").notNull().references(() => users.id),

    name: text("name").notNull(),
    contactNumber: text("contact_number").notNull(),

    total: integer().notNull(),

    paymentMode: text("payment_mode", {
        enum: PAYMENTMODE
    }).notNull().default("CASH"),

    paymentStatus: text("payment_status", {
        enum: PAYMENTSTATUS
    }).default("PENDING")
});