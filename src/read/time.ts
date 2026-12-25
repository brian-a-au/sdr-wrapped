/**
 * Reads a time from a file. The page takes every time from inside a file, never from its name.
 *
 * It reads ISO 8601 with "T" or a space, with or without seconds and fractions, with "Z", a
 * numeric offset, or no zone, and a date alone. cja_auto_sdr writes its time as local time with
 * a zone name after it, e.g., "2026-03-28 06:00:00 PDT", so a short list of zone names is read
 * too. It is the list sdr-grader uses. Names that mean more than one zone, such as CST and IST,
 * are left out. On Windows the name is long, e.g., "Pacific Daylight Time", and can be in the
 * language of the computer. "Coordinated Universal Time" is read as UTC, and "UTC" or "GMT" with
 * an offset after it, e.g., "UTC+02:00", is read with that offset.
 *
 * A time with a zone the page knows becomes a moment: an ISO text in UTC that ends in "Z". A time
 * with no zone, a date alone, and a time with a zone name the page does not know are kept as the
 * file writes them: the same ISO text with no "Z", e.g., "2026-03-28T06:00:00.000". The page
 * cannot tell which moment such a time was, so it never moves it to another zone. The name it did
 * not know is kept for a note.
 *
 * Never give a model time to new Date or Date.parse outside this file and zone.ts: a
 * text with no "Z" would be read in the zone of the computer.
 */

import { MAX_ZONE } from "./limits.ts";

const ZONE_HOURS: Readonly<Record<string, number>> = {
  UTC: 0,
  GMT: 0,
  PST: -8,
  PDT: -7,
  MST: -7,
  MDT: -6,
  EST: -5,
  EDT: -4,
  CET: 1,
  CEST: 2,
  EET: 2,
  EEST: 3,
};

/** No snapshot, segment or grade is from before 1990 or after 2100. */
const FIRST_YEAR = 1990;
const LAST_YEAR = 2100;

/** A zone name starts with a letter, then holds letters of any language, digits, spaces and a few marks. */
const TIME =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?\s*(Z|[+-]\d{2}(?::?\d{2})?|\p{L}[\p{L}\p{N} .,'()+_/:-]*)?$/u;

/** A short zone name, e.g., "PDT", is looked up in ZONE_HOURS. */
const SHORT_ZONE = /^[A-Za-z]{2,5}$/;

/** An offset alone, e.g., "+02:00" or "-0800". */
const OFFSET = /^([+-])(\d{2})(?::?(\d{2}))?$/;

/** UTC or GMT with an offset right after it, e.g., "UTC+2" or "GMT-08:00". */
const NAMED_OFFSET = /^(?:UTC|GMT)([+-])(\d{1,2})(?::?(\d{2}))?$/i;

/** The long name of UTC, as Windows writes it on a computer set to UTC. */
const UTC_LONG_NAME = "coordinated universal time";

export interface ParsedTime {
  /**
   * A moment in UTC, e.g., "2026-03-28T13:00:00.000Z", or a time as the file writes it, with no
   * "Z", e.g., "2026-03-28T06:00:00.000", when the file gives no zone the page knows.
   */
  iso: string;
  /** A zone name the page does not know. The time was then kept as the file writes it. */
  zoneGuessed: string | null;
}

/**
 * The digits of a model time, with no "Z". A moment and a time as written with the same digits
 * give the same text, so they are one key and sort as one.
 */
export function digitsOf(time: string): string {
  return time.endsWith("Z") ? time.slice(0, -1) : time;
}

/** True for a time as the file writes it, with no "Z". No zone moves its day. */
export function isWritten(time: string): boolean {
  return !time.endsWith("Z");
}

/** The milliseconds of a model time, read from its digits as if they were UTC. Only for the gap between two times. */
export function millisOf(time: string): number {
  return Date.parse(`${digitsOf(time)}Z`);
}

/** The minutes to take from the local time to get UTC, or null for an offset no zone has. */
function offsetMinutes(match: RegExpExecArray): number | null {
  const sign = match[1] === "-" ? -1 : 1;
  const hours = Number(match[2]);
  const minutes = Number(match[3] ?? 0);
  if (hours > 14 || minutes > 59) return null;
  return sign * (hours * 60 + minutes);
}

/**
 * The shape most files write: UTC, to the second or the millisecond, on a day that every month has.
 * Such a time needs no check of its month's length and no zone, so it is read from its digits alone.
 */
const USUAL = /^(?:199\d|20\d\d)-(?:0[1-9]|1[0-2])-(?:0[1-9]|1\d|2[0-8])T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{3})?(?:Z|\+00:00)$/;
const TO_SECOND = "2026-03-28T13:00:00".length;
const TO_MILLISECOND = "2026-03-28T13:00:00.000".length;

export function parseTimestamp(text: string): ParsedTime | null {
  const trimmed = text.trim();
  if (USUAL.test(trimmed)) {
    // join gives one flat text. A sum of texts would keep its parts in memory, for every date of the model.
    const parts = trimmed[TO_SECOND] === "." ? [trimmed.slice(0, TO_MILLISECOND), "Z"] : [trimmed.slice(0, TO_SECOND), ".000Z"];
    return { iso: parts.join(""), zoneGuessed: null };
  }
  const match = TIME.exec(trimmed);
  if (!match) return null;
  const part = (group: number) => Number(match[group] ?? 0);
  const [year, month, day, hour, minute, second] = [part(1), part(2), part(3), part(4), part(5), part(6)];
  const millisecond = Number((match[7] ?? "").slice(0, 3).padEnd(3, "0"));
  if (year < FIRST_YEAR || year > LAST_YEAR || hour > 23 || minute > 59 || second > 59) return null;

  const local = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
  const check = new Date(local);
  // Date.UTC rolls a day that the month does not have into the next month, e.g., February 30.
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;

  const zone = match[8];
  // Null while the zone is not known, and then the time is kept as the file writes it.
  let minutesAhead: number | null = null;
  let zoneGuessed: string | null = null;
  const offset = zone ? OFFSET.exec(zone) : null;
  if (offset) {
    const minutes = offsetMinutes(offset);
    if (minutes === null) return null;
    minutesAhead = minutes;
  } else if (zone && SHORT_ZONE.test(zone)) {
    const hours = ZONE_HOURS[zone.toUpperCase()];
    if (hours !== undefined) minutesAhead = hours * 60;
    // As with a long name, a word the page does not know is taken only after a time, e.g., not "2026-03-28 notes".
    else if (match[4] === undefined) return null;
    else zoneGuessed = zone.toUpperCase();
  } else if (zone && zone.toUpperCase() === "Z") {
    minutesAhead = 0;
  } else if (zone) {
    // A long name is taken only after a time, so that a date with other words after it is not read.
    if (match[4] === undefined || zone.length > MAX_ZONE) return null;
    const named = NAMED_OFFSET.exec(zone);
    if (named) {
      const minutes = offsetMinutes(named);
      if (minutes === null) return null;
      minutesAhead = minutes;
    } else if (zone.toLowerCase() === UTC_LONG_NAME) minutesAhead = 0;
    else zoneGuessed = zone;
  }
  // toISOString gives the digits of a UTC time. With no zone, its "Z" is taken off.
  if (minutesAhead === null) return { iso: digitsOf(check.toISOString()), zoneGuessed };
  return { iso: new Date(local - minutesAhead * 60_000).toISOString(), zoneGuessed };
}
