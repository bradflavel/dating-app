import type { ReactNode } from "react";
import { InfoIcon } from "@/components/icons";
import { BackLink } from "@/components/ui/back-link";

/** Layout for the Terms and Privacy pages. Both are drafts until sign-ups open. */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 pt-6 pb-12">
      <header className="flex items-center gap-3">
        <BackLink fallback="/" />
        <h1 className="text-heading-l text-fg font-semibold">{title}</h1>
      </header>
      <p className="bg-premium-subtle text-fg text-body-s flex gap-2 rounded-xl p-4">
        <InfoIcon size={18} className="text-fg-premium mt-0.5 shrink-0" />
        <span>
          Draft, last updated {updated}. The app isn&rsquo;t open to sign-ups yet, and this
          hasn&rsquo;t been reviewed by a lawyer.
        </span>
      </p>
      {children}
    </main>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="text-body-m text-fg-muted [&_strong]:text-fg flex flex-col gap-2 [&_li]:ml-5 [&_li]:list-disc">
      <h2 className="text-heading-s text-fg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
