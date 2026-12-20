/**
 * Approved: how many segments and calculated metrics are approved, in the snapshot the cards of
 * the year read, family by family, and how many of the approved ones were created or edited in
 * the year.
 *
 * The card celebrates what was approved. It counts only the components whose file says yes or
 * no, and never how many say either. A year with nothing approved gets no card, so the card
 * never points at what was not. Only CJA files say.
 */
import { changedKeys, datedOf, type DatedFamily, keyOf, type YearView } from "./year-view.ts";

export interface ApprovedCard {
  approved: number;
  /** The approved ones of each family, segments first. A family with none is left out. */
  byFamily: Array<{ family: DatedFamily; approved: number }>;
  /**
   * How many of the approved ones were created or edited in the year, each once. With no
   * created dates, it counts the edits of the year.
   */
  changedThisYear: number;
  /** The families that say yes or no, in the order segments, calculated metrics. */
  counted: DatedFamily[];
}

const FAMILIES: readonly DatedFamily[] = ["segment", "calculatedMetric"];

export function approved(view: YearView): ApprovedCard | null {
  const changed = changedKeys(view);
  let yes = 0;
  let changedThisYear = 0;
  const counted = new Set<DatedFamily>();
  const byFamily = new Map<DatedFamily, number>();
  for (const [family, component] of datedOf(view.reference)) {
    // A file that does not say is not a no.
    if (component.approved === null) continue;
    counted.add(family);
    if (!component.approved) continue;
    yes += 1;
    byFamily.set(family, (byFamily.get(family) ?? 0) + 1);
    if (changed.has(keyOf(family, component.id))) changedThisYear += 1;
  }
  if (yes === 0) return null;
  return {
    approved: yes,
    byFamily: FAMILIES.flatMap((family) => {
      const count = byFamily.get(family) ?? 0;
      return count === 0 ? [] : [{ family, approved: count }];
    }),
    changedThisYear,
    counted: FAMILIES.filter((family) => counted.has(family)),
  };
}
