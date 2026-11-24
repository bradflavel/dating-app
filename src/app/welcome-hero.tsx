import { APP_NAME } from "@/config/app";

/** Static part of the welcome screen (Figma: "01 Welcome"). Prerendered into the shell. */
export function WelcomeHero() {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-caption text-fg-brand font-semibold tracking-wide uppercase">{APP_NAME}</p>
      <h1 className="font-display text-display-xl text-fg font-bold">Dating, done respectfully.</h1>
      <p className="text-body-l text-fg-muted">
        Real people and honest profiles. Messaging your matches is always free.
      </p>
    </div>
  );
}
