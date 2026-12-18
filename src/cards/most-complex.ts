/**
 * Card 5, most complex: the highest complexity score among what was created or edited this
 * year. CJA only: cja_auto_sdr writes the score, and aa_auto_sdr has none.
 *
 * Segments and calculated metrics count when their dates say so. A derived field has no dates,
 * so it counts only when it is new since the first snapshot of the year.
 */
import { datedOf, type DatedFamily, keyOf, type YearView } from "./year-view.ts";

export interface MostComplexCard {
  family: DatedFamily | "derivedField";
  name: string | null;
  /** From 0 to 100, as cja_auto_sdr writes it. */
  score: number;
  functionsUsed: string[];
  /** How many metrics a calculated metric is made of. */
  metricReferences: number | null;
}

export function mostComplex(view: YearView): MostComplexCard | null {
  if (view.reference.platform !== "cja") return null;
  const touched = new Set([...view.created, ...view.edits.map((edit) => edit.item)].map((item) => keyOf(item.family, item.component.id)));

  const candidates: MostComplexCard[] = [];
  for (const [family, component] of datedOf(view.reference)) {
    if (component.complexityScore === null || !touched.has(keyOf(family, component.id))) continue;
    const { name, complexityScore: score, functionsUsed, metricReferences } = component;
    candidates.push({ family, name, score, functionsUsed, metricReferences });
  }

  const first = view.inYear[0];
  if (first && first !== view.reference) {
    const atStart = new Set(first.derivedFields.map((field) => field.id));
    for (const field of view.reference.derivedFields) {
      if (field.complexityScore === null || atStart.has(field.id)) continue;
      candidates.push({
        family: "derivedField",
        name: field.name,
        score: field.complexityScore,
        functionsUsed: field.functionsUsed,
        metricReferences: null,
      });
    }
  }

  // Level scores come in the order of their names, so the same files always give the same card.
  return candidates.toSorted((a, b) => b.score - a.score || ((a.name ?? "") < (b.name ?? "") ? -1 : 1))[0] ?? null;
}
