"use client";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useScrollToLatest, useShowSending } from "./chat-shell";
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
  share,
}: {
  otherId: string;
  name: string;
  isOpener: boolean;
  suggestions: string[];
  /** The contact sharing button, once there's a chat (ADR 0040). */
  share?: ReactNode;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const box = useRef<HTMLTextAreaElement>(null);
  const scrollToLatest = useScrollToLatest();
  const showSending = useShowSending();
  const length = text.replace(/\s+/g, " ").trim().length;
  const short = isOpener && length < MIN_OPENER_LENGTH;

  // Keep the newest message in view on arrival. (The box grows with its text, up to a
  // limit, using CSS field-sizing.)
  useEffect(() => {
    scrollToLatest();
  }, [scrollToLatest]);

  function submit() {
    if (length === 0 || short || pending) return;
    // Show it straight away and clear the box, rather than waiting for the server.
    const body = text;
    setError(null);
    setText("");
    startTransition(async () => {
      showSending(body);
      requestAnimationFrame(() => scrollToLatest());
      const result = await send(otherId, body);
      if (result.error) {
        // Put it back so nothing is lost, with the reason.
        setError(result.error);
        setText(body);
      } else {
        requestAnimationFrame(() => scrollToLatest());
      }
    });
  }

  return (
    <div className="bg-canvas border-border relative flex flex-col gap-2 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {isOpener && suggestions.length === 0 && text.length === 0 && (
        <p className="text-caption text-fg-subtle">
          You&rsquo;ve used all the ideas recently. Write something of your own about {name}&rsquo;s
          profile.
        </p>
      )}
      {isOpener && suggestions.length > 0 && text.length === 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-caption text-fg-subtle">
            Ideas from {name}&rsquo;s profile. Tap one to edit it
          </p>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setText(s);
                  setError(null);
                  box.current?.focus();
                }}
                className="bg-brand-subtle text-fg-brand text-body-s w-56 shrink-0 rounded-xl px-3 py-2 text-left"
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
        {share}
        <label className="sr-only" htmlFor="message">
          Message {name}
        </label>
        <textarea
          id="message"
          ref={box}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          rows={1}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder={isOpener ? `Say something to ${name}…` : "Message"}
          className="bg-muted text-fg text-body-m placeholder:text-fg-muted focus:border-border-strong focus:bg-surface field-sizing-content max-h-40 min-h-11 flex-1 resize-none rounded-3xl border border-transparent px-4 py-2.5 outline-none"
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
      {/* An error replaces the length hint, so the two never contradict each other. */}
      {isOpener && !error && (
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
