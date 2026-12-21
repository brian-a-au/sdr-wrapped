/**
 * Approved: how many segments and calculated metrics are approved, in the snapshot the cards of
 * the year read, family by family, and how many of the approved ones were created or edited in
 * the year.
 *
 * The card celebrates what was approved. It counts only the components whose file says yes or
 * no, and never shows how many say yes or no in all, nor a share of them. A year with nothing
 * approved gets no card, so the card never points at what was not. Only CJA files say.
 */
import { changedKeys, datedOf, type DatedFamily, FAMILIES, keyOf, type YearView } from "./year-view.ts";

export interface ApprovedCard {
  approved: number;
  /** The approved ones of each family, segments first. A family with none is left out. */
  byFamily: Array<{ family: DatedFamily; approved: number }>;
  /**
   * How many of the approved ones were created or edited in the year, each once. With no
   * created dates, it counts the edits of the year.
   */
  changedThisYear: number;
  /**
   * True when the approved ones are known to have held steady through the year: none was created
   * or edited in it, the newest modified date any snapshot gives for each is from before the year,
   * and the year has a snapshot of its own. A snapshot shows only the last edit of each, so a
   * newer date in a later snapshot, or none at all, cannot tell.
   */
  heldSteady: boolean;
  /** True when no snapshot was taken in the year, so the approvals come from the first snapshot after it. */
  fromLaterSnapshot: boolean;
}

export function approved(view: YearView): ApprovedCard | null {
  const changed = changedKeys(view);
  let yes = 0;
  let changedThisYear = 0;
  // A modified date is the last change, and nothing is created after it, so a created date adds nothing.
  let allBefore = true;
  const byFamily = new Map<DatedFamily, number>();
  for (const [family, component] of datedOf(view.reference)) {
    // Only a yes counts. A file that does not say is not a no.
    if (component.approved !== true) continue;
    yes += 1;
    byFamily.set(family, (byFamily.get(family) ?? 0) + 1);
    if (changed.has(keyOf(family, component.id))) changedThisYear += 1;
    // The newest modified date of any snapshot, also one after the year: an edit in the year can hide behind it.
    const modified = view.lastModified.get(keyOf(family, component.id));
    if (modified === undefined || view.dateOf(modified).year >= view.year) allBefore = false;
  }
  if (yes === 0) return null;
  return {
    approved: yes,
    byFamily: FAMILIES.flatMap((family) => {
      const count = byFamily.get(family) ?? 0;
      return count === 0 ? [] : [{ family, approved: count }];
    }),
    changedThisYear,
    heldSteady: changedThisYear === 0 && allBefore && view.inYear.length > 0,
    fromLaterSnapshot: view.inYear.length === 0,
  };
}
