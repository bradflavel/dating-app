import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "./client";

export type DatabaseStatus = "connected" | "unavailable";

/**
 * Runs a trivial query to confirm the database is reachable.
 * Never throws and never exposes connection details: failures are logged by
 * error name only (no message, which can contain hostnames).
 */
export async function checkDatabase(): Promise<DatabaseStatus> {
  try {
    await getDb().execute(sql`select 1`);
    return "connected";
  } catch (error) {
    console.error("Database health check failed:", error instanceof Error ? error.name : "unknown");
    return "unavailable";
  }
}
