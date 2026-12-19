/**
 * Reads a time from a file. The page takes every time from inside a file, never from its name.
 *
 * It reads ISO 8601 with "T" or a space, with or without seconds and fractions, with "Z", a
 * numeric offset, or no zone (read as UTC), and a date alone. cja_auto_sdr writes its time as
 * local time with a zone name after it, e.g., "2026-03-28 06:00:00 PDT", so a short list of zone
 * names is read too. It is the list sdr-grader uses. Names that mean more than one zone, such as
 * CST and IST, are left out. On Windows the name is long, e.g., "Pacific Daylight Time", and can
 * be in the language of the computer. "Coordinated Universal Time" is read as UTC, and "UTC" or
 * "GMT" with an offset after it, e.g., "UTC+02:00", is read with that offset. Any other name the
 * page does not know is read as UTC, and the name is kept for a note.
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
  /** The time in UTC, e.g., "2026-03-28T13:00:00.000Z". */
  iso: string;
  /** A zone name the page does not know. The time was then read as UTC. */
  zoneGuessed: string | null;
}

/** The minutes to take from the local time to get UTC, or null for an offset no zone has. */
function offsetMinutes(match: RegExpExecArray): number | null {
  const sign = match[1] === "-" ? -1 : 1;
  const hours = Number(match[2]);
  const minutes = Number(match[3] ?? 0);
  if (hours > 14 || minutes > 59) return null;
  return sign * (hours * 60 + minutes);
}

export function parseTimestamp(text: string): ParsedTime | null {
  const match = TIME.exec(text.trim());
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
  let minutesAhead = 0;
  let zoneGuessed: string | null = null;
  const offset = zone ? OFFSET.exec(zone) : null;
  if (offset) {
    const minutes = offsetMinutes(offset);
    if (minutes === null) return null;
    minutesAhead = minutes;
  } else if (zone && SHORT_ZONE.test(zone)) {
    const hours = ZONE_HOURS[zone.toUpperCase()];
    if (hours === undefined) zoneGuessed = zone.toUpperCase();
    else minutesAhead = hours * 60;
  } else if (zone && zone.toUpperCase() !== "Z") {
    // A long name is taken only after a time, so that a date with other words after it is not read.
    if (match[4] === undefined || zone.length > MAX_ZONE) return null;
    const named = NAMED_OFFSET.exec(zone);
    if (named) {
      const minutes = offsetMinutes(named);
      if (minutes === null) return null;
      minutesAhead = minutes;
    } else if (zone.toLowerCase() !== UTC_LONG_NAME) zoneGuessed = zone;
  }
  return { iso: new Date(local - minutesAhead * 60_000).toISOString(), zoneGuessed };
}
