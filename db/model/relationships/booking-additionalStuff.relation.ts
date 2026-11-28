import { relations } from "drizzle-orm";

import { additionalStuffs } from "../additionalStuff.model";
import { bookings } from "../booking.model";

export const bookingAdditionalStuffsRelation = relations(bookings, ({ many }) => ({
    additionalStuffs: many(additionalStuffs),
}));

export const additionalStuffsBookingRelation = relations(additionalStuffs, ({ one }) => ({
    booking: one(bookings, {
        fields: [additionalStuffs.bookingId],
        references: [bookings.id],
    }),
}));