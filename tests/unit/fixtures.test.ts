/**
 * Checks the fixture files against expected.json, the counts the fixture script planted.
 * Each count here is worked out in the test, in the plainest way, from what the readers give.
 */
import { describe, expect, it } from "vitest";
import { EXPECTED_FILE, makeFixtures } from "../../scripts/fixtures/index.ts";
import type { BuiltComponent, Component, Model, Snapshot } from "../../src/read/model.ts";
import { readFile } from "../../src/read/read-file.ts";
import { committedFixtures, dated, type Expected, expectedCounts, loadFixtures, modelOf } from "./helpers/fixtures.ts";

const expected = expectedCounts();

function edge(model: Model): { january: Snapshot; december: Snapshot } {
  const january = model.snapshots[0];
  const december = model.snapshots.at(-1);
  if (!january || !december) throw new Error("The model has no snapshots.");
  return { january, december };
}

function sizes(snapshot: Snapshot) {
  return {
    dimensions: snapshot.dimensions.length,
    metrics: snapshot.metrics.length,
    segments: snapshot.segments.length,
    calculatedMetrics: snapshot.calculatedMetrics.length,
  };
}

/** Every segment or calculated metric of the year, by ID, with each modified date any snapshot showed. */
function everyDated(model: Model, families: ReadonlyArray<"segments" | "calculatedMetrics">) {
  const all = new Map<string, { component: BuiltComponent; modified: Set<string> }>();
  for (const snapshot of model.snapshots) {
    for (const component of dated(snapshot, families)) {
      const entry = all.get(component.id) ?? { component, modified: new Set<string>() };
      if (component.modified) entry.modified.add(component.modified);
      all.set(component.id, entry);
    }
  }
  return [...all.values()];
}

function byMonth(times: string[], year: number): number[] {
  const counts = Array.from({ length: 12 }, () => 0);
  for (const time of times) if (time.startsWith(String(year))) counts[Number(time.slice(5, 7)) - 1]! += 1;
  return counts;
}

function checkActivity(model: Model, families: ReadonlyArray<"segments" | "calculatedMetrics">, counts: Expected) {
  const year = String(model.year);
  const { january, december } = edge(model);
  const all = everyDated(model, families);
  const created = all.filter(({ component }) => component.created?.startsWith(year));
  // An edit is a modified date in the year on a component that was created before it.
  const edits = all
    .filter(({ component }) => !component.created?.startsWith(year))
    .flatMap(({ modified }) => [...modified].filter((time) => time.startsWith(year)));

  expect(created).toHaveLength(counts.created);
  expect(edits).toHaveLength(counts.edited);
  expect(dated(january, families)).toHaveLength(counts.january);
  expect(dated(december, families)).toHaveLength(counts.december);
  expect(dated(december, families).length - dated(january, families).length).toBe(counts.change);

  const createdByMonth = byMonth(
    created.map(({ component }) => component.created ?? ""),
    model.year,
  );
  const editedByMonth = byMonth(edits, model.year);
  expect(createdByMonth).toEqual(counts.createdByMonth);
  expect(editedByMonth).toEqual(counts.editedByMonth);
  const activity = createdByMonth.map((count, month) => count + editedByMonth[month]!);
  expect(activity).toEqual(counts.activityByMonth);
  expect(Math.max(...activity)).toBe(counts.busiestMonth.count);
  expect(activity.indexOf(Math.max(...activity)) + 1).toBe(counts.busiestMonth.month);
  expect(activity.filter((count) => count === Math.max(...activity))).toHaveLength(1);
  expect(Math.min(...activity)).toBe(counts.quietestMonth.count);
  expect(activity.indexOf(Math.min(...activity)) + 1).toBe(counts.quietestMonth.month);

  // Everything created in the year is still there in December, so the newest snapshot alone gives the same count.
  expect(dated(december, families).filter((component) => component.created?.startsWith(year))).toHaveLength(counts.created);

  const present = new Set(dated(december, families).map((component) => component.id));
  expect(all.filter(({ component }) => !present.has(component.id))).toHaveLength(counts.removed);
  return created;
}

function checkOldest(model: Model, families: ReadonlyArray<"segments" | "calculatedMetrics">, oldest: Expected) {
  const withDate = dated(edge(model).december, families).filter((component) => component.modified !== null);
  const sorted = withDate.toSorted((a, b) => (a.modified ?? "").localeCompare(b.modified ?? ""));
  expect(sorted[0]?.name).toBe(oldest.name);
  expect(sorted[0]?.modified).toBe(oldest.lastChanged.replace("Z", ".000Z"));
  expect(model.snapshots[0]?.segments.find((segment) => segment.name === oldest.name)?.modified).toBe(sorted[0]?.modified);
}

function fieldsOf(snapshot: Snapshot): Component[] {
  return [...snapshot.dimensions, ...snapshot.metrics];
}

