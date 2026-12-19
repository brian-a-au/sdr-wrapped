/**
 * The calendar date of a model time in a time zone.
 *
 * A model time is a moment, an ISO text in UTC that ends in "Z", or a time as the file writes it,
 * with no "Z" (see src/read/time.ts). A moment falls on the date it has in the zone. A time as
 * written keeps its own digits in every zone, since the page cannot tell which moment it was.
 *
 * This file imports nothing, so the readers and the cards can both use it.
 */

export interface LocalDate {
  year: number;
  /** 1 for January to 12 for December. */
  month: number;
  day: number;
  /** 0 for Monday to 6 for Sunday, as the busiest day card orders them. */
  weekday: number;
  /** "YYYY-MM-DD". */
  key: string;
}

/** The weekdays as the formatter writes them, Monday first. */
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAYS_IN_WEEK = 7;
/** getUTCDay counts from Sunday. */
const MONDAY = 1;

/** The digits of a date at the start of a model time. */
const DATE = /^(\d{4})-(\d{2})-(\d{2})/;

/** One formatter for each zone, since making one is the slow part. */
const formatters = new Map<string, Intl.DateTimeFormat>();

/** A zone the browser does not know, and an empty zone, count as "UTC". */
function formatterOf(zone: string): Intl.DateTimeFormat {
  const kept = formatters.get(zone);
  if (kept) return kept;
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = formatFor(zone);
  } catch {
    // Intl throws a RangeError for a zone it does not know.
    formatter = formatterOf("UTC");
  }
  formatters.set(zone, formatter);
  return formatter;
}

/** No hour is asked for, so no hour cycle applies. */
function formatFor(timeZone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" });
}

function dateOf(year: number, month: number, day: number, weekday: number): LocalDate {
  const key = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { year, month, day, weekday, key };
}

/**
 * The date of a time as written, from its own digits. A text that is not a time gives January 1,
 * 1970, so that localDate never throws. No reader lets such a text into the model.
 */
function writtenDate(time: string): LocalDate {
  const match = DATE.exec(time);
  const [year, month, day] = match ? [Number(match[1]), Number(match[2]), Number(match[3])] : [1970, 1, 1];
  const sundayFirst = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return dateOf(year, month, day, (sundayFirst - MONDAY + DAYS_IN_WEEK) % DAYS_IN_WEEK);
}

/**
 * The calendar date of a model time in a zone: for a moment, its date in the zone, and for a
 * time as written, its own digits, whatever the zone. It never throws.
 */
export function localDate(time: string, zone: string): LocalDate {
  if (!time.endsWith("Z")) return writtenDate(time);
  const moment = new Date(time);
  if (Number.isNaN(moment.getTime())) return writtenDate(time);
  const parts = new Map(
    formatterOf(zone)
      .formatToParts(moment)
      .map((part) => [part.type, part.value]),
  );
  return dateOf(
    Number(parts.get("year")),
    Number(parts.get("month")),
    Number(parts.get("day")),
    // The formatter always gives a weekday. Were it missing, the weekday would be Monday.
    Math.max(0, WEEKDAYS.indexOf(parts.get("weekday") ?? "")),
  );
}
