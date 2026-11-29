import {
    sqliteTable,
    integer,
    text,
} from "drizzle-orm/sqlite-core";

export const turf = sqliteTable("tuf", {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").unique(),
    address: text("address"),
});