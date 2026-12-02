/**
 * What Premium includes and what never costs anything (ADR 0013). The Premium page shows
 * both lists, so they're kept here, next to each other.
 */
export const PREMIUM_FEATURES = [
  {
    label: "Unlimited likes",
    detail: "No daily limit. Everyone has 250 a day for free.",
    href: null,
  },
  { label: "See who likes you", detail: "And like them back straight away.", href: "/likes" },
  { label: "Undo a pass", detail: "Changed your mind? Bring them back.", href: null },
  { label: "Travel mode", detail: "Search another city before you visit.", href: "/location" },
  {
    label: "Saved searches with alerts",
    detail: "Switch between searches in one tap, and hear when new people fit.",
    href: "/searches",
  },
] as const;

export const ALWAYS_FREE = [
  "Every filter, including dealbreakers",
  "Messaging your matches",
  "Blocking, reporting and closing chats politely",
  "Seeing your matches",
] as const;
