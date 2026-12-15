// TEMPORARY diagnostics for the Vercel deployment. Reports only whether settings exist
// (never their values) and whether the auth module and database load. Remove once fixed.

function scheme(value: string | undefined): string {
    if (!value) return "missing";
    const match = /^([a-z]+):/i.exec(value);
    return match ? `${match[1].toLowerCase()}:` : "set (plain path)";
}

function redact(message: string): string {
    return message
        .replace(/(libsql|https?|wss?):\/\/[^\s"')]+/gi, "$1://[redacted]")
        .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[redacted-token]")
        .slice(0, 300);
}

function describe(error: unknown): string {
    if (!(error instanceof Error)) return redact(String(error));
    const cause = (error as Error & { cause?: unknown }).cause;
    return redact(`${error.name}: ${error.message}${cause instanceof Error ? ` (cause: ${cause.message})` : ""}`);
}

export async function GET() {
    const env = process.env;
    const settings = {
        JWT_SECRET: Boolean(env.JWT_SECRET),
        USER_ADMIN_API_KEY: Boolean(env.USER_ADMIN_API_KEY),
        DATABASE_URL: scheme(env.DATABASE_URL),
        DATABASE_AUTH_TOKEN: Boolean(env.DATABASE_AUTH_TOKEN),
        TURSO_DATABASE_URL: scheme(env.TURSO_DATABASE_URL),
        TURSO_AUTH_TOKEN: Boolean(env.TURSO_AUTH_TOKEN),
        otherTursoLikeNames: Object.keys(env).filter(
            (name) => /TURSO|LIBSQL/i.test(name) && !["TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN"].includes(name),
        ),
    };

    let authModule = "ok";
    try {
        await import("@/lib/auth/session");
    } catch (error) {
        authModule = describe(error);
    }

    let database = "ok";
    try {
        const { db } = await import("@/db");
        const { sql } = await import("drizzle-orm");
        const result = await db.get<{ users: number }>(sql`select count(*) as users from users`);
        database = `ok (users table has ${result?.users ?? "?"} rows)`;
    } catch (error) {
        database = describe(error);
    }

    return Response.json(
        { settings, authModule, database, node: process.version },
        { headers: { "Cache-Control": "no-store" } },
    );
}
