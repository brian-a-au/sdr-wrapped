/**
 * Most shared: the segment or calculated metric shared with the most people or groups, in the
 * snapshot the cards of the year read, and how many are shared with one or more.
 *
 * The files give a count of shares, never who they are. The card shows only the count. The
 * name is the person's own text, so the card has a switch that hides it. Only CJA files give
 * the count.
 */
import { datedOf, type DatedFamily, type YearView } from "./year-view.ts";

export interface MostSharedCard {
  family: DatedFamily;
  /** Null when the file gives no name. The ID never stands in for it. */
  name: string | null;
  /** How many people or groups it is shared with. */
  sharedTo: number;
  /** How many components are shared with one or more. */
  shared: number;
  /** The families that give a count of shares, in the order segments, calculated metrics. */
  counted: DatedFamily[];
}

export function mostShared(view: YearView): MostSharedCard | null {
  let top: Omit<MostSharedCard, "shared" | "counted"> | null = null;
  let shared = 0;
  const counted = new Set<DatedFamily>();
  for (const [family, component] of datedOf(view.reference)) {
    const { sharedTo, name } = component;
    // A file that gives no count says nothing about sharing, so its family is not counted.
    if (sharedTo === null) continue;
    counted.add(family);
    if (sharedTo < 1) continue;
    shared += 1;
    // Level counts go to the first by name, so the same files always give the same card.
    const more = top === null || sharedTo > top.sharedTo || (sharedTo === top.sharedTo && (name ?? "") < (top.name ?? ""));
    if (more) top = { family, name, sharedTo };
  }
  if (top === null) return null;
  return { ...top, shared, counted: (["segment", "calculatedMetric"] as const).filter((family) => counted.has(family)) };
}
