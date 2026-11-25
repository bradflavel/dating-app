/**
 * Makes a web push signing key pair (P-256) with the platform's built-in cryptography, in
 * the base64url format web push expects (ADR 0026). Runs in the browser, on the
 * moderator's push keys page, so the private key never passes through the server.
 */
const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export async function makePushKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ]);
  const publicKey = base64url(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  if (!jwk.d) throw new Error("The browser didn't export the private key.");
  return { publicKey, privateKey: jwk.d };
}
