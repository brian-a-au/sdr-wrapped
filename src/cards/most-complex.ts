/**
 * Card 5, most complex: the highest complexity score among what was created or edited this
 * year. CJA only: cja_auto_sdr writes the score, and aa_auto_sdr has none.
 *
 * Segments and calculated metrics count when their dates say so. A derived field has no dates,
 * so it counts only when it is new since the first snapshot of the year.
 */
import { datedOf, type DatedFamily, keyOf, type YearView } from "./year-view.ts";

const MAX_SCORE = 100;

export interface MostComplexCard {
  family: DatedFamily | "derivedField";
  name: string | null;
  /** From 0 to 100, as cja_auto_sdr writes it. */
  score: number;
  functionsUsed: string[];
  /** How many metrics a calculated metric is made of. */
  metricReferences: number | null;
  /** True when no snapshot was taken in the year, so the scores come from the first snapshot after it. */
  fromLaterSnapshot: boolean;
}

/** cja_auto_sdr scores from 0 to 100. A number outside that is not a score the card can show as "of 100". */
export function isScore(value: number | null): value is number {
  return value !== null && value >= 0 && value <= MAX_SCORE;
}

export function mostComplex(view: YearView): MostComplexCard | null {
  if (view.reference.platform !== "cja") return null;
  const touched = new Set([...view.created, ...view.edits.map((edit) => edit.item)].map((item) => keyOf(item.family, item.component.id)));

  const fromLaterSnapshot = view.inYear.length === 0;
  const candidates: MostComplexCard[] = [];
  for (const [family, component] of datedOf(view.reference)) {
    if (!isScore(component.complexityScore) || !touched.has(keyOf(family, component.id))) continue;
    const { name, complexityScore: score, functionsUsed, metricReferences } = component;
    candidates.push({ family, name, score, functionsUsed, metricReferences, fromLaterSnapshot });
  }

  const first = view.inYear[0];
  // With no derived field in the first snapshot, that file was most likely made without them,
  // and nothing says which ones are new.
  if (first && first !== view.reference && first.derivedFields.length > 0) {
    const atStart = new Set(first.derivedFields.map((field) => field.id));
    for (const field of view.reference.derivedFields) {
      if (!isScore(field.complexityScore) || atStart.has(field.id)) continue;
      candidates.push({
        family: "derivedField",
        name: field.name,
        score: field.complexityScore,
        functionsUsed: field.functionsUsed,
        metricReferences: null,
        fromLaterSnapshot,
      });
    }
  }

  // Level scores come in the order of their names, so the same files always give the same card.
  return candidates.toSorted((a, b) => b.score - a.score || compareNames(a.name ?? "", b.name ?? ""))[0] ?? null;
}

/** Orders two names the same way in every browser and language, and gives 0 when they are equal. */
function compareNames(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}
