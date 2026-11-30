import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { ChevronLeftIcon } from "@/components/icons";
import {
  CROWD_BATCH,
  CROWD_POOL_SIZE,
  DEMO_BATCH,
  MAX_CROWD,
  MAX_DEMO_PROFILES,
  countDemoProfiles,
  crowdAllowed,
  crowdSize,
  demoMatchesWaiting,
} from "@/demo/seed";
import { isDemoTester } from "@/discovery/testers";
import { listGagProfiles, MAX_GAG_PROFILES } from "@/demo/gag";
import { ageOn } from "@/profile/validation";
import { CrowdControls, DemoControls } from "./demo-controls";
import { GagMaker } from "./gag-maker";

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
  const [gag, count, waiting, crowd] = await Promise.all([
    listGagProfiles(),
    countDemoProfiles(),
    demoMatchesWaiting({ id: user.id, email: user.email }),
    crowdAllowed() ? crowdSize() : Promise.resolve(0),
  ]);
  return (
    <>
      <section className="flex flex-col gap-3">
        <h2 className="text-heading-s text-fg font-semibold">Gag edition</h2>
        <p className="text-body-m text-fg-muted">
          Make up to {MAX_GAG_PROFILES} &ldquo;different&rdquo; women. They show up in Discover like
          real people, without a Demo badge, and each already likes you. Remove all demo profiles
          (and the crowd, if you added one) below so they&rsquo;re the only women around.
        </p>
        <GagMaker
          max={MAX_GAG_PROFILES}
          disguises={gag.map((g) => ({
            id: g.id,
            firstName: g.firstName,
            age: ageOn(g.birthdate),
            photoIds: g.photoIds,
          }))}
        />
      </section>
      <div className="border-border text-body-m text-fg-muted flex flex-col gap-3 border-t pt-6">
        <p>
          Demo profiles are fake people for trying Discover. Only testers listed in{" "}
          <code>DEMO_TESTER_EMAILS</code> can see them; real users never do. They can&rsquo;t sign
          in, and their photos are generated colour gradients.
        </p>
        <p>
          Each batch places {DEMO_BATCH} people within about 45 km of your location. Most fit your
          search and you fit their preferences. About one in five deliberately doesn&rsquo;t, so
          they stay hidden unless you untick &ldquo;Only show people whose preferences I fit&rdquo;.
          About a third have already liked you, so liking them back makes a match.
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
      <section className="border-border flex flex-col gap-3 border-t pt-6">
        <h2 className="text-heading-s text-fg font-semibold">Crowd</h2>
        {crowdAllowed() ? (
          <>
            <p className="text-body-m text-fg-muted">
              A crowd tries the app at a realistic size: up to {MAX_CROWD.toLocaleString("en")} fake
              people around you, added {CROWD_BATCH.toLocaleString("en")} at a time. They have a mix
              of ages, filters and interests, like and chat with each other, and some of those whose
              filters you fit already like you. Like other demo profiles, only testers see them.
              Their photos come from {CROWD_POOL_SIZE} shared gradients.
            </p>
            <p className="text-body-m text-fg font-semibold">
              The crowd has {crowd.toLocaleString("en")} of at most {MAX_CROWD.toLocaleString("en")}{" "}
              people.
            </p>
            <CrowdControls size={crowd} max={MAX_CROWD} />
          </>
        ) : (
          <p className="text-body-m text-fg-muted">
            Only available on preview deployments, which have their own database.
          </p>
        )}
      </section>
    </>
  );
}
