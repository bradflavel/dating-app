import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/auth/session";
import { SiteLinks } from "@/components/site-links";
import { SignInButton } from "./sign-in-button";
import { WelcomeHero, WelcomePoints } from "./welcome-hero";

export default function Welcome({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-8 px-6 pt-10 pb-8">
      <WelcomeHero />
      <div className="flex flex-col gap-3">
        {/* Reading the session is request-time, so it streams in behind this boundary. */}
        <Suspense fallback={<SignInButton />}>
          <WelcomeActions searchParams={searchParams} />
        </Suspense>
        <p className="text-caption text-fg-subtle text-center">
          By continuing you agree to the{" "}
          <Link href="/terms" className="underline underline-offset-2">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline underline-offset-2">
            Privacy Policy
          </Link>
          . You must be 18 or older.
        </p>
      </div>
      <WelcomePoints />
      <SiteLinks />
    </main>
  );
}

async function WelcomeActions({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const { error, deleted } = await searchParams;
  const user = await getCurrentUser().catch((error: unknown) => {
    // Let Next's own control-flow signals through (e.g. "render this at request time"),
    // otherwise the signed-out view would be baked into the static page at build time.
    unstable_rethrow(error);
    // A misconfigured or unreachable auth backend shouldn't take down the landing page.
    console.error("Welcome: session check failed:", error instanceof Error ? error.name : error);
    return null;
  });
  if (!user) {
    return (
      <>
        {deleted === "1" && (
          <p role="status" className="bg-subtle text-fg text-body-m rounded-xl p-4">
            Your account has been deleted. Thanks for trying the app.
          </p>
        )}
        <SignInButton failure={typeof error === "string" ? error : undefined} />
      </>
    );
  }
  return (
    <Link
      href="/home"
      className="bg-brand text-on-brand rounded-full px-6 py-3.5 text-center text-base font-semibold"
    >
      Continue as {user.name.split(" ")[0]}
    </Link>
  );
}
