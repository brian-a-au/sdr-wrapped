/**
 * Card 8, the glow-up: the first and the last sdr-grader grade of the year, the category that
 * rose most, and how many findings stopped firing.
 *
 * A grade is a review aid, as sdr-grader says. Two grades can be compared only when they were
 * made with the same rubric pack and version. The card celebrates a rise: when the score did
 * not go up, there is no card.
 */
import type { Grade, Model } from "../read/model.ts";

/** The most categories the card has room for. */
const MOST_CATEGORIES = 5;

export interface GlowUpCategory {
  name: string;
  before: number;
  after: number;
  /** True for the category that rose most. */
  top: boolean;
}

export interface GlowUpCard {
  first: { generatedAt: string; grade: string; percent: number };
  last: { generatedAt: string; grade: string; percent: number };
  /** The categories that both grades have, in the order of the last grade. */
  categories: GlowUpCategory[];
  /** Findings of the first grade that the last grade no longer has. */
  findingsStopped: number;
  rubricVersion: string;
}

function sameRubric(a: Grade, b: Grade): boolean {
  return a.rubricPack !== null && a.rubricVersion !== null && a.rubricPack === b.rubricPack && a.rubricVersion === b.rubricVersion;
}

export function glowUp(model: Model, year: number): GlowUpCard | null {
  const inYear = model.grades.filter((grade) => grade.generatedAt.startsWith(`${year}-`));
  const last = inYear.at(-1);
  if (!last || last.rubricVersion === null) return null;
  // The oldest grade of the year that the last one can be compared with.
  const first = inYear.find((grade) => grade !== last && sameRubric(grade, last));
  // The card shows whole percents, so the rise must show in them.
  if (!first || Math.round(last.overallPct) <= Math.round(first.overallPct)) return null;

  // A category is taken once, by its name. A file can repeat a name, and then the first one counts.
  const before = new Map<string, number>();
  for (const category of first.categories) {
    if (!before.has(category.name)) before.set(category.name, category.pct);
  }
  const seen = new Set<string>();
  const both = last.categories.flatMap((category) => {
    const was = before.get(category.name);
    if (was === undefined || seen.has(category.name)) return [];
    seen.add(category.name);
    return [{ name: category.name, before: Math.round(was), after: Math.round(category.pct) }];
  });
  // The rise that leads. Level rises go by name, so the same files always give the same card.
  const byRise = both.toSorted((a, b) => b.after - b.before - (a.after - a.before) || (a.name < b.name ? -1 : 1));
  const top = byRise[0] && byRise[0].after > byRise[0].before ? byRise[0].name : null;
  // With more categories than the card has room for, the ones that rose most stay.
  const kept = new Set(byRise.slice(0, MOST_CATEGORIES).map((category) => category.name));
  const categories = both.filter((category) => kept.has(category.name)).map((category) => ({ ...category, top: category.name === top }));

  const still = new Set(last.findings.map((finding) => finding.id));
  const findingsStopped = new Set(first.findings.map((finding) => finding.id).filter((id) => !still.has(id))).size;

  return {
    first: { generatedAt: first.generatedAt, grade: first.grade, percent: Math.round(first.overallPct) },
    last: { generatedAt: last.generatedAt, grade: last.grade, percent: Math.round(last.overallPct) },
    categories,
    findingsStopped,
    rubricVersion: last.rubricVersion,
  };
}
