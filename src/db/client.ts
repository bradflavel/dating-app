import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { serverEnv } from "@/env";
import { withStrictTls } from "./connection-string";
import * as schema from "./schema";

/**
 * Database access for server code (see docs/adr/0016-database-access-and-migrations.md).
 *
 * - node-postgres pool over the pooled Neon connection string (PgBouncer), with TLS
 *   certificate verification made explicit (see connection-string.ts).
 * - attachDatabasePool lets Vercel close idle connections cleanly before a function
 *   instance is suspended, so connections aren't leaked between invocations.
 * - Created lazily so importing this module never needs credentials.
 */
function createDb() {
  const pool = new Pool({
    connectionString: withStrictTls(serverEnv().DATABASE_URL),
    max: 5,
    idleTimeoutMillis: 10_000,
    // Neon's free tier suspends the database after 5 idle minutes, and waking it can take
    // a few seconds. 5 s occasionally timed out on that first request in production.
    connectionTimeoutMillis: 15_000,
  });
  attachDatabasePool(pool);
  // A connection cut while idle (Neon closing it, or a test database being dropped) is
  // reported here. Without a listener, node-postgres treats it as an uncaught error. The
  // pool simply makes a new connection next time.
  pool.on("error", (error: Error & { code?: string }) => {
    console.error("Idle database connection closed", { code: error.code ?? error.name });
  });
  return { db: drizzle({ client: pool, schema, casing: "snake_case" }), pool };
}

let instance: ReturnType<typeof createDb> | undefined;

export function getDb() {
  instance ??= createDb();
  return instance.db;
}

/** Test helper: close the pool and forget it, so the next getDb() reconnects. */
export async function resetDbForTests(): Promise<void> {
  if (instance) await instance.pool.end();
  instance = undefined;
}

/** A transaction handle, for helpers that must run inside a caller's transaction. */
export type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
