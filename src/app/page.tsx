import { APP_NAME } from "@/config/app";

// Placeholder landing page, styled with the design tokens. Replaced by the welcome screen in Phase 3.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <span aria-hidden className="text-fg-brand text-5xl">
        ♥
      </span>
      <h1 className="font-display text-display-l font-semibold">{APP_NAME}</h1>
      <p className="text-body-l text-fg-muted max-w-sm">
        Coming soon. A dating app designed around respect, safety and fair monetisation.
      </p>
      <p className="bg-brand-subtle text-fg-brand text-caption rounded-full px-4 py-1.5 font-semibold">
        Phase 2 · Design
      </p>
    </main>
  );
}
