import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;
/** The transaction handle Drizzle passes into `db.transaction(async (tx) => ...)`. */
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

type GlobalWithDb = typeof globalThis & {
  __campManSql?: postgres.Sql;
  __campManDb?: Database;
};

const globalForDb = globalThis as GlobalWithDb;

/**
 * Lazily creates a single postgres.js pool per server process.
 * Lazy so `next build` never needs DATABASE_URL, and cached on globalThis so
 * dev-mode hot reloads don't leak connections.
 */
export function getDb(): Database {
  if (globalForDb.__campManDb) return globalForDb.__campManDb;

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and add your Supabase connection string.");
  }

  const sql = postgres(url, {
    // Supabase's transaction pooler (pgbouncer) does not support prepared statements.
    prepare: false,
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
    idle_timeout: 20,
    connect_timeout: 15,
  });
  const db = drizzle(sql, { schema });

  globalForDb.__campManSql = sql;
  globalForDb.__campManDb = db;
  return db;
}

export { schema };
