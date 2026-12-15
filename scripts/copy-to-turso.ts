/**
 * One-time copy of a local SQLite database (default: sqlite.db) into an EMPTY Turso database.
 *
 *   1. In .env set TURSO_DATABASE_URL=libsql://...turso.io and TURSO_AUTH_TOKEN=...
 *   2. npm run db:copy-to-turso            (or: npm run db:copy-to-turso -- path/to/other.db)
 *
 * Copies every table, index and row, keeps ids and hidden rowids (payments and extra items
 * are looked up by rowid), and keeps the autoincrement counters so ids are never reused.
 * Refuses to run if the Turso database already has tables.
 */
import "dotenv/config";

import { createClient, type InArgs, type InStatement } from "@libsql/client";

const sourcePath = process.argv[2] ?? "sqlite.db";
const targetUrl = process.env.TURSO_DATABASE_URL;
const targetToken = process.env.TURSO_AUTH_TOKEN;
const BATCH_SIZE = 100;

type SchemaEntry = { type: string; name: string; sql: string };

async function main() {
    // file: targets are allowed only for a local dry run of this script.
    if (!targetUrl || !/^(libsql:\/\/|file:)/.test(targetUrl)) {
        throw new Error("Set TURSO_DATABASE_URL (libsql://...) and TURSO_AUTH_TOKEN in .env first.");
    }

    const source = createClient({ url: `file:${sourcePath}` });
    const target = createClient({ url: targetUrl, authToken: targetToken });

    try {
        const existing = await target.execute(
            "select count(*) as n from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like '_litestream%' and name not like 'libsql_%'",
        );
        if (Number(existing.rows[0]?.n) > 0) {
            throw new Error("The Turso database is not empty. Create a new empty database and try again.");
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

        await target.batch(ordered.map((table) => table.sql), "write");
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
                await target.batch(statements.slice(index, index + BATCH_SIZE), "write");
            }
            console.log(`  ${table.name}: ${rows.length} rows`);
        }

        if (others.length > 0) {
            await target.batch(others.map((entry) => entry.sql), "write");
            console.log(`Created ${others.length} indexes/triggers.`);
        }

        // Keep autoincrement counters so deleted ids are not handed out again.
        const hasSequence = await source.execute("select 1 from sqlite_master where name = 'sqlite_sequence'");
        if (hasSequence.rows.length > 0) {
            const sequences = (await source.execute("select name, seq from sqlite_sequence")).rows;
            await target.batch(
                sequences.map((sequence) => ({
                    sql: "update sqlite_sequence set seq = max(seq, ?) where name = ?",
                    args: [sequence.seq, sequence.name] as InArgs,
                })),
                "write",
            );
        }

        // Verify: same row count in every table.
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
        const foreignKeys = await target.execute("pragma foreign_keys");
        console.log(
            mismatches === 0 ? "Done. Every table has the same number of rows in Turso." : `${mismatches} table(s) differ.`,
        );
        console.log(`Foreign keys enforced on Turso: ${Number(foreignKeys.rows[0]?.foreign_keys) === 1 ? "yes" : "no"}`);
        if (mismatches > 0) process.exitCode = 1;
    } finally {
        source.close();
        target.close();
    }
}

main().catch((error: unknown) => {
    console.error("Copy failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
