import "server-only";
import { withoutInvisible } from "@/text/clean";
import { randomInt } from "node:crypto";
import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { matches, messages, photos, profiles } from "@/db/schema";
import { canSeeProfile, getVisibleProfile, type Viewer } from "@/discovery/data";
import { blockedBetween, suspended } from "@/safety/sql";
import { notifyMessage } from "@/notify/events";
import { savedContact } from "@/contacts/data";
import {
  contactText,
  SHARE_AFTER_MESSAGES,
  type ContactKind,
  type SavedContact,
} from "@/contacts/options";
import { busyTimes, closeOverdue, countActiveChats } from "./closure";
import { turnFor, type Turn } from "./turns";
import {
  MAX_ACTIVE_CHATS,
  MAX_MESSAGE_LENGTH,
  MIN_OPENER_LENGTH,
  OPENER_SIMILARITY_LIMIT,
  OPENERS_COMPARED,
} from "./options";

/**
 * Messaging between matches (ADR 0014, ADR 0023). The rules, all enforced here:
 *
 * - Only matched people can message or read a conversation, and only while they can
 *   see each other: a block or suspension ends it (ADR 0024).
 * - The first message of a conversation is an "opener": at least 20 characters, and not
 *   a near-copy of the sender's own recent openers (pg_trgm similarity).
 * - Messages are stored per pair and kept, so later safety features (reports) can see
 *   what was said.
 * - A saved contact detail can be shared as a card once each person has sent a few
 *   messages (ADR 0040). The value is read from the sender's saved details here, never
 *   taken from the browser.
 */

export class NotMatchedError extends Error {
  constructor() {
    super("You can only message people you've matched with.");
  }
}
export class InvalidMessageError extends Error {}

const pair = (x: string, y: string) => (x < y ? { userA: x, userB: y } : { userA: y, userB: x });
const samePair = (x: string, y: string) => {
  const p = pair(x, y);
  return and(eq(messages.userA, p.userA), eq(messages.userB, p.userB))!;
};

/**
 * Removes invisible characters and collapses runs of whitespace, so neither can be used
 * to reach the opener length, spoof how text reads, or send a message that looks empty.
 */
