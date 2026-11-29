import {
    text,
    integer,
    sqliteTable
} from "drizzle-orm/sqlite-core"
import { bookings } from "./booking.model";


export const additionalStuffs = sqliteTable("stuff_purchase", {
    bookingId: integer("booking_id")
        .notNull()
        .references(() => bookings.id, { onDelete: "cascade" }),

    name: text("name").notNull(),
    price: integer("price").notNull(),
    quantity: integer("quantity").notNull()
});