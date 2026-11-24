"use client";
import { useEffect } from "react";

/**
 * Keeps the newest message in view as messages arrive, unless the reader has scrolled up
 * to read older ones.
 */
export function ScrollToLatest({ count }: { count: number }) {
  useEffect(() => {
    const fromBottom = document.body.scrollHeight - window.innerHeight - window.scrollY;
    if (fromBottom < 400) window.scrollTo({ top: document.body.scrollHeight });
  }, [count]);
  return null;
}