export function normaliseMessage(body: string): string {
  return withoutInvisible(body)
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function matchedWith(viewerId: string, otherId: string): Promise<boolean> {
  const p = pair(viewerId, otherId);
  const [row] = await getDb()
    .select({ a: matches.userA })
    .from(matches)
    .where(and(eq(matches.userA, p.userA), eq(matches.userB, p.userB)));
  return Boolean(row);
}

const DEMO_REPLIES = [
  "Ha, love that! What are you up to this weekend?",
  "Good question. Honestly, it started as a dare and stuck. You?",
  "Thanks for the thoughtful message! I'm a demo profile, but this is how a reply will look.",
  "That made me smile. Tell me more?",
  "Same here! Coffee first, then we'll see where the day goes.",
];

/** Someone's recent openers: the first message of each of their conversations. */
const recentOpeners = (senderId: string) => sql`
  select m.body from messages m
  where m.sender_id = ${senderId} and not exists (
    select 1 from messages e
    where e.user_a = m.user_a and e.user_b = m.user_b and e.created_at < m.created_at)
  order by m.created_at desc
  limit ${OPENERS_COMPARED}`;

/**
 * The ideas that wouldn't be refused as a near-copy of the sender's own openers, in
 * order. The ideas come from templates, so one used before would otherwise be offered
 * again and then rejected.
 */
async function sendableIdeas(senderId: string, ideas: string[]): Promise<string[]> {
  if (ideas.length === 0) return [];
  const list = sql.join(
    ideas.map((i) => sql`${i}`),
    sql`, `,
  );
  const rows = await getDb()
    .execute<{ idea: string }>(
      sql`select i.idea from unnest(array[${list}]::text[]) with ordinality as i(idea, n)
        where coalesce((select max(similarity(o.body, i.idea)) from (${recentOpeners(senderId)}) o), 0)
          < ${OPENER_SIMILARITY_LIMIT}
        order by i.n`,
    )
    .then((r) => r.rows);
  return rows.map((r) => r.idea);
}

/** A written message, or one of the sender's saved contact details to share as a card. */
export type MessageInput = string | { contact: ContactKind };

export async function sendMessage(viewer: Viewer, otherId: string, input: MessageInput) {
  const sharing = typeof input === "string" ? null : input.contact;
  const written = typeof input === "string" ? normaliseMessage(input) : null;
  if (written !== null) {
    if (written.length === 0) throw new InvalidMessageError("Write a message first.");
    if (written.length > MAX_MESSAGE_LENGTH) {
      throw new InvalidMessageError(`Keep it under ${MAX_MESSAGE_LENGTH} characters.`);
    }
  }
  const p = pair(viewer.id, otherId);
  // A chat that's past its deadline closes now, rather than taking a late message.
  await closeOverdue(viewer.id);
  // Blocking deletes the match too, but a suspension leaves it, so check both here.
  if (!(await canSeeProfile(viewer, otherId))) throw new NotMatchedError();

  const sent = await getDb().transaction(async (tx) => {
    // Lock both people (in a fixed order), so "is this the first message?" can't race.
    const people = await tx
      .select({ userId: profiles.userId, isDemo: profiles.isDemo })
      .from(profiles)
      .where(or(eq(profiles.userId, viewer.id), eq(profiles.userId, otherId)))
      .orderBy(asc(profiles.userId))
      .for("update");
    const [match] = await tx
      .select({ a: matches.userA })
      .from(matches)
      .where(and(eq(matches.userA, p.userA), eq(matches.userB, p.userB)));
    if (!match || people.length !== 2) throw new NotMatchedError();

    const sentBy = await tx
      .select({ senderId: messages.senderId, count: sql<number>`count(*)::int` })
      .from(messages)
      .where(samePair(viewer.id, otherId))
      .groupBy(messages.senderId);
    const count = sentBy.reduce((sum, s) => sum + s.count, 0);
    const other = people.find((x) => x.userId === otherId);

    let contact: SavedContact | null = null;
    if (sharing) {
      // Demo people only ever answer the opener, so the rule can't be met with them, and
      // testers need to try sharing. Nobody real receives what's sent to a demo.
      if (!other?.isDemo && !canShareContact(sentBy, viewer.id, otherId)) {
        throw new InvalidMessageError(
          `You can share contact details once you've each sent ${SHARE_AFTER_MESSAGES} messages.`,
        );
      }
      if (count === 0) throw new InvalidMessageError("Say hello with a message first.");
      const value = await savedContact(tx, viewer.id, sharing);
      if (!value) throw new InvalidMessageError("That isn't in your contact details any more.");
      contact = { kind: sharing, value };
    }
    const body = contact ? contactText(contact.kind, contact.value) : (written ?? "");

    if (count === 0) {
      if ((await countActiveChats(tx, viewer.id)) >= MAX_ACTIVE_CHATS) {
        throw new InvalidMessageError(
          `You have ${MAX_ACTIVE_CHATS} chats going. Close one politely to start a new one.`,
        );
      }
      if (body.length < MIN_OPENER_LENGTH) {
        throw new InvalidMessageError(
          `Make your first message at least ${MIN_OPENER_LENGTH} characters, so it says something about you.`,
        );
      }
      // Compare with this person's own recent openers (the first message of each of
      // their conversations).
      const [{ closest }] = await tx
        .execute<{ closest: number | null }>(
          sql`select max(similarity(o.body, ${body})) as closest from (${recentOpeners(viewer.id)}) o`,
        )
        .then((r) => r.rows);
      if ((closest ?? 0) >= OPENER_SIMILARITY_LIMIT) {
        throw new InvalidMessageError(
          "You've sent a first message very like this to someone else. Change it so it's about them.",
        );
      }
    }

    const [sent] = await tx
      .insert(messages)
      .values({
        ...p,
        senderId: viewer.id,
        body,
        contactKind: contact?.kind,
        contactValue: contact?.value,
      })
      .returning({ id: messages.id });

    // Demo people can't log in, so they answer an opener with a canned line, a moment
    // later. Only the opener: after that they go quiet, so testers can also see what
    // waiting on someone looks like (ADR 0025).
    if (other?.isDemo && count === 0) {
      await tx.insert(messages).values({
        ...p,
        senderId: otherId,
        body: DEMO_REPLIES[randomInt(DEMO_REPLIES.length)],
        // The real clock, just after the opener (now() is when the transaction began).
        createdAt: sql`clock_timestamp()`,
      });
    }
    return sent;
  });
  await notifyMessage(viewer.id, otherId);
  return sent;
}

export type ChatMessage = {
  id: string;
  mine: boolean;
  body: string;
  createdAt: Date;
  /** A shared contact card, if that's what this is. */
  contact: SavedContact | null;
};

/** Whether each person has sent enough messages for contact details to be shared. */
export function canShareContact(
  sentBy: { senderId: string; count: number }[],
  viewerId: string,
  otherId: string,
): boolean {
  const sent = (id: string) => sentBy.find((s) => s.senderId === id)?.count ?? 0;
  return sent(viewerId) >= SHARE_AFTER_MESSAGES && sent(otherId) >= SHARE_AFTER_MESSAGES;
}

/**
 * A conversation, or null if they aren't matched (or it just closed). Marks their
 * messages as read, and says whose turn it is.
 */
export async function openConversation(viewer: Viewer, otherId: string) {
  await closeOverdue(viewer.id);
  if (!(await matchedWith(viewer.id, otherId))) return null;
  const profile = await getVisibleProfile(viewer, otherId);
  if (!profile) return null;
  const db = getDb();
  await db
    .update(messages)
    .set({ readAt: sql`now()` })
    .where(
      and(samePair(viewer.id, otherId), eq(messages.senderId, otherId), isNull(messages.readAt)),
    );
  const rows = await db
    .select({
      id: messages.id,
      senderId: messages.senderId,
      body: messages.body,
      createdAt: messages.createdAt,
      contactKind: messages.contactKind,
      contactValue: messages.contactValue,
    })
    .from(messages)
    .where(samePair(viewer.id, otherId))
    .orderBy(asc(messages.createdAt), asc(messages.id));
  const busy = await busyTimes(viewer.id, otherId);
  const last = rows.at(-1);
  const waitingOn = last ? (last.senderId === viewer.id ? otherId : viewer.id) : null;
  const turn = turnFor(
    viewer.id,
    last ? { senderId: last.senderId, at: last.createdAt } : null,
    waitingOn ? (busy.get(waitingOn) ?? null) : null,
  );
  return {
    turn,
    /** "I'm busy" is offered on your turn, once per chat. */
    canSayBusy: turn.kind === "mine" && !busy.has(viewer.id),
    /** When each person said they're busy, shown in the chat. */
    busy: [...busy].map(([userId, at]) => ({ mine: userId === viewer.id, at })),
    other: {
      userId: profile.userId,
      firstName: profile.firstName,
      photoId: profile.photoIds[0] ?? null,
      isDemo: profile.isDemo,
    },
    messages: rows.map((m): ChatMessage => ({
      id: m.id,
      mine: m.senderId === viewer.id,
      body: m.body,
      createdAt: m.createdAt,
      contact:
        m.contactKind && m.contactValue ? { kind: m.contactKind, value: m.contactValue } : null,
    })),
    /**
     * Whether contact details can be shared yet (ADR 0040). Always for demo people, who
     * only answer the opener.
     */
    canShareContact:
      rows.length > 0 &&
      (profile.isDemo ||
        canShareContact(
          [viewer.id, otherId].map((id) => ({
            senderId: id,
            count: rows.filter((m) => m.senderId === id).length,
          })),
          viewer.id,
          otherId,
        )),
    /**
     * No chat yet, and already at the limit: the page says so before anyone types, since
     * sending would be refused.
     */
    atChatLimit: rows.length === 0 && (await countActiveChats(db, viewer.id)) >= MAX_ACTIVE_CHATS,
    // Only for a first message, and never one the opener check would refuse.
    suggestions:
      rows.length === 0
        ? (
            await sendableIdeas(
              viewer.id,
              suggestOpeners(profile.sharedInterests, profile.interests),
            )
          ).slice(0, IDEAS_SHOWN)
        : [],
  };
}

/** How many opener ideas are shown at once. */
const IDEAS_SHOWN = 3;

/**
 * Starting points for a first message, taken from the other person's profile (ADR 0014),
 * best first. They're prompts to personalise. Sending one nearly as it is uses up that
 * wording (the next would be a near-copy), so there are many different ones, and each
 * uses a different interest so they don't overlap.
 */
export function suggestOpeners(shared: string[], theirs: string[]): string[] {
  const notShared = theirs.filter((i) => !shared.includes(i));
  // Shared interests make the best openers; then theirs; then a few about the person.
  const aboutShared = [
    (s: string) => `I see you're into ${s} too. What got you into it?`,
    (s: string) => `Another ${s} fan! Any recommendations?`,
    (s: string) => `${s} is one of my favourite things too. What's the best part for you?`,
    (s: string) => `Okay, ${s} people have to stick together. How long have you been into it?`,
    (s: string) => `We both like ${s}! What's been a recent highlight?`,
  ];
  const aboutTheirs = [
    (t: string) => `I've never really tried ${t}. What do you enjoy about it?`,
    (t: string) => `${t} caught my eye on your profile. How did you get into it?`,
    (t: string) => `If I wanted to try ${t}, where should I start?`,
    (t: string) => `What's your favourite thing about ${t}?`,
    (t: string) => `Tell me your best ${t} story.`,
  ];
  const general = [
    "What does a great weekend look like for you?",
    "What's something you're looking forward to this month?",
    "What's the best thing you've eaten lately?",
    "What's a small thing that always makes your day better?",
    "If you had a free day tomorrow, how would you spend it?",
    "What's something you've learned recently that surprised you?",
  ];
  const fromShared = aboutShared.flatMap((f, i) => (shared[i] ? [f(shared[i])] : []));
  const fromTheirs = aboutTheirs.flatMap((f, i) => (notShared[i] ? [f(notShared[i])] : []));
  // Alternate the two, so the first few mix "we both like" with "tell me about yours".
  const mixed: string[] = [];
  for (let i = 0; i < Math.max(fromShared.length, fromTheirs.length); i++) {
    if (fromShared[i]) mixed.push(fromShared[i]);
    if (fromTheirs[i]) mixed.push(fromTheirs[i]);
  }
  return [...mixed, ...general];
}

export type ConversationSummary = {
  turn: Turn;
  userId: string;
  firstName: string;
  photoId: string | null;
  isDemo: boolean;
  lastBody: string | null;
  lastFromMe: boolean;
  lastAt: Date | null;
  unread: number;
};

/** Every match, with its latest message, newest activity first. Hidden people are left out. */
export async function listConversations(userId: string): Promise<ConversationSummary[]> {
  await closeOverdue(userId);
  const other = sql`case when ${matches.userA} = ${userId} then ${matches.userB} else ${matches.userA} end`;
  const pairOf = sql`m2.user_a = ${matches.userA} and m2.user_b = ${matches.userB}`;
  const rows = await getDb()
    .select({
      userId: profiles.userId,
      firstName: profiles.firstName,
      isDemo: profiles.isDemo,
      photoId: sql<string | null>`(
        select ${photos.id} from ${photos} where ${photos.userId} = ${profiles.userId}
        order by ${photos.position} limit 1)`,
      lastBody: sql<
        string | null
      >`(select m2.body from messages m2 where ${pairOf} order by m2.created_at desc limit 1)`,
      lastSender: sql<
        string | null
      >`(select m2.sender_id from messages m2 where ${pairOf} order by m2.created_at desc limit 1)`,
      lastAt: sql<string | null>`(select max(m2.created_at) from messages m2 where ${pairOf})`,
      unread: sql<number>`(select count(*)::int from messages m2 where ${pairOf} and m2.sender_id <> ${userId} and m2.read_at is null)`,
      // When the person whose turn it is said they're busy (whoever didn't send last).
      busyAt: sql<string | null>`(select b.created_at from busy_extensions b
        where b.user_a = ${matches.userA} and b.user_b = ${matches.userB}
          and b.user_id <> (select m2.sender_id from messages m2 where ${pairOf} order by m2.created_at desc limit 1))`,
      matchedAt: matches.createdAt,
    })
    .from(matches)
    .innerJoin(profiles, eq(profiles.userId, other))
    .where(
      and(
        or(eq(matches.userA, userId), eq(matches.userB, userId)),
        sql`not ${blockedBetween(sql`${userId}`, profiles.userId)}`,
        sql`not ${suspended(profiles.userId)}`,
      ),
    )
    .orderBy(
      desc(
        sql`coalesce((select max(m2.created_at) from messages m2 where ${pairOf}), ${matches.createdAt})`,
      ),
    );
  return rows.map((r) => ({
    turn: turnFor(
      userId,
      r.lastSender && r.lastAt ? { senderId: r.lastSender, at: new Date(r.lastAt) } : null,
      r.busyAt ? new Date(r.busyAt) : null,
    ),
    userId: r.userId,
    firstName: r.firstName,
    photoId: r.photoId,
    isDemo: r.isDemo,
    lastBody: r.lastBody,
    lastFromMe: r.lastSender === userId,
    lastAt: r.lastAt ? new Date(r.lastAt) : null,
    unread: r.unread,
  }));
}
