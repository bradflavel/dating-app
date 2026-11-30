import Link from "next/link";

/** The public pages, linked from the welcome screen and the Profile tab. */
export function SiteLinks() {
  return (
    <nav
      aria-label="About this app"
      className="text-caption text-fg-subtle flex justify-center gap-4"
    >
      <Link href="/how-matching-works" className="underline-offset-2 hover:underline">
        How matching works
      </Link>
      <Link href="/terms" className="underline-offset-2 hover:underline">
        Terms
      </Link>
      <Link href="/privacy" className="underline-offset-2 hover:underline">
        Privacy
      </Link>
    </nav>
  );
}
