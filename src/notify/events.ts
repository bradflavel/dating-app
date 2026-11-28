import "server-only";
import { inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { profiles } from "@/db/schema";
import { pushTo } from "@/push/server";
import { publishUpdate } from "@/realtime/server";
import { deliver } from "./deliver";

/**
 * What each person is told, and how (ADR 0026). Every event refreshes the open screens of
 * the people involved (Ably), and the meaningful ones also send a push notification.
 * Lines are short and never include message text, so nothing private shows on a lock
 * screen. Demo profiles have no devices, so pushes to them simply find nobody.
 */

async function names(ids: string[]) {
  const rows = await getDb()
    .select({ userId: profiles.userId, firstName: profiles.firstName })
    .from(profiles)
    .where(inArray(profiles.userId, ids));
  return new Map(rows.map((r) => [r.userId, r.firstName]));
}

export function notifyMessage(senderId: string, recipientId: string) {
  return deliver(async () => {
    const name = (await names([senderId])).get(senderId) ?? "Someone";
    await Promise.all([
      publishUpdate([senderId, recipientId]),
      pushTo(recipientId, {
        title: name,
        body: "Sent you a message",
        url: `/chat/${senderId}`,
        tag: `chat-${senderId}`,
      }),
    ]);
  });
}

export function notifyMatch(likerId: string, likedId: string) {
  return deliver(async () => {
    const n = await names([likerId, likedId]);
    // The person who liked second sees the match pop-up already; the other is told.
    await Promise.all([
      publishUpdate([likerId, likedId]),
      pushTo(likedId, {
        title: "It's a match",
        body: `You and ${n.get(likerId) ?? "someone"} like each other. Say hello!`,
        url: `/chat/${likerId}`,
        tag: `match-${likerId}`,
      }),
    ]);
  });
}

export type ClosedChat = {
  userA: string;
  userB: string;
  closedBy: string;
  reason: "polite" | "timeout";
  message: string | null;
};

export function notifyClosure(c: ClosedChat) {
  return deliver(async () => {
    const other = c.closedBy === c.userA ? c.userB : c.userA;
    const n = await names([c.userA, c.userB]);
    const closer = n.get(c.closedBy) ?? "Someone";
    const otherName = n.get(other) ?? "someone";
    const pushes =
      c.reason === "polite"
        ? [
            pushTo(other, {
              title: `${closer} closed your chat`,
              body: c.message ?? "They've closed the chat.",
              url: "/chats",
              tag: `closed-${c.closedBy}`,
            }),
          ]
        : [
            pushTo(other, {
              title: `Your chat with ${closer} closed`,
              body: "They didn't reply within a week. It's not a reflection on you.",
              url: "/chats",
              tag: `closed-${c.closedBy}`,
            }),
            pushTo(c.closedBy, {
              title: `Your chat with ${otherName} closed`,
              body: `You didn't reply within a week, so ${otherName} was told.`,
              url: "/chats",
              tag: `closed-${other}`,
            }),
          ];
    await Promise.all([publishUpdate([c.userA, c.userB]), ...pushes]);
  });
}

/** Day 3 of someone's turn (sent once per turn by the daily job). */
export function notifyReminder(waitingId: string, remindedId: string) {
  return deliver(async () => {
    const name = (await names([waitingId])).get(waitingId) ?? "Someone";
    await pushTo(remindedId, {
      title: `${name} is waiting for your reply`,
      body: "Reply, say you're busy, or close politely.",
      url: `/chat/${waitingId}`,
      tag: `reminder-${waitingId}`,
    });
  });
}

/** New people fit someone's search (Premium alerts, ADR 0030). Nobody is named. */
export function notifySearchAlert(userId: string, count: number) {
  return deliver(async () => {
    await pushTo(userId, {
      title: count === 1 ? "Someone new fits your search" : `${count} new people fit your search`,
      body: "Have a look in Discover.",
      url: "/discover?sort=newest",
      tag: "search-alert",
    });
  });
}

/**
 * Something changed that only needs screens refreshed: "I'm busy", a block or an unmatch.
 * Blocks and unmatches are never announced, so this sends no push.
 */
export function notifyQuietly(userIds: string[]) {
  return deliver(() => publishUpdate(userIds));
}
