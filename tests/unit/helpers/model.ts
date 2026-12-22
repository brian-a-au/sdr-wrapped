/**
 * Small hand-made models for the card tests. Every name and ID here is invented.
 */
import type { BuiltComponent, Component, DerivedField, Grade, Model, Snapshot } from "../../../src/read/model.ts";

export function field(id: string, parts: Partial<Component> = {}): Component {
  return { id, name: id, description: null, tags: [], ...parts };
}

export function built(id: string, parts: Partial<BuiltComponent> = {}): BuiltComponent {
  return {
    ...field(id),
    owner: null,
    created: null,
    modified: null,
    approved: null,
    sharedTo: null,
    complexityScore: null,
    functionsUsed: [],
    metricReferences: null,
    ...parts,
  };
}

export function derived(id: string, parts: Partial<DerivedField> = {}): DerivedField {
  return { id, name: id, complexityScore: null, functionsUsed: [], ...parts };
}

/** A snapshot taken at noon UTC on the day given, e.g., "2026-03-28". */
export function snapshot(day: string, parts: Partial<Snapshot> = {}): Snapshot {
  return {
    kind: "snapshot",
    platform: "cja",
    implementationId: "dv_test_one",
    implementationName: "Test data view",
    takenAt: `${day}T12:00:00.000Z`,
    dimensions: [],
    metrics: [],
    segments: [],
    calculatedMetrics: [],
    derivedFields: [],
    holds: ["segments", "calculatedMetrics", "derivedFields"],
    ...parts,
  };
}

/** A model of the snapshots, which must be oldest first. */
export function modelOf(...snapshots: Snapshot[]): Model {
  const newest = snapshots.at(-1);
  if (!newest) throw new Error("A model needs a snapshot.");
  return {
    implementation: { platform: newest.platform, id: newest.implementationId, name: newest.implementationName },
    snapshots,
    grades: [],
    year: Number(newest.takenAt.slice(0, 4)),
  };
}

/** A time on a day, as the readers write it. */
export function at(day: string): string {
  return `${day}T09:00:00.000Z`;
}

/** A letter for a percent, as a rubric might give it: 90 and up is an A, under 60 an F. */
function letterOf(percent: number): string {
  return percent >= 90 ? "A" : percent >= 80 ? "B" : percent >= 70 ? "C" : percent >= 60 ? "D" : "F";
}

/**
 * A grade of the snapshot taken at noon UTC on the day given, by the made-up pack "test" in
 * version 1.0. Its letter follows its percent unless one is given, so a rise of a whole band shows in it.
 */
export function grade(day: string, parts: Partial<Grade> = {}): Grade {
  return {
    kind: "grade",
    implementationId: "dv_test_one",
    implementationName: "Test data view",
    platform: "cja",
    grade: letterOf(parts.overallPct ?? 60),
    overallPct: 60,
    componentsEvaluated: null,
    categories: [],
    findings: [],
    generatedAt: `${day}T12:00:00.000Z`,
    rubricPack: "test",
    rubricVersion: "1.0",
    ...parts,
  };
}

/** The model with grades, which must be oldest first. */
export function withGrades(model: Model, ...grades: Grade[]): Model {
  return { ...model, grades };
}
