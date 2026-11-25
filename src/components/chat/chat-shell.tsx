"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useOptimistic,
  useRef,
  type ReactNode,
} from "react";

type ScrollToLatest = (options?: { onlyIfNear?: boolean }) => void;

const ChatContext = createContext<{
  scrollToLatest: ScrollToLatest;
  showSending: (body: string) => void;
}>({ scrollToLatest: () => {}, showSending: () => {} });

/** Scrolls the conversation to its newest message. */
export function useScrollToLatest() {
  return useContext(ChatContext).scrollToLatest;
}

/**
 * Shows a message as "Sending…" straight away, while the server saves it. Call it inside
 * the transition that sends: when the transition ends, the saved message has replaced it
 * (or, if sending failed, it simply disappears).
 */
export function useShowSending() {
  return useContext(ChatContext).showSending;
}

/**
 * Full-screen chat layout: header at the top, messages scrolling in between, message box
 * at the bottom.
 *
 * It's pinned to the *visible* part of the screen rather than the page. When the
 * keyboard opens, iOS Safari doesn't shrink the page; it slides the whole page up under
 * the keyboard, which pushed the header (name and photo) off the top. Following
 * `visualViewport` keeps the header in view and the message box just above the keyboard.
 */
export function ChatShell({
  header,
  composer,
  children,
}: {
  header: ReactNode;
  composer: ReactNode;
  children: ReactNode;
}) {
  const shell = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // Whether the reader is at the newest message, so it stays in view when the keyboard
  // opens and the visible area shrinks.
  const atLatest = useRef(true);

  useEffect(() => {
    const vv = window.visualViewport;
    const el = shell.current;
    const list = scroller.current;
    if (!vv || !el || !list) return;
    const track = () => {
      atLatest.current = list.scrollHeight - list.clientHeight - list.scrollTop < 40;
    };
    const fit = () => {
      el.style.height = `${vv.height}px`;
      el.style.transform = `translateY(${vv.offsetTop}px)`;
      if (atLatest.current) list.scrollTop = list.scrollHeight;
    };
    fit();
    list.addEventListener("scroll", track, { passive: true });
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    return () => {
      list.removeEventListener("scroll", track);
      vv.removeEventListener("resize", fit);
      vv.removeEventListener("scroll", fit);
    };
  }, []);

  const scrollToLatest = useCallback<ScrollToLatest>((options) => {
    const el = scroller.current;
    if (!el) return;
    const fromBottom = el.scrollHeight - el.clientHeight - el.scrollTop;
    if (options?.onlyIfNear && fromBottom > 400) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  const [sending, showSending] = useOptimistic<string[], string>([], (list, body) => [
    ...list,
    body,
  ]);

  return (
    <ChatContext value={{ scrollToLatest, showSending }}>
      <div
        ref={shell}
        className="bg-canvas fixed inset-x-0 top-0 flex h-dvh flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]"
      >
        <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col">
          {header}
          <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {children}
            {sending.length > 0 && (
              <ol aria-label="Sending" className="-mt-2 flex flex-col gap-2 px-4 pb-4">
                {sending.map((body, i) => (
                  <li key={i} className="flex max-w-[80%] flex-col items-end gap-0.5 self-end">
                    <p className="bg-brand text-on-brand text-body-m rounded-2xl rounded-br-md px-3.5 py-2 break-words whitespace-pre-wrap opacity-70">
                      {body}
                    </p>
                    <span className="text-caption text-fg-subtle px-1">Sending…</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
          {composer}
        </div>
      </div>
    </ChatContext>
  );
}
