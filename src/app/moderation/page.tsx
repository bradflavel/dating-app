import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChatTime } from "@/components/chat/chat-time";
import { ChevronLeftIcon } from "@/components/icons";
import { LocalDate } from "@/components/ui/local-date";
import { dismiss, lift, suspend } from "@/moderation/actions";
import { requireModerator } from "@/moderation/access";
import { listOpenReports, listSuspended, type QueueItem } from "@/moderation/data";
import { recentViolations } from "@/ops/csp-reports";
import { recentRuns } from "@/ops/jobs";
import { REPORT_REASONS } from "@/safety/options";

export const metadata: Metadata = { title: "Moderation", robots: { index: false } };

const reasonLabel = new Map<string, string>(REPORT_REASONS.map((r) => [r.value, r.label]));

/** The moderation queue (ADR 0024). Only MODERATOR_EMAILS can open it. */
export default function ModerationPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 pt-4 pb-10">
      <Link href="/home" aria-label="Back to profile" className="text-fg -ml-2 w-fit p-2">
        <ChevronLeftIcon size={24} />
      </Link>
      <h1 className="font-display text-display-l text-fg font-semibold">Moderation</h1>
      <Link href="/moderation/push-keys" className="text-fg-brand text-body-s w-fit font-semibold">
        Set up push notification keys
      </Link>
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Queue />
      </Suspense>
    </main>
  );
}

