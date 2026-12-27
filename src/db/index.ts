import { drizzle } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePGlite } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";

type Database = ReturnType<typeof drizzle>;

// The database is created lazily, on the first query, and cached on globalThis
// in every environment. Nothing here may throw while the module is imported:
// `next build` imports every API route and must work with no database at all.
const globalForDb = globalThis as typeof globalThis & {
  __mcsPostgresPool?: Pool;
  __mcsOfflineClient?: PGlite;
  __mcsDatabase?: Database;
};

/** True for the offline editions (Electron app and `npm run offline`). */
export const isOfflineMode = () => Boolean(process.env.MCS_OFFLINE_DB_DIR);

/**
 * The embedded PostgreSQL (PGlite) used by the offline editions. One instance
 * per process, always cached, so two clients can never open the same folder.
 */
export function getOfflineClient(): PGlite | null {
  const directory = process.env.MCS_OFFLINE_DB_DIR;
  if (!directory) return null;
  if (!globalForDb.__mcsOfflineClient) globalForDb.__mcsOfflineClient = new PGlite(directory);
  return globalForDb.__mcsOfflineClient;
}

function createDatabase(): Database {
  const offline = getOfflineClient();
  if (offline) return drizzlePGlite({ client: offline }) as unknown as Database;
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "No database is configured. For the offline edition run `npm run offline` (it needs no database server). " +
      "For the PostgreSQL web edition copy .env.example to .env and set DATABASE_URL.",
    );
  }
  if (!globalForDb.__mcsPostgresPool) globalForDb.__mcsPostgresPool = new Pool({
    connectionString: databaseUrl,
    max: Number(process.env.DB_POOL_MAX ?? 5),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
  });
  return drizzle(globalForDb.__mcsPostgresPool);
}

function currentDatabase(): Database {
  if (!globalForDb.__mcsDatabase) globalForDb.__mcsDatabase = createDatabase();
  return globalForDb.__mcsDatabase;
}

/** Drop-in `db`: connects on first use instead of when the module loads. */
export const db: Database = new Proxy({} as Database, {
  get(_target, property) {
    const real = currentDatabase();
    const value = Reflect.get(real, property, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});
