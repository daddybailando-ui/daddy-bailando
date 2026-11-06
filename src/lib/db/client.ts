import { drizzle } from "drizzle-orm/postgres-js";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import postgres from "postgres";
import * as schema from "./schema";

/** Works with postgres-js in production and PGlite in tests. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const globalForDb = globalThis as unknown as { __db?: Db | null };

/** True when a database is configured. Without one the app runs on the sample data (PRD section 18). */
export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

/**
 * Server-only database handle. DATABASE_URL must be the Supabase pooled (transaction) connection
 * string, so the `prepare: false` option is required. This connection bypasses RLS on purpose:
 * RLS has no public policies, so only server code can read or write.
 */
export function getDb(): Db | null {
  if (globalForDb.__db !== undefined) return globalForDb.__db;
  const url = process.env.DATABASE_URL;
  if (!url) {
    globalForDb.__db = null;
    return null;
  }
  // connect_timeout and max_lifetime stop a dead socket (flaky network, sleeping laptop) from hanging a request.
  const client = postgres(url, {
    prepare: false,
    // DB_POOL_MAX=1 lets a production build on a laptop run many page workers against a small session pool.
    max: Math.max(1, Number(process.env.DB_POOL_MAX) || 5),
    idle_timeout: 20,
    connect_timeout: 30,
    max_lifetime: 60 * 10,
    keep_alive: 30,  });
  globalForDb.__db = drizzle(client, { schema });
  return globalForDb.__db;
}

export function requireDb(): Db {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not configured");
  return db;
}
