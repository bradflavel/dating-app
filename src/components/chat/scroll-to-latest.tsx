"use client";
import { useEffect } from "react";
import { useScrollToLatest } from "./chat-shell";

/**
 * Keeps the newest message in view as messages arrive, unless the reader has scrolled up
 * to read older ones.
 */
export function ScrollToLatest({ count }: { count: number }) {
  const scrollToLatest = useScrollToLatest();
  useEffect(() => {
    scrollToLatest({ onlyIfNear: true });
  }, [count, scrollToLatest]);
  return null;
}
