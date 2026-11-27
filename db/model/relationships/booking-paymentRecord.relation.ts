import { relations } from "drizzle-orm";

import { bookings } from "../booking.model"
import { paymentRecords } from "../paymentRecords.model"


export const bookingRelation = relations(bookings, ({ many }) => ({
    paymentRecords: many(paymentRecords)
}))


export const paymentRecordsRelation = relations(paymentRecords, ({ one }) => ({
    booking: one(bookings, {
        fields: [paymentRecords.bookingId],
        references: [bookings.id],
    }),
}));