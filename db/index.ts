import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";

import * as schema from "./model";

const sqlite = new Database(process.env.DATABASE_URL);

sqlite.pragma("journal_mode = WAL");

export const db = drizzle(sqlite, { schema });