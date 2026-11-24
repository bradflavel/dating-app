"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/auth/client";

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    await authClient.signOut();
    router.replace("/");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={pending}
      className="border-border-strong text-fg bg-surface rounded-full border px-6 py-3 text-base font-semibold disabled:opacity-60"
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
