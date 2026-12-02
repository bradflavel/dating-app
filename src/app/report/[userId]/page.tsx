import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { BackLink } from "@/components/ui/back-link";
import { reportableMessage, reportTarget } from "@/safety/data";
import { ReportForm } from "./report-form";

export const metadata: Metadata = { title: "Report" };

export default function ReportPage({ params, searchParams }: PageProps<"/report/[userId]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-4 pb-10">
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Report params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Report({
  params,
  searchParams,
}: {
  params: PageProps<"/report/[userId]">["params"];
  searchParams: PageProps<"/report/[userId]">["searchParams"];
}) {
  const [{ userId }, { message }] = await Promise.all([params, searchParams]);
  const user = await requireUser();
  const viewer = { id: user.id, email: user.email };
  // Only people you can see, have talked to or have blocked can be reported (ADR 0024).
  const target = await reportTarget(viewer, userId);
  if (!target) notFound();
  // Reporting one message, picked from the chat. Anything else is ignored.
  const picked =
    typeof message === "string" && /^[0-9a-f-]{36}$/i.test(message)
      ? await reportableMessage(viewer, userId, message)
      : null;

  return (
    <>
      <div className="-ml-2 w-fit">
        <BackLink fallback="/safety" />
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-display-l text-fg font-semibold">
          Report {target.firstName}
        </h1>
        <p className="text-body-m text-fg-muted">
          {target.firstName} won&rsquo;t be told who reported them. Reporting also blocks them, so
          you won&rsquo;t see each other again. A moderator reads every report, along with a copy of
          your chat.
        </p>
      </div>
      {picked && (
        <figure className="flex flex-col gap-1.5">
          <figcaption className="text-label-s text-fg-muted font-semibold">
            The message you&rsquo;re reporting
          </figcaption>
          <blockquote className="bg-surface border-border text-body-m text-fg rounded-2xl rounded-bl-md border px-3.5 py-2 break-words whitespace-pre-wrap">
            {picked.body}
          </blockquote>
        </figure>
      )}
      <ReportForm otherId={target.userId} messageId={picked?.id} />
      <p className="text-body-s text-fg-muted bg-subtle rounded-xl p-4">
        If you&rsquo;re in danger right now, contact your local emergency services first.
      </p>
    </>
  );
}
