import type { ExtractTablesWithRelations } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT, PgTransaction } from "drizzle-orm/pg-core";
import type * as schema from "@/db/schema";

type Schema = typeof schema;
type Relations = ExtractTablesWithRelations<Schema>;

/** Any Drizzle Postgres database for our schema: postgres.js in the app, PGlite in tests. */
export type AppDatabase = PgDatabase<PgQueryResultHKT, Schema, Relations>;
export type AppTransaction = PgTransaction<PgQueryResultHKT, Schema, Relations>;
