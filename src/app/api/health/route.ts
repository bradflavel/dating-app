import { connection } from "next/server";
import { checkDatabase } from "@/db/health";

/**
 * GET /api/health: liveness plus database connectivity.
 * Returns only "connected" or "unavailable", never connection details.
 */
export async function GET() {
  // Opt out of build-time prerendering: this must reflect the live database.
  await connection();
  const database = await checkDatabase();
  const ok = database === "connected";
  return Response.json(
    { status: ok ? "ok" : "degraded", database },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
