import "server-only";
import { randomInt } from "node:crypto";
import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { matches, messages, photos, profiles } from "@/db/schema";
import { canSeeProfile, getVisibleProfile, type Viewer } from "@/discovery/data";
import { blockedBetween, suspended } from "@/safety/sql";
import {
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

/** Collapses runs of whitespace, so padding can't be used to reach the opener length. */
export function normaliseMessage(body: string): string {
  return body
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

export async function sendMessage(viewer: Viewer, otherId: string, input: string) {
  const body = normaliseMessage(input);
  if (body.length === 0) throw new InvalidMessageError("Write a message first.");
  if (body.length > MAX_MESSAGE_LENGTH) {
    throw new InvalidMessageError(`Keep it under ${MAX_MESSAGE_LENGTH} characters.`);
  }
  const p = pair(viewer.id, otherId);
  // Blocking deletes the match too, but a suspension leaves it, so check both here.
  if (!(await canSeeProfile(viewer, otherId))) throw new NotMatchedError();

  return getDb().transaction(async (tx) => {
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

    const [{ count }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(messages)
      .where(samePair(viewer.id, otherId));
    if (count === 0) {
      if (body.length < MIN_OPENER_LENGTH) {
        throw new InvalidMessageError(
          `Make your first message at least ${MIN_OPENER_LENGTH} characters, so it says something about you.`,
        );
      }
      // Compare with this person's own recent openers (the first message of each of
      // their conversations).
      const [{ closest }] = await tx
        .execute<{ closest: number | null }>(
          sql`
        select max(similarity(o.body, ${body})) as closest from (
          select m.body from messages m
          where m.sender_id = ${viewer.id} and not exists (
            select 1 from messages e
            where e.user_a = m.user_a and e.user_b = m.user_b and e.created_at < m.created_at)
          order by m.created_at desc
          limit ${OPENERS_COMPARED}) o`,
        )
        .then((r) => r.rows);
      if ((closest ?? 0) >= OPENER_SIMILARITY_LIMIT) {
        throw new InvalidMessageError(
          "This is very like a first message you've sent before. Make it about them.",
        );
      }
    }

    const [sent] = await tx
      .insert(messages)
      .values({ ...p, senderId: viewer.id, body })
      .returning({ id: messages.id });

    // Demo people can't log in, so they reply with a canned line, a moment later.
    const other = people.find((x) => x.userId === otherId);
    if (other?.isDemo) {
      await tx.insert(messages).values({
        ...p,
        senderId: otherId,
        body: DEMO_REPLIES[randomInt(DEMO_REPLIES.length)],
        createdAt: sql`now() + interval '1 second'`,
      });
    }
    return sent;
  });
}

export type ChatMessage = { id: string; mine: boolean; body: string; createdAt: Date };

/** A conversation, or null if they aren't matched. Marks their messages as read. */
export async function openConversation(viewer: Viewer, otherId: string) {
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
    })
    .from(messages)
    .where(samePair(viewer.id, otherId))
    .orderBy(asc(messages.createdAt), asc(messages.id));
  return {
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
    })),
    suggestions: suggestOpeners(profile.sharedInterests, profile.interests),
  };
}

/**
 * Starting points for a first message, taken from the other person's profile (ADR 0014).
 * They're prompts to personalise, never sent as they are.
 */
export function suggestOpeners(shared: string[], theirs: string[]): string[] {
  const notShared = theirs.filter((i) => !shared.includes(i));
  const ideas = [
    shared[0] && `I see you're into ${shared[0]} too. What got you into it?`,
    notShared[0] && `I've never really tried ${notShared[0]}. What do you enjoy about it?`,
    shared[1] && `Another ${shared[1]} fan! Any recommendations?`,
    notShared[1] && `${notShared[1]} caught my eye on your profile. How did you get into it?`,
  ].filter((s): s is string => Boolean(s));
  return ideas.length > 0 ? ideas.slice(0, 3) : ["What does a great weekend look like for you?"];
}

export type ConversationSummary = {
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
