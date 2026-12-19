/**
 * Card 3, top builders: the three owners who created the most segments and calculated metrics
 * this year.
 *
 * The card holds the owners as the files give them. The page shows them as "Builder 1" unless
 * the person turns names on. An AA file has only owner numbers, which are never shown.
 */
import type { DatedFamily, YearView } from "./year-view.ts";

const HOW_MANY = 3;

export interface TopBuildersCard {
  /** At most three, the one who created the most first. */
  builders: Array<{ owner: string; created: number }>;
  /** True for CJA, where the owner is a name. False for AA, where it is a number. */
  ownersAreNames: boolean;
  counted: DatedFamily[];
}

export function topBuilders(view: YearView): TopBuildersCard | null {
  const counts = new Map<string, number>();
  for (const { component } of view.created) {
    if (component.owner !== null) counts.set(component.owner, (counts.get(component.owner) ?? 0) + 1);
  }
  if (counts.size === 0) return null;

  // Level owners come in the order of their names, so the same files always give the same card.
  const builders = [...counts]
    .map(([owner, created]) => ({ owner, created }))
    .toSorted((a, b) => b.created - a.created || (a.owner < b.owner ? -1 : 1))
    .slice(0, HOW_MANY);
  return { builders, ownersAreNames: view.reference.platform === "cja", counted: view.withCreated };
}
