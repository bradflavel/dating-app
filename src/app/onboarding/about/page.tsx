import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { getProfile } from "@/profile/data";
import { guardStep } from "@/profile/guard";
import { showMeFor } from "@/profile/options";
import { StepHeader } from "../step-header";
import { AboutForm } from "./about-form";

export const metadata: Metadata = { title: "About you" };

export default function AboutPage() {
  return (
    <>
      <StepHeader
        step={1}
        title="About you"
        subtitle="Only your first name and age appear on your profile."
      />
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <AboutStep />
      </Suspense>
    </>
  );
}

async function AboutStep() {
  const user = await requireUser();
  const { editing } = await guardStep(user.id, "about");
  const profile = await getProfile(user.id);
  const defaults = {
    firstName: profile?.firstName ?? user.name.split(" ")[0] ?? "",
    birthdate: profile?.birthdate ?? "",
    gender: profile?.gender ?? null,
    showMe: profile ? (showMeFor(profile.interestedIn) ?? null) : null,
  };
  return (
    // Keyed by the saved values, so the form rebuilds when they change (Next keeps the
    // page alive between visits, and the form copies its defaults into state once).
    <AboutForm key={JSON.stringify(defaults)} editing={editing} defaults={defaults} />
  );
}
