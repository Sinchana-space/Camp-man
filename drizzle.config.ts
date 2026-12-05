import "dotenv/config";
import { defineConfig } from "drizzle-kit";

// `drizzle-kit generate` works without a database; push/migrate/studio need DATABASE_URL.
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgresql://localhost:5432/camp_man" },
  strict: true,
  verbose: true,
});
