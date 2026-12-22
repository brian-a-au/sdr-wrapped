/**
 * Checks the fixture files against expected.json, the counts the fixture script planted.
 * Each count here is worked out in the test, in the plainest way, from what the readers give.
 */
import { describe, expect, it } from "vitest";
import { EXPECTED_FILE, makeFixtures } from "../../scripts/fixtures/index.ts";
import type { BuiltComponent, Component, Model, Snapshot } from "../../src/read/model.ts";
import { NOT_A_NUMBER_NOTE } from "../../src/read/not-a-number.ts";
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

interface Ranked {
  name: string;
  components: number;
}

/** Each name with how many components carry it, the most first, level ones by name. */
function ranked(lists: ReadonlyArray<readonly string[]>): Ranked[] {
  const counts = new Map<string, number>();
  for (const list of lists) for (const name of new Set(list)) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts]
    .map(([name, components]) => ({ name, components }))
    .toSorted((a, b) => b.components - a.components || a.name.localeCompare(b.name));
}

/** The first ones lead, each alone and in order, and the first leads the second by a clear margin. */
function expectClearLead(all: Ranked[], top: Ranked[]) {
  expect(all.slice(0, top.length)).toEqual(top);
  const counts = all.map((entry) => entry.components);
  expect(counts[0]).toBeGreaterThanOrEqual(1.2 * counts[1]!);
  for (let index = 0; index < top.length; index += 1) expect(counts[index]).toBeGreaterThan(counts[index + 1] ?? 0);
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The day with the most creates and edits, and the weekday with the most, both in UTC. Each must lead alone. */
function checkDays(model: Model, families: ReadonlyArray<"segments" | "calculatedMetrics">, counts: Expected) {
  const year = String(model.year);
  const all = everyDated(model, families);
  const times = [
    ...all.flatMap(({ component }) => (component.created?.startsWith(year) ? [component.created] : [])),
    ...all
      .filter(({ component }) => !component.created?.startsWith(year))
      .flatMap(({ modified }) => [...modified].filter((time) => time.startsWith(year))),
  ];
  const byDay = new Map<string, number>();
  const byWeekday = Array.from({ length: 7 }, () => 0);
  for (const time of times) {
    byDay.set(time.slice(0, 10), (byDay.get(time.slice(0, 10)) ?? 0) + 1);
    byWeekday[new Date(time).getUTCDay()]! += 1;
  }
  const days = [...byDay].toSorted((a, b) => b[1] - a[1]);
  const [date, count] = days[0]!;
  expect(days[1]![1]).toBeLessThan(count);
  expect({ date, count }).toEqual({ date: counts.busiestDay.date, count: counts.busiestDay.count });
  expect(`${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`).toBe(counts.busiestDay.name);
  expect(WEEKDAYS[new Date(date).getUTCDay()]).toBe(counts.busiestDay.weekday);
  // The busiest day lies in the busiest month.
  expect(Number(date.slice(5, 7))).toBe(counts.busiestMonth.month);

  const top = Math.max(...byWeekday);
  expect(byWeekday.filter((n) => n === top)).toHaveLength(1);
  expect({ weekday: WEEKDAYS[byWeekday.indexOf(top)], count: top }).toEqual(counts.favoriteWeekday);
}

/** The tags of the December snapshot, over dimensions, metrics, segments and calculated metrics. */
function checkTags(model: Model, tags: Expected) {
  const { december } = edge(model);
  const all: Component[] = [...december.dimensions, ...december.metrics, ...december.segments, ...december.calculatedMetrics];
  expect(all.filter((component) => component.tags.length > 0)).toHaveLength(tags.tagged);
  expect(new Set(all.flatMap((component) => component.tags)).size).toBe(tags.different);
  expectClearLead(ranked(all.map((component) => component.tags)), tags.top);
}

describe("the fixture files", () => {
  it("are the files the fixture script writes, byte for byte", () => {
    const written = makeFixtures();
    const committed = committedFixtures();
    expect([...committed.keys()].toSorted()).toEqual([...written.keys()].toSorted());
    for (const [file, content] of written) expect(committed.get(file) === content, file).toBe(true);
  });

  it("are all read with no notes, but for the one planted with NaN values", () => {
    const withNaN = expected.shapes.filesWithNaN.map((name: string) => `shapes/${name}`);
    for (const [file, content] of committedFixtures()) {
      if (file === EXPECTED_FILE) continue;
      expect(readFile(file, content), file).toMatchObject({ status: "read", notes: withNaN.includes(file) ? [NOT_A_NUMBER_NOTE] : [] });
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
    // Every segment and calculated metric created in the year has an owner, so the count is all of them.
    expect(created.every(({ component }) => component.owner !== null)).toBe(true);
    expect(owners.size).toBe(expected.cja.topBuilders.owners);
    expect(created).toHaveLength(expected.cja.topBuilders.created);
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

  it("has the planted functions in the December snapshot", () => {
    const { december } = edge(model);
    const families = [
      ["segment", december.segments],
      ["calculatedMetric", december.calculatedMetrics],
      ["derivedField", december.derivedFields],
    ] as const;
    const lists = families.flatMap(([, components]) => components.map((component) => component.functionsUsed));
    const counted = families.filter(([, components]) => components.some((component) => component.functionsUsed.length > 0));
    expect(counted.map(([family]) => family)).toEqual(expected.cja.functions.families);
    const all = ranked(lists);
    expectClearLead(all, expected.cja.functions.top);
    expect(all).toHaveLength(expected.cja.functions.inUse);
    // The favorite's count in each family, counted from the files. A family with none is left out.
    const { favorite } = expected.cja.functions;
    expect(favorite.name).toBe(expected.cja.functions.top[0].name);
    const byFamily = Object.fromEntries(
      families
        .map(
          ([family, components]) =>
            [family, components.filter((component) => component.functionsUsed.includes(favorite.name)).length] as const,
        )
        .filter(([, count]) => count > 0),
    );
    expect(byFamily).toEqual(favorite.byFamily);
    // The most complex card shows the functions of its component. They stay as planted.
    expect(december.calculatedMetrics.find((metric) => metric.name === expected.cja.mostComplex.name)?.functionsUsed).toEqual(
      expected.cja.mostComplex.functions,
    );
  });

  it("has the planted tags in the December snapshot", () => {
    checkTags(model, expected.cja.tags);
  });

  it("has the planted most shared component, shared with more than any other", () => {
    const all = dated(edge(model).december, both);
    const shared = all.filter((component) => (component.sharedTo ?? 0) >= 1);
    expect(shared).toHaveLength(expected.cja.shared.shared);
    const sorted = shared.toSorted((a, b) => (b.sharedTo ?? 0) - (a.sharedTo ?? 0));
    expect(sorted[0]).toMatchObject({ name: expected.cja.shared.top.name, sharedTo: expected.cja.shared.top.count });
    expect(sorted[1]?.sharedTo).toBeLessThan(expected.cja.shared.top.count);
    const family = edge(model).december.segments.includes(sorted[0]!) ? "segment" : "calculatedMetric";
    expect(family).toBe(expected.cja.shared.top.kind);
    expect(expected.cja.shared.families).toEqual(["segment", "calculatedMetric"]);
  });

  it("has the planted count of approved segments and calculated metrics", () => {
    const all = dated(edge(model).december, both);
    const saying = all.filter((component) => component.approved !== null);
    expect(saying).toHaveLength(expected.cja.approved.saying);
    expect(all.filter((component) => component.approved === true)).toHaveLength(expected.cja.approved.approved);
    expect(expected.cja.approved.approved).toBeGreaterThan(0);
    expect(expected.cja.approved.approved).toBeLessThan(expected.cja.approved.saying);
    expect(expected.cja.approved.families).toEqual(["segment", "calculatedMetric"]);
    // Family by family, and how many of the approved ones were created or edited in the year.
    const year = String(expected.cja.year);
    const { december } = edge(model);
    for (const [family, components] of [
      ["segment", december.segments],
      ["calculatedMetric", december.calculatedMetrics],
    ] as const) {
      const yes = components.filter((component) => component.approved === true);
      expect(yes, family).toHaveLength(expected.cja.approved.byFamily[family]);
    }
    const changed = all.filter(
      (component) => component.approved === true && [component.created, component.modified].some((time) => time?.startsWith(year)),
    );
    expect(changed).toHaveLength(expected.cja.approved.changedThisYear);
    expect(expected.cja.approved.byFamily.segment + expected.cja.approved.byFamily.calculatedMetric).toBe(expected.cja.approved.approved);
  });

  it("has the planted busiest day and favorite weekday", () => {
    checkDays(model, both, { ...expected.cja, busiestMonth: expected.cja.built.busiestMonth });
    expect(expected.cja.busiestDay.families).toEqual(["segment", "calculatedMetric"]);
  });

  it("has the numbers the architect label reads, away from the thresholds", () => {
    const { december } = edge(model);
    const scores = [...dated(december, both), ...december.derivedFields].map((component) => component.complexityScore ?? 0);
    expect(expected.cja.archetype).toEqual({
      label: "The architect",
      functionsInUse: expected.cja.functions.inUse,
      highestComplexityScore: Math.max(...scores),
    });
    expect(expected.cja.archetype.functionsInUse).toBeGreaterThan(8);
    expect(expected.cja.archetype.highestComplexityScore).toBeGreaterThan(80);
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
    expect(created.every(({ component }) => component.owner !== null)).toBe(true);
    expect(owners.size).toBe(expected.aa.topBuilders.owners);
    expect(created).toHaveLength(expected.aa.topBuilders.created);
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
  it("has the planted tags in the December snapshot", () => {
    checkTags(model, expected.aa.tags);
  });

  it("gives no functions, sharing or approval, as aa_auto_sdr files do not", () => {
    const { december } = edge(model);
    const all = dated(december, ["segments", "calculatedMetrics"]);
    expect(all.every((component) => component.functionsUsed.length === 0)).toBe(true);
    expect(all.every((component) => component.sharedTo === null && component.approved === null)).toBe(true);
    expect(expected.aa).toMatchObject({ functions: null, shared: null, approved: null });
  });

  it("has the planted busiest day and favorite weekday of segments", () => {
    checkDays(model, segments, { ...expected.aa, busiestMonth: expected.aa.segments.busiestMonth });
    expect(expected.aa.busiestDay.families).toEqual(["segment"]);
  });

  it("has the numbers the collaborator label reads, with a label other than the CJA year's", () => {
    expect(expected.aa.archetype).toEqual({ label: "The collaborator", ownersWhoCreated: expected.aa.builders.length });
    expect(expected.aa.archetype.label).not.toBe(expected.cja.archetype.label);
  });
});
