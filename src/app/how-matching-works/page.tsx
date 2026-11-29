import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ChevronLeftIcon } from "@/components/icons";
import { DISTANCE_STEPS_KM, INACTIVE_AFTER_DAYS } from "@/discovery/options";
import { DAILY_LIKES, LIKE_WINDOW_HOURS } from "@/likes/options";

export const metadata: Metadata = { title: "How matching works" };

/**
 * The plain-English explanation ADR 0012 promises. Rendered per request (not prebuilt) so
 * its scripts carry the Content Security Policy nonce (ADR 0034); it's a small page.
 */
export default function HowMatchingWorks() {
  return (
    <Suspense>
      <Explanation />
    </Suspense>
  );
}

async function Explanation() {
  await connection();
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-6 pb-12">
      <header className="flex items-center gap-3">
        <Link href="/discover" aria-label="Back to Discover" className="text-fg -m-2 p-2">
          <ChevronLeftIcon size={24} />
        </Link>
        <h1 className="text-heading-l text-fg font-semibold">How matching works</h1>
      </header>

      <Section title="No hidden score">
        There&rsquo;s no secret ranking deciding who you see, and no &ldquo;desirability&rdquo;
        score anywhere in the app. Discover shows everyone who fits, in the order you choose: most
        in common, nearest, newest or recently active.
      </Section>

      <Section title="Filters work both ways">
        You&rsquo;ll only see someone if you fit their filters too: who they&rsquo;d like to meet,
        their age range and their distance. So nobody is shown to people they&rsquo;d never
        consider, and nobody gets buried by people they wouldn&rsquo;t want to hear from.
      </Section>

      <Section title="Preferences and dealbreakers">
        You can filter on interests, personality, drinking, smoking, kids, body type, religion and
        politics. A filter on its own just puts people who match first. Switch on
        &ldquo;Dealbreaker&rdquo; and only people who match are shown, and that works both ways too.
        You can only filter on things you&rsquo;ve answered about yourself.
      </Section>

      <Section title="Likes and matches">
        Like someone and, if they like you back, you match. People you&rsquo;ve liked or matched
        stay in your results, marked, unless you choose to hide them. Passing takes someone out of
        your results, and they&rsquo;re never told. You get {DAILY_LIKES} likes, and each one comes
        back {LIKE_WINDOW_HOURS} hours after you use it, so there&rsquo;s no midnight reset to wait
        for. People you&rsquo;ve matched with can always see each other&rsquo;s profile.
      </Section>

      <Section title="Why you're seeing someone">
        Every profile says why it&rsquo;s in front of you: interests you share, how far away they
        are, and that you fit each other&rsquo;s filters.
      </Section>

      <Section title="The one automatic rule">
        People who haven&rsquo;t opened the app for {INACTIVE_AFTER_DAYS} days are hidden until they
        come back, because they aren&rsquo;t really available.
      </Section>

      <Section title="Your location stays private">
        Your location is rounded to about 1 km before it&rsquo;s saved, and other people only see a
        rough distance like &ldquo;Under 5 km&rdquo; or &ldquo;About 15 km&rdquo;. Distance filters
        come in fixed steps ({DISTANCE_STEPS_KM.join(", ")} km), so they can&rsquo;t be used to
        narrow down where someone lives.
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-heading-s text-fg font-semibold">{title}</h2>
      <p className="text-body-m text-fg-muted">{children}</p>
    </section>
  );
}
