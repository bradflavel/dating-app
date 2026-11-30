"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeftIcon } from "@/components/icons";

/**
 * A back arrow for pages reachable from several places (the welcome screen, Discover, the
 * Profile tab). It goes back in history when there is some, otherwise to `fallback`.
 */
export function BackLink({ fallback, label = "Back" }: { fallback: string; label?: string }) {
  const router = useRouter();
  return (
    <Link
      href={fallback}
      aria-label={label}
      className="text-fg -m-2 p-2"
      onClick={(event) => {
        if (window.history.length > 1) {
          event.preventDefault();
          router.back();
        }
      }}
    >
      <ChevronLeftIcon size={24} />
    </Link>
  );
}
