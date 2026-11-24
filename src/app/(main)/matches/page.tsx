import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { HeartIcon } from "@/components/icons";
import { listMatches } from "@/likes/data";
import { onboardingStatus } from "@/profile/guard";

export const metadata: Metadata = { title: "Matches" };

export default function MatchesPage({ searchParams }: PageProps<"/matches">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pt-6">
      <h1 className="font-display text-display-l text-fg px-2 font-semibold">Matches</h1>
      <Suspense fallback={<p className="text-body-m text-fg-muted px-2">Loading…</p>}>
        <Matches searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Matches({ searchParams }: { searchParams: PageProps<"/matches">["searchParams"] }) {
  const user = await requireUser();
  const next = await onboardingStatus(user.id);
  if (next) redirect(`/onboarding/${next}`);
  const { new: newId } = await searchParams;
  const all = await listMatches(user.id);
  // Only celebrate a match that really exists for this person.
  const fresh = typeof newId === "string" ? all.find((m) => m.userId === newId) : undefined;

  return (
    <>
      {fresh && (
        <section
          role="status"
          className="bg-brand text-on-brand flex flex-col items-center gap-2 rounded-xl p-6 text-center"
        >
          <HeartIcon size={32} />
          <p className="font-display text-display-l font-semibold">It&rsquo;s a match</p>
          <p className="text-body-m">You and {fresh.firstName} like each other.</p>
          <p className="text-body-s opacity-90">Messaging is coming soon.</p>
        </section>
      )}

      {all.length === 0 ? (
        <div className="bg-subtle flex flex-col gap-2 rounded-xl p-5">
          <p className="text-body-m text-fg font-semibold">No matches yet</p>
          <p className="text-body-s text-fg-muted">
            When someone you&rsquo;ve liked likes you back, they&rsquo;ll appear here.
          </p>
          <Link href="/discover" className="text-fg-brand text-body-m font-semibold">
            Go to Discover
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3" aria-label="Your matches">
          {all.map((m) => (
            <li key={m.userId}>
              <Link href={`/people/${m.userId}`} className="flex flex-col gap-2">
                <div className="bg-muted relative aspect-3/4 overflow-hidden rounded-xl">
                  {m.photoId && (
                    // Served by the authenticated /photos route, so not next/image (ADR 0019).
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/photos/${m.photoId}/thumb`}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  )}
                  {m.isDemo && (
                    <span className="bg-premium-subtle text-fg-premium absolute top-2 left-2 rounded-full px-2 py-0.5 text-xs font-semibold">
                      Demo
                    </span>
                  )}
                </div>
                <p className="text-body-m text-fg px-1 font-semibold">
                  {m.firstName}, {m.age}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