function styleOf(name: string): "spaces" | "snake" | "kebab" | "pascal" {
  if (name.includes(" ")) return "spaces";
  if (name.includes("_")) return "snake";
  return name.includes("-") ? "kebab" : "pascal";
}

function checkFields(model: Model, fields: Expected) {
  const all = fieldsOf;
  const { january, december } = edge(model);
  const before = new Set(all(january).map((field) => field.id));
  const after = new Set(all(december).map((field) => field.id));
  expect(before.size).toBe(fields.january);
  expect(after.size).toBe(fields.december);
  expect([...after].filter((id) => !before.has(id))).toHaveLength(fields.added);
  expect([...before].filter((id) => !after.has(id))).toHaveLength(fields.removed);

  // The newest fields, by the first snapshot that has each one.
  const firstSeen = new Map<string, number>();
  model.snapshots.forEach((snapshot, index) => {
    for (const field of all(snapshot)) if (!firstSeen.has(field.id)) firstSeen.set(field.id, index);
  });
  const newest = all(december).toSorted((a, b) => (firstSeen.get(b.id) ?? 0) - (firstSeen.get(a.id) ?? 0));
  expect(newest.slice(0, fields.newest.length).map((field) => field.name)).toEqual(fields.newest);
}

function checkNaming(model: Model, naming: Expected) {
  const { december } = edge(model);
  const all: Component[] = [...december.dimensions, ...december.metrics, ...december.segments, ...december.calculatedMetrics];
  const styles = { spaces: 0, snake: 0, pascal: 0, kebab: 0 };
  for (const component of all) styles[styleOf(component.name ?? "")] += 1;

  expect(all).toHaveLength(naming.names);
  expect(all.every((component) => component.name !== null)).toBe(true);
  expect(all.filter((component) => component.description !== null)).toHaveLength(naming.described);
  expect(Math.round((100 * naming.described) / naming.names)).toBe(naming.describedPercent);
  expect(all.filter((component) => component.tags.length > 0)).toHaveLength(naming.tagged);
  expect(Math.round((100 * naming.tagged) / naming.names)).toBe(naming.taggedPercent);
  expect(all.filter((component) => /(v2|final)$/i.test(component.name ?? ""))).toHaveLength(naming.versionEndings);
  expect(all.filter((component) => /(new|old|copy|v\d+|final)$/i.test(component.name ?? ""))).toHaveLength(naming.versionEndings);
  expect(styles).toEqual(naming.styles);
}

describe("the fixture files", () => {
  it("are the files the fixture script writes, byte for byte", () => {
    const written = makeFixtures();
    const committed = committedFixtures();
    expect([...committed.keys()].toSorted()).toEqual([...written.keys()].toSorted());
    for (const [file, content] of written) expect(committed.get(file) === content, file).toBe(true);
  });

  it("are all read with no notes", () => {
    for (const [file, content] of committedFixtures()) {
      if (file === EXPECTED_FILE) continue;
      expect(readFile(file, content), file).toMatchObject({ status: "read", notes: [] });
    }
  });

  it("stop as a mixed set when the CJA and AA years are loaded together", () => {
    expect(loadFixtures("cja", "aa", "grader")).toMatchObject({
      ok: false,
      ids: [expected.cja.implementation.id, expected.aa.implementation.id],
    });
  });
});

