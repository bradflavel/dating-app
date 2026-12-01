"use client";
import { useRef, type ReactNode } from "react";
import { InfoIcon } from "@/components/icons";

/**
 * A small ⓘ that opens a short explanation, for details most people don't need to read.
 * Uses the browser's popover (tap to open, tap anywhere to close), placed just below the ⓘ.
 */
export function InfoTip({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const place = (tip: HTMLElement) => {
    const at = button.current?.getBoundingClientRect();
    if (!at) return;
    const width = Math.min(288, window.innerWidth - 32);
    tip.style.width = `${width}px`;
    tip.style.top = `${at.bottom + 8}px`;
    tip.style.left = `${Math.max(16, Math.min(at.left + at.width / 2 - width / 2, window.innerWidth - width - 16))}px`;
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={label}
        className="text-fg-subtle -m-2 inline-flex shrink-0 p-2 align-middle"
      >
        <InfoIcon size={16} />
      </button>
      {/* A span, so a tip can sit inside a paragraph or label without breaking the HTML. No
          display class: the browser hides a closed popover, and any display style would
          override that and leave it showing. */}
      <span
        id={id}
        popover="auto"
        role="tooltip"
        onBeforeToggle={(e) => {
          if (e.newState === "open") place(e.currentTarget);
        }}
        className="bg-inverse text-fg-inverse text-body-s fixed [inset:auto] m-0 rounded-lg p-4 font-normal shadow-lg"
      >
        {children}
      </span>
    </>
  );
}
