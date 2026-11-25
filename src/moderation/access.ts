import "server-only";
import { notFound } from "next/navigation";
import { requireUser, type CurrentUser } from "@/auth/session";
import { isModerator } from "./moderators";

export { isModerator };

/**
 * The one check every moderation page and action goes through (ADR 0024). For anyone who
 * isn't a moderator, the moderation pages don't exist.
 */
export async function requireModerator(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!isModerator(user.email)) notFound();
  return user;
}
