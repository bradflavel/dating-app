"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/auth/session";
import { saveContactDetails } from "./data";
import { CONTACT_KINDS, CONTACTS, type ContactKind } from "./options";

export type ContactsState = {
  saved?: boolean;
  error?: string;
  errors?: Partial<Record<ContactKind, string>>;
  /** What was typed, so a mistake doesn't clear the form. */
  values?: Partial<Record<ContactKind, string>>;
};

const field = z.string().max(200).optional();
const contactsInput = z.object(
  Object.fromEntries(CONTACT_KINDS.map((k) => [k, field])) as Record<ContactKind, typeof field>,
);

/** Saves the Contact details form (ADR 0040). Each entry is checked in the data layer. */
export async function saveContacts(_: ContactsState, formData: FormData): Promise<ContactsState> {
  const user = await requireUser();
  const raw = Object.fromEntries(
    CONTACT_KINDS.map((k) => [k, String(formData.get(k) ?? "")]),
  ) as Record<ContactKind, string>;
  const parsed = contactsInput.safeParse(raw);
  if (!parsed.success) {
    return { error: "Keep each one shorter.", values: raw };
  }
  const { invalid } = await saveContactDetails(user.id, parsed.data);
  if (invalid.length > 0) {
    return {
      values: raw,
      errors: Object.fromEntries(
        invalid.map((k) => [
          k,
          `That doesn't look like a ${CONTACTS[k].label} ${k === "whatsapp" || k === "phone" ? "number" : "username"}. ${CONTACTS[k].hint}`,
        ]),
      ),
    };
  }
  refresh();
  return { saved: true };
}
