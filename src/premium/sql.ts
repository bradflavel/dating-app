import { sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { premiumSubscriptions } from "@/db/schema";
import { PREMIUM_STATUSES } from "./status";

/**
 * "This person has Premium", as SQL, for rules that live inside a query (ADR 0028). The
 * same statuses as hasPremium() in src/premium/data.ts.
 */
export function premiumActive(userId: SQLWrapper): SQL {
  const statuses = sql.join(
    PREMIUM_STATUSES.map((s) => sql`${s}`),
    sql`, `,
  );
  return sql`exists (select 1 from ${premiumSubscriptions} ps where ps.user_id = ${userId} and ps.status in (${statuses}))`;
}
