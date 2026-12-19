/**
 * Approved: how many segments and calculated metrics are approved, out of those whose file says
 * yes or no, in the snapshot the cards of the year read.
 *
 * The card celebrates what was approved. A year with nothing approved gets no card, so the
 * card never points at what was not. Only CJA files say.
 */
import { datedOf, type DatedFamily, type YearView } from "./year-view.ts";

export interface ApprovedCard {
  approved: number;
  /** How many say yes or no. */
  saying: number;
  /** The families that say yes or no, in the order segments, calculated metrics. */
  counted: DatedFamily[];
}

export function approved(view: YearView): ApprovedCard | null {
  let yes = 0;
  let saying = 0;
  const counted = new Set<DatedFamily>();
  for (const [family, component] of datedOf(view.reference)) {
    // A file that does not say is not a no.
    if (component.approved === null) continue;
    counted.add(family);
    saying += 1;
    if (component.approved) yes += 1;
  }
  if (yes === 0) return null;
  return { approved: yes, saying, counted: (["segment", "calculatedMetric"] as const).filter((family) => counted.has(family)) };
}
