import {
    sqliteTable,
    integer,
    text,
} from "drizzle-orm/sqlite-core";
import { turf } from "./turf.model";
import { turfPlatform } from "./turfPlatform.model";
import { users } from "./user.model";
import { PAYMENTSTATUS, AVAILABLEPLATFORMS } from "./constants";

export const bookings = sqliteTable("bookings", {
    id: integer("id").primaryKey({ autoIncrement: true }),
    turfId: integer("turf_id").notNull().references(() => turf.id),
    turfPlatformId: integer("turf_platform_id").notNull().references(() => turfPlatform.id),
    date: text().notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    userId: integer("user_id").notNull().references(() => users.id),

    name: text("name").notNull(),
    contactNumber: text("contact_number").notNull(),

    total: integer().notNull(),

    totalAmountPaid: integer("total_amount_paid").default(0),

    paymentStatus: text("payment_status", {
        enum: PAYMENTSTATUS
    }).default("PENDING"),

    platform: text("booking_from", {
        enum: AVAILABLEPLATFORMS
    }).default("GOUNDS")
});