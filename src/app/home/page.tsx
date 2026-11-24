import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { SignOutButton } from "./sign-out-button";

export const metadata: Metadata = { title: "Home" };

// Placeholder signed-in page for Phase 3b. Onboarding and profiles arrive in Phase 3c.
export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 py-12">
      <h1 className="font-display text-display-l text-fg font-semibold">You&apos;re in</h1>
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading your account…</p>}>
        <Account />
      </Suspense>
    </main>
  );
}

async function Account() {
  const user = await requireUser();
  const initial = user.name.trim().charAt(0).toUpperCase() || "?";
  return (
    <div className="flex flex-col gap-6">
      <div className="bg-surface border-border flex items-center gap-4 rounded-xl border p-4">
        <span
          aria-hidden
          className="bg-brand-subtle text-fg-brand flex size-12 items-center justify-center rounded-full text-lg font-bold"
        >
          {initial}
        </span>
        <div className="min-w-0">
          <p className="text-body-m text-fg font-semibold">{user.name}</p>
          <p className="text-body-s text-fg-muted truncate">{user.email}</p>
        </div>
      </div>
      <p className="text-body-m text-fg-muted">
        Profile setup is coming next. For now, this page proves sign-in works end to end.
      </p>
      <SignOutButton />
    </div>
  );
}
