import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { ChevronLeftIcon } from "@/components/icons";
import { reportTarget } from "@/safety/data";
import { ReportForm } from "./report-form";

export const metadata: Metadata = { title: "Report" };

export default function ReportPage({ params }: PageProps<"/report/[userId]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-4 pb-10">
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Report params={params} />
      </Suspense>
    </main>
  );
}

async function Report({ params }: { params: PageProps<"/report/[userId]">["params"] }) {
  const { userId } = await params;
  const user = await requireUser();
  // Only people you can see, have talked to or have blocked can be reported (ADR 0024).
  const target = await reportTarget({ id: user.id, email: user.email }, userId);
  if (!target) notFound();

  return (
    <>
      <Link href="/safety" aria-label="Back" className="text-fg -ml-2 w-fit p-2">
        <ChevronLeftIcon size={24} />
      </Link>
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
      <ReportForm otherId={target.userId} />
      <p className="text-body-s text-fg-muted bg-subtle rounded-xl p-4">
        If you&rsquo;re in danger right now, contact your local emergency services first.
      </p>
    </>
  );
}
