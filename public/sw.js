// Service worker (ADR 0026): shows push notifications and opens the right screen when
// one is tapped. It deliberately caches nothing, so the app never shows stale data.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  // Every push must show a notification: Safari stops delivering to sites that don't.
  event.waitUntil(
    self.registration.showNotification(data.title || "Dating App", {
      body: data.body || "",
      tag: data.tag,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: samePath(data.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(samePath(event.notification.data?.url), self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const w of windows) {
        if (new URL(w.url).origin === self.location.origin) {
          await w.focus();
          return w.navigate(target);
        }
      }
      return self.clients.openWindow(target);
    })(),
  );
});

/**
 * Only ever a path on this site, so a notification can't send someone elsewhere. A value
 * like "//elsewhere.example" starts with "/" but points off-site, so the result is checked.
 */
function samePath(url) {
  if (typeof url !== "string" || !url.startsWith("/")) return "/";
  try {
    const resolved = new URL(url, self.location.origin);
    return resolved.origin === self.location.origin
      ? resolved.pathname + resolved.search + resolved.hash
      : "/";
  } catch {
    return "/";
  }
}
