import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { requireUser } from "@/auth/session";
import { PersonCard } from "@/components/discover/person-card";
import { CrownIcon, HeartIcon } from "@/components/icons";
import { likesYou } from "@/likes/data";
import { onboardingStatus } from "@/profile/guard";

export const metadata: Metadata = { title: "Likes you" };

const pageParam = z.coerce.number().int().min(1).max(20).catch(1);

/** People who liked you and are waiting for an answer (ADR 0028). Who they are is Premium. */
export default function LikesPage({ searchParams }: PageProps<"/likes">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-6">
      <h1 className="font-display text-display-l text-fg px-2 font-semibold">Likes you</h1>
      <Suspense fallback={<p className="text-body-m text-fg-muted px-2">Loading…</p>}>
        <Likes searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Likes({ searchParams }: { searchParams: PageProps<"/likes">["searchParams"] }) {
  const [user, query] = await Promise.all([requireUser(), searchParams]);
  const next = await onboardingStatus(user.id);
  if (next) redirect(`/onboarding/${next}`);
  const page = pageParam.parse(query.page);
  const result = await likesYou({ id: user.id, email: user.email }, page);

  if (!result.premium) return <Locked total={result.total} />;
  const outsideNote = result.outside > 0 && (
    <p className="text-body-s text-fg-muted px-2">
      {result.outside === 1
        ? "1 more person who likes you isn't shown: you're outside each other's filters right now."
        : `${result.outside} more people who like you aren't shown: you're outside each other's filters right now.`}{" "}
      <Link href="/filters" className="text-fg-brand font-semibold">
        Change filters
      </Link>
    </p>
  );
  if (result.total === 0) {
    return (
      <div className="bg-subtle flex flex-col gap-2 rounded-xl p-5">
        <p className="text-body-m text-fg font-semibold">
          {result.outside > 0
            ? "Nobody within your filters is waiting"
            : "Nobody\u2019s waiting right now"}
        </p>
        <p className="text-body-s text-fg-muted">
          When someone likes you, they&rsquo;ll appear here until you like them back or pass.
        </p>
        {outsideNote}
      </div>
    );
  }
  return (
    <>
      <p className="text-body-s text-fg-muted px-2">
        {result.total} {result.total === 1 ? "person likes" : "people like"} you. Like them back to
        match.
      </p>
      <ul className="flex flex-col gap-3">
        {result.people.map((p) => (
          <li key={p.userId}>
            <PersonCard person={p} likesLeft={null} />
          </li>
        ))}
      </ul>
      {outsideNote}
      {result.people.length < result.total && (
        <Link
          href={`/likes?page=${page + 1}`}
          scroll={false}
          className="border-border-strong text-fg bg-surface rounded-full border px-6 py-3 text-center text-base font-semibold"
        >
          Show more
        </Link>
      )}
    </>
  );
}

/** Free: how many, but not who. Matching works the same either way. */
function Locked({ total }: { total: number }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="bg-premium-subtle flex flex-col items-center gap-3 rounded-xl px-5 py-8 text-center">
        <span className="bg-surface text-fg-brand flex size-14 items-center justify-center rounded-full">
          <HeartIcon size={28} />
        </span>
        <p className="text-heading-m text-fg font-semibold">
          {total === 0
            ? "Nobody's waiting right now"
            : `${total} ${total === 1 ? "person likes" : "people like"} you`}
        </p>
        <p className="text-body-s text-fg-muted">
          {total === 0
            ? "When someone likes you, you'll see the count here."
            : "Premium shows you who they are, so you can like them back straight away."}
        </p>
        <Link
          href="/premium"
          className="bg-premium text-on-premium flex items-center gap-2 rounded-full px-6 py-3 text-base font-semibold"
        >
          <CrownIcon size={18} />
          See Premium
        </Link>
      </div>
      <p className="text-body-s text-fg-muted px-2">
        You don&rsquo;t need Premium to match. Keep liking people in Discover: when you like each
        other, it&rsquo;s a match either way.
      </p>
    </div>
  );
}
