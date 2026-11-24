import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { listConversations, type ConversationSummary } from "@/chat/data";
import { CHAT_REFRESH_SECONDS } from "@/chat/options";
import { ChatTime } from "@/components/chat/chat-time";
import { LiveRefresh } from "@/components/chat/live-refresh";
import { onboardingStatus } from "@/profile/guard";

export const metadata: Metadata = { title: "Chats" };

/** Matches and conversations (Figma "v2 · Chats"). */
export default function ChatsPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pt-6">
      <h1 className="font-display text-display-l text-fg px-2 font-semibold">Chats</h1>
      <Suspense fallback={<p className="text-body-m text-fg-muted px-2">Loading…</p>}>
        <Chats />
      </Suspense>
    </main>
  );
}

function Avatar({ photoId, size }: { photoId: string | null; size: string }) {
  return photoId ? (
    // Served by the authenticated /photos route, so not next/image (ADR 0019).
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/photos/${photoId}/thumb`}
      alt=""
      loading="lazy"
      className={`bg-muted shrink-0 rounded-full object-cover ${size}`}
    />
  ) : (
    <span className={`bg-muted shrink-0 rounded-full ${size}`} />
  );
}

async function Chats() {
  const user = await requireUser();
  const next = await onboardingStatus(user.id);
  if (next) redirect(`/onboarding/${next}`);
  const all = await listConversations(user.id);
  const fresh = all.filter((c) => c.lastBody === null);
  const talking = all.filter((c) => c.lastBody !== null);

  if (all.length === 0) {
    return (
      <div className="bg-subtle flex flex-col gap-2 rounded-xl p-5">
        <p className="text-body-m text-fg font-semibold">No matches yet</p>
        <p className="text-body-s text-fg-muted">
          When someone you&rsquo;ve liked likes you back, you can start chatting here.
        </p>
        <Link href="/discover" className="text-fg-brand text-body-m font-semibold">
          Go to Discover
        </Link>
      </div>
    );
  }

  return (
    <>
      <LiveRefresh seconds={CHAT_REFRESH_SECONDS * 2} />
      {fresh.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-label-s text-fg-muted px-2 font-semibold">New matches</h2>
          <ul className="flex gap-4 overflow-x-auto px-2 pb-1">
            {fresh.map((c) => (
              <li key={c.userId}>
                <Link
                  href={`/chat/${c.userId}`}
                  className="flex w-18 flex-col items-center gap-1.5"
                >
                  <Avatar photoId={c.photoId} size="size-16" />
                  <span className="text-body-s text-fg w-full truncate text-center font-semibold">
                    {c.firstName}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="flex flex-col gap-1">
        <h2 className="text-label-s text-fg-muted px-2 font-semibold">Conversations</h2>
        {talking.length === 0 ? (
          <p className="text-body-s text-fg-muted px-2">
            Pick a new match above and say something about their profile.
          </p>
        ) : (
          <ul className="flex flex-col">
            {talking.map((c) => (
              <li key={c.userId}>
                <ConversationRow c={c} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function ConversationRow({ c }: { c: ConversationSummary }) {
  const unread = c.unread > 0;
  return (
    <Link href={`/chat/${c.userId}`} className="flex items-center gap-3 rounded-xl px-2 py-3">
      <Avatar photoId={c.photoId} size="size-14" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-body-m text-fg truncate font-semibold">
            {c.firstName}
            {c.isDemo && <span className="text-fg-premium text-xs font-semibold"> · Demo</span>}
          </p>
          {c.lastAt && (
            <span className="text-caption text-fg-subtle shrink-0">
              <ChatTime iso={c.lastAt.toISOString()} style="relative" />
            </span>
          )}
        </div>
        <p className={`text-body-s truncate ${unread ? "text-fg font-semibold" : "text-fg-muted"}`}>
          {c.lastFromMe ? "You: " : ""}
          {c.lastBody}
        </p>
      </div>
      {unread && (
        <span className="bg-brand text-on-brand flex min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold">
          <span className="sr-only">Unread: </span>
          {c.unread}
        </span>
      )}
    </Link>
  );
}
