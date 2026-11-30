import type { Metadata } from "next";
import { BackLink } from "@/components/ui/back-link";
import { DISTANCE_STEPS_KM, INACTIVE_AFTER_DAYS } from "@/discovery/options";
import { DAILY_LIKES, LIKE_WINDOW_HOURS } from "@/likes/options";

export const metadata: Metadata = { title: "How matching works" };

/** The plain-English explanation ADR 0012 promises. Static, so it's prerendered. */
export default function HowMatchingWorks() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-6 pb-12">
      <header className="flex items-center gap-3">
        <BackLink fallback="/" />
        <h1 className="text-heading-l text-fg font-semibold">How matching works</h1>
      </header>

      <Section title="No hidden score">
        There&rsquo;s no secret ranking deciding who you see, and no &ldquo;desirability&rdquo;
        score anywhere in the app. Discover shows everyone who fits, in the order you choose: most
        in common, nearest, newest or recently active.
      </Section>

      <Section title="Your preferences and your search">
        Your preferences say who you&rsquo;re open to: genders, an age range and a distance. Your
        search is what you&rsquo;re browsing right now, and you can change it as often as you like
        without affecting who sees you. By default a search only shows people whose preferences you
        fit too. You can untick that to look wider, but gender always works both ways: nobody is
        ever shown to people they aren&rsquo;t open to. You can be open to any mix of women, men and
        non-binary people. Anything extra you add about your gender is shown on your profile, and
        never used for matching.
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
