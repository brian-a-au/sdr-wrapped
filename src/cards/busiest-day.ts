/**
 * Busiest day: the day with the most creates and edits of segments and calculated metrics this
 * year, and the weekday with the most over the whole year.
 *
 * It counts the same times as the busiest month card, so the two never disagree. A day and a
 * weekday are taken in the zone the person chose, as the month is. A time the file gives no zone
 * for stays on its own day. So the card is the same on every computer. It never shows a time of
 * day: the zone of a time is often a guess.
 */
import { isWritten } from "../read/time.ts";
import type { LocalDate } from "../read/zone.ts";
import { changeTimes, type DatedFamily, type YearView } from "./year-view.ts";

export type Weekday = "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday" | "Sunday";

/** Monday first, so a level weekday goes to the earlier one in this list. */
const WEEKDAYS: readonly Weekday[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export interface BusiestDayCard {
  /** The day, e.g., "2026-10-14". The earlier day when two are level. */
  day: string;
  weekday: Weekday;
  count: number;
  /** The weekday with the most over the year, Monday first when two are level. */
  favorite: { weekday: Weekday; count: number };
  counted: DatedFamily[];
  /** False when no family has created dates. Then a creation cannot be told from an edit. */
  createdKnown: boolean;
  /**
   * True when a time it counts is as the file writes it, so its day is not cut in the zone. Also
   * true when the files end on the day of the snapshot, before the year ends, and its time is as written.
   */
  asWritten: boolean;
  /** The creates and edits of each day of the year in the zone, January 1 first: 365 or 366 days. */
  days: number[];
  /** How many days of the year, from January 1, the files can speak for. The rest are blank on the grid. */
  knownDays: number;
  /**
   * The day the files end, in the zone: the day of the snapshot the cards read, or of a later
   * counted change. Null when the files speak for the whole year.
   */
  end: LocalDate | null;
}

const DAY = 86_400_000;

/** The day of the year of a date, from 0 for January 1. */
function dayOfYear(year: number, month: number, day: number): number {
  return (Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / DAY;
}

export function busiestDay(view: YearView): BusiestDayCard | null {
  const { year } = view;
  const times = changeTimes(view);
  const days = Array.from({ length: dayOfYear(year, 13, 1) }, () => 0);
  const dates: LocalDate[] = [];
  const byWeekday = WEEKDAYS.map(() => 0);
  // The last day with a change counts as known, so the grid never leaves a counted change blank.
  let last = 0;
  for (const time of times) {
    const date = view.dateOf(time);
    const index = dayOfYear(year, date.month, date.day);
    days[index] = (days[index] ?? 0) + 1;
    dates[index] = date;
    byWeekday[date.weekday] = (byWeekday[date.weekday] ?? 0) + 1;
    last = Math.max(last, index + 1);
  }
  const count = Math.max(...days);
  // The first of the level days is the earlier one.
  const top = dates[days.indexOf(count)];
  // A day with one change is level with every other day that had one. That is no busiest day.
  if (!top || count < 2) return null;

  const most = Math.max(...byWeekday);
  // The files speak for the whole year once a snapshot was taken after it. Else up to the day of the newest snapshot.
  const taken = view.dateOf(view.reference.takenAt);
  const takenDays = dayOfYear(year, taken.month, taken.day) + 1;
  const knownDays = view.afterYear ? days.length : Math.max(takenDays, last);
  // The end is as written only when the files end on the day of the snapshot, not of a later change.
  const endWritten = knownDays < days.length && knownDays === takenDays && isWritten(view.reference.takenAt);
  return {
    day: top.key,
    weekday: WEEKDAYS[top.weekday] ?? "Monday",
    count,
    favorite: { weekday: WEEKDAYS[byWeekday.indexOf(most)] ?? "Monday", count: most },
    counted: view.counted,
    createdKnown: view.withCreated.length > 0,
    asWritten: endWritten || times.some(isWritten),
    days,
    knownDays,
    end: knownDays < days.length ? (dates[knownDays - 1] ?? taken) : null,
  };
}
