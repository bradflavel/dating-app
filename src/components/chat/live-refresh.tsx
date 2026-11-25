"use client";
import type { PubSubClient } from "@ably/pubsub-device";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** How often to check anyway while real-time is connected, in case a signal was missed. */
const SAFETY_NET_SECONDS = 60;

let client: Promise<PubSubClient> | undefined;
/**
 * One Ably connection for the whole tab, shared by every page that listens. Loaded only
 * when needed, so pages that don't listen never download it.
 */
function realtime(): Promise<PubSubClient> {
  return (client ??= import("@ably/pubsub-device").then(({ createClient }) =>
    createClient({ authUrl: "/api/realtime/token", authMethod: "GET", closeOnUnload: true }),
  ));
}

/**
 * Keeps a page up to date (ADR 0026). With real-time set up, it listens on this person's
 * own Ably channel and refreshes when told something changed; the update itself is then
 * fetched from this app, never from Ably. Without it, or while disconnected, it checks
 * every few seconds while the page is visible, as before.
 */
export function LiveRefresh({ seconds, channel }: { seconds: number; channel: string | null }) {
  const router = useRouter();
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    let debounce: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => router.refresh(), 150);
    };
    const pollEvery = (s: number) => {
      clearInterval(timer);
      timer = setInterval(() => {
        if (document.visibilityState === "visible") router.refresh();
      }, s * 1000);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    pollEvery(seconds);
    document.addEventListener("visibilitychange", onVisible);

    let stop = () => {};
    let cancelled = false;
    if (channel) {
      void realtime()
        .then((ably) => {
          if (cancelled) return;
          const onState = () =>
            pollEvery(ably.connection.state === "connected" ? SAFETY_NET_SECONDS : seconds);
          const ch = ably.channels.get(channel);
          void ch.subscribe("update", refresh);
          ably.connection.on(onState);
          onState();
          stop = () => {
            ch.unsubscribe("update", refresh);
            ably.connection.off(onState);
          };
        })
        .catch(() => pollEvery(seconds));
    }
    return () => {
      cancelled = true;
      stop();
      clearInterval(timer);
      clearTimeout(debounce);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router, seconds, channel]);
  return null;
}
