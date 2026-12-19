/**
 * Favorite function: the three functions that the most components use, in the snapshot the
 * cards of the year read.
 *
 * A function's name is cja_auto_sdr's word, not the person's, so the card has no switch that
 * hides it. The reader has already cut it to a limit. Only CJA files list functions.
 */
import type { YearView } from "./year-view.ts";

export type FunctionFamily = "segment" | "calculatedMetric" | "derivedField";

const HOW_MANY = 3;

export interface FavoriteFunctionCard {
  /** At most three, the one most components use first. */
  functions: Array<{ name: string; components: number }>;
  /** The families that list a function, in the order segments, calculated metrics, derived fields. */
  counted: FunctionFamily[];
}

export function favoriteFunction(view: YearView): FavoriteFunctionCard | null {
  const { reference } = view;
  const families: Array<[FunctionFamily, Array<{ functionsUsed: string[] }>]> = [
    ["segment", reference.segments],
    ["calculatedMetric", reference.calculatedMetrics],
    ["derivedField", reference.derivedFields],
  ];
  // A family that lists no function counted nothing, so the card does not name it.
  const counted = families.filter(([, components]) => components.some((component) => component.functionsUsed.length > 0));
  const counts = new Map<string, number>();
  for (const [, components] of counted) {
    // The reader keeps each function once in a component, so a component counts once for it.
    for (const component of components) {
      for (const name of component.functionsUsed) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  if (counts.size === 0) return null;

  // Level functions come in the order of their names, so the same files always give the same card.
  const functions = [...counts]
    .map(([name, components]) => ({ name, components }))
    .toSorted((a, b) => b.components - a.components || (a.name < b.name ? -1 : 1))
    .slice(0, HOW_MANY);
  return { functions, counted: counted.map(([family]) => family) };
}
