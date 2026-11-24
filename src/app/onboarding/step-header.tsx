import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { onboardingStatus } from "@/profile/guard";
import { backHref, ONBOARDING_STEP_PATHS } from "./steps";

/**
 * Progress header for onboarding (Figma "02 Onboarding"). The title and progress bar are
 * static, so they prerender. Only the back arrow depends on who's signed in.
 */
export function StepHeader({
  step,
  title,
  subtitle,
}: {
  step: number;
  title: string;
  subtitle: string;
}) {
  const total = ONBOARDING_STEP_PATHS.length;
  return (
    <header className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <span className="flex w-4 justify-center">
          <Suspense>
            <BackLink step={step} />
          </Suspense>
        </span>
        <ol className="flex flex-1 gap-1" aria-label={`Step ${step} of ${total}`}>
          {ONBOARDING_STEP_PATHS.map((path, i) => (
            <li
              key={path}
              className={`h-1 flex-1 rounded-full ${i < step ? "bg-brand" : "bg-muted"}`}
            />
          ))}
        </ol>
        <span className="text-caption text-fg-subtle">
          {step} of {total}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-display-l text-fg font-semibold">{title}</h1>
        <p className="text-body-m text-fg-muted">{subtitle}</p>
      </div>
    </header>
  );
}

async function BackLink({ step }: { step: number }) {
  const user = await requireUser();
  const editing = (await onboardingStatus(user.id)) === null;
  const href = backHref(step, editing);
  if (!href) return null;
  return (
    <Link
      href={href}
      aria-label={editing ? "Back to your profile" : "Back"}
      className="text-fg -m-2 p-2 text-xl leading-none"
    >
      ‹
    </Link>
  );
}
