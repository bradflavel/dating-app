import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { ChevronLeftIcon, CrownIcon, PlaneIcon } from "@/components/icons";
import { TravelPicker } from "@/components/premium/travel-picker";
import { hasPremium } from "@/premium/data";
import { TRAVEL_CITIES } from "@/premium/cities";
import { getTravel } from "@/premium/travel";

export const metadata: Metadata = { title: "Travel mode" };

const GROUPS = [...new Set(TRAVEL_CITIES.map((c) => c.country))].map((country) => ({
  title: country,
  cities: TRAVEL_CITIES.filter((c) => c.country === country).map(({ key, label }) => ({
    key,
    label,
  })),
}));

/** Travel mode (Premium, ADR 0029): search, and be found, in another city. */
export default function TravelPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-4 pb-10">
      <Link href="/discover" aria-label="Back to Discover" className="text-fg -ml-2 w-fit p-2">
        <ChevronLeftIcon size={24} />
      </Link>
      <h1 className="font-display text-display-l text-fg flex items-center gap-3 font-semibold">
        <PlaneIcon size={28} className="text-fg-premium" />
        Travel mode
      </h1>
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Travel />
      </Suspense>
    </main>
  );
}

async function Travel() {
  const user = await requireUser();
  const [premium, travel] = await Promise.all([hasPremium(user.id), getTravel(user.id)]);

  return (
    <>
      <p className="text-body-m text-fg-muted">
        Search in another city before you get there. While you&rsquo;re travelling, people there can
        find you too, marked &ldquo;Visiting&rdquo; so nobody thinks you&rsquo;re local. Your home
        location isn&rsquo;t changed or shown, and your filters stay the same.
      </p>

      {premium ? (
        <>
          <p
            role="status"
            className={`text-body-m rounded-xl p-4 ${travel.active ? "bg-premium-subtle text-fg" : "bg-subtle text-fg-muted"}`}
          >
            {travel.active && travel.city
              ? `You're travelling to ${travel.city.label}. Discover shows people near there.`
              : "You're at home. Choose a city to start travelling."}
          </p>
          <TravelPicker
            groups={GROUPS}
            current={travel.active ? (travel.city?.key ?? null) : null}
          />
        </>
      ) : (
        <div className="bg-premium-subtle flex flex-col items-start gap-3 rounded-xl p-5">
          {travel.city && (
            <p className="text-body-s text-fg">
              Travel mode to {travel.city.label} is paused because Premium has ended. You&rsquo;re
              searching where you live.
            </p>
          )}
          <p className="text-body-m text-fg">Travel mode comes with Premium.</p>
          <Link
            href="/premium"
            className="bg-premium text-on-premium flex items-center gap-2 rounded-full px-6 py-3 text-base font-semibold"
          >
            <CrownIcon size={18} />
            See Premium
          </Link>
        </div>
      )}
    </>
  );
}
