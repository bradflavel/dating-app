"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Checks for new messages every few seconds while the page is visible, until real-time
 * delivery arrives in Phase 5d (ADR 0023). Pauses in background tabs to save requests.
 */
export function LiveRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
