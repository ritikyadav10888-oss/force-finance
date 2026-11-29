import {
    text,
    integer,
    sqliteTable
} from "drizzle-orm/sqlite-core"
import { bookings } from "./booking.model"


export const paymentRecords = sqliteTable("paymentRecords", {
    bookingId: integer("booking_id")
        .notNull()
        .references(() => bookings.id, { onDelete: "cascade" }),

    amount: integer("amount").notNull().default(0),

    paymentMode: text("paymentMode").notNull(),

    paymentDescription: text("payment_description"),

    accountantReviewStatus: text("accountant_review_status", {
        enum: ["PENDING_REVIEW", "REVIEWED"],
    }).notNull().default("PENDING_REVIEW")


})