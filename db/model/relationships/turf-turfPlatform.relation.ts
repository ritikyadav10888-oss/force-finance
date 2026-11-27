import { relations } from "drizzle-orm";

import { turfPlatform } from "../turfPlatform.model";
import { turf } from "../turf.model";

// One Turf has Many Platforms
export const turfRelation = relations(turf, ({ many }) => ({
    platforms: many(turfPlatform),
}));

// Many Platforms belong to One Turf
export const turfPlatformRelation = relations(turfPlatform, ({ one }) => ({
    turf: one(turf, {
        fields: [turfPlatform.turfId],
        references: [turf.id],
    }),
}));