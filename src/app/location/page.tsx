import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LocationForm } from "@/app/onboarding/location/location-form";
import { requireUser } from "@/auth/session";
import { CrownIcon, PlaneIcon } from "@/components/icons";
import { TravelMap } from "@/components/premium/travel-map";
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

  return (
    <>
      <p
        role="status"
        className={`text-body-m flex items-center gap-2 rounded-xl p-4 ${travelling ? "bg-premium-subtle text-fg" : "bg-subtle text-fg-muted"}`}
      >
        {travelling && <PlaneIcon size={18} className="text-fg-premium shrink-0" />}
        {travelling
          ? `You're travelling to ${travelling.label}. Discover shows people near there.`
          : "Discover shows people near your location."}
      </p>

      <section className="flex flex-col gap-3" aria-labelledby="your-location">
        <h2
          id="your-location"
          className="text-heading-s text-fg flex items-center gap-2 font-semibold"
        >
          Your location
          <InfoTip id="location-tip" label="How your location is kept private">
            It comes from your phone, is moved slightly in a fixed, private direction and rounded to
            about 1 km. Other people only ever see a rough distance, never where you are.
          </InfoTip>
        </h2>
        <p className="text-body-s text-fg-muted">
          {home?.updatedAt ? (
            <>
              From your phone, updated <LocalDate iso={home.updatedAt.toISOString()} style="long" />
              .
            </>
          ) : (
            "From your phone."
          )}
          {travelling && " Used again when you stop travelling."}
        </p>
        <LocationForm editing settings />
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="travel">
        <h2 id="travel" className="text-heading-s text-fg flex items-center gap-2 font-semibold">
          <CrownIcon size={18} className="text-fg-premium" />
          Travel somewhere else
        </h2>
        {premium ? (
          <TravelMap
            // Rebuilt when travel changes, so the map starts at the new place.
            key={travelling ? `${travelling.lat},${travelling.lng}` : "here"}
            travelling={travelling}
            home={home}
          />
        ) : (
          <div className="bg-premium-subtle flex flex-col items-start gap-3 rounded-xl p-5">
            {travel.place && (
              <p className="text-body-s text-fg">
                Travelling to {travel.place.label} is paused because Premium has ended.
              </p>
            )}
            <p className="text-body-m text-fg">
              Search anywhere before you get there, and be found there too.
            </p>
            <Link
              href="/premium"
              className="bg-premium text-on-premium flex items-center gap-2 rounded-full px-6 py-3 text-base font-semibold"
            >
              <CrownIcon size={18} />
              Get Premium
            </Link>
          </div>
        )}
      </section>
    </>
  );
}
