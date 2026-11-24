import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { getProfile, listInterests, nextOnboardingStep } from "@/profile/data";
import { ageOn } from "@/profile/validation";
import { SignOutButton } from "./sign-out-button";

export const metadata: Metadata = { title: "Home" };

// Placeholder signed-in page until Discover arrives in Phase 4.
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

  const [profile, catalogue] = await Promise.all([getProfile(user.id), listInterests()]);
  if (!profile) redirect("/onboarding/about");
  const labels = new Map(catalogue.map((i) => [i.id, i.label]));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-display-l text-fg font-semibold">Hi, {profile.firstName}</h1>
      <div className="bg-surface border-border flex flex-col gap-4 rounded-xl border p-5">
        <div className="flex items-center gap-4">
          <span
            aria-hidden
            className="bg-brand-subtle text-fg-brand flex size-12 items-center justify-center rounded-full text-lg font-bold"
          >
            {profile.firstName.charAt(0).toUpperCase()}
          </span>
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
      <p className="text-body-m text-fg-muted">
        Your profile is set up. Photos and Discover are coming next.
      </p>
      <Link
        href="/onboarding/about"
        className="border-border-strong text-fg bg-surface rounded-full border px-6 py-3 text-center text-base font-semibold"
      >
        Edit profile
      </Link>
      <SignOutButton />
    </div>
  );
}
