/**
 * Makes TLS certificate checking explicit on a Postgres connection string.
 *
 * node-postgres currently treats sslmode=require/prefer/verify-ca as verify-full (full
 * certificate and hostname verification), but its next major version will switch to
 * libpq's weaker meaning, where `require` encrypts without verifying the server. Neon's
 * connection strings use sslmode=require, so they're upgraded to verify-full here. An
 * upgrade can then never silently weaken verification. Neon's certificates are publicly
 * trusted, so verify-full works without extra configuration.
 *
 * Strings without TLS (sslmode absent or `disable`, e.g. local test databases) are
 * left unchanged. Kept free of imports so the migrate script can use it on plain Node.
 */
const UPGRADE = new Set(["prefer", "require", "verify-ca"]);

export function withStrictTls(connectionString: string): string {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return connectionString; // Let the driver report the malformed string.
  }
  const mode = url.searchParams.get("sslmode");
  if (mode && UPGRADE.has(mode)) url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}
