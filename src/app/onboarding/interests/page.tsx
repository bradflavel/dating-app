import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { getProfile, listInterests } from "@/profile/data";
import { guardStep } from "@/profile/guard";
import { MAX_INTERESTS, MIN_INTERESTS } from "@/profile/options";
import { StepHeader } from "../step-header";
import { InterestsForm } from "./interests-form";

export const metadata: Metadata = { title: "Your interests" };

export default function InterestsPage() {
  return (
    <>
      <StepHeader
        step={3}
        title="Your interests"
        subtitle={`Pick ${MIN_INTERESTS} to ${MAX_INTERESTS}. People can filter and sort by shared interests.`}
      />
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <InterestsStep />
      </Suspense>
    </>
  );
}

async function InterestsStep() {
  const user = await requireUser();
  const { editing } = await guardStep(user.id, "interests");
  const [profile, all] = await Promise.all([getProfile(user.id), listInterests()]);

  const groups = new Map<string, { value: string; label: string }[]>();
  for (const i of all) {
    const list = groups.get(i.category) ?? [];
    list.push({ value: String(i.id), label: i.label });
    groups.set(i.category, list);
  }

  return (
    <InterestsForm
      editing={editing}
      groups={[...groups].map(([category, options]) => ({ category, options }))}
      selected={(profile?.interestIds ?? []).map(String)}
    />
  );
}
