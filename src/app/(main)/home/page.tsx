import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { CrownIcon } from "@/components/icons";
import { NotificationSettings } from "@/components/notify/notification-settings";
import { isDemoTester } from "@/discovery/testers";
import { isModerator } from "@/moderation/moderators";
import { hasPremium } from "@/premium/data";
import { vapidPublicKey } from "@/push/server";
import { listPhotos } from "@/photos/data";
import { getProfile, listInterests, nextOnboardingStep } from "@/profile/data";
import { ageOn } from "@/profile/validation";
import { SignOutButton } from "./sign-out-button";

export const metadata: Metadata = { title: "Home" };

// Each onboarding step doubles as the editor for its section. Saving returns here.
const EDIT_SECTIONS = [
  { label: "About you", href: "/onboarding/about" },
  { label: "Photos", href: "/onboarding/photos" },
  { label: "Interests", href: "/onboarding/interests" },
  { label: "Lifestyle & values", href: "/onboarding/lifestyle" },
  { label: "Location", href: "/onboarding/location" },
  { label: "Who you're open to", href: "/preferences" },
] as const;

/** The Profile tab: your profile, editing, safety and signing out. */
export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 py-12">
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

  const [profile, catalogue, photos, premium] = await Promise.all([
    getProfile(user.id),
    listInterests(),
    listPhotos(user.id),
    hasPremium(user.id),
  ]);
  if (!profile) redirect("/onboarding/about");
  const labels = new Map(catalogue.map((i) => [i.id, i.label]));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-display-l text-fg font-semibold">Hi, {profile.firstName}</h1>
      <div className="bg-surface border-border flex flex-col gap-4 rounded-xl border p-5">
        <div className="flex items-center gap-4">
          {photos[0] ? (
            // Served by the authenticated /photos route, so not next/image (ADR 0019).
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/photos/${photos[0].id}/thumb`}
              alt="Your main photo"
              className="bg-muted size-16 rounded-full object-cover"
            />
          ) : (
            <span
              aria-hidden
              className="bg-brand-subtle text-fg-brand flex size-16 items-center justify-center rounded-full text-lg font-bold"
            >
              {profile.firstName.charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-heading-s text-fg font-semibold">
              {profile.firstName}, {ageOn(profile.birthdate)}
            </p>
            <p className="text-body-s text-fg-muted truncate">{user.email}</p>
          </div>
        </div>
        <ul className="flex flex-wrap gap-2" aria-label="Interests">
          {profile.interestIds.map((id) => (
            <li
              key={id}
              className="bg-subtle border-border text-fg rounded-full border px-3 py-1.5 text-sm font-semibold"
            >
              {labels.get(id)}
            </li>
          ))}
        </ul>
      </div>
      <nav aria-labelledby="edit-profile" className="flex flex-col gap-2">
        <h2 id="edit-profile" className="text-label-s text-fg-muted font-semibold">
          Edit your profile
        </h2>
        <ul className="bg-surface border-border divide-border divide-y rounded-xl border">
          {EDIT_SECTIONS.map((s) => (
            <li key={s.href}>
              <Link
                href={s.href}
                className="text-fg flex items-center justify-between px-5 py-4 text-base font-semibold"
              >
                {s.label}
                <span aria-hidden className="text-fg-subtle text-xl leading-none">
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Link
        href="/premium"
        className="bg-premium-subtle flex items-center gap-4 rounded-xl px-5 py-4"
      >
        <CrownIcon size={24} className="text-fg-premium shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="text-fg block text-base font-semibold">
            {premium ? "You have Premium" : "Premium"}
          </span>
          <span className="text-body-s text-fg-muted">
            {premium
              ? "Manage your subscription"
              : "Unlimited likes and see who likes you. Every filter stays free."}
          </span>
        </span>
        <span aria-hidden className="text-fg-subtle text-xl leading-none">
          ›
        </span>
      </Link>
      <section aria-labelledby="notify-heading" className="flex flex-col gap-2">
        <h2 id="notify-heading" className="text-label-s text-fg-muted font-semibold">
          Notifications
        </h2>
        <NotificationSettings publicKey={vapidPublicKey()} />
      </section>
      <nav aria-labelledby="safety-heading" className="flex flex-col gap-2">
        <h2 id="safety-heading" className="text-label-s text-fg-muted font-semibold">
          Safety
        </h2>
        <ul className="bg-surface border-border divide-border divide-y rounded-xl border">
          <li>
            <Link
              href="/safety"
              className="text-fg flex items-center justify-between px-5 py-4 text-base font-semibold"
            >
              Blocked people and reports
              <span aria-hidden className="text-fg-subtle text-xl leading-none">
                ›
              </span>
            </Link>
          </li>
          {isDemoTester(user.email) && (
            <li>
              <Link
                href="/demo"
                className="text-fg flex items-center justify-between px-5 py-4 text-base font-semibold"
              >
                Demo tools
                <span aria-hidden className="text-fg-subtle text-xl leading-none">
                  ›
                </span>
              </Link>
            </li>
          )}
          {isModerator(user.email) && (
            <li>
              <Link
                href="/moderation"
                className="text-fg flex items-center justify-between px-5 py-4 text-base font-semibold"
              >
                Moderation queue
                <span aria-hidden className="text-fg-subtle text-xl leading-none">
                  ›
                </span>
              </Link>
            </li>
          )}
        </ul>
      </nav>
      <SignOutButton />
      <Link href="/account/delete" className="text-fg-danger text-body-s self-center font-semibold">
        Delete account
      </Link>
    </div>
  );
}
