/**
 * Which push endpoints the server will send to (ADR 0026). A subscription is just a URL
 * the browser gives us, and the server POSTs to it, so an unchecked URL would let anyone
 * make the server send requests to arbitrary hosts (server-side request forgery). Only
 * the browser vendors' push services are accepted.
 */
const PUSH_SERVICE_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge (Android), Samsung
  /^updates\.push\.services\.mozilla\.com$/, // Firefox
  /^web\.push\.apple\.com$/, // Safari, including iPhone Home Screen apps
  /^[a-z0-9-]+\.notify\.windows\.com$/, // Edge on Windows
];

export function isPushEndpoint(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    url.port === "" &&
    url.username === "" &&
    url.password === "" &&
    PUSH_SERVICE_HOSTS.some((host) => host.test(url.hostname))
  );
}
