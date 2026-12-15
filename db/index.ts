import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

import * as schema from "./model";

/**
 * DATABASE_URL is either
 *  - a Turso database: "libsql://<db>-<org>.turso.io" (set DATABASE_AUTH_TOKEN too), or
 *  - a local SQLite file for development: "file:sqlite.db" or just "sqlite.db".
 * If DATABASE_URL is not set, the TURSO_DATABASE_URL / TURSO_AUTH_TOKEN variables that
 * Vercel's Turso integration adds are used instead.
 */
const isRemoteUrl = (value: string | undefined) => Boolean(value && /^(libsql|https?|wss?):/i.test(value));
// On Vercel a local SQLite file can never work (each server starts empty), so a file
// DATABASE_URL copied from a local .env is ignored there in favour of the Turso settings.
const ignoreLocalFileOnVercel =
    Boolean(process.env.VERCEL) && !isRemoteUrl(process.env.DATABASE_URL) && isRemoteUrl(process.env.TURSO_DATABASE_URL);
const usesTursoVariables = !process.env.DATABASE_URL || ignoreLocalFileOnVercel;
const rawUrl = usesTursoVariables ? process.env.TURSO_DATABASE_URL : process.env.DATABASE_URL;
const authToken = usesTursoVariables ? process.env.TURSO_AUTH_TOKEN : process.env.DATABASE_AUTH_TOKEN;

if (!rawUrl) {
    throw new Error("DATABASE_URL (or TURSO_DATABASE_URL) is not configured");
}

const url = /^(libsql|https?|wss?|file):/i.test(rawUrl) ? rawUrl : `file:${rawUrl}`;

const globalForDb = globalThis as typeof globalThis & {
    libsqlClient?: Client;
};

// Reuse one client across hot reloads in development.
const client =
    globalForDb.libsqlClient ??
    createClient({
        url,
        authToken: authToken || undefined,
    });

if (process.env.NODE_ENV !== "production") {
    globalForDb.libsqlClient = client;
}

export const db = drizzle(client, { schema });
