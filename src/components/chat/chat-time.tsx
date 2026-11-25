"use client";
import { useSyncExternalStore } from "react";

/**
 * Message times in the viewer's own time zone. The server doesn't know it, so times are
 * filled in by the browser (empty on the server render), and refresh every minute.
 */
function subscribe(onChange: () => void) {
  const id = setInterval(onChange, 60_000);
  return () => clearInterval(id);
}
const minute = () => Math.floor(Date.now() / 60_000);

export function ChatTime({ iso, style }: { iso: string; style: "time" | "relative" }) {
  const now = useSyncExternalStore(subscribe, minute, () => null);
  if (now === null) return null;
  const date = new Date(iso);
  const minutesAgo = now - Math.floor(date.getTime() / 60_000);
  let label: string;
  if (style === "time") {
    label = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  } else if (minutesAgo < 1) {
    label = "now";
  } else if (minutesAgo < 60) {
    label = `${minutesAgo}m`;
  } else if (minutesAgo < 24 * 60) {
    label = `${Math.floor(minutesAgo / 60)}h`;
  } else if (minutesAgo < 7 * 24 * 60) {
    label = date.toLocaleDateString([], { weekday: "short" });
  } else {
    label = date.toLocaleDateString([], { day: "numeric", month: "short" });
  }
  return (
    <time dateTime={iso} title={date.toLocaleString()}>
      {label}
    </time>
  );
}
