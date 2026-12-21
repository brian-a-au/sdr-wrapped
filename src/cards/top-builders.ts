/**
 * Card 3, top builders: the five owners who created the most segments and calculated metrics
 * this year, and how many people created what.
 *
 * The card holds the owners as the files give them. The page shows them as "Builder 1" unless
 * the person turns names on. An AA file has only owner numbers, which are never shown.
 */
import type { DatedFamily, YearView } from "./year-view.ts";

const HOW_MANY = 5;

export interface TopBuildersCard {
  /** At most five, the one who created the most first. */
  builders: Array<{ owner: string; created: number }>;
  /** Everyone who created a segment or calculated metric this year, shown or not. */
  owners: number;
  /** What they created, all of them. A component with no owner is not in it. */
  created: number;
  /** True for CJA, where the owner is a name. False for AA, where it is a number. */
  ownersAreNames: boolean;
  counted: DatedFamily[];
  /** True when no snapshot was taken in the year, so the owners come from the first snapshot after it. */
  fromLaterSnapshot: boolean;
}

/** Every owner who created a segment or calculated metric in the year, with how many. A component with no owner is in no count. */
export function createdByOwner(view: YearView): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { component } of view.created) {
    if (component.owner !== null) counts.set(component.owner, (counts.get(component.owner) ?? 0) + 1);
  }
  return counts;
}

export function topBuilders(view: YearView): TopBuildersCard | null {
  const counts = createdByOwner(view);
  if (counts.size === 0) return null;

  // The sum is walked: the number of owners is set by the files.
  let created = 0;
  for (const count of counts.values()) created += count;
  // Level owners come in the order of their names, so the same files always give the same card.
  const builders = [...counts]
    .map(([owner, count]) => ({ owner, created: count }))
    .toSorted((a, b) => b.created - a.created || (a.owner < b.owner ? -1 : 1))
    .slice(0, HOW_MANY);
  return {
    builders,
    owners: counts.size,
    created,
    ownersAreNames: view.reference.platform === "cja",
    counted: view.withCreated,
    fromLaterSnapshot: view.inYear.length === 0,
  };
}
