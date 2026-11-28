import { timingSafeEqual } from "node:crypto";
import { closeOverdue } from "@/chat/closure";
import { sendReminders } from "@/chat/reminders";
import { billingConfigured } from "@/env";
import { sendSearchAlerts } from "@/premium/searches";
import { refreshLapsed } from "@/premium/sync";

/**
 * The daily job (vercel.json). It closes chats nobody has opened since they went overdue
 * (ADR 0025), sends day-3 reminders (ADR 0026), and re-reads from Stripe any Premium
 * subscription whose paid period has passed, in case a webhook was missed (ADR 0028),
 * then sends saved-search alerts (ADR 0030).
 * Chats also close as soon as either person opens their chats, so a late or missed run
 * changes nothing but timing. It runs in the morning in Sydney, so reminders don't
 * arrive in the middle of the night.
 *
 * Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. Without CRON_SECRET set, the
 * job refuses to run rather than being open to anyone.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  // Compared as bytes: a header with multi-byte characters must fail, not crash.
  const ok = Boolean(secret) && a.length === b.length && timingSafeEqual(a, b);
  if (!ok) return new Response("Unauthorized", { status: 401 });

  const closed = await closeOverdue();
  const reminded = await sendReminders();
  const premiumChecked = billingConfigured() ? await refreshLapsed() : 0;
  const searchAlerts = await sendSearchAlerts();
  return Response.json({ closed, reminded, premiumChecked, searchAlerts });
}
