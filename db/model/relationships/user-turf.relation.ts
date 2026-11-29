import { relations } from "drizzle-orm";

import { turf } from "../turf.model";
import { users } from "../user.model";

export const userTurfRelation = relations(users, ({ one }) => ({
    managedTurf: one(turf, {
        fields: [users.turfId],
        references: [turf.id],
    }),
}));

export const turfManagersRelation = relations(turf, ({ many }) => ({
    managers: many(users),
}));
