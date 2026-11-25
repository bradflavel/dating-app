import { getCurrentUser } from "@/auth/session";
import { tokenRequestFor } from "@/realtime/server";

/**
 * Gives the signed-in person an Ably token that can only listen to their own channel
 * (ADR 0026). 503 when Ably isn't set up, so the browser falls back to checking every
 * few seconds.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in first", { status: 401 });
  const token = await tokenRequestFor(user.id);
  if (!token) return new Response("Real-time updates aren't set up", { status: 503 });
  return Response.json(token, { headers: { "Cache-Control": "no-store" } });
}
