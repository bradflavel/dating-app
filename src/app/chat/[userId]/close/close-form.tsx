"use client";
import { useState } from "react";
import { closeChat } from "@/chat/actions";
import { CLOSING_MESSAGES } from "@/chat/options";
import type { SendResult } from "@/chat/actions";
import { useFormAction } from "@/components/ui/use-form-action";

export function CloseForm({ otherId }: { otherId: string }) {
  const { state, pending, onSubmit } = useFormAction<SendResult>(closeChat, {});
  const [choice, setChoice] = useState<number | null>(null);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <input type="hidden" name="otherId" value={otherId} />
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Closing message</legend>
        {CLOSING_MESSAGES.map((m, i) => (
          <label
            key={m}
            className="border-border bg-surface has-checked:border-border-brand has-checked:bg-brand-subtle has-focus-visible:ring-border-brand flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 has-focus-visible:ring-2"
          >
            <input
              type="radio"
              name="message"
              value={i}
              checked={choice === i}
              onChange={() => setChoice(i)}
              className="accent-brand mt-0.5 size-5 shrink-0"
            />
            <span className="text-body-m text-fg">&ldquo;{m}&rdquo;</span>
          </label>
        ))}
      </fieldset>
      {state.error && (
        <p role="alert" className="text-fg-danger text-body-s">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending || choice === null}
        className="bg-brand text-on-brand rounded-full px-6 py-3.5 text-base font-semibold disabled:opacity-50"
      >
        {pending ? "Closing…" : "Send and close chat"}
      </button>
    </form>
  );
}
