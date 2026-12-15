import "dotenv/config";
import { defineConfig } from "drizzle-kit";

// Same rule as db/index.ts: DATABASE_URL (+ DATABASE_AUTH_TOKEN), else the TURSO_* pair.
const usesTursoVariables = !process.env.DATABASE_URL;
const rawUrl = (usesTursoVariables ? process.env.TURSO_DATABASE_URL : process.env.DATABASE_URL)!;
const authToken = usesTursoVariables ? process.env.TURSO_AUTH_TOKEN : process.env.DATABASE_AUTH_TOKEN;

export default defineConfig({
    schema: "./db/model/**/*.ts",
    out: "./drizzle",
    dialect: "turso",
    dbCredentials: {
        url: /^(libsql|https?|wss?|file):/i.test(rawUrl) ? rawUrl : `file:${rawUrl}`,
        authToken: authToken || undefined,
    },
});
