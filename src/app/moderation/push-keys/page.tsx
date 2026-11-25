import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeftIcon } from "@/components/icons";
import { requireModerator } from "@/moderation/access";
import { KeyGenerator } from "./key-generator";

export const metadata: Metadata = { title: "Push keys", robots: { index: false } };

/**
 * Creates a push signing key pair in the moderator's own browser (ADR 0026), to paste into
 * Vercel. The keys are made with the browser's built-in cryptography and never sent to
 * this app or anyone else.
 */
export default function PushKeysPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-6 pt-4 pb-10">
      <Link href="/moderation" aria-label="Back to moderation" className="text-fg -ml-2 w-fit p-2">
        <ChevronLeftIcon size={24} />
      </Link>
      <h1 className="font-display text-display-l text-fg font-semibold">Push keys</h1>
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Keys />
      </Suspense>
    </main>
  );
}

async function Keys() {
  await requireModerator();
  return (
    <>
      <div className="text-body-m text-fg-muted flex flex-col gap-3">
        <p>
          Notifications are signed with a key pair. This page makes one in your browser; it
          isn&rsquo;t sent anywhere, and it&rsquo;s gone when you leave.
        </p>
        <p>
          Make <span className="text-fg font-semibold">one pair for Production</span>, then tap Make
          keys again for <span className="text-fg font-semibold">a different pair for Preview</span>
          , so previews can never notify real people.
        </p>
        <p>
          In Vercel, add <code>VAPID_PUBLIC_KEY</code> as plain text and{" "}
          <code>VAPID_PRIVATE_KEY</code> as a <span className="text-fg font-semibold">Secret</span>,
          each for just that one environment.
        </p>
      </div>
      <KeyGenerator />
    </>
  );
}
