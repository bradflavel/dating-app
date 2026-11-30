/**
 * Removes characters people can't see from text other people will read (messages, report
 * details): control characters, and invisible formatting such as right-to-left overrides
 * (which can make text display differently from what it says) and zero-width spaces
 * (which can make a message look empty or dodge a length rule). Line breaks and tabs are
 * kept, and so are the joiners that emoji and some scripts need.
 */
const INVISIBLE = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]|(?![‌‍])\p{Cf}/gu;

export function withoutInvisible(text: string): string {
  return text.replace(INVISIBLE, "");
}

/**
 * Tidies a bio: invisible characters removed, trailing spaces trimmed from each line,
 * and no more than one blank line in a row, so a bio can't push a profile out of shape.
 */
export function cleanBio(text: string): string {
  return withoutInvisible(text.replace(/\r\n?/g, "\n"))
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
