/**
 * Card 8, the glow-up: the first and the last sdr-grader grade of the year, the category that
 * rose most, and how many findings stopped firing.
 *
 * A grade is a review aid, as sdr-grader says. Two grades can be compared only when they were
 * made with the same rubric pack and version. The card celebrates a rise: when the score did
 * not go up, there is no card.
 */
import { byCodeUnit } from "../read/compare.ts";
import type { Grade, Model } from "../read/model.ts";
import { isWritten } from "../read/time.ts";
import { byDate, cutIn, type LocalDate } from "../read/zone.ts";
import { changeIsFromFiles, unevenGrades } from "./uneven.ts";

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
  /** True when either time is as the file writes it, so its day is not cut in the zone. */
  asWritten: boolean;
  /** The categories that both grades have, in the order of the last grade. */
  categories: GlowUpCategory[];
  /** Findings of the first grade that the last grade no longer has. */
  findingsStopped: number;
  rubricPack: string;
  rubricVersion: string;
  /** True when the year's grades are from more than one pack, so the card must say which one it shows. */
  packNamed: boolean;
  /** How many grades of the year are by the rubric pack and version the card shows. */
  grades: number;
}

/** The least rise, in whole points, that is a glow-up when the letter grade stays the same. */
const LEAST_RISE_IN_LETTER = 5;

/** True when two grades have one letter, so the letters cannot show the rise and the card shows the percents. */
export function sameLetter(a: Pick<Grade, "grade">, b: Pick<Grade, "grade">): boolean {
  return a.grade.trim() === b.grade.trim();
}

/** The pack and version of a grade as one key, or null when the file does not give both. */
function rubricOf(grade: Grade): string | null {
  return grade.rubricPack === null || grade.rubricVersion === null ? null : JSON.stringify([grade.rubricPack, grade.rubricVersion]);
}

/**
 * The first and the last grade of the year by one rubric, when the score rose. With more than
 * one rubric, the one with the latest grade is taken, and the first by name when two are level,
 * so the order of the files never changes the card. Two times are compared by their days in the
 * zone, so the first grade is never on a later day than the last.
 */
function compared(grades: readonly Grade[], dateOf: (time: string) => LocalDate): { first: Grade; last: Grade; count: number } | null {
  const order = byDate(dateOf);
  const byRubric = new Map<string, Grade[]>();
  for (const grade of grades.toSorted((a, b) => order(a.generatedAt, b.generatedAt))) {
    const key = rubricOf(grade);
    if (key !== null) byRubric.set(key, [...(byRubric.get(key) ?? []), grade]);
  }
  const rises = [...byRubric].flatMap(([key, list]) => {
    const first = list[0];
    const last = list.at(-1);
    // The card shows whole percents, so the rise must show in them.
    if (!first || !last || first === last) return [];
    // A grade of a file saved in part and one of the whole file are not two grades of one thing.
    if (changeIsFromFiles(list, (grade) => dateOf(grade.generatedAt), unevenGrades)) return [];
    const rise = Math.round(last.overallPct) - Math.round(first.overallPct);
    // Within one letter, a small rise is no glow-up: "F to F" says nothing.
    if (rise <= 0 || (sameLetter(first, last) && rise < LEAST_RISE_IN_LETTER)) return [];
    return [{ key, first, last, count: list.length }];
  });
  const chosen = rises.toSorted((a, b) => order(b.last.generatedAt, a.last.generatedAt) || byCodeUnit(a.key, b.key))[0];
  return chosen ? { first: chosen.first, last: chosen.last, count: chosen.count } : null;
}

/** The grades of the year in the zone. */
export function glowUp(model: Model, year: number, zone: string): GlowUpCard | null {
  const dateOf = cutIn(zone);
  const inYear = model.grades.filter((grade) => dateOf(grade.generatedAt).year === year);
  const pair = compared(inYear, dateOf);
  if (!pair) return null;
  const { first, last, count } = pair;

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
    // The card celebrates a rise, so it shows only the categories that rose, never one that held or fell.
    const entry = { name: category.name, before: Math.round(was), after: Math.round(category.pct) };
    return entry.after > entry.before ? [entry] : [];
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
    asWritten: isWritten(first.generatedAt) || isWritten(last.generatedAt),
    categories,
    findingsStopped,
    rubricPack: last.rubricPack ?? "",
    rubricVersion: last.rubricVersion ?? "",
    packNamed: new Set(inYear.map((grade) => grade.rubricPack)).size > 1,
    grades: count,
  };
}
