import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { resolve } from "node:path";

import * as schema from "./model";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured");
}

const globalForSqlite = globalThis as typeof globalThis & {
    sqlite?: InstanceType<typeof Database>;
};

const databasePath =
    databaseUrl === ":memory:" ? databaseUrl : resolve(process.cwd(), databaseUrl);
const sqlite = globalForSqlite.sqlite ?? new Database(databasePath);

if (!globalForSqlite.sqlite) {
    sqlite.pragma("journal_mode = WAL");
    globalForSqlite.sqlite = sqlite;
}
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });