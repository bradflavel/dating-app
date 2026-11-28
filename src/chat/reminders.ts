import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { busyExtensions, matches, messages, turnReminders } from "@/db/schema";
import { suspended } from "@/safety/sql";
import { notifyReminder } from "@/notify/events";
import { REMIND_AFTER_DAYS } from "./options";

/**
 * Day-3 reminders (ADR 0014, ADR 0026): a push to the person whose turn it is, once per
 * turn, unless they said they're busy. Run by the daily job after overdue chats close.
 * Safe to run more than once: a turn's reminder is claimed in the database before it's
 * sent, so two runs can't both send it.
 */
export async function sendReminders(): Promise<number> {
  const db = getDb();
  const due = await db
    .execute<{ id: string; user_a: string; user_b: string; sender_id: string }>(
      sql`
      with last as (
        select distinct on (m.user_a, m.user_b) m.id, m.user_a, m.user_b, m.sender_id, m.created_at
        from ${messages} m
        join ${matches} x on x.user_a = m.user_a and x.user_b = m.user_b
        order by m.user_a, m.user_b, m.created_at desc
      )
      select l.id, l.user_a, l.user_b, l.sender_id from last l
      where l.created_at < now() - make_interval(days => ${REMIND_AFTER_DAYS})
        and not ${suspended(sql`l.user_a`)} and not ${suspended(sql`l.user_b`)}
        and not exists (
          select 1 from ${turnReminders} r
          where r.user_a = l.user_a and r.user_b = l.user_b and r.message_id = l.id)
        and not exists (
          select 1 from ${busyExtensions} b
          where b.user_a = l.user_a and b.user_b = l.user_b
            and b.user_id <> l.sender_id and b.created_at >= l.created_at)`,
    )
    .then((r) => r.rows);

  let sent = 0;
  for (const turn of due) {
    const claimed = await db
      .insert(turnReminders)
      .values({ userA: turn.user_a, userB: turn.user_b, messageId: turn.id })
      .onConflictDoUpdate({
        target: [turnReminders.userA, turnReminders.userB],
        set: { messageId: turn.id, sentAt: sql`now()` },
        setWhere: sql`${turnReminders.messageId} <> ${turn.id}`,
      })
      .returning({ messageId: turnReminders.messageId });
    if (claimed.length === 0) continue;
    const reminded = turn.sender_id === turn.user_a ? turn.user_b : turn.user_a;
    await notifyReminder(turn.sender_id, reminded);
    sent += 1;
  }
  return sent;
}
