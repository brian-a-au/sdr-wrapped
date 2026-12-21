/**
 * Card 2, busiest month: the month with the most creates and edits of segments and calculated
 * metrics, with the count of every month for a 12-bar chart.
 */
import { changeTimes, type DatedFamily, type YearView } from "./year-view.ts";

export interface BusiestMonthCard {
  /** Creates and edits in each month, January first. */
  months: number[];
  /** The month with the most, 0 for January. The earlier month when two are level. */
  busiest: number;
  /** The month with the fewest, among the months the files know about. Null when two or more months share the fewest, as a quiet year's many empty months do. */
  quietest: number | null;
  total: number;
  counted: DatedFamily[];
  /** False when no family has created dates. Then a creation cannot be told from an edit. */
  createdKnown: boolean;
}

export function busiestMonth(view: YearView): BusiestMonthCard | null {
  const months = Array.from({ length: 12 }, () => 0);
  const times = changeTimes(view);
  for (const time of times) {
    const month = view.dateOf(time).month - 1;
    months[month] = (months[month] ?? 0) + 1;
  }
  const total = times.length;
  // A busiest month of one change is no busiest month, as a busiest day of one change is no busiest day.
  if (total < 2) return null;

  // The months after the newest snapshot have no data yet. They are not quiet, they are unknown.
  const known = months.slice(0, view.knownThrough + 1);
  return {
    months,
    busiest: months.indexOf(Math.max(...months)),
    quietest: known.filter((count) => count === Math.min(...known)).length === 1 ? known.indexOf(Math.min(...known)) : null,
    total,
    counted: view.counted,
    createdKnown: view.withCreated.length > 0,
  };
}
