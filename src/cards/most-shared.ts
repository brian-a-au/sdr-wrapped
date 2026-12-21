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
  /** True when no snapshot was taken in the year, so the shares come from the first snapshot after it. */
  fromLaterSnapshot: boolean;
}

/** The order of the families when all else is level. */
const FAMILIES: readonly DatedFamily[] = ["segment", "calculatedMetric"];

type Top = Omit<MostSharedCard, "shared" | "counted" | "fromLaterSnapshot"> & { id: string };

/**
 * True when `a` goes before `b`: more shares first, then a named one before one with no name,
 * then by name, by family and by ID. The ID only orders, so the same files always give the same
 * card. It is never shown.
 */
function before(a: Top, b: Top): boolean {
  if (a.sharedTo !== b.sharedTo) return a.sharedTo > b.sharedTo;
  if ((a.name === null) !== (b.name === null)) return a.name !== null;
  if (a.name !== b.name) return (a.name ?? "") < (b.name ?? "");
  if (a.family !== b.family) return FAMILIES.indexOf(a.family) < FAMILIES.indexOf(b.family);
  return a.id < b.id;
}

export function mostShared(view: YearView): MostSharedCard | null {
  let top: Top | null = null;
  let shared = 0;
  const counted = new Set<DatedFamily>();
  for (const [family, component] of datedOf(view.reference)) {
    const { sharedTo, name, id } = component;
    // A file that gives no count says nothing about sharing, so its family is not counted.
    if (sharedTo === null) continue;
    counted.add(family);
    if (sharedTo < 1) continue;
    shared += 1;
    const next = { family, name, sharedTo, id };
    if (top === null || before(next, top)) top = next;
  }
  if (top === null) return null;
  return {
    family: top.family,
    name: top.name,
    sharedTo: top.sharedTo,
    shared,
    counted: FAMILIES.filter((family) => counted.has(family)),
    fromLaterSnapshot: view.inYear.length === 0,
  };
}
