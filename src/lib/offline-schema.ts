import { readFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "drizzle-orm";
import { db, getOfflineClient } from "@/db";

let initialization: Promise<void> | null = null;

/** Locate the schema SQL (shipped with the app in desktop/migrations). */
async function readSchemaSql() {
  const candidates = [
    process.env.MCS_OFFLINE_SCHEMA,
    process.env.MCS_SCHEMA_FILE,
    path.join(process.cwd(), "desktop", "migrations", "0000_nebulous_runaways.sql"),
  ].filter(Boolean) as string[];
  for (const file of candidates) {
    try { return await readFile(file, "utf8"); } catch { /* try the next location */ }
  }
  throw new Error("Database schema file not found. Set MCS_SCHEMA_FILE or keep desktop/migrations next to the app.");
}

/**
 * Create the tables on the very first launch.
 *  - Offline editions: the embedded PGlite database.
 *  - Web edition: the PostgreSQL server in DATABASE_URL (safe to run on every start:
 *    it does nothing when the tables already exist, and a lock stops two instances racing).
 */
export async function ensureOfflineSchema() {
  if (!initialization) {
    initialization = (async () => {
      const offlineClient = getOfflineClient();
      if (offlineClient) {
        const result = await offlineClient.query<{ name: string | null }>("select to_regclass('public.books') as name");
        if (result.rows[0]?.name) return;
        const migration = await readSchemaSql();
        try {
          await offlineClient.exec(`BEGIN;\n${migration}\nCOMMIT;`);
        } catch (error) {
          await offlineClient.exec("ROLLBACK;").catch(() => undefined);
          throw error;
        }
        return;
      }
      await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(47392417)`);
        const exists = await tx.execute(sql`select to_regclass('public.books') as name`);
        if ((exists.rows[0] as { name: string | null } | undefined)?.name) return;
        await tx.execute(sql.raw(await readSchemaSql()));
      });
    })().catch((error) => { initialization = null; throw error; });
  }
  await initialization;
}
