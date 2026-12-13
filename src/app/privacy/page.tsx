import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/legal-page";
import { APP_NAME } from "@/config/app";

export const metadata: Metadata = { title: "Privacy" };

/**
 * Privacy policy. A draft: see the notice at the top of the page. It describes what the
 * code actually does (ADRs 0015, 0018, 0019, 0026, 0028, 0031 and 0032), so keep it in step
 * with them. Static, so prerendered.
 */
export default function Privacy() {
  return (
    <LegalPage title="Privacy" updated="30 November 2026">
      <LegalSection title="The short version">
        <p>
          {APP_NAME} only collects what it needs to help you meet people, shows your profile only to
          people the matching rules allow, never sells your data, and deletes it when you delete
          your account.
        </p>
      </LegalSection>

      <LegalSection title="What I collect">
        <ul>
          <li>
            <strong>Your Google account&rsquo;s</strong> name and email, to sign you in. Your email
            is never shown to anyone.
          </li>
          <li>
            <strong>Your profile:</strong> first name, birthday (only your age is shown), gender
            (and any details you add), who you&rsquo;re open to, bio, interests and lifestyle
            answers.
          </li>
          <li>
            <strong>Religion and politics,</strong> only if you answer and give consent.
            They&rsquo;re only shown if you choose, and you can clear them at any time.
          </li>
          <li>
            <strong>Your location,</strong> rounded to about 1 km and shifted by a private offset
            before it&rsquo;s saved. Others only see a rough distance.
          </li>
          <li>
            <strong>Where you&rsquo;re travelling,</strong> if you use travel mode (Premium): a
            point snapped to about 5 km and the name of the place, until you go home.
          </li>
          <li>
            <strong>Contact details,</strong> only if you save them: handles for apps like Instagram
            or WhatsApp, and a phone number. They&rsquo;re never on your profile. Someone only gets
            one when you share it in a chat.
          </li>
          <li>
            <strong>Photos,</strong> re-encoded on upload, which removes hidden data such as GPS
            coordinates.
          </li>
          <li>
            <strong>What you do in the app:</strong> likes, passes, matches, messages, blocks,
            reports, your search and saved searches.
          </li>
          <li>
            <strong>Notifications:</strong> if you turn them on, the address your browser gives for
            sending them to this device.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Who can see what">
        <p>
          Your profile and photos are only shown to people who fit the{" "}
          <Link href="/how-matching-works" className="underline underline-offset-2">
            matching rules
          </Link>
          , people you&rsquo;ve matched with, and people you liked if they have Premium. Messages
          are only seen by the two people in the chat. If you&rsquo;re reported, I see a copy of
          your profile and recent messages to decide what to do. Blocking someone hides you from
          each other completely.
        </p>
      </LegalSection>

      <LegalSection title="Services the app uses">
        <ul>
          <li>
            <strong>Vercel</strong> hosts the app and stores photos, in Sydney.
          </li>
          <li>
            <strong>Neon</strong> hosts the database, in Sydney.
          </li>
          <li>
            <strong>Google</strong> handles sign-in.
          </li>
          <li>
            <strong>Stripe</strong> handles Premium payments. Card details go to Stripe, never to
            this app.
          </li>
          <li>
            <strong>Ably</strong> sends &ldquo;something changed&rdquo; signals so chats update
            live. Message text never goes through it.
          </li>
          <li>
            <strong>MapTiler</strong> draws the travel map and finds places you search for. Searches
            go through this app&rsquo;s server, so MapTiler doesn&rsquo;t see who made them. Your
            browser loads the map pictures from MapTiler directly.
          </li>
          <li>
            <strong>Your browser&rsquo;s push service</strong> (Apple, Google or Mozilla) delivers
            notifications. They never include what a message says.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="How long it's kept">
        <ul>
          <li>Everything is kept while you have an account.</li>
          <li>
            <strong>Deleting your account</strong> deletes your profile, photos, likes, matches,
            messages (for both people in each chat), searches, notification addresses and Premium
            details straight away.
          </li>
          <li>
            <strong>Reports</strong> about you, with their copies of messages, are kept until
            they&rsquo;re resolved, then for a year.
          </li>
          <li>
            <strong>Suspensions</strong> are kept, so a suspended account can&rsquo;t simply start
            again with the same email.
          </li>
          <li>
            <strong>Stripe</strong> keeps its own payment records, as the law requires of it.
          </li>
          <li>
            <strong>Server logs</strong> are kept briefly and never include messages, answers or
            locations.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Your choices">
        <p>
          You can edit or clear anything on your profile, turn notifications off, and delete your
          account from the Profile tab at any time. A way to download your data is planned. Once
          sign-ups open, this page will also give an email address for privacy requests and
          questions.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
