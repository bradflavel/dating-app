"use client";
import { useSyncExternalStore } from "react";

const STYLES = {
  /** "29 Dec" or "Dec 29" */
  short: { day: "numeric", month: "short" },
  /** "1 December" or "December 1" */
  long: { day: "numeric", month: "long" },
  /** "1 December 2026" or "December 1, 2026" */
  full: { day: "numeric", month: "long", year: "numeric" },
  /** "29 Dec 2026, 9:17 am" or "Dec 29, 2026, 9:17 AM" */
  dateTime: { dateStyle: "medium", timeStyle: "short" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

const subscribe = () => () => {};

/**
 * A date in the viewer's own language, region and time zone. The server doesn't know
 * those, so the date is filled in by the browser and is empty on the server render.
 * `calendarDate` is for dates without a time, such as birthdays, which must not shift
 * with the time zone.
 */
export function LocalDate({
  iso,
  style,
  calendarDate = false,
}: {
  iso: string;
  style: keyof typeof STYLES;
  calendarDate?: boolean;
}) {
  const inBrowser = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const date = new Date(calendarDate ? `${iso.slice(0, 10)}T00:00:00Z` : iso);
  return (
    <time dateTime={iso}>
      {inBrowser &&
        date.toLocaleString([], { ...STYLES[style], ...(calendarDate && { timeZone: "UTC" }) })}
    </time>
  );
}
