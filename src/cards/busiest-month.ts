/**
 * Card 2, busiest month: the month with the most creates and edits of segments and calculated
 * metrics, with the count of every month for a 12-bar chart.
 */
import { type DatedFamily, inYear, type YearView } from "./year-view.ts";

export interface BusiestMonthCard {
  /** Creates and edits in each month, January first. */
  months: number[];
  /** The month with the most, 0 for January. The earlier month when two are level. */
  busiest: number;
  /** The month with the fewest, among the months up to the newest snapshot of the year. */
  quietest: number;
  total: number;
  counted: DatedFamily[];
}

function monthOf(time: string): number {
  return Number(time.slice(5, 7)) - 1;
}

export function busiestMonth(view: YearView): BusiestMonthCard | null {
  const months = Array.from({ length: 12 }, () => 0);
  const times = [...view.created.flatMap((item) => (item.created === null ? [] : [item.created])), ...view.edits.map((edit) => edit.time)];
  for (const time of times) {
    const month = monthOf(time);
    months[month] = (months[month] ?? 0) + 1;
  }
  const total = times.length;
  if (total === 0) return null;

  // The months after the newest snapshot have no data yet. They are not quiet, they are unknown.
  const through = inYear(view.reference.takenAt, view.year) ? monthOf(view.reference.takenAt) : 11;
  const known = months.slice(0, through + 1);
  return {
    months,
    busiest: months.indexOf(Math.max(...months)),
    quietest: known.indexOf(Math.min(...known)),
    total,
    counted: view.counted,
  };
}
