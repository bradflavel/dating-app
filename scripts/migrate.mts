/**
 * Applies pending Drizzle migrations from ./drizzle.
 *
 * Runs on Node 26 directly (native TypeScript type stripping), so it has no build step.
 * Uses the direct (unpooled) connection: PgBouncer in transaction mode can't run every
 * DDL statement migrations need. Never prints the connection string.
 *
 * Usage:
 *   DATABASE_URL_UNPOOLED=... npm run db:migrate   (always migrates)
 *   npm run db:migrate -- --on-deploy              (Vercel build: follows the deploy policy)
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { withStrictTls } from "../src/db/connection-string.ts";
import { deployMigrationDecision } from "../src/db/migrate-policy.ts";

if (process.argv.includes("--on-deploy")) {
  const decision = deployMigrationDecision(process.env);
  if (!decision.run) {
    console.log(`db:migrate: skipped (${decision.reason}).`);
    process.exit(0);
  }
  console.log(`db:migrate: running (${decision.reason}).`);
}

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) {
  console.error("db:migrate: set DATABASE_URL_UNPOOLED (or DATABASE_URL).");
  process.exit(1);
}

const client = new pg.Client({
  connectionString: withStrictTls(url),
  connectionTimeoutMillis: 10_000,
});
try {
  await client.connect();
  await migrate(drizzle({ client }), { migrationsFolder: "drizzle" });
  console.log("db:migrate: migrations applied.");
} catch (error) {
  console.error("db:migrate: failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
