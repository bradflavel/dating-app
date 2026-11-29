import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Page not found" };

/**
 * The 404 page. Next.js would otherwise prebuild it, and a prebuilt page's inline scripts
 * can't carry the Content Security Policy nonce (ADR 0034), so it's rendered per request.
 */
export default function NotFound() {
  return (
    <Suspense>
      <Message />
    </Suspense>
  );
}

async function Message() {
  await connection();
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <h1 className="text-heading-l text-fg font-semibold">Page not found</h1>
      <p className="text-body text-fg-muted">This page doesn&rsquo;t exist, or it&rsquo;s gone.</p>
      <Link href="/" className="text-fg-brand font-semibold underline underline-offset-4">
        Go to the start
      </Link>
    </main>
  );
}
