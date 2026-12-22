/**
 * Files that cannot be compared by size. One implementation can be saved whole and in part on one
 * day, e.g., 102 components and 1,268 a few minutes apart, and nothing inside the files says which
 * one is in part. A change of that size over the year is then most likely the files, not the team.
 */
import type { Grade, Snapshot } from "../read/model.ts";
import { type LocalDate, sameDate } from "../read/zone.ts";

/** Under this share of the larger one, a file is in part. */
const LEAST_SHARE = 0.5;

function farApart(a: number, b: number): boolean {
  return Math.min(a, b) < LEAST_SHARE * Math.max(a, b);
}

/** The dimensions and metrics of two snapshots, by the families both have. A file can be made without one. */
function sizes(a: Snapshot, b: Snapshot): [number, number] {
  let [first, second] = [0, 0];
  for (const family of ["dimensions", "metrics"] as const) {
    if (a[family].length === 0 || b[family].length === 0) continue;
    first += a[family].length;
    second += b[family].length;
  }
  return [first, second];
}

/** True when one snapshot has less than half the dimensions and metrics of the other. */
export function unevenSnapshots(a: Snapshot, b: Snapshot): boolean {
  return farApart(...sizes(a, b));
}

/** True when the first snapshot has more than double the dimensions and metrics of the second. */
export function holdsMore(a: Snapshot, b: Snapshot): boolean {
  const [first, second] = sizes(a, b);
  return first > second && farApart(first, second);
}

/** True when one grade covers less than half the components of the other. False when a file does not say. */
export function unevenGrades(a: Grade, b: Grade): boolean {
  return a.componentsEvaluated !== null && b.componentsEvaluated !== null && farApart(a.componentsEvaluated, b.componentsEvaluated);
}

/**
 * True when the first and the last item are uneven, and so are two items of one day. A team can
 * double its components over a year, so a large change alone is no sign. `items` are in order.
 */
export function changeIsFromFiles<Item>(
  items: readonly Item[],
  dateOf: (item: Item) => LocalDate,
  uneven: (a: Item, b: Item) => boolean,
): boolean {
  const [first, last] = [items[0], items.at(-1)];
  if (first === undefined || last === undefined || !uneven(first, last)) return false;
  // The items are in order, so those of one day are side by side.
  let day: Item[] = [];
  for (const item of items) {
    const [start] = day;
    if (start !== undefined && !sameDate(dateOf(start), dateOf(item))) day = [];
    if (day.some((other) => uneven(other, item))) return true;
    day.push(item);
  }
  return false;
}
