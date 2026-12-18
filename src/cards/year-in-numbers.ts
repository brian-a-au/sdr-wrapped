/**
 * Card 1, your year in numbers: segments and calculated metrics created this year, edits to the
 * ones that were there before, and, with snapshots from two months, the change in their number.
 */
import type { Snapshot } from "../read/model.ts";
import type { DatedFamily, YearView } from "./year-view.ts";

export interface YearInNumbersCard {
  created: number;
  /** Edits to components that were there before the year. */
  edited: number;
  /**
   * The segments and calculated metrics in the last snapshot of the year, less those in the
   * first. sinceMonth is the month of the first snapshot, 0 for January. Null without snapshots
   * from two months of the year.
   */
  change: { count: number; sinceMonth: number } | null;
  /** The snapshots taken in the year. */
  snapshots: number;
  /** The families that created and edited count. */
  counted: DatedFamily[];
}

function size(snapshot: Snapshot): number {
  return snapshot.segments.length + snapshot.calculatedMetrics.length;
}

function monthOf(snapshot: Snapshot): number {
  return Number(snapshot.takenAt.slice(5, 7)) - 1;
}

export function yearInNumbers(view: YearView): YearInNumbersCard | null {
  if (view.counted.length === 0) return null;
  const created = view.created.length;
  const edited = view.edits.filter((edit) => edit.existedBefore).length;

  const first = view.inYear[0];
  const last = view.inYear.at(-1);
  const change = first && last && monthOf(first) !== monthOf(last) ? { count: size(last) - size(first), sinceMonth: monthOf(first) } : null;

  if (created + edited === 0 && change === null) return null;
  return { created, edited, change, snapshots: view.inYear.length, counted: view.counted };
}
