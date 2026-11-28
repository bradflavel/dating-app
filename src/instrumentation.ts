/**
 * Runs once when a server instance starts (Next.js instrumentation). Installs log
 * redaction before anything can be logged, so query values never reach the logs.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { installLogRedaction } = await import("./logging/redact");
    installLogRedaction();
  }
}
