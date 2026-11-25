import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { ChatTime } from "@/components/chat/chat-time";
import { ChevronLeftIcon, ShieldIcon } from "@/components/icons";
import { listBlocked, listEndedConversations } from "@/safety/data";
import { UnblockButton } from "./unblock-button";

export const metadata: Metadata = { title: "Safety" };

/** Blocked people and ended chats, so people can unblock or still report (ADR 0024). */
export default function SafetyPage({ searchParams }: PageProps<"/safety">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-4 pb-10">
      <Link href="/home" aria-label="Back to profile" className="text-fg -ml-2 w-fit p-2">
        <ChevronLeftIcon size={24} />
      </Link>
      <h1 className="font-display text-display-l text-fg font-semibold">Safety</h1>
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Safety searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Safety({ searchParams }: { searchParams: PageProps<"/safety">["searchParams"] }) {
  const [user, query] = await Promise.all([requireUser(), searchParams]);
  const [blocked, ended] = await Promise.all([
    listBlocked(user.id),
    listEndedConversations(user.id),
  ]);

  return (
    <>
      {query.reported === "1" && (
        <p role="status" className="bg-success-subtle text-fg text-body-m rounded-xl p-4">
          Thanks for telling us. They&rsquo;re blocked, and a moderator will look at your report.
        </p>
      )}

      <section className="bg-subtle flex gap-3 rounded-xl p-4">
        <ShieldIcon className="text-fg-brand mt-0.5 shrink-0" />
        <p className="text-body-s text-fg-muted">
          Use the <span aria-hidden>⋯</span> button on a profile or chat to report, block or
          unmatch. Blocking hides you from each other everywhere, and they aren&rsquo;t told.
          Reporting also blocks. Messaging, blocking and reporting are never paid features.
        </p>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="blocked-heading">
        <h2 id="blocked-heading" className="text-heading-s text-fg font-semibold">
          Blocked
        </h2>
        <p className="text-body-s text-fg-muted">
          Unblocking lets you find each other in Discover again. Your old match and chat don&rsquo;t
          come back.
        </p>
        {blocked.length === 0 ? (
          <p className="text-body-s text-fg-muted">You haven&rsquo;t blocked anyone.</p>
        ) : (
          <ul className="divide-border border-border bg-surface divide-y rounded-xl border">
            {blocked.map((b) => (
              <li key={b.userId} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-body-m text-fg truncate font-semibold">{b.firstName}</p>
                  <p className="text-caption text-fg-subtle">
                    Blocked <ChatTime iso={b.blockedAt.toISOString()} style="relative" />
                  </p>
                </div>
                <Link
                  href={`/report/${b.userId}`}
                  className="text-fg-danger text-body-s font-semibold"
                >
                  Report
                </Link>
                <UnblockButton userId={b.userId} name={b.firstName} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="ended-heading">
        <h2 id="ended-heading" className="text-heading-s text-fg font-semibold">
          Ended chats
        </h2>
        <p className="text-body-s text-fg-muted">
          Chats that ended by unmatching or blocking. You can still report someone from here.
        </p>
        {ended.length === 0 ? (
          <p className="text-body-s text-fg-muted">No ended chats.</p>
        ) : (
          <ul className="divide-border border-border bg-surface divide-y rounded-xl border">
            {ended.map((c) => (
              <li key={c.userId} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-body-m text-fg truncate font-semibold">{c.firstName}</p>
                  <p className="text-caption text-fg-subtle">
                    Last message <ChatTime iso={c.lastAt.toISOString()} style="relative" />
                  </p>
                </div>
                <Link
                  href={`/report/${c.userId}`}
                  className="text-fg-danger text-body-s font-semibold"
                >
                  Report
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
