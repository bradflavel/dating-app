"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { shareContact } from "@/chat/actions";
import { ContactIcon, XIcon } from "@/components/icons";
import { InfoTip } from "@/components/ui/info-tip";
import { CONTACTS, SHARE_AFTER_MESSAGES, type SavedContact } from "@/contacts/options";
import { useScrollToLatest } from "./chat-shell";

/**
 * The contact button beside the message box (ADR 0040). It opens a short list of your
 * saved details; tapping one shares it as a card. Before you've each sent a few messages
 * it says why it can't yet.
 */
export function ShareContact({
  otherId,
  name,
  allowed,
  contacts,
}: {
  otherId: string;
  name: string;
  allowed: boolean;
  contacts: SavedContact[];
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const scrollToLatest = useScrollToLatest();

  function share(contact: SavedContact) {
    setError(null);
    startTransition(async () => {
      const result = await shareContact(otherId, contact.kind);
      if (result.error) setError(result.error);
      else {
        setOpen(false);
        requestAnimationFrame(() => scrollToLatest());
      }
    });
  }

  return (
    <>
      <button
        type="button"
        aria-label="Share contact details"
        aria-expanded={open}
        aria-controls="share-contact"
        onClick={() => {
          setOpen((o) => !o);
          setError(null);
        }}
        className={`flex size-11 shrink-0 items-center justify-center rounded-full ${open ? "bg-brand-subtle text-fg-brand" : "text-fg-muted"}`}
      >
        <ContactIcon size={22} />
      </button>
      {open && (
        <div
          id="share-contact"
          className="bg-surface border-border absolute inset-x-4 bottom-full z-20 mb-2 flex flex-col gap-3 rounded-2xl border p-4 shadow-lg"
        >
          <div className="flex items-center gap-1.5">
            <p className="text-heading-s text-fg flex-1 font-semibold">Share with {name}</p>
            <button
              type="button"
              aria-label="Close"
              onClick={() => setOpen(false)}
              className="text-fg-muted -m-2 p-2"
            >
              <XIcon size={20} />
            </button>
          </div>

          {!allowed ? (
            <p className="text-body-s text-fg-muted">
              You can share contact details once you&rsquo;ve each sent {SHARE_AFTER_MESSAGES}{" "}
              messages.
            </p>
          ) : contacts.length === 0 ? (
            <Link href="/contacts" className="text-fg-brand text-body-m font-semibold">
              Add your contact details
            </Link>
          ) : (
            <>
              <p className="text-body-s text-fg-muted flex items-center gap-1">
                Only share when you&rsquo;re ready.
                <InfoTip id="share-contact-tip" label="About sharing contact details">
                  Once {name} has it, they can reach you outside the app, where blocking and
                  reporting here can&rsquo;t help. A shared card can&rsquo;t be unsent.
                </InfoTip>
              </p>
              <ul className="flex flex-col gap-2">
                {contacts.map((c) => (
                  <li key={c.kind}>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => share(c)}
                      className="border-border-strong text-fg flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left disabled:opacity-50"
                    >
                      <span className="text-base font-semibold">{CONTACTS[c.kind].label}</span>
                      <span className="text-body-s text-fg-muted min-w-0 flex-1 truncate text-right">
                        {CONTACTS[c.kind].show(c.value)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <Link href="/contacts" className="text-fg-brand text-body-s font-semibold">
                Edit contact details
              </Link>
            </>
          )}
          {error && (
            <p role="alert" className="text-fg-danger text-body-s">
              {error}
            </p>
          )}
        </div>
      )}
    </>
  );
}
