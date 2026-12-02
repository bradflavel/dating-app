import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { listClosureNotices, type ClosureNotice } from "@/chat/closure";
import { listConversations, type ConversationSummary } from "@/chat/data";
import { MAX_ACTIVE_CHATS } from "@/chat/options";
import { CHAT_REFRESH_SECONDS } from "@/chat/options";
import { ChatTime } from "@/components/chat/chat-time";
import { DismissNotice } from "@/components/chat/dismiss-notice";
import { LiveRefresh } from "@/components/chat/live-refresh";
import { liveChannel } from "@/realtime/server";
import { onboardingStatus } from "@/profile/guard";

export const metadata: Metadata = { title: "Chats" };

/** Matches and conversations (Figma "v2 · Chats"). */
export default function ChatsPage({ searchParams }: PageProps<"/chats">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pt-6">
      <h1 className="font-display text-display-l text-fg px-2 font-semibold">Chats</h1>
      <Suspense fallback={<p className="text-body-m text-fg-muted px-2">Loading…</p>}>
        <Chats searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

/** Narrowing the conversation list. With at most 20 chats, these are filters, not sorts. */
const SHOWS = [
  { value: "all", label: "All" },
  { value: "your-turn", label: "Your turn" },
  { value: "unread", label: "Unread" },
] as const;
type Show = (typeof SHOWS)[number]["value"];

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

async function Chats({ searchParams }: { searchParams: PageProps<"/chats">["searchParams"] }) {
  const { show: rawShow } = await searchParams;
  const show: Show = SHOWS.some((s) => s.value === rawShow) ? (rawShow as Show) : "all";
  const user = await requireUser();
  const next = await onboardingStatus(user.id);
  if (next) redirect(`/onboarding/${next}`);
  // Listing closes any overdue chats first, so the notices are read after it.
  const all = await listConversations(user.id);
  const notices = await listClosureNotices(user.id);
  const fresh = all.filter((c) => c.lastBody === null);
  const talking = all.filter((c) => c.lastBody !== null);
  const yourTurn = talking.filter((c) => c.turn.kind === "mine").length;
  const counts: Record<Show, number> = {
    all: talking.length,
    "your-turn": yourTurn,
    unread: talking.filter((c) => c.unread > 0).length,
  };
  const shown = talking.filter((c) =>
    show === "your-turn" ? c.turn.kind === "mine" : show === "unread" ? c.unread > 0 : true,
  );

  if (all.length === 0) {
    return (
      <>
        <Notices notices={notices} />
        <div className="bg-subtle flex flex-col gap-2 rounded-xl p-5">
          <p className="text-body-m text-fg font-semibold">No matches yet</p>
          <p className="text-body-s text-fg-muted">
            When someone you&rsquo;ve liked likes you back, you can start chatting here.
          </p>
          <Link href="/discover" className="text-fg-brand text-body-m font-semibold">
            Go to Discover
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <LiveRefresh seconds={CHAT_REFRESH_SECONDS * 2} channel={liveChannel(user.id)} />
      <Notices notices={notices} />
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
        <div className="flex items-baseline justify-between px-2">
          <h2 className="text-label-s text-fg-muted font-semibold">Conversations</h2>
          {talking.length > 0 && (
            <p className="text-caption text-fg-subtle">
              {yourTurn > 0 && `${yourTurn} waiting on you · `}
              {talking.length} of {MAX_ACTIVE_CHATS}
            </p>
          )}
        </div>
        {talking.length > 0 && (
          <nav aria-label="Show" className="flex gap-2 px-2 pt-2 pb-1">
            {SHOWS.map((s) => {
              const active = s.value === show;
              return (
                <Link
                  key={s.value}
                  href={s.value === "all" ? "/chats" : `/chats?show=${s.value}`}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${active ? "border-border-brand bg-brand-subtle text-fg-brand" : "border-border bg-surface text-fg"}`}
                >
                  {s.label}
                  {s.value !== "all" && counts[s.value] > 0 && (
                    <>
                      {" "}
                      <span className="ml-1 opacity-70">{counts[s.value]}</span>
                    </>
                  )}
                </Link>
              );
            })}
          </nav>
        )}
        {talking.length === 0 ? (
          <p className="text-body-s text-fg-muted px-2">
            Pick a new match above and say something about their profile.
          </p>
        ) : shown.length === 0 ? (
          <p className="text-body-s text-fg-muted px-2 py-3">
            {show === "unread" ? "You've read everything." : "Nobody's waiting on you."}
          </p>
        ) : (
          <ul className="flex flex-col">
            {shown.map((c) => (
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
        <TurnLine c={c} />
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

/** Whose turn it is, and how long is left when it's getting close (ADR 0025). */
function TurnLine({ c }: { c: ConversationSummary }) {
  const t = c.turn;
  if (t.kind === "none") return null;
  if (t.kind === "theirs") {
    return (
      <p className="text-caption text-fg-subtle">
        {t.busy ? `${c.firstName} is busy this week` : `${c.firstName}'s turn`}
      </p>
    );
  }
  const left = t.daysLeft <= 1 ? "closes within a day" : `closes in ${t.daysLeft} days`;
  return (
    <p className={`text-caption font-semibold ${t.nudge ? "text-fg-premium" : "text-fg-brand"}`}>
      Your turn{t.nudge || t.busy ? ` · ${left}` : ""}
    </p>
  );
}

/** Chats that closed instead of going silent, until dismissed (ADR 0014, ADR 0025). */
function Notices({ notices }: { notices: ClosureNotice[] }) {
  if (notices.length === 0) return null;
  return (
    <section aria-labelledby="closed-heading" className="flex flex-col gap-2">
      <h2 id="closed-heading" className="text-label-s text-fg-muted px-2 font-semibold">
        Closed chats
      </h2>
      <ul className="flex flex-col gap-2">
        {notices.map((n) => (
          <li key={n.id} className="bg-subtle flex items-start gap-3 rounded-xl p-4">
            <div className="text-body-s text-fg flex min-w-0 flex-1 flex-col gap-1.5">
              {n.kind === "they-closed" ? (
                <>
                  <p>
                    <span className="font-semibold">{n.firstName}</span> closed your chat:
                  </p>
                  <p className="text-fg-muted italic">&ldquo;{n.message}&rdquo;</p>
                </>
              ) : n.kind === "they-timed-out" ? (
                <p>
                  <span className="font-semibold">{n.firstName}</span> didn&rsquo;t reply within a
                  week, so your chat closed. It happens, and it&rsquo;s not a reflection on you.
                </p>
              ) : (
                <p>
                  Your chat with <span className="font-semibold">{n.firstName}</span> closed because
                  you didn&rsquo;t reply within a week. They were told.
                </p>
              )}
            </div>
            <DismissNotice id={n.id} />
          </li>
        ))}
      </ul>
    </section>
  );
}
