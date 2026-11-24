import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { guardStep } from "@/profile/guard";
import { StepHeader } from "../step-header";
import { LocationForm } from "./location-form";

export const metadata: Metadata = { title: "Your location" };

export default function LocationPage() {
  return (
    <>
      <StepHeader
        step={4}
        title="Where are you?"
        subtitle="Used to show how far away people are and to filter by distance."
      />
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <LocationStep />
      </Suspense>
    </>
  );
}

async function LocationStep() {
  const user = await requireUser();
  const { editing } = await guardStep(user.id, "location");
  return <LocationForm editing={editing} />;
}
