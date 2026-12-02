/**
 * Contact sharing (ADR 0040): the apps someone can share, how each is written, and the
 * link a shared card opens. Shared by the server (checking what's saved and sent) and the
 * browser (the form and the card), so it has no server-only imports.
 */

export const CONTACT_KINDS = ["instagram", "whatsapp", "telegram", "snapchat", "phone"] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];

/**
 * How many messages each person must have sent in a chat before either can share contact
 * details. Moving off the app is where scams and pressure start, so it waits until there's
 * been a real back-and-forth.
 */
export const SHARE_AFTER_MESSAGES = 3;

type KindInfo = {
  label: string;
  /** "Open in …" on the card. */
  app: string;
  placeholder: string;
  hint: string;
  /** Turns what someone typed into the stored form, or null if it isn't valid. */
  parse: (input: string) => string | null;
  /** Shown on cards and in text copies: "@name" or "+61 …". */
  show: (value: string) => string;
  link: (value: string) => string;
};

/**
 * A username, taken from "@name", "name" or a pasted profile link
 * ("https://instagram.com/name/"), then checked against the app's own rules.
 */
const username =
  (hosts: string[], pattern: RegExp) =>
  (input: string): string | null => {
    let value = input.trim();
    for (const host of hosts) {
      const at = value.toLowerCase().indexOf(`${host}/`);
      if (at !== -1) value = value.slice(at + host.length + 1);
    }
    value = value
      .replace(/^@/, "")
      .replace(/[/?#].*$/, "")
      .trim();
    return pattern.test(value) ? value : null;
  };

/**
 * An international number: "+" (or "00") and the country code, then 8 to 15 digits in all.
 * Kept with the spacing it was typed with, so it's easy to read; dashes, dots and
 * brackets become spaces. A country code is required because the people you match with
 * can be anywhere, and WhatsApp links need one.
 */
export function parsePhone(input: string): string | null {
  const spaced = input
    .trim()
    .replace(/[-.()]/g, " ")
    .replace(/^00/, "+")
    .replace(/^\+\s+/, "+")
    .replace(/\s+/g, " ")
    .trim();
  if (!/^\+[\d ]+$/.test(spaced)) return null;
  const digits = spaced.replace(/\D/g, "");
  if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
  return spaced;
}

/** Just the digits of a stored number, for links. */
const digitsOf = (phone: string) => phone.replace(/\D/g, "");

export const CONTACTS: Record<ContactKind, KindInfo> = {
  instagram: {
    label: "Instagram",
    app: "Instagram",
    placeholder: "@username",
    hint: "Your username or profile link.",
    // Letters, numbers, full stops and underscores, up to 30.
    parse: username(["instagram.com"], /^(?!.*\.\.)(?!\.)(?!.*\.$)[A-Za-z0-9._]{1,30}$/),
    show: (v) => `@${v}`,
    link: (v) => `https://instagram.com/${encodeURIComponent(v)}`,
  },
  whatsapp: {
    label: "WhatsApp",
    app: "WhatsApp",
    placeholder: "+61 400 000 000",
    hint: "Your number with the country code.",
    parse: parsePhone,
    show: (v) => v,
    link: (v) => `https://wa.me/${digitsOf(v)}`,
  },
  telegram: {
    label: "Telegram",
    app: "Telegram",
    placeholder: "@username",
    hint: "Your username or t.me link.",
    // 5 to 32 letters, numbers and underscores, starting with a letter.
    parse: username(["t.me", "telegram.me"], /^[A-Za-z][A-Za-z0-9_]{4,31}$/),
    show: (v) => `@${v}`,
    link: (v) => `https://t.me/${encodeURIComponent(v)}`,
  },
  snapchat: {
    label: "Snapchat",
    app: "Snapchat",
    placeholder: "username",
    hint: "Your username.",
    // 3 to 15 letters, numbers, full stops, dashes and underscores, starting with a letter.
    parse: username(["snapchat.com/add"], /^[A-Za-z][A-Za-z0-9._-]{2,14}$/),
    show: (v) => v,
    link: (v) => `https://snapchat.com/add/${encodeURIComponent(v)}`,
  },
  phone: {
    label: "Phone",
    app: "Phone",
    placeholder: "+61 400 000 000",
    hint: "For calls and texts, with the country code.",
    parse: parsePhone,
    show: (v) => v,
    link: (v) => `tel:+${digitsOf(v)}`,
  },
};

/** How a shared contact reads as plain text: in previews, copies, reports and moderation. */
export function contactText(kind: ContactKind, value: string): string {
  return `${CONTACTS[kind].label}: ${CONTACTS[kind].show(value)}`;
}

export type SavedContact = { kind: ContactKind; value: string };