async function Queue() {
  await requireModerator();
  const [open, suspended, runs, violations] = await Promise.all([
    listOpenReports(),
    listSuspended(),
    recentRuns(),
    recentViolations(),
  ]);

  return (
    <>
      <section className="flex flex-col gap-4" aria-labelledby="open-heading">
        <h2 id="open-heading" className="text-heading-s text-fg font-semibold">
          Open reports ({open.length})
        </h2>
        {open.length === 0 && <p className="text-body-m text-fg-muted">Nothing to review.</p>}
        {open.map((r) => (
          <ReportCard key={r.id} report={r} />
        ))}
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="suspended-heading">
        <h2 id="suspended-heading" className="text-heading-s text-fg font-semibold">
          Suspended accounts ({suspended.length})
        </h2>
        {suspended.length === 0 ? (
          <p className="text-body-m text-fg-muted">None.</p>
        ) : (
          <ul className="divide-border border-border bg-surface divide-y rounded-xl border">
            {suspended.map((s) => (
              <li key={s.userId} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-body-m text-fg font-semibold">
                    {s.firstName ?? "Deleted account"}{" "}
                    <span className="text-fg-subtle font-normal">{s.email}</span>
                  </p>
                  <p className="text-caption text-fg-subtle">
                    <ChatTime iso={s.createdAt.toISOString()} style="relative" /> by {s.createdBy}
                    {s.reason && `: ${s.reason}`}
                  </p>
                </div>
                <form action={lift}>
                  <input type="hidden" name="userId" value={s.userId} />
                  <button
                    type="submit"
                    className="border-border text-fg rounded-full border px-3.5 py-1.5 text-sm font-semibold"
                  >
                    Lift
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
      <JobRuns runs={runs} />
      <PolicyReports violations={violations} />
    </>
  );
}

function ReportCard({ report: r }: { report: QueueItem }) {
  const name = r.profile.firstName;
  const flagged = r.messageId ? r.messages.find((m) => m.messageId === r.messageId) : undefined;
  return (
    <article className="border-border bg-surface flex flex-col gap-4 rounded-xl border p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-heading-s text-fg font-semibold">
          {reasonLabel.get(r.reason)}: {name}, {r.profile.age}
          {r.profile.isDemo && <span className="text-fg-premium text-sm"> (demo)</span>}
        </h3>
        <p className="text-caption text-fg-subtle">
          Reported by {r.reporterName ?? "a deleted account"}{" "}
          <ChatTime iso={r.createdAt.toISOString()} style="relative" />
        </p>
      </header>

      <p className="text-body-s text-fg-muted">
        {r.openAboutThem} open and {r.totalAboutThem} total reports about {name}.
        {!r.stillHere && " Their account has since been deleted."}
        {r.suspended && " Already suspended."}
      </p>
      {r.details && (
        <blockquote className="bg-subtle text-body-m text-fg rounded-lg p-3 whitespace-pre-wrap">
          {r.details}
        </blockquote>
      )}

      <div className="flex flex-col gap-2">
        <p className="text-label-s text-fg-muted font-semibold">Profile when reported</p>
        <p className="text-body-s text-fg">
          {[r.profile.gender, ...(r.profile.genderDetails ?? [])].join(", ")}. Interests:{" "}
          {r.profile.interests.join(", ") || "none"}
        </p>
        {r.profile.bio && (
          <blockquote className="bg-subtle text-body-s text-fg rounded-lg p-3 whitespace-pre-wrap">
            {r.profile.bio}
          </blockquote>
        )}
        {r.stillHere && r.profile.photoIds.length > 0 && (
          <ul className="flex gap-2 overflow-x-auto">
            {r.profile.photoIds.map((id) => (
              <li key={id}>
                {/* Served by the authenticated /photos route, so not next/image (ADR 0019). */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/photos/${id}/thumb`}
                  alt={`${name}'s photo`}
                  className="bg-muted size-20 rounded-lg object-cover"
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {flagged && (
        <div className="flex flex-col gap-1.5">
          <p className="text-label-s text-fg-muted font-semibold">Reported message</p>
          <blockquote className="bg-danger-subtle text-body-m text-fg rounded-lg p-3 whitespace-pre-wrap">
            {flagged.body}
          </blockquote>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <p className="text-label-s text-fg-muted font-semibold">
          Chat copy ({r.messages.length} messages)
        </p>
        {r.messages.length === 0 ? (
          <p className="text-body-s text-fg-muted">They never messaged.</p>
        ) : (
          <ol className="bg-subtle flex max-h-80 flex-col gap-1.5 overflow-y-auto rounded-lg p-3">
            {r.messages.map((m) => (
              <li
                key={m.messageId}
                className={`text-body-s text-fg ${m.messageId === r.messageId ? "bg-danger-subtle -mx-1 rounded px-1" : ""}`}
              >
                <span className={m.fromReported ? "text-fg-danger font-semibold" : "font-semibold"}>
                  {m.fromReported ? name : "Reporter"}:
                </span>{" "}
                <span className="whitespace-pre-wrap">{m.body}</span>{" "}
                <span className="text-caption text-fg-subtle">
                  <ChatTime iso={m.sentAt.toISOString()} style="relative" />
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <form className="flex flex-col gap-2">
        <input type="hidden" name="reportId" value={r.id} />
        <label htmlFor={`note-${r.id}`} className="text-label-s text-fg-muted font-semibold">
          Note (kept with the decision)
        </label>
        <input
          id={`note-${r.id}`}
          name="note"
          maxLength={500}
          className="bg-surface text-fg text-body-m border-border rounded-md border px-3 py-2"
        />
        <div className="flex gap-2">
          <button
            formAction={dismiss}
            className="border-border text-fg flex-1 rounded-full border px-4 py-2.5 font-semibold"
          >
            Dismiss
          </button>
          <button
            formAction={suspend}
            className="bg-brand text-on-brand flex-1 rounded-full px-4 py-2.5 font-semibold"
          >
            Suspend {name}
          </button>
        </div>
      </form>
    </article>
  );
}

const when = (date: Date) => <LocalDate iso={date.toISOString()} style="dateTime" />;

/** What the daily job did recently (ADR 0032), since logs only last an hour. */
function JobRuns({ runs }: { runs: Awaited<ReturnType<typeof recentRuns>> }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="runs-heading">
      <h2 id="runs-heading" className="text-heading-s text-fg font-semibold">
        Daily job
      </h2>
      {runs.length === 0 ? (
        <p className="text-body-s text-fg-muted">No runs recorded yet.</p>
      ) : (
        <ul className="bg-surface border-border divide-border divide-y rounded-xl border">
          {runs.map((run) => (
            <li key={run.id} className="flex flex-col gap-1 px-4 py-3">
              <span className="text-body-s text-fg font-semibold">
                {when(run.startedAt)} ·{" "}
                {run.ok === null ? (
                  <span className="text-fg-muted">running or stopped</span>
                ) : run.ok ? (
                  <span className="text-fg-brand">worked</span>
                ) : (
                  <span className="text-fg-danger">failed ({run.error})</span>
                )}
              </span>
              {run.summary && (
                <span className="text-caption text-fg-muted">
                  {Object.entries(run.summary)
                    .map(([key, value]) => `${key} ${value}`)
                    .join(" · ")}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Content Security Policy violations browsers reported in the last 30 days (ADR 0034).
 * While the policy is report-only, this is how to tell whether it's safe to enforce.
 */
function PolicyReports({
  violations,
}: {
  violations: Awaited<ReturnType<typeof recentViolations>>;
}) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="csp-heading">
      <h2 id="csp-heading" className="text-heading-s text-fg font-semibold">
        Security policy reports
      </h2>
      {violations.length === 0 ? (
        <p className="text-body-s text-fg-muted">No violations reported in the last 30 days.</p>
      ) : (
        <ul className="bg-surface border-border divide-border divide-y rounded-xl border">
          {violations.map((v) => (
            <li key={v.id} className="flex flex-col gap-0.5 px-4 py-3">
              <span className="text-body-s text-fg font-semibold">
                {v.directive} blocked {v.blocked}
              </span>
              <span className="text-caption text-fg-muted">
                {v.page} · {v.count}× · last {when(v.lastSeen)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
