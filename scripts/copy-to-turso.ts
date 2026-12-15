/**
 * One-time copy of a local SQLite database (default: sqlite.db) into an EMPTY Turso database.
 *
 *   1. In .env set TURSO_DATABASE_URL=libsql://...turso.io and TURSO_AUTH_TOKEN=...
 *   2. npm run db:copy-to-turso            (or: npm run db:copy-to-turso -- path/to/other.db)
 *      npm run db:copy-to-turso -- --reset   first DELETES every table in the Turso database
 *
 * Copies every table, index and row, keeps ids and hidden rowids (payments and extra items
 * are looked up by rowid), and keeps the autoincrement counters so ids are never reused.
 * Without --reset it refuses to run if the Turso database already has tables.
 * The local source database is only read, never changed.
 */
import "dotenv/config";

import { createClient, type InArgs, type InStatement } from "@libsql/client";

const args = process.argv.slice(2);
const reset = args.includes("--reset");
const sourcePath = args.find((arg) => !arg.startsWith("--")) ?? "sqlite.db";
const targetUrl = process.env.TURSO_DATABASE_URL;
const targetToken = process.env.TURSO_AUTH_TOKEN;
const BATCH_SIZE = 100;

type SchemaEntry = { type: string; name: string; sql: string };

// What the script is doing right now, so a failure says exactly where it happened.
let currentStep = "starting";
let currentSql = "";
function step(label: string, sql = "") {
    currentStep = label;
    currentSql = sql;
    console.log(`- ${label}`);
}

