import {
    sqliteTable,
    integer,
    text,
} from "drizzle-orm/sqlite-core";
import { turf } from "./turf.model";
import { users } from "./user.model";
import { PAYMENTSTATUS, AVAILABLEPLATFORMS } from "./constants";

export const bookings = sqliteTable("bookings", {
    id: integer("id").primaryKey({ autoIncrement: true }),
    turfId: integer("turf_id").references(() => turf.id, { onDelete: "set null" }),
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
    }).default("GROUNDS"),

    // Free-text note added by staff when creating the booking; can be edited later.
    note: text("note"),
});