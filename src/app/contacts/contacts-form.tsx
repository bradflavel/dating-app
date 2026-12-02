"use client";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/components/ui/use-form-action";
import { saveContacts, type ContactsState } from "@/contacts/actions";
import { CONTACT_KINDS, CONTACTS, type ContactKind } from "@/contacts/options";

export function ContactsForm({ saved }: { saved: Partial<Record<ContactKind, string>> }) {
  const { state, pending, onSubmit } = useFormAction<ContactsState>(saveContacts, {});
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      {CONTACT_KINDS.map((kind) => {
        const info = CONTACTS[kind];
        const value = state.values?.[kind] ?? (saved[kind] ? info.show(saved[kind]) : "");
        return (
          <Field
            // Re-mounted after each save, so the boxes show what was stored.
            key={`${kind}-${value}`}
            name={kind}
            label={info.label}
            defaultValue={value}
            placeholder={info.placeholder}
            hint={state.errors?.[kind] ? undefined : info.hint}
            error={state.errors?.[kind]}
            autoComplete={kind === "whatsapp" || kind === "phone" ? "tel" : "off"}
            inputMode={kind === "whatsapp" || kind === "phone" ? "tel" : "text"}
            autoCapitalize="none"
            spellCheck={false}
            maxLength={100}
          />
        );
      })}
      {state.error && (
        <p role="alert" className="text-fg-danger text-body-s">
          {state.error}
        </p>
      )}
      {state.saved && (
        <p role="status" className="text-fg-success text-body-s">
          Saved
        </p>
      )}
      <SubmitButton pending={pending}>Save</SubmitButton>
    </form>
  );
}
