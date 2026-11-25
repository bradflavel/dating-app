import { sql, type SQLWrapper } from "drizzle-orm";
import { blocks, suspensions } from "@/db/schema";

/**
 * SQL used by the visibility rule (src/discovery/data.ts) and the chat list, so a block
 * or suspension hides people everywhere at once (ADR 0024).
 */

/** Either person has blocked the other. Who blocked whom never changes what's hidden. */
export const blockedBetween = (a: SQLWrapper, b: SQLWrapper) => sql`exists (
  select 1 from ${blocks} bl
  where (bl.blocker_id = ${a} and bl.blocked_id = ${b})
     or (bl.blocker_id = ${b} and bl.blocked_id = ${a}))`;

/** The account has been suspended by a moderator. */
export const suspended = (userId: SQLWrapper) =>
  sql`exists (select 1 from ${suspensions} su where su.user_id = ${userId})`;
