import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Counters that go up whenever data changes (e.g. name "bookings"). Open pages poll
 * the counter and reload only when it moves, so new bookings appear on other devices
 * within seconds while each check reads a single row.
 */
export const changeVersions = sqliteTable("change_versions", {
    name: text("name").primaryKey(),
    version: integer("version").notNull().default(0),
});
