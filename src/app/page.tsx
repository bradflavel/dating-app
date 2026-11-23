import { APP_NAME } from "@/config/app";

// Placeholder landing page for Phase 1. Replaced by the Figma-designed screens in Phase 2.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <span aria-hidden className="text-5xl">
        ♥
      </span>
      <h1 className="text-3xl font-semibold tracking-tight">{APP_NAME}</h1>
      <p className="text-foreground/70 max-w-sm">
        Coming soon. A dating app designed around respect, safety and fair monetisation.
      </p>
      <p className="bg-foreground/5 text-foreground/60 rounded-full px-4 py-1.5 text-sm">
        Phase 1 · Foundation
      </p>
    </main>
  );
}
