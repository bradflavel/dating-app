import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { listMatches } from "@/likes/data";
import { onboardingStatus } from "@/profile/guard";

export const metadata: Metadata = { title: "Matches" };

export default function MatchesPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pt-6">
      <h1 className="font-display text-display-l text-fg px-2 font-semibold">Matches</h1>
      <Suspense fallback={<p className="text-body-m text-fg-muted px-2">Loading…</p>}>
        <Matches />
      </Suspense>
    </main>
  );
}

async function Matches() {
  const user = await requireUser();
  const next = await onboardingStatus(user.id);
  if (next) redirect(`/onboarding/${next}`);
  const all = await listMatches(user.id);

  return (
    <>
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
