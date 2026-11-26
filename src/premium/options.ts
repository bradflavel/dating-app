/**
 * What Premium includes and what never costs anything (ADR 0013). The Premium page shows
 * both lists, so they're kept here, next to each other.
 */
export const PREMIUM_FEATURES = [
  { label: "Unlimited likes", detail: "No daily limit. Everyone has 250 a day for free." },
  { label: "See who likes you", detail: "And like them back straight away." },
  { label: "Undo a pass", detail: "Coming soon" },
  { label: "Travel mode", detail: "Coming soon: search another city before you visit." },
  { label: "Saved searches with alerts", detail: "Coming soon" },
] as const;

export const ALWAYS_FREE = [
  "Every filter, including dealbreakers",
  "Messaging your matches",
  "Blocking, reporting and closing chats politely",
  "Seeing your matches",
] as const;
