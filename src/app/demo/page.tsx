import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { ChevronLeftIcon } from "@/components/icons";
import { DEMO_BATCH, MAX_DEMO_PROFILES, countDemoProfiles, demoMatchesWaiting } from "@/demo/seed";
import { isDemoTester } from "@/discovery/testers";
import { DemoControls } from "./demo-controls";

export const metadata: Metadata = { title: "Demo profiles", robots: { index: false } };

export default function DemoPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-6 pb-12">
      <header className="flex items-center gap-3">
        <Link href="/discover" aria-label="Back to Discover" className="text-fg -m-2 p-2">
          <ChevronLeftIcon size={24} />
        </Link>
        <h1 className="text-heading-l text-fg font-semibold">Demo profiles</h1>
      </header>
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Demo />
      </Suspense>
    </main>
  );
}

async function Demo() {
  const user = await requireUser();
  if (!isDemoTester(user.email)) notFound();
  const [count, waiting] = await Promise.all([
    countDemoProfiles(),
    demoMatchesWaiting({ id: user.id, email: user.email }),
  ]);
  return (
    <>
      <div className="text-body-m text-fg-muted flex flex-col gap-3">
        <p>
          Demo profiles are fake people for trying Discover. Only testers listed in{" "}
          <code>DEMO_TESTER_EMAILS</code> can see them; real users never do. They can&rsquo;t sign
          in, and their photos are generated colour gradients.
        </p>
        <p>
          Each batch places {DEMO_BATCH} people within about 45 km of your location. Most fit your
          filters both ways. About one in five deliberately doesn&rsquo;t, so they stay hidden:
          that&rsquo;s mutual filtering at work. About a third have already liked you, so liking
          them back makes a match.
        </p>
      </div>
      <p className="text-body-m text-fg font-semibold">
        {count} of at most {MAX_DEMO_PROFILES} demo profiles exist.
      </p>
      <p className="text-body-s text-fg-muted bg-subtle rounded-xl p-4">
        {waiting.undecided} demo people are still waiting for your decision in Swipe, and{" "}
        <span className="text-fg font-semibold">{waiting.likeYou} of them already like you</span>,
        so liking them makes a match. People you&rsquo;ve already liked, passed or matched with
        don&rsquo;t count.
      </p>
      <DemoControls canCreate={count + DEMO_BATCH <= MAX_DEMO_PROFILES} canRemove={count > 0} />
    </>
  );
}