describe("the CJA year", () => {
  const model = modelOf(loadFixtures("cja", "grader"));
  const both = ["segments", "calculatedMetrics"] as const;

  it("is one data view with twelve snapshots in order", () => {
    expect(model.implementation).toEqual(expected.cja.implementation);
    expect(model.year).toBe(expected.cja.year);
    expect(model.snapshots).toHaveLength(expected.cja.snapshots);
    expect(model.snapshots.map((snapshot) => snapshot.takenAt)).toEqual(expected.cja.snapshotTimes);
    expect(sizes(edge(model).january)).toEqual(expected.cja.january);
    expect(sizes(edge(model).december)).toEqual(expected.cja.december);
    expect(edge(model).december.derivedFields).toHaveLength(expected.cja.derivedFields);
  });

  it("has the mockup's numbers", () => {
    expect(expected.cja.built).toMatchObject({
      created: 148,
      edited: 412,
      change: 111,
      busiestMonth: { name: "October", count: 71 },
      quietestMonth: { name: "July", count: 22 },
    });
    expect(expected.cja.fields).toMatchObject({ january: 287, december: 331, added: 52, removed: 8 });
    expect(expected.cja.naming).toMatchObject({ describedPercent: 41, taggedPercent: 23, versionEndings: 12 });
    expect(expected.cja.grades).toMatchObject({ first: { grade: "C+", overallPercent: 68 }, last: { grade: "B+", overallPercent: 84 } });
    expect(expected.cja.grades.findingsStopped).toHaveLength(9);
  });

  it("has the planted counts of segments and calculated metrics created, edited and removed", () => {
    const created = checkActivity(model, both, expected.cja.built);
    const owners = new Map<string, number>();
    for (const { component } of created) owners.set(component.owner ?? "", (owners.get(component.owner ?? "") ?? 0) + 1);
    const builders = [...owners].map(([name, count]) => ({ name, created: count })).toSorted((a, b) => b.created - a.created);
    expect(builders).toEqual(expected.cja.builders);
  });

  it("has the planted oldest component", () => {
    checkOldest(model, both, expected.cja.oldest);
  });

  it("has the planted most complex component among those touched in the year", () => {
    const year = String(model.year);
    const all = dated(edge(model).december, both);
    const touched = all.filter((component) => component.modified?.startsWith(year));
    const top = touched.toSorted((a, b) => (b.complexityScore ?? 0) - (a.complexityScore ?? 0));
    expect(top[0]).toMatchObject({ name: expected.cja.mostComplex.name, complexityScore: expected.cja.mostComplex.score });
    expect(top[1]?.complexityScore).toBeLessThan(expected.cja.mostComplex.score);
    expect(edge(model).december.calculatedMetrics).toContain(top[0]);
    expect(Math.max(...all.map((component) => component.complexityScore ?? 0))).toBe(
      expected.cja.mostComplex.higherScoreNotTouchedThisYear,
    );
    expect(Math.max(...edge(model).december.derivedFields.map((field) => field.complexityScore ?? 0))).toBeLessThan(
      expected.cja.mostComplex.score,
    );
  });

  it("has the planted counts of dimensions and metrics", () => {
    checkFields(model, expected.cja.fields);
  });

  it("has the planted naming counts", () => {
    checkNaming(model, expected.cja.naming);
  });

  it("has the two planted grades", () => {
    const grades = expected.cja.grades;
    expect(model.grades).toHaveLength(grades.files);
    const [first, last] = model.grades;
    for (const [grade, planted] of [
      [first, grades.first],
      [last, grades.last],
    ] as const) {
      expect(grade).toMatchObject({
        generatedAt: planted.generatedAt,
        grade: planted.grade,
        overallPct: planted.overallPercent,
        rubricPack: grades.rubric.pack,
        rubricVersion: grades.rubric.version,
      });
      expect(grade?.categories.map(({ name, pct }) => ({ name, percent: pct }))).toEqual(planted.categories);
      expect(grade?.findings).toHaveLength(planted.findings);
    }
    const before = new Set(first?.findings.map((finding) => finding.id));
    const after = new Set(last?.findings.map((finding) => finding.id));
    expect([...before].filter((id) => !after.has(id))).toEqual(grades.findingsStopped);
    expect([...before].filter((id) => after.has(id))).toEqual(grades.findingsKept);
    expect([...after].filter((id) => !before.has(id))).toEqual(grades.findingsStarted);
    // Each grade is for a snapshot in the set.
    expect(expected.cja.snapshotTimes).toEqual(expect.arrayContaining([first?.generatedAt, last?.generatedAt]));
  });
});

describe("the AA year", () => {
  const model = modelOf(loadFixtures("aa"));
  const segments = ["segments"] as const;

  it("is one report suite with twelve snapshots in order", () => {
    expect(model.implementation).toEqual(expected.aa.implementation);
    expect(model.year).toBe(expected.aa.year);
    expect(model.snapshots.map((snapshot) => snapshot.takenAt)).toEqual(expected.aa.snapshotTimes);
    expect(sizes(edge(model).january)).toEqual(expected.aa.january);
    expect(sizes(edge(model).december)).toEqual(expected.aa.december);
    expect(model.grades).toEqual([]);
  });

  it("has the planted counts of segments created, edited and removed", () => {
    const created = checkActivity(model, segments, expected.aa.segments);
    const owners = new Map<string, number>();
    for (const { component } of created) owners.set(component.owner ?? "", (owners.get(component.owner ?? "") ?? 0) + 1);
    const builders = [...owners].map(([ownerId, count]) => ({ ownerId, created: count })).toSorted((a, b) => b.created - a.created);
    expect(builders).toEqual(expected.aa.builders);
  });

  it("has calculated metrics with no dates", () => {
    const { january, december } = edge(model);
    const counts = expected.aa.calculatedMetrics;
    expect(december.calculatedMetrics.filter((metric) => metric.created !== null || metric.modified !== null)).toHaveLength(
      counts.withDates,
    );
    const before = new Set(january.calculatedMetrics.map((metric) => metric.id));
    const after = new Set(december.calculatedMetrics.map((metric) => metric.id));
    expect([...after].filter((id) => !before.has(id))).toHaveLength(counts.added);
    expect([...before].filter((id) => !after.has(id))).toHaveLength(counts.removed);
  });

  it("has the planted oldest segment, dimensions and metrics, and naming counts", () => {
    checkOldest(model, segments, expected.aa.oldest);
    checkFields(model, expected.aa.fields);
    checkNaming(model, expected.aa.naming);
  });
});
