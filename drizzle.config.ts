import { defineConfig } from "drizzle-kit";

// Generating migrations needs no database. Commands that connect (e.g. studio) use the
// direct (unpooled) connection, because PgBouncer doesn't support everything DDL needs.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  casing: "snake_case",
  strict: true,
  verbose: true,
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "" },
});
