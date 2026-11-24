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

/**
 * Which Neon database a connection string points at, for build logs: the endpoint ID
 * (e.g. "ep-cool-darkness-123456"), which differs for every Neon branch. It's part of the
 * hostname and useless without the password, so it's safe to log, and it shows whether a
 * preview deployment got its own database branch (ADR 0016). Never returns credentials.
 */
export function databaseEndpoint(connectionString: string): string {
  let host: string;
  try {
    host = new URL(connectionString).hostname;
  } catch {
    return "unknown (unparseable connection string)";
  }
  const first = host.split(".")[0] ?? "";
  return /^ep-[a-z0-9-]+$/.test(first) ? first.replace(/-pooler$/, "") : "not a Neon host";
}
