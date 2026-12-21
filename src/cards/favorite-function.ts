/**
 * Favorite function: the five functions that the most components use, in the snapshot the cards
 * of the year read, with the families the first one is in and how many functions are in use.
 *
 * A function's name is cja_auto_sdr's word, not the person's, so the card has no switch that
 * hides it. The reader has already cut it to a limit. Only CJA files list functions.
 */
import type { Snapshot } from "../read/model.ts";
import type { YearView } from "./year-view.ts";

export type FunctionFamily = "segment" | "calculatedMetric" | "derivedField";

const HOW_MANY = 5;

/** The families that can list a function, in the order the card names them. */
function familiesOf(snapshot: Snapshot): Array<[FunctionFamily, ReadonlyArray<{ functionsUsed: readonly string[] }>]> {
  return [
    ["segment", snapshot.segments],
    ["calculatedMetric", snapshot.calculatedMetrics],
    ["derivedField", snapshot.derivedFields],
  ];
}

/**
 * For each function in the snapshot, how many components of each family list it. The size of
 * the map is how many functions are in use, so the archetype counts the same ones.
 */
export function functionUse(snapshot: Snapshot): Map<string, Record<FunctionFamily, number>> {
  const use = new Map<string, Record<FunctionFamily, number>>();
  for (const [family, components] of familiesOf(snapshot)) {
    // The reader keeps each function once in a component, so a component counts once for it.
    for (const component of components) {
      for (const name of component.functionsUsed) {
        const counts = use.get(name) ?? { segment: 0, calculatedMetric: 0, derivedField: 0 };
        counts[family] += 1;
        use.set(name, counts);
      }
    }
  }
  return use;
}

export interface FavoriteFunctionCard {
  /** At most five, the one most components use first. */
  functions: Array<{ name: string; components: number }>;
  /** The families the first function is in, each with how many of its components list it, in the order of `counted`. */
  favoriteIn: Array<{ family: FunctionFamily; components: number }>;
  /** How many different functions the snapshot lists, the ones past the fifth too. */
  inUse: number;
  /** The families that list a function, in the order segments, calculated metrics, derived fields. */
  counted: FunctionFamily[];
  /** True when no snapshot was taken in the year, so the functions come from the first snapshot after it. */
  fromLaterSnapshot: boolean;
}

export function favoriteFunction(view: YearView): FavoriteFunctionCard | null {
  const { reference } = view;
  // A family that lists no function counted nothing, so the card does not name it.
  const counted = familiesOf(reference)
    .filter(([, components]) => components.some((component) => component.functionsUsed.length > 0))
    .map(([family]) => family);
  const use = functionUse(reference);
  if (use.size === 0) return null;

  // Level functions come in the order of their names, so the same files always give the same card.
  const functions = [...use]
    .map(([name, counts]) => ({ name, components: counts.segment + counts.calculatedMetric + counts.derivedField }))
    .toSorted((a, b) => b.components - a.components || (a.name < b.name ? -1 : 1))
    .slice(0, HOW_MANY);
  const first = use.get(functions[0]?.name ?? "");
  const favoriteIn = counted.flatMap((family) => {
    const components = first?.[family] ?? 0;
    return components > 0 ? [{ family, components }] : [];
  });
  return { functions, favoriteIn, inUse: use.size, counted, fromLaterSnapshot: view.inYear.length === 0 };
}
