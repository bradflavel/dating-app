"use client";
import { useState } from "react";
import { authClient } from "@/auth/client";

/** Why the last Google sign-in failed, from Better Auth's ?error= code. */
const SIGN_IN_ERRORS: Record<string, string> = {
  ACCOUNT_SUSPENDED:
    "This account has been suspended after a report. If you think that's a mistake, contact support.",
  SIGNUPS_CLOSED:
    "Sign-ups aren't open yet, so only existing accounts can sign in. If you have one, use the same Google account.",
};

export function SignInButton({ failure }: { failure?: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(
    failure ? (SIGN_IN_ERRORS[failure] ?? "Sign-in didn't finish. Please try again.") : null,
  );

  async function signIn() {
    setPending(true);
    setError(null);
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL: "/home",
      // Failures (like a suspended account) come back here with ?error=CODE.
      errorCallbackURL: "/",
    });
    // On success the browser is already navigating to Google, so only failures land here.
    if (error) {
      setError("Couldn't start Google sign-in. Please try again.");
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={signIn}
        disabled={pending}
        className="bg-brand text-on-brand rounded-full px-6 py-3.5 text-base font-semibold transition-opacity disabled:opacity-60"
      >
        {pending ? "Opening Google…" : "Continue with Google"}
      </button>
      {error && (
        <p role="alert" className="text-fg-danger text-body-s text-center">
          {error}
        </p>
      )}
    </div>
  );
}
