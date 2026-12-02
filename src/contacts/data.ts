import "server-only";
import { and, eq, notInArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { contactDetails } from "@/db/schema";
import { CONTACT_KINDS, CONTACTS, type ContactKind, type SavedContact } from "./options";

/**
 * Saved contact details (ADR 0040). Only ever read for their owner: on the Contact details
 * page, and when they share one in a chat. Never part of a profile.
 */

export class ContactError extends Error {}

/** Someone's saved details, in the fixed app order. */
export async function getContactDetails(userId: string): Promise<SavedContact[]> {
  const rows = await getDb()
    .select({ kind: contactDetails.kind, value: contactDetails.value })
    .from(contactDetails)
    .where(eq(contactDetails.userId, userId));
  return CONTACT_KINDS.flatMap((kind) => rows.filter((r) => r.kind === kind));
}

/**
 * Replaces someone's saved details with these. A blank entry removes that app. Each entry
 * is checked here, so nothing unchecked is ever stored.
 *
 * @returns the apps whose entry wasn't valid, or nothing saved if there are any
 */
export async function saveContactDetails(
  userId: string,
  input: Partial<Record<ContactKind, string>>,
): Promise<{ invalid: ContactKind[] }> {
  const keep: SavedContact[] = [];
  const invalid: ContactKind[] = [];
  for (const kind of CONTACT_KINDS) {
    const raw = input[kind]?.trim();
    if (!raw) continue;
    const value = CONTACTS[kind].parse(raw);
    if (value) keep.push({ kind, value });
    else invalid.push(kind);
  }
  if (invalid.length > 0) return { invalid };

  await getDb().transaction(async (tx) => {
    const kinds = keep.map((c) => c.kind);
    await tx
      .delete(contactDetails)
      .where(
        and(
          eq(contactDetails.userId, userId),
          kinds.length > 0 ? notInArray(contactDetails.kind, kinds) : undefined,
        ),
      );
    for (const c of keep) {
      await tx
        .insert(contactDetails)
        .values({ userId, ...c })
        .onConflictDoUpdate({
          target: [contactDetails.userId, contactDetails.kind],
          set: { value: c.value, updatedAt: new Date() },
        });
    }
  });
  return { invalid: [] };
}

/** One saved detail, for sharing. Read inside the sender's transaction. */
export async function savedContact(
  db: Pick<ReturnType<typeof getDb>, "select">,
  userId: string,
  kind: ContactKind,
): Promise<string | null> {
  const [row] = await db
    .select({ value: contactDetails.value })
    .from(contactDetails)
    .where(and(eq(contactDetails.userId, userId), eq(contactDetails.kind, kind)));
  return row?.value ?? null;
}
