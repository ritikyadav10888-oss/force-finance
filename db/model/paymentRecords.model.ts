import {
    text,
    integer,
    sqliteTable
} from "drizzle-orm/sqlite-core"
import { bookings } from "./booking.model"


export const paymentRecords = sqliteTable("paymentRecords", {
    bookingId: integer("booking_id")
        .notNull()
        .references(() => bookings.id),

    paymentMode: text("paymentMode").notNull(),

    paymentDescription: text("payment_description")
})