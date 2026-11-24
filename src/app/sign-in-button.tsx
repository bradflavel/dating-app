"use client";
import { useState } from "react";
import { authClient } from "@/auth/client";

export function SignInButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setPending(true);
    setError(null);
    const { error } = await authClient.signIn.social({ provider: "google", callbackURL: "/home" });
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
