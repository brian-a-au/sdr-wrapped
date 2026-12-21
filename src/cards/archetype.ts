/**
 * Your archetype: one label for the year, from the year's numbers, by the rules in
 * archetype-rules.ts. The card holds the label and the numbers its rule read, so the words can
 * say why.
 *
 * The architect reads the year's snapshot: every component in it, whenever it was built. The
 * most complex card reads only what was touched this year, so its score can be lower. The
 * collaborator counts owners and never holds their names.
 */
import type { Platform } from "../read/model.ts";
import { archetypeFor } from "./archetype-rules.ts";
import { type FunctionFamily, functionUse } from "./favorite-function.ts";
import { isScore } from "./most-complex.ts";
import { createdByOwner } from "./top-builders.ts";
import { createdAndEdited } from "./year-in-numbers.ts";
import { changeTimes, type DatedFamily, type YearView } from "./year-view.ts";

export type ArchetypeCard =
  | { label: "The architect"; functionsInUse: number; highestScore: number; counted: FunctionFamily[]; fromLaterSnapshot: boolean }
  | { label: "The collaborator"; owners: number; created: number; counted: DatedFamily[]; fromLaterSnapshot: boolean }
  | { label: "The builder"; created: number; edited: number; activeMonths: number; counted: DatedFamily[]; fromLaterSnapshot: boolean }
  /** `created` is null when the files give no created dates. `edited` then counts every create and edit. */
  | {
      label: "The refiner";
      created: number | null;
      edited: number;
      activeMonths: number;
      counted: DatedFamily[];
      fromLaterSnapshot: boolean;
    }
  /** The components in the year's snapshot, and the snapshots taken in the year: 1 or more. */
  | { label: "The keeper"; components: number; snapshots: number; platform: Platform };

export function archetype(view: YearView): ArchetypeCard | null {
  const { reference } = view;
  const { dimensions, metrics, segments, calculatedMetrics, derivedFields } = reference;
  const components = dimensions.length + metrics.length + segments.length + calculatedMetrics.length + derivedFields.length;
  // A snapshot with every list empty holds nothing to label: an empty list is not a count of zero.
  if (components === 0) return null;

  const families: Array<[FunctionFamily, Array<{ functionsUsed: string[]; complexityScore: number | null }>]> = [
    ["segment", segments],
    ["calculatedMetric", calculatedMetrics],
    ["derivedField", derivedFields],
  ];
  // The same count as the favorite function card's, so the two never disagree.
  const functionsInUse = functionUse(reference).size;
  // The highest score is kept as the lists are walked. A spread of every score would throw on a very large snapshot.
  let highestScore: number | null = null;
  const counted: FunctionFamily[] = [];
  for (const [family, list] of families) {
    let read = false;
    for (const { functionsUsed, complexityScore } of list) {
      if (isScore(complexityScore) && (highestScore === null || complexityScore > highestScore)) highestScore = complexityScore;
      read ||= functionsUsed.length > 0 || isScore(complexityScore);
    }
    if (read) counted.push(family);
  }
  // The same count as the top builders card's, so the two never disagree.
  const owners = createdByOwner(view).size;
  const { created, edited, counted: dated } = createdAndEdited(view);

  const label = archetypeFor({
    cja: reference.platform === "cja",
    functionsInUse,
    highestScore,
    ownersWhoCreated: owners,
    created,
    edited,
  });
  const fromLaterSnapshot = view.inYear.length === 0;
  // Distinct months with at least one create or edit in the year, from the same times the busiest month counts.
  const activeMonths = new Set(changeTimes(view).map((time) => view.dateOf(time).month)).size;
  switch (label) {
    case "The architect":
      return { label, functionsInUse, highestScore: highestScore ?? 0, counted, fromLaterSnapshot };
    case "The collaborator":
      return { label, owners, created: created ?? 0, counted: dated, fromLaterSnapshot };
    case "The builder":
      return { label, created: created ?? 0, edited, activeMonths, counted: dated, fromLaterSnapshot };
    case "The refiner":
      return { label, created, edited, activeMonths, counted: dated, fromLaterSnapshot };
    case "The keeper":
    default:
      // The keeper reads only the year's own snapshots. A year read from a later snapshot has none, so it has no card.
      if (fromLaterSnapshot) return null;
      return { label: "The keeper", components, snapshots: view.inYear.length, platform: reference.platform };
  }
}
