import { timingSafeEqual } from "node:crypto";
import { closeOverdue } from "@/chat/closure";
import { sendReminders } from "@/chat/reminders";

/**
 * The daily job (vercel.json). It closes chats nobody has opened since they went overdue
 * (ADR 0025), then sends day-3 reminders (ADR 0026). Chats also close as soon as either
 * person opens their chats, so a late or missed run changes nothing but timing. It runs
 * in the morning in Sydney, so reminders don't arrive in the middle of the night.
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
  const reminded = await sendReminders();
  return Response.json({ closed, reminded });
}
