import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LocationForm } from "@/app/onboarding/location/location-form";
import { requireUser } from "@/auth/session";
import { CheckIcon, CrownIcon, MapPinIcon, PlaneIcon } from "@/components/icons";
import { TravelMap } from "@/components/premium/travel-map";
import { UseLocationButton } from "@/components/premium/use-location-button";
import { BackLink } from "@/components/ui/back-link";
import { InfoTip } from "@/components/ui/info-tip";
import { LocalDate } from "@/components/ui/local-date";
import { hasPremium } from "@/premium/data";
import { getTravel, homeLocation } from "@/premium/travel";
import { nextOnboardingStep } from "@/profile/data";

export const metadata: Metadata = { title: "Location" };

/**
 * Where you are, in one place (ADR 0039): your location from your phone, and for Premium,
 * travelling somewhere else on the map.
 */
export default function LocationSettingsPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-6 pb-10">
      <header className="flex items-center gap-3">
        <BackLink fallback="/home" />
        <h1 className="text-heading-l text-fg font-semibold">Location</h1>
      </header>
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Location />
      </Suspense>
    </main>
  );
}

async function Location() {
  const user = await requireUser();
  const next = await nextOnboardingStep(user.id);
  if (next) redirect(`/onboarding/${next}`);
  const [premium, travel, home] = await Promise.all([
    hasPremium(user.id),
    getTravel(user.id),
    homeLocation(user.id),
  ]);
  const travelling = travel.active ? travel.place : null;

  const card = (active: boolean) =>
    `flex items-center gap-3 rounded-2xl border p-4 ${active ? "border-border-brand bg-brand-subtle" : "border-border bg-surface"}`;
  const inUse = (
    <span className="text-fg-brand flex shrink-0 items-center gap-1 text-sm font-semibold">
      <CheckIcon size={18} /> In use
    </span>
  );

  return (
    <>
      <section className="flex flex-col gap-3" aria-labelledby="near">
        <h2 id="near" className="text-label-s text-fg-muted font-semibold">
          Discover shows people near
        </h2>

        <div className={card(!travelling)}>
          <MapPinIcon size={22} className="text-fg-brand shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="text-fg flex items-center gap-2 text-base font-semibold">
              Your current location
              <InfoTip id="location-tip" label="How your location is kept private">
                It comes from your phone, is moved slightly in a fixed, private direction and
                rounded to about 1 km. Other people only ever see a rough distance.
              </InfoTip>
            </p>
            <div className="text-body-s text-fg-muted flex flex-wrap items-baseline gap-x-1.5">
              {home?.updatedAt && (
                <span>
                  Updated <LocalDate iso={home.updatedAt.toISOString()} style="short" /> ·
                </span>
              )}
              <LocationForm editing settings />
            </div>
          </div>
          {travelling ? <UseLocationButton /> : inUse}
        </div>

        <div className={card(Boolean(travelling))}>
          <PlaneIcon size={22} className="text-fg-premium shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="text-fg text-base font-semibold">
              {travelling ? capitalise(travelling.label) : "Travel somewhere else"}
            </p>
            <p className="text-body-s text-fg-muted">
              {travelling
                ? "Travelling"
                : premium
                  ? "Pick a place on the map below"
                  : travel.place
                    ? `Paused: Premium has ended`
                    : "Search anywhere before you get there"}
            </p>
          </div>
          {travelling ? (
            inUse
          ) : premium ? null : (
            <Link
              href="/premium"
              className="bg-premium text-on-premium flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold"
            >
              <CrownIcon size={14} /> Premium
            </Link>
          )}
        </div>
      </section>

      {premium && (
        <TravelMap
          // Rebuilt when travel changes, so the map starts at the new place.
          key={travelling ? `${travelling.lat},${travelling.lng}` : "here"}
          travelling={travelling}
          home={home}
        />
      )}
    </>
  );
}

/** "a spot on the map" reads oddly as a title. */
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
