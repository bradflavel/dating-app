import "server-only";
import { createHttpClient, type PubSubHttpClient } from "@ably/pubsub-server";

/**
 * Real-time updates through Ably (ADR 0026). Each person has one channel, and the server
 * only ever publishes "something changed" to it, never the content. The browser then
 * fetches the update from this app, through the same access rules as every other request,
 * so Ably never sees a message and can't be used to read one.
 *
 * Channels are prefixed with the deployment's environment: previews start with a copy of
 * production's people, and must never signal production's browsers.
 */
export const channelFor = (userId: string) => `${process.env.VERCEL_ENV ?? "local"}:user:${userId}`;

type Publisher = (channel: string) => Promise<void>;
let testPublisher: Publisher | undefined;

/** Test helper: capture publishes instead of calling Ably (or reset with undefined). */
export function setRealtimePublisherForTests(next: Publisher | undefined): void {
  testPublisher = next;
}

let rest: PubSubHttpClient | undefined;
/**
 * The server's Ably client. Ably's server package marks this traffic as a server's, so
 * it doesn't count as a monthly active user; only browsers do (one per person).
 */
function ably(): PubSubHttpClient | null {
  const key = process.env.ABLY_API_KEY;
  if (!key) return null;
  return (rest ??= createHttpClient({ key }));
}

export function realtimeConfigured(): boolean {
  return Boolean(process.env.ABLY_API_KEY);
}

/** Tells these people's open screens to refresh. Does nothing if Ably isn't set up. */
export async function publishUpdate(userIds: string[]): Promise<void> {
  const channels = [...new Set(userIds)].map(channelFor);
  if (testPublisher) {
    await Promise.all(channels.map((c) => testPublisher!(c)));
    return;
  }
  const client = ably();
  if (!client) return;
  await Promise.all(channels.map((c) => client.channels.get(c).publish("update", {})));
}

/**
 * A short-lived token that can only subscribe to this person's own channel. Ably checks
 * the capability, so a browser can't listen to anyone else or publish anything. It carries
 * the person's id as its client id, which Ably requires of every browser connection.
 */
export async function tokenRequestFor(userId: string) {
  const client = ably();
  if (!client) return null;
  return client.auth.createTokenRequest({
    clientId: userId,
    capability: { [channelFor(userId)]: ["subscribe"] },
    ttl: 60 * 60 * 1000,
  });
}

/** The channel a page should listen on, or null to fall back to checking every few seconds. */
export function liveChannel(userId: string): string | null {
  return realtimeConfigured() ? channelFor(userId) : null;
}
