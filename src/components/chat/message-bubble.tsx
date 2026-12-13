"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** How long a finger stays down before the menu opens. */
const HOLD_MS = 450;

/**
 * One chat message. Holding it (or right-clicking, or Enter on a keyboard) opens a small
 * menu: Copy, and for the other person's messages, Report, which opens the report form
 * with that message picked. The phone's own long-press text selection is turned off on
 * bubbles, so this menu shows instead; Copy takes the whole message.
 */
export function MessageBubble({
  id,
  body,
  mine,
  otherId,
  className,
  children,
}: {
  id: string;
  body: string;
  mine: boolean;
  otherId: string;
  className: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);

  // When the menu opened from a hold, lifting the finger sends a tap. It mustn't count as
  // tapping outside the menu, which would close it straight away.
  const openedAt = useRef(0);
  const openMenu = () => {
    openedAt.current = Date.now();
    setOpen(true);
  };

  const cancelHold = () => {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    setOpen(false);
    try {
      await navigator.clipboard.writeText(body);
      setCopied(true);
    } catch {
      // Clipboard access can be refused; there's nothing useful to show.
    }
  }

  return (
    <div className="relative">
      <p
        tabIndex={0}
        aria-haspopup="menu"
        aria-expanded={open}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse") return;
          cancelHold();
          hold.current = {
            x: e.clientX,
            y: e.clientY,
            timer: setTimeout(() => {
              hold.current = null;
              openMenu();
            }, HOLD_MS),
          };
        }}
        onPointerMove={(e) => {
          // Scrolling, not holding.
          const h = hold.current;
          if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 10) cancelHold();
        }}
        onPointerUp={cancelHold}
        onPointerCancel={cancelHold}
        onContextMenu={(e) => {
          e.preventDefault();
          openMenu();
        }}
        onKeyDown={(e) => {
          // Keys on a link inside the bubble (a shared contact's) belong to the link.
          if (e.target !== e.currentTarget) return;
          if (e.key === "Enter" || e.key === " " || e.key === "ContextMenu") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`${className} cursor-default select-none [-webkit-touch-callout:none]`}
      >
        {children}
      </p>

      {copied && (
        <span
          role="status"
          className={`bg-inverse text-fg-inverse text-caption absolute -top-7 rounded-full px-2.5 py-1 ${mine ? "right-0" : "left-0"}`}
        >
          Copied
        </span>
      )}

      {open && (
        <>
          {/* Tapping anywhere else closes the menu. */}
          <button
            type="button"
            aria-label="Close menu"
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => {
              if (Date.now() - openedAt.current > 600) setOpen(false);
            }}
          />
          <div
            role="menu"
            className={`bg-surface border-border absolute top-full z-20 mt-1 flex min-w-40 flex-col overflow-hidden rounded-xl border shadow-lg ${mine ? "right-0" : "left-0"}`}
          >
            <button
              type="button"
              role="menuitem"
              autoFocus
              onClick={copy}
              className="text-fg hover:bg-subtle px-4 py-3 text-left text-base font-semibold"
            >
              Copy
            </button>
            {!mine && (
              <Link
                role="menuitem"
                href={`/report/${otherId}?message=${id}`}
                className="text-fg-danger hover:bg-subtle border-border border-t px-4 py-3 text-base font-semibold"
              >
                Report message
              </Link>
            )}
          </div>
        </>
      )}
    </div>
  );
}
