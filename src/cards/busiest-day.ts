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
  /** True when a time it counts is as the file writes it, so its day is not cut in the zone. */
  asWritten: boolean;
}

export function busiestDay(view: YearView): BusiestDayCard | null {
  const byDay = new Map<string, number>();
  const weekdays = new Map<string, Weekday>();
  const times = changeTimes(view);
  for (const time of times) {
    const { key, weekday } = view.dateOf(time);
    byDay.set(key, (byDay.get(key) ?? 0) + 1);
    weekdays.set(key, WEEKDAYS[weekday] ?? "Monday");
  }
  const weekdayOf = (day: string): Weekday => weekdays.get(day) ?? "Monday";
  // In the order of the days, so the first of the level days is the earlier one.
  const days = [...byDay].toSorted(([a], [b]) => (a < b ? -1 : 1));
  const byWeekday = WEEKDAYS.map(() => 0);
  let top: [string, number] | null = null;
  for (const [day, count] of days) {
    if (top === null || count > top[1]) top = [day, count];
    const index = WEEKDAYS.indexOf(weekdayOf(day));
    byWeekday[index] = (byWeekday[index] ?? 0) + count;
  }
  // A day with one change is level with every other day that had one. That is no busiest day.
  if (top === null || top[1] < 2) return null;

  const most = Math.max(...byWeekday);
  return {
    day: top[0],
    weekday: weekdayOf(top[0]),
    count: top[1],
    favorite: { weekday: WEEKDAYS[byWeekday.indexOf(most)] ?? "Monday", count: most },
    counted: view.counted,
    createdKnown: view.withCreated.length > 0,
    asWritten: times.some(isWritten),
  };
}
