import "server-only";
import { after } from "next/server";

/**
 * Runs a notification task after the response has been sent, so sending a message never
 * waits on Ably or a push service (ADR 0026). Outside a request (tests, scripts), it runs
 * straight away. Failures are logged and never reach the person who acted: their message
 * is already saved, and the other person will see it next time they look.
 */
export async function deliver(task: () => Promise<void>): Promise<void> {
  const safe = () =>
    task().catch((error: unknown) =>
      // The name only: a database error's message would include ids and query values.
      console.error("Notification failed:", error instanceof Error ? error.name : "unknown"),
    );
  try {
    after(safe);
  } catch {
    await safe();
  }
}
