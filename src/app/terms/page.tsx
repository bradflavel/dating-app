import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/legal-page";
import { APP_NAME } from "@/config/app";
import { MIN_AGE } from "@/profile/options";

export const metadata: Metadata = { title: "Terms" };

/** Terms of use. A draft: see the notice at the top of the page. Static, so prerendered. */
export default function Terms() {
  return (
    <LegalPage title="Terms" updated="30 November 2026">
      <LegalSection title="Who it's for">
        <p>
          {APP_NAME} is a dating app I run myself. To use it you need to be {MIN_AGE} or older, have
          one account only, and be honest about who you are: your own photos, your real age, and a
          profile that describes you.
        </p>
      </LegalSection>

      <LegalSection title="How to treat people">
        <ul>
          <li>No harassment, threats, hate or pressuring anyone after they&rsquo;ve said no.</li>
          <li>No nudity or sexual content in photos or bios.</li>
          <li>No scams, spam, selling, or asking for money.</li>
          <li>No sharing anyone&rsquo;s messages, photos or personal details outside the app.</li>
          <li>
            Respect people&rsquo;s preferences. Trying to get around them, for example with a second
            account, isn&rsquo;t allowed.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Safety and moderation">
        <p>
          You can block or report anyone you can see or have talked to. I review reports, and I may
          remove content or suspend accounts that break these terms. A report keeps a copy of the
          profile and recent messages as evidence, even if either person deletes them.
        </p>
      </LegalSection>

      <LegalSection title="What you post">
        <p>
          Your photos, bio and messages stay yours. You let the app show them to the people the{" "}
          <Link href="/how-matching-works" className="underline underline-offset-2">
            matching rules
          </Link>{" "}
          allow, and nobody else. You can change or delete them at any time.
        </p>
      </LegalSection>

      <LegalSection title="Premium">
        <p>
          Premium is optional and only adds convenience: seeing who liked you, unlimited likes,
          undoing a pass, travel mode and saved searches. Messaging is always free. Payments run
          through Stripe, which is in test mode for now, so no real money is taken. Once it&rsquo;s
          live, Premium renews at the price and interval shown on the Premium page until you cancel,
          and you can cancel any time from that page.
        </p>
      </LegalSection>

      <LegalSection title="Leaving">
        <p>
          You can delete your account at any time from the Profile tab. It&rsquo;s permanent, and
          the{" "}
          <Link href="/privacy" className="underline underline-offset-2">
            Privacy Policy
          </Link>{" "}
          explains what&rsquo;s deleted and what&rsquo;s kept.
        </p>
      </LegalSection>

      <LegalSection title="No guarantees">
        <p>
          I can&rsquo;t promise you&rsquo;ll meet someone, that everyone is who they say they are,
          or that the app will always be available. Take the usual care when meeting someone in
          person: meet somewhere public and tell a friend where you&rsquo;ll be.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>
          If these terms change in a way that matters, I&rsquo;ll tell you in the app before the
          change applies.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
