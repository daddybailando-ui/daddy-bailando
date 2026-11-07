import { drizzle } from "drizzle-orm/postgres-js";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import postgres from "postgres";
import * as schema from "./schema";

/** Works with postgres-js in production and PGlite in tests. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const globalForDb = globalThis as unknown as { __db?: Db | null };

/**
 * The Supabase pooler on port 5432 is session mode and allows 15 clients. A production build
 * opens one pool per worker, fills that limit, and then waits until the page generation
 * timeout. Transaction mode (port 6543) is the pooled connection this app is written for.
 * Any other URL, including the direct migrate connection, is left unchanged.
 */
export function pooledDatabaseUrl(raw: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return raw;
  }
  if (!parsed.hostname.endsWith(".pooler.supabase.com") || parsed.port !== "5432") return raw;
  const sessionPort = `@${parsed.hostname}:5432`;
  const transactionPort = `@${parsed.hostname}:6543`;
  return raw.includes(sessionPort) ? raw.replace(sessionPort, transactionPort) : raw;
}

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
  // One connection per worker while pages are generated, so the build cannot fill the pool and stall.
  const building = process.env.NEXT_PHASE === "phase-production-build";
  const client = postgres(pooledDatabaseUrl(url), {
    prepare: false,
    // The transaction pooler hangs if two queries share one connection. One at a time; the pool opens another.
    max_pipeline: 1,
    // Built-in types are known without this. The extra catalog query can stall on the transaction pooler.
    fetch_types: false,
    max: building ? 1 : Math.max(1, Number(process.env.DB_POOL_MAX) || 5),
    idle_timeout: 20,
    connect_timeout: 15,
    // A query that cannot get a connection fails here instead of holding a static page open.
    queue_timeout: 20,
    max_lifetime: 60 * 10,
    keep_alive: 30,
  });
  globalForDb.__db = drizzle(client, { schema });
  return globalForDb.__db;
}

export function requireDb(): Db {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not configured");
  return db;
}