async function main() {
    // file: targets are allowed only for a local dry run of this script.
    if (!targetUrl || !/^(libsql:\/\/|file:)/.test(targetUrl)) {
        throw new Error("Set TURSO_DATABASE_URL (libsql://...) and TURSO_AUTH_TOKEN in .env first.");
    }

    const source = createClient({ url: `file:${sourcePath}` });
    const target = createClient({ url: targetUrl, authToken: targetToken });

    try {
        step("Connecting to Turso (select 1)", "select 1");
        await target.execute("select 1");

        const listTargetTables = async () =>
            (
                await target.execute(
                    "select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like '_litestream%' and name not like 'libsql_%'",
                )
            ).rows.map((row) => String(row.name));

        step("Checking what is already in Turso", "select name from sqlite_master ...");
        const existingTables = await listTargetTables();
        if (existingTables.length > 0 && !reset) {
            throw new Error(
                `The Turso database already has ${existingTables.length} table(s). Run with --reset to delete them and upload again.`,
            );
        }

        if (existingTables.length > 0) {
            console.log("--reset: deleting everything currently in the Turso database:");
            for (const name of existingTables) {
                const count = await target.execute(`select count(*) as n from "${name}"`);
                console.log(`  ${name}: ${count.rows[0].n} rows`);
            }
            // Drop tables one at a time; a table still referenced by another is retried next pass.
            let remaining = existingTables;
            let lastError: unknown = null;
            for (let pass = 0; remaining.length > 0 && pass < 10; pass++) {
                for (const name of remaining) {
                    step(`Deleting table ${name}`, `drop table if exists "${name}"`);
                    try {
                        await target.execute(`drop table if exists "${name}"`);
                    } catch (error) {
                        lastError = error;
                    }
                }
                remaining = await listTargetTables();
            }
            if (remaining.length > 0) {
                if (lastError) throw lastError;
                throw new Error(`Could not delete: ${remaining.join(", ")}`);
            }
            console.log("Turso database is now empty.");
        }

        const schema = (
            await source.execute(
                "select type, name, sql from sqlite_master where sql is not null and name not like 'sqlite_%' order by case type when 'table' then 0 else 1 end",
            )
        ).rows.map((row) => ({ type: String(row.type), name: String(row.name), sql: String(row.sql) }) as SchemaEntry);

        const tables = schema.filter((entry) => entry.type === "table");
        const others = schema.filter((entry) => entry.type !== "table");

        // Parents before children, so foreign keys are satisfied while inserting.
        const dependsOn = new Map<string, string[]>();
        for (const table of tables) {
            const fks = await source.execute(`pragma foreign_key_list("${table.name}")`);
            dependsOn.set(
                table.name,
                fks.rows.map((fk) => String(fk.table)).filter((parent) => parent !== table.name),
            );
        }
        const ordered: SchemaEntry[] = [];
        const visit = (name: string, trail: string[] = []) => {
            if (ordered.some((entry) => entry.name === name) || trail.includes(name)) return;
            for (const parent of dependsOn.get(name) ?? []) visit(parent, [...trail, name]);
            const entry = tables.find((table) => table.name === name);
            if (entry) ordered.push(entry);
        };
        tables.forEach((table) => visit(table.name));

        for (const table of ordered) {
            step(`Creating table ${table.name}`, table.sql);
            await target.execute(table.sql);
        }
        console.log(`Created ${ordered.length} tables.`);

        for (const table of ordered) {
            // Keep the hidden rowid unless the table has its own INTEGER PRIMARY KEY (which *is* the rowid).
            const columns = (await source.execute(`pragma table_info("${table.name}")`)).rows;
            const pkColumns = columns.filter((column) => Number(column.pk) > 0);
            const hasRowidAlias =
                pkColumns.length === 1 && String(pkColumns[0].type).toUpperCase() === "INTEGER";
            const withoutRowid = /without\s+rowid/i.test(table.sql);
            const copyRowid = !hasRowidAlias && !withoutRowid;

            const columnNames = columns.map((column) => String(column.name));
            const selectList = [copyRowid ? "rowid as __rowid" : null, ...columnNames.map((name) => `"${name}"`)]
                .filter(Boolean)
                .join(", ");
            const insertColumns = [copyRowid ? "rowid" : null, ...columnNames.map((name) => `"${name}"`)]
                .filter(Boolean)
                .join(", ");
            const placeholders = Array.from({ length: columnNames.length + (copyRowid ? 1 : 0) }, () => "?").join(", ");

            const rows = (await source.execute(`select ${selectList} from "${table.name}"`)).rows;
            const statements: InStatement[] = rows.map((row) => ({
                sql: `insert into "${table.name}" (${insertColumns}) values (${placeholders})`,
                args: [...(copyRowid ? [row.__rowid] : []), ...columnNames.map((name) => row[name])] as InArgs,
            }));

            for (let index = 0; index < statements.length; index += BATCH_SIZE) {
                step(
                    `Copying ${table.name} rows ${index + 1}-${Math.min(index + BATCH_SIZE, statements.length)}`,
                    `insert into "${table.name}" (${insertColumns}) values (${placeholders})`,
                );
                await target.batch(statements.slice(index, index + BATCH_SIZE), "write");
            }
            console.log(`  ${table.name}: ${rows.length} rows`);
        }

        for (const entry of others) {
            step(`Creating ${entry.type} ${entry.name}`, entry.sql);
            await target.execute(entry.sql);
        }

        // Keep autoincrement counters so deleted ids are not handed out again.
        const hasSequence = await source.execute("select 1 from sqlite_master where name = 'sqlite_sequence'");
        if (hasSequence.rows.length > 0) {
            const sequences = (await source.execute("select name, seq from sqlite_sequence")).rows;
            step("Restoring id counters", "update sqlite_sequence set seq = max(seq, ?) where name = ?");
            try {
                await target.batch(
                    sequences.map((sequence) => ({
                        sql: "update sqlite_sequence set seq = max(seq, ?) where name = ?",
                        args: [sequence.seq, sequence.name] as InArgs,
                    })),
                    "write",
                );
            } catch (error) {
                // Not essential: new ids still continue after the highest existing id.
                console.warn(`  (skipped: ${error instanceof Error ? error.message : error})`);
            }
        }

        // Verify: same row count in every table.
        step("Verifying row counts");
        let mismatches = 0;
        for (const table of ordered) {
            const [from, to] = await Promise.all([
                source.execute(`select count(*) as n from "${table.name}"`),
                target.execute(`select count(*) as n from "${table.name}"`),
            ]);
            if (Number(from.rows[0].n) !== Number(to.rows[0].n)) {
                mismatches++;
                console.error(`  MISMATCH ${table.name}: local ${from.rows[0].n}, Turso ${to.rows[0].n}`);
            }
        }
        console.log(
            mismatches === 0 ? "Done. Every table has the same number of rows in Turso." : `${mismatches} table(s) differ.`,
        );
        try {
            const foreignKeys = await target.execute("pragma foreign_keys");
            console.log(`Foreign keys enforced on Turso: ${Number(foreignKeys.rows[0]?.foreign_keys) === 1 ? "yes" : "no"}`);
        } catch {
            console.log("Foreign keys enforced on Turso: unknown (pragma not supported)");
        }
        if (mismatches > 0) process.exitCode = 1;
    } finally {
        source.close();
        target.close();
    }
}

main().catch((error: unknown) => {
    console.error("");
    console.error(`Copy failed during: ${currentStep}`);
    if (currentSql) console.error(`Statement: ${currentSql.replace(/\s+/g, " ").slice(0, 400)}`);
    // Print every detail the server/client gave (never the token: it is not part of errors).
    let cause: unknown = error;
    for (let depth = 0; cause && depth < 5; depth++) {
        if (cause instanceof Error) {
            const extra = cause as Error & { code?: unknown; rawCode?: unknown; status?: unknown };
            console.error(
                `  ${cause.name}: ${cause.message}` +
                    (extra.code !== undefined ? ` [code=${String(extra.code)}]` : "") +
                    (extra.rawCode !== undefined ? ` [rawCode=${String(extra.rawCode)}]` : "") +
                    (extra.status !== undefined ? ` [status=${String(extra.status)}]` : ""),
            );
            cause = (cause as Error & { cause?: unknown }).cause;
        } else {
            console.error(`  ${String(cause)}`);
            break;
        }
    }
    process.exitCode = 1;
});
