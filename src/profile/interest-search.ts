/** Lower-cases and strips accents so "cafe" finds "Café". */
function normalise(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

/**
 * Whether an interest matches what someone typed in the search box. Matches the label or
 * the category, so "music" shows the whole Music group.
 */
export function interestMatches(query: string, label: string, category: string): boolean {
  const q = normalise(query);
  if (!q) return true;
  return normalise(label).includes(q) || normalise(category).includes(q);
}
