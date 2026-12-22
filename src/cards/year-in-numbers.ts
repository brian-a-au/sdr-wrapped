/**
 * Card 1, your year in numbers: segments and calculated metrics created this year, edits to the
 * ones that were there before, and, with snapshots from two months, the change in their number.
 */
import type { Snapshot } from "../read/model.ts";
import type { DatedFamily, YearView } from "./year-view.ts";

export interface YearInNumbersCard {
  /** Null when no counted family has created dates. */
  created: number | null;
  /** Edits to components that were there before the year. When `created` is null, every create and edit together. */
  edited: number;
  /**
   * The segments and calculated metrics in the last snapshot of the year, less those in the
   * first. sinceMonth is the month of the first snapshot, 0 for January. Null without snapshots
   * from two months of the year, when one of the two has a family that the other lacks, or when
   * the change is most likely from files saved in part.
   */
  change: { count: number; sinceMonth: number } | null;
  /** The snapshots taken in the year. */
  snapshots: number;
  /** The families that created and edited count: those with created dates, or else every family with dates. */
  counted: DatedFamily[];
  /**
   * The creates and edits of the families with dates but no created dates, when another family has
   * created dates, e.g., CJA calculated metrics beside segments. Each change counts once, as the
   * busiest month counts it. Null when there is no such family.
   */
  undated?: { count: number; counted: DatedFamily[] } | null;
}

function size(snapshot: Snapshot): number {
  return snapshot.segments.length + snapshot.calculatedMetrics.length;
}

function sameKind(a: unknown[], b: unknown[]): boolean {
  return (a.length === 0) === (b.length === 0);
}

/**
 * False when one snapshot has a family and the other has none of it. cja_auto_sdr can be run
 * without segments or calculated metrics, and the file then has an empty list. That is not a
 * count of zero, so the two snapshots cannot be compared.
 */
function comparable(first: Snapshot, last: Snapshot): boolean {
  return sameKind(first.segments, last.segments) && sameKind(first.calculatedMetrics, last.calculatedMetrics);
}

/**
 * What was created and edited in the year, as this card counts it. The archetype reads the same
 * numbers, so the two cards agree.
 */
export function createdAndEdited(view: YearView): Pick<YearInNumbersCard, "created" | "edited" | "counted"> {
  // Created and edited are counted for the families with created dates. Without any, every change is counted once.
  const known = view.withCreated;
  const created = known.length === 0 ? null : view.created.filter((item) => known.includes(item.family)).length;
  const edited =
    created === null ? view.edits.length : view.edits.filter((edit) => edit.existedBefore && known.includes(edit.item.family)).length;
  return { created, edited, counted: known.length === 0 ? view.counted : known };
}

export function yearInNumbers(view: YearView): YearInNumbersCard | null {
  if (view.counted.length === 0) return null;
  const { created, edited, counted } = createdAndEdited(view);

  const first = view.inYear[0];
  const last = view.inYear.at(-1);
  // Both are in the year, so two months are two months of one year.
  const monthOf = (snapshot: Snapshot) => view.dateOf(snapshot.takenAt).month - 1;
  const twoMonths = first && last && monthOf(first) !== monthOf(last) && comparable(first, last) && !view.changeIsFromFiles;
  const change = twoMonths ? { count: size(last) - size(first), sinceMonth: monthOf(first) } : null;

  const others = created === null ? [] : view.counted.filter((family) => !counted.includes(family));
  const undated =
    others.length === 0 ? null : { count: view.edits.filter((edit) => others.includes(edit.item.family)).length, counted: others };

  // A year with nothing to count has no card: it never celebrates a zero.
  if ((created ?? 0) + edited + (undated?.count ?? 0) === 0 && (change === null || change.count === 0)) return null;
  return { created, edited, change, snapshots: view.inYear.length, counted, undated };
}
