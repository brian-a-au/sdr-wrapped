/**
 * The calendar date of a model time in a time zone.
 *
 * A model time is a moment, an ISO text in UTC that ends in "Z", or a time as the file writes it,
 * with no "Z" (see src/read/time.ts). A moment falls on the date it has in the zone. A time as
 * written keeps its own digits in every zone, since the page cannot tell which moment it was.
 *
 * It imports only compare.ts and time.ts, which import no card, so the readers and the cards can both use it.
 */
import { byCodeUnit } from "./compare.ts";
import { digitsOf } from "./time.ts";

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

const MS_IN_DAY = 86_400_000;
/** The moments whose date is worked out from the zone's offset. The readers take no time from outside these years. */
const FIRST_BY_OFFSET = Date.UTC(1990, 0, 1);
const END_BY_OFFSET = Date.UTC(2101, 0, 1);

/** For each zone, what it adds to UTC at the start of a UTC day, in milliseconds. A day is counted from 1970. */
const offsets = new Map<string, (day: number) => number>();

/** Asks the formatter once for each day, since asking it is the slow part. */
function offsetsOf(zone: string): (day: number) => number {
  const kept = offsets.get(zone);
  if (kept) return kept;
  const formatter = new Intl.DateTimeFormat("en-US", {
    // The name from formatterOf, so a zone the browser does not know counts as "UTC" here too.
    timeZone: formatterOf(zone).resolvedOptions().timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  const byDay = new Map<number, number>();
  const offsetAt = (day: number): number => {
    let offset = byDay.get(day);
    if (offset === undefined) {
      const start = day * MS_IN_DAY;
      const parts = new Map(formatter.formatToParts(start).map((part) => [part.type, Number(part.value)]));
      const part = (type: Intl.DateTimeFormatPartTypes) => parts.get(type) ?? Number.NaN;
      offset = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second")) - start;
      byDay.set(day, offset);
    }
    return offset;
  };
  offsets.set(zone, offsetAt);
  return offsetAt;
}

/**
 * The date of a moment from the zone's offset, or null when the formatter must say. With one offset
 * at both ends of a UTC day, the zone changed nothing inside it: no zone changes twice in one day.
 */
function dateByOffset(moment: number, zone: string): LocalDate | null {
  if (moment < FIRST_BY_OFFSET || moment >= END_BY_OFFSET) return null;
  const offsetAt = offsetsOf(zone);
  const day = Math.floor(moment / MS_IN_DAY);
  const offset = offsetAt(day);
  // An offset that is not a number equals nothing, so the formatter then says.
  if (offset !== offsetAt(day + 1)) return null;
  const local = new Date(moment + offset);
  return dateOf(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate(), fromMonday(local.getUTCDay()));
}

/** A weekday counted from Sunday, as getUTCDay does, counted from Monday. */
function fromMonday(sundayFirst: number): number {
  return (sundayFirst - MONDAY + DAYS_IN_WEEK) % DAYS_IN_WEEK;
}

/**
 * The date of a time as written, from its own digits. A text that is not a time gives January 1,
 * 1970, so that localDate never throws. No reader lets such a text into the model.
 */
function writtenDate(time: string): LocalDate {
  const match = DATE.exec(time);
  const [year, month, day] = match ? [Number(match[1]), Number(match[2]), Number(match[3])] : [1970, 1, 1];
  return dateOf(year, month, day, fromMonday(new Date(Date.UTC(year, month - 1, day)).getUTCDay()));
}

/**
 * The calendar date of a model time in a zone: for a moment, its date in the zone, and for a
 * time as written, its own digits, whatever the zone. It never throws.
 */
export function localDate(time: string, zone: string): LocalDate {
  if (!time.endsWith("Z")) return writtenDate(time);
  const moment = new Date(time);
  if (Number.isNaN(moment.getTime())) return writtenDate(time);
  const byOffset = dateByOffset(moment.getTime(), zone);
  if (byOffset) return byOffset;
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

/** Cuts each time once, in one zone, since cutting is the slow part. */
export function cutIn(zone: string): (time: string) => LocalDate {
  const dates = new Map<string, LocalDate>();
  return (time) => {
    let date = dates.get(time);
    if (!date) {
      date = localDate(time, zone);
      dates.set(time, date);
    }
    return date;
  };
}

/**
 * Compares two model times by their dates in the zone, and by their digits when the dates are level.
 * The model orders its times by their digits alone. A time as written and a moment a few hours apart
 * can then be in one order by digits and in the other by date, so whatever shows a first and a last
 * day takes them in this order. With times all of one kind, it is the order of the digits.
 * `cut` gives the date of a time in the zone, e.g., from cutIn.
 */
export function byDate(cut: (time: string) => LocalDate): (a: string, b: string) => number {
  return (a, b) => byCodeUnit(cut(a).key, cut(b).key) || byCodeUnit(digitsOf(a), digitsOf(b));
}

/** True when two dates are one calendar day. */
export function sameDate(a: LocalDate, b: LocalDate): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}
