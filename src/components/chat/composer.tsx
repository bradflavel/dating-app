"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { send } from "@/chat/actions";
import { MAX_MESSAGE_LENGTH, MIN_OPENER_LENGTH } from "@/chat/options";
import { SendIcon } from "@/components/icons";

/**
 * Message box (Figma "Chat · First message"). For a first message it shows reply ideas
 * from their profile and the 20-character minimum, counted the way the server counts it.
 */
export function Composer({
  otherId,
  name,
  isOpener,
  suggestions,
}: {
  otherId: string;
  name: string;
  isOpener: boolean;
  suggestions: string[];
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const box = useRef<HTMLTextAreaElement>(null);
  const length = text.replace(/\s+/g, " ").trim().length;
  const short = isOpener && length < MIN_OPENER_LENGTH;

  // Keep the newest message in view on arrival. (The box grows with its text, up to a
  // limit, using CSS field-sizing.)
  useEffect(() => {
    window.scrollTo({ top: document.body.scrollHeight });
  }, []);

  function submit() {
    if (length === 0 || short || pending) return;
    setError(null);
    startTransition(async () => {
      const result = await send(otherId, text);
      if (result.error) setError(result.error);
      else {
        setText("");
        requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight }));
      }
    });
  }

  return (
    <div className="bg-canvas/95 border-border sticky bottom-0 flex flex-col gap-2 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
      {isOpener && suggestions.length > 0 && text.length === 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-caption text-fg-subtle">Ideas from {name}&rsquo;s profile</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setText(s);
                  box.current?.focus();
                }}
                className="border-border-brand text-fg-brand bg-brand-subtle shrink-0 rounded-full border px-3 py-1.5 text-left text-sm"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex items-end gap-2"
      >
        <label className="sr-only" htmlFor="message">
          Message {name}
        </label>
        <textarea
          id="message"
          ref={box}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={1}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder={isOpener ? `Say something about ${name}'s profile…` : "Message"}
          className="bg-surface text-fg text-body-m border-border focus:border-border-brand field-sizing-content max-h-40 min-h-11 flex-1 resize-none rounded-2xl border px-4 py-2.5 outline-none"
        />
        <button
          type="submit"
          aria-label="Send"
          disabled={length === 0 || short || pending}
          className="bg-brand text-on-brand flex size-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
        >
          <SendIcon size={20} />
        </button>
      </form>
      {isOpener && (
        <p
          className={`text-caption ${short ? "text-fg-muted" : "text-fg-success"}`}
          aria-live="polite"
        >
          {short
            ? `${length} of ${MIN_OPENER_LENGTH} characters: first messages need a little more`
            : "Great, that's enough to start"}
        </p>
      )}
      {error && (
        <p role="alert" className="text-fg-danger text-body-s">
          {error}
        </p>
      )}
    </div>
  );
}
