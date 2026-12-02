import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { requireUser } from "@/auth/session";
import { CrownIcon } from "@/components/icons";
import { LocalDate } from "@/components/ui/local-date";
import { NotificationSettings } from "@/components/notify/notification-settings";
import { SiteLinks } from "@/components/site-links";
import { getContactDetails } from "@/contacts/data";
import { getFilters } from "@/discovery/data";
import { isDemoTester } from "@/discovery/testers";
import { isModerator } from "@/moderation/moderators";
import { getSubscription, hasPremium } from "@/premium/data";
import { getTravel } from "@/premium/travel";
import { vapidPublicKey } from "@/push/server";
import { listPhotos } from "@/photos/data";
import { MAX_PHOTOS } from "@/photos/limits";
import { getProfile, nextOnboardingStep } from "@/profile/data";
import { gendersLabel } from "@/profile/options";
import { ageOn } from "@/profile/validation";
import { SignOutButton } from "./sign-out-button";

export const metadata: Metadata = { title: "Profile" };

const PERKS = [
  "See who likes you",
  "Unlimited likes",
  "Undo a pass",
  "Travel mode",
  "Saved searches",
];

/** The Profile tab: you as others see you, editing, Premium, settings and signing out. */
export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-8 pb-12">
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading your profile…</p>}>
        <Account />
      </Suspense>
    </main>
  );
}

async function Account() {
  const user = await requireUser();
  const next = await nextOnboardingStep(user.id);
  if (next) redirect(`/onboarding/${next}`);

  const [profile, photos, premium, subscription, filters, travel, contacts] = await Promise.all([
    getProfile(user.id),
    listPhotos(user.id),
    hasPremium(user.id),
    getSubscription(user.id),
    getFilters(user.id),
    getTravel(user.id),
    getContactDetails(user.id),
  ]);
  if (!profile) redirect("/onboarding/about");
  const prefs = filters?.preferences;
  const staff = isDemoTester(user.email) || isModerator(user.email);
  const renews = subscription?.renewsOrEndsAt && (
    <LocalDate iso={subscription.renewsOrEndsAt.toISOString()} style="short" />
  );

  return (
    <div className="flex flex-col gap-7">
      {/* You, as others see you. */}
      <section className="flex flex-col items-center gap-3 text-center">
        {photos[0] ? (
          // Served by the authenticated /photos route, so not next/image (ADR 0019).
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/photos/${photos[0].id}/thumb`}
            alt="Your main photo"
            className={`bg-muted size-28 rounded-full object-cover ring-4 ${premium ? "ring-premium" : "ring-surface"}`}
          />
        ) : (
          <span
            aria-hidden
            className="bg-brand-subtle text-fg-brand flex size-28 items-center justify-center rounded-full text-3xl font-bold"
          >
            {profile.firstName.charAt(0).toUpperCase()}
          </span>
        )}
        <div className="flex flex-col items-center gap-1.5">
          <h1 className="font-display text-display-l text-fg font-semibold">
            {profile.firstName}, {ageOn(profile.birthdate)}
          </h1>
          {premium && (
            <span className="bg-premium text-on-premium flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold">
              <CrownIcon size={14} />
              Premium
            </span>
          )}
        </div>
        <Link
          href={`/people/${user.id}`}
          className="border-border-strong text-fg bg-surface rounded-full border px-5 py-2 text-sm font-semibold"
        >
          Preview my profile
        </Link>
      </section>

      {premium ? (
        <Link
          href="/premium"
          className="bg-premium text-on-premium flex flex-col gap-3 rounded-2xl p-5"
        >
          <span className="flex items-center gap-2 text-base font-bold">
            <CrownIcon size={22} />
            Premium
            <span className="ml-auto text-sm font-semibold opacity-80">
              {subscription?.endsAtPeriodEnd ? (
                <>Ends {renews}</>
              ) : renews ? (
                <>Renews {renews}</>
              ) : (
                "Active"
              )}{" "}
              ›
            </span>
          </span>
          <span className="flex flex-wrap gap-1.5">
            {PERKS.map((p) => (
              <span key={p} className="rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold">
                {p}
              </span>
            ))}
          </span>
        </Link>
      ) : (
        <Link href="/premium" className="bg-premium-subtle flex items-center gap-4 rounded-2xl p-5">
          <CrownIcon size={26} className="text-fg-premium shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="text-fg block text-base font-bold">Get Premium</span>
            <span className="text-body-s text-fg-muted">
              See who likes you, unlimited likes and more.
            </span>
          </span>
          <span aria-hidden className="text-fg-subtle text-xl leading-none">
            ›
          </span>
        </Link>
      )}

      <Group title="Your profile">
        <Row
          href="/onboarding/about"
          label="About you"
          detail={profile.bio ? profile.firstName : "Add a bio"}
        />
        <Row
          href="/onboarding/photos"
          label="Photos"
          detail={`${photos.length} of ${MAX_PHOTOS}`}
        />
        <Row
          href="/onboarding/interests"
          label="Interests"
          detail={String(profile.interestIds.length)}
        />
        <Row href="/onboarding/lifestyle" label="Lifestyle & values" />
        <Row
          href="/location"
          label="Location"
          detail={travel.active && travel.place ? `Visiting ${travel.place.label}` : undefined}
        />
        <Row
          href="/preferences"
          label="Who you're open to"
          detail={
            prefs
              ? `${gendersLabel(prefs.interestedIn)} · ${prefs.ageMin}–${prefs.ageMax}`
              : undefined
          }
        />
        <Row
          href="/contacts"
          label="Contact details"
          detail={contacts.length > 0 ? `${contacts.length} saved` : "To share in chats"}
        />
      </Group>

      <NotificationSettings publicKey={vapidPublicKey()} />

      <Group title="Safety">
        <Row href="/safety" label="Blocked people and reports" />
      </Group>

      {staff && (
        <Group title="Staff">
          {isDemoTester(user.email) && <Row href="/demo" label="Demo tools" />}
          {isModerator(user.email) && <Row href="/moderation" label="Moderation" />}
        </Group>
      )}

      <div className="flex flex-col items-center gap-4">
        <SignOutButton />
        <Link href="/account/delete" className="text-fg-danger text-body-s font-semibold">
          Delete account
        </Link>
      </div>

      <SiteLinks />
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <nav aria-label={title} className="flex flex-col gap-2">
      <h2 className="text-label-s text-fg-muted px-1 font-semibold">{title}</h2>
      <ul className="bg-surface border-border divide-border divide-y rounded-xl border">
        {children}
      </ul>
    </nav>
  );
}

function Row({ href, label, detail }: { href: string; label: string; detail?: string }) {
  return (
    <li>
      <Link
        href={href}
        className="text-fg flex items-center gap-3 px-4 py-3.5 text-base font-semibold"
      >
        <span className="flex-1">{label}</span>
        {detail && <span className="text-body-s text-fg-muted font-normal">{detail}</span>}
        <span aria-hidden className="text-fg-subtle text-xl leading-none">
          ›
        </span>
      </Link>
    </li>
  );
}
