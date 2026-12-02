import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { BackLink } from "@/components/ui/back-link";
import { getContactDetails } from "@/contacts/data";
import { SHARE_AFTER_MESSAGES } from "@/contacts/options";
import { ContactsForm } from "./contacts-form";

export const metadata: Metadata = { title: "Contact details" };

/** Saved contact details to share in chats (ADR 0040). */
export default function ContactsPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-6 pt-4 pb-10">
      <div>
        <BackLink fallback="/home" />
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-display-l text-fg font-semibold">Contact details</h1>
        <p className="text-body-m text-fg-muted">
          Never on your profile. You choose who gets them, in a chat, once you&rsquo;ve each sent{" "}
          {SHARE_AFTER_MESSAGES} messages.
        </p>
      </div>
      <Suspense fallback={<p className="text-body-m text-fg-muted">Loading…</p>}>
        <Contacts />
      </Suspense>
    </main>
  );
}

async function Contacts() {
  const user = await requireUser();
  const saved = await getContactDetails(user.id);
  return <ContactsForm saved={Object.fromEntries(saved.map((c) => [c.kind, c.value]))} />;
}
