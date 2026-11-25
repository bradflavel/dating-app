"use client";
import { useTransition } from "react";
import { dismissNotice } from "@/chat/actions";
import { XIcon } from "@/components/icons";

export function DismissNotice({ id }: { id: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      aria-label="Dismiss"
      disabled={pending}
      onClick={() => startTransition(() => dismissNotice(id))}
      className="text-fg-muted -m-1 shrink-0 p-1 disabled:opacity-50"
    >
      <XIcon size={18} />
    </button>
  );
}
