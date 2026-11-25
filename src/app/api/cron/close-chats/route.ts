import { timingSafeEqual } from "node:crypto";
import { closeOverdue } from "@/chat/closure";

/**
 * Daily job (vercel.json) that closes chats nobody has opened since they went overdue
 * (ADR 0025). Chats also close as soon as either person opens their chats, so this only
 * catches the quiet ones, and a late or missed run changes nothing but timing.
 *
 * Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. Without CRON_SECRET set, the
 * job refuses to run rather than being open to anyone.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const ok =
    Boolean(secret) &&
    given.length === expected.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return new Response("Unauthorized", { status: 401 });

  const closed = await closeOverdue();
  return Response.json({ closed });
}
