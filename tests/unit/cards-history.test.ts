/** Cards 7 and 8, which compare files: the family grew, and the glow-up. Every name and ID here is invented. */
import { describe, expect, it } from "vitest";
import { buildCards } from "../../src/cards/index.ts";
import type { GradeCategory, GradeFinding } from "../../src/read/model.ts";
import { field, grade, modelOf, snapshot, withGrades } from "./helpers/model.ts";

const YEAR = 2026;

function fields(...ids: string[]) {
  return ids.map((id) => field(id));
}

/** A grade by the made-up pack "alpha". */
function a(day: string, pct: number) {
  return grade(day, { overallPct: pct, rubricPack: "alpha" });
}

/** A grade by the made-up pack "beta". */
function b(day: string, pct: number) {
  return grade(day, { overallPct: pct, rubricPack: "beta" });
}

function category(name: string, pct: number): GradeCategory {
  return { name, pct, grade: "C" };
}

function finding(id: string): GradeFinding {
  return { id, severity: "low", category: "Any", title: `Finding ${id}` };
}

function grew(...snapshots: Parameters<typeof modelOf>) {
  return buildCards(modelOf(...snapshots), YEAR).familyGrew;
}

describe("the family grew", () => {
  it("needs two snapshots taken in the year", () => {
    expect(grew(snapshot("2026-03-01", { dimensions: fields("a") }))).toBeNull();
    expect(grew(snapshot("2025-03-01", { dimensions: fields("a") }), snapshot("2026-03-01", { dimensions: fields("a", "b") }))).toBeNull();
  });

  it("compares the first and the last snapshot of the year by ID", () => {
    const card = grew(
      snapshot("2025-12-01", { dimensions: fields("gone-before-the-year", "a") }),
      snapshot("2026-01-15", { dimensions: fields("a", "b", "c"), metrics: fields("m1") }),
      snapshot("2026-06-15", { dimensions: fields("a", "b", "d", "came-and-went"), metrics: fields("m1", "m2") }),
      snapshot("2026-11-15", { dimensions: fields("a", "d", "e"), metrics: fields("m1", "m2") }),
    );
    expect(card).toEqual({
      platform: "cja",
      counted: ["dimension", "metric"],
      first: { takenAt: "2026-01-15T12:00:00.000Z", count: 4 },
      last: { takenAt: "2026-11-15T12:00:00.000Z", count: 5 },
      asWritten: false,
      added: 3,
      removed: 2,
      // "e" came in the last snapshot. "d" and "m2" came in one snapshot, and go by name.
      newest: ["e", "d", "m2"],
      snapshots: 3,
    });
  });

  it("counts a dimension and a metric with one ID as two components", () => {
    const card = grew(
      snapshot("2026-01-15", { dimensions: fields("shared"), metrics: fields("other") }),
      snapshot("2026-02-15", { dimensions: fields("shared"), metrics: fields("other", "shared") }),
    );
    expect(card).toMatchObject({ first: { count: 2 }, last: { count: 3 }, added: 1, removed: 0 });
  });

  it("names at most three added components, and none that the file gives no name", () => {
    const card = grew(
      snapshot("2026-01-15", { dimensions: fields("a") }),
      snapshot("2026-02-15", {
        dimensions: [field("a"), field("no-name", { name: null }), field("id-4", { name: "Delta" }), field("id-3", { name: "Alpha" })],
      }),
      snapshot("2026-03-15", {
        dimensions: [
          field("a"),
          field("no-name", { name: null }),
          field("id-4", { name: "Delta" }),
          field("id-3", { name: "Alpha" }),
          field("id-2", { name: "Zulu" }),
          field("id-1", { name: "Bravo" }),
        ],
      }),
    );
    expect(card?.added).toBe(5);
    expect(card?.newest).toEqual(["Bravo", "Zulu", "Alpha"]);
  });

  it("lists a name once when two added components share it", () => {
    const card = grew(
      snapshot("2026-01-15", { dimensions: fields("a") }),
      snapshot("2026-03-15", {
        dimensions: [field("a"), field("id-1", { name: "Copy" }), field("id-2", { name: "Copy" }), field("id-3", { name: "Other" })],
      }),
    );
    expect(card?.added).toBe(3);
    expect(card?.newest).toEqual(["Copy", "Other"]);
  });

  it("leaves out a family that one of the two snapshots was made without", () => {
    const card = grew(
      snapshot("2026-01-15", { dimensions: fields("a", "b") }),
      snapshot("2026-02-15", { dimensions: fields("a", "b", "c"), metrics: fields("m1", "m2") }),
    );
    expect(card).toMatchObject({ counted: ["dimension"], first: { count: 2 }, last: { count: 3 }, added: 1, removed: 0, newest: ["c"] });
    expect(grew(snapshot("2026-01-15", { dimensions: fields("a") }), snapshot("2026-02-15", { metrics: fields("m1") }))).toBeNull();
  });

  it("reads an AA year the same way", () => {
    const card = grew(
      snapshot("2026-01-15", { platform: "aa", dimensions: fields("evar1") }),
      snapshot("2026-02-15", { platform: "aa", dimensions: fields("evar1", "evar2") }),
    );
    expect(card).toMatchObject({ platform: "aa", added: 1 });
  });
});

describe("the glow-up", () => {
  const base = modelOf(snapshot("2026-01-15"), snapshot("2026-12-15"));
  const glow = (...grades: Parameters<typeof withGrades>[1][]) => buildCards(withGrades(base, ...grades), YEAR).glowUp;

  it("is made for a year that has grades and no snapshot", () => {
    const december = modelOf(snapshot("2025-12-15"));
    const cards = buildCards(withGrades(december, grade("2026-01-15", { overallPct: 60 }), grade("2026-12-15", { overallPct: 80 })), YEAR);
    expect(cards.glowUp).toMatchObject({
      first: { generatedAt: "2026-01-15T12:00:00.000Z", percent: 60 },
      last: { generatedAt: "2026-12-15T12:00:00.000Z", percent: 80 },
    });
    expect(cards.yearInNumbers).toBeNull();
  });

  it("needs two grades of the year", () => {
    expect(glow()).toBeNull();
    expect(glow(grade("2026-12-15", { overallPct: 90 }))).toBeNull();
    expect(glow(grade("2025-01-15", { overallPct: 50 }), grade("2026-12-15", { overallPct: 90 }))).toBeNull();
  });

  it("shows the first and the last grade of the year, in whole percents", () => {
    const card = glow(
      grade("2025-06-15", { grade: "F", overallPct: 20 }),
      grade("2026-01-15", { grade: "C+", overallPct: 67.6 }),
      grade("2026-06-15", { grade: "B", overallPct: 80 }),
      grade("2026-12-15", { grade: "B+", overallPct: 84.4 }),
    );
    expect(card).toEqual({
      first: { generatedAt: "2026-01-15T12:00:00.000Z", grade: "C+", percent: 68 },
      last: { generatedAt: "2026-12-15T12:00:00.000Z", grade: "B+", percent: 84 },
      asWritten: false,
      categories: [],
      findingsStopped: 0,
      rubricPack: "test",
      rubricVersion: "1.0",
      packNamed: false,
      grades: 3,
    });
  });

  it("counts the grades of the year by the rubric it shows", () => {
    const three = [
      grade("2026-01-15", { overallPct: 50 }),
      grade("2026-06-15", { overallPct: 60 }),
      grade("2026-12-15", { overallPct: 70 }),
    ];
    expect(glow(...three)?.grades).toBe(3);
    // A grade by another rubric is not counted.
    expect(glow(...three, grade("2026-08-15", { rubricPack: "other" }))?.grades).toBe(3);
  });

  it("compares only grades from one rubric pack and version", () => {
    const last = grade("2026-12-15", { overallPct: 90 });
    expect(glow(grade("2026-01-15", { rubricVersion: "0.9" }), last)).toBeNull();
    expect(glow(grade("2026-01-15", { rubricPack: "other" }), last)).toBeNull();
    expect(glow(grade("2026-01-15", { rubricPack: null }), grade("2026-12-15", { overallPct: 90, rubricPack: null }))).toBeNull();
    expect(glow(grade("2026-01-15", { rubricVersion: null }), grade("2026-12-15", { overallPct: 90, rubricVersion: null }))).toBeNull();
    // The oldest grade that matches the last one is the first.
    const card = glow(grade("2026-01-15", { rubricVersion: "0.9", overallPct: 10 }), grade("2026-03-15", { overallPct: 70 }), last);
    expect(card?.first).toMatchObject({ generatedAt: "2026-03-15T12:00:00.000Z", percent: 70 });
  });

  it("picks one pack the same way whatever the order of the grades, and names it when there is more than one", () => {
    // Both packs rose, and both have a grade of the last snapshot: the first pack by name is taken.
    const both = [a("2026-01-15", 40), b("2026-01-15", 50), a("2026-12-15", 60), b("2026-12-15", 90)];
    const card = glow(...both);
    expect(card).toMatchObject({ first: { percent: 40 }, last: { percent: 60 }, rubricPack: "alpha", packNamed: true });
    // The model holds grades oldest first. Grades of one time can come in either order.
    expect(glow(b("2026-01-15", 50), a("2026-01-15", 40), b("2026-12-15", 90), a("2026-12-15", 60))).toEqual(card);
    // A pack that did not rise gives way to one that did.
    expect(glow(a("2026-01-15", 70), b("2026-01-15", 50), a("2026-12-15", 60), b("2026-12-15", 90))).toMatchObject({
      rubricPack: "beta",
      last: { percent: 90 },
    });
    // A pack whose last grade is older gives way to one with a grade of a later snapshot.
    expect(glow(a("2026-01-15", 40), b("2026-01-15", 50), a("2026-06-15", 60), b("2026-12-15", 90))).toMatchObject({ rubricPack: "beta" });
    // With one pack, the pack is not named.
    expect(glow(a("2026-01-15", 40), a("2026-12-15", 60))).toMatchObject({ rubricPack: "alpha", packNamed: false });
    // A grade time with no zone and one with "Z" are level when their digits are.
    const written = { generatedAt: "2026-12-15T12:00:00.000" };
    expect(
      glow(
        a("2026-01-15", 40),
        b("2026-01-15", 50),
        grade("2026-12-15", { overallPct: 60, rubricPack: "alpha", ...written }),
        b("2026-12-15", 90),
      ),
    ).toMatchObject({ rubricPack: "alpha" });
  });

  it("is left out when the score did not rise, also when the rise does not show in whole percents", () => {
    expect(glow(grade("2026-01-15", { overallPct: 80 }), grade("2026-12-15", { overallPct: 80 }))).toBeNull();
    expect(glow(grade("2026-01-15", { overallPct: 80 }), grade("2026-12-15", { overallPct: 70 }))).toBeNull();
    expect(glow(grade("2026-01-15", { overallPct: 79.6 }), grade("2026-12-15", { overallPct: 80.4 }))).toBeNull();
    expect(glow(grade("2026-01-15", { overallPct: 79 }), grade("2026-12-15", { overallPct: 80 }))).not.toBeNull();
  });

  it("matches categories by name and marks the one that rose most", () => {
    const card = glow(
      grade("2026-01-15", {
        overallPct: 50,
        categories: [category("Only before", 10), category("Naming", 60), category("Governance", 40)],
      }),
      grade("2026-12-15", {
        overallPct: 70,
        categories: [category("Governance", 55), category("Only after", 90), category("Naming", 75), category("Absent before", 5)],
      }),
    );
    // Governance and Naming both rose by 15. The first by name leads.
    expect(card?.categories).toEqual([
      { name: "Governance", before: 40, after: 55, top: true },
      { name: "Naming", before: 60, after: 75, top: false },
    ]);
  });

  it("shows only the categories that rose, never one that held or fell", () => {
    const card = glow(
      grade("2026-01-15", { overallPct: 50, categories: [category("Naming", 60), category("Schema", 70), category("Clarity", 40)] }),
      grade("2026-12-15", { overallPct: 70, categories: [category("Naming", 60), category("Schema", 65), category("Clarity", 45)] }),
    );
    expect(card?.categories).toEqual([{ name: "Clarity", before: 40, after: 45, top: true }]);
    // With no category that rose, the card shows the grades alone.
    const flat = glow(
      grade("2026-01-15", { overallPct: 50, categories: [category("Naming", 60)] }),
      grade("2026-12-15", { overallPct: 70, categories: [category("Naming", 55)] }),
    );
    expect(flat?.categories).toEqual([]);
  });

  it("needs a rise of 5 points when the letter grade did not change", () => {
    const within = (from: number, to: number) =>
      glow(grade("2026-01-15", { grade: "F", overallPct: from }), grade("2026-12-15", { grade: "F", overallPct: to }));
    expect(within(41, 43)).toBeNull();
    expect(within(41, 45)).toBeNull();
    expect(within(41, 46)).toMatchObject({ first: { percent: 41 }, last: { percent: 46 } });
    expect(within(46, 41)).toBeNull();
    // A new letter needs no more than a rise that shows.
    expect(glow(grade("2026-01-15", { grade: "C", overallPct: 70 }), grade("2026-12-15", { grade: "C+", overallPct: 78 }))).not.toBeNull();
  });

  it("keeps the five categories that rose most, in the order of the last grade", () => {
    const names = ["A", "B", "C", "D", "E", "F", "G"];
    const rises = [1, 30, 2, 9, 8, 0, 7];
    const card = glow(
      grade("2026-01-15", { overallPct: 50, categories: names.map((name) => category(name, 50)) }),
      grade("2026-12-15", { overallPct: 70, categories: names.map((name, index) => category(name, 50 + (rises[index] ?? 0))) }),
    );
    expect(card?.categories.map((one) => one.name)).toEqual(["B", "C", "D", "E", "G"]);
    expect(card?.categories.filter((one) => one.top).map((one) => one.name)).toEqual(["B"]);
  });

  it("takes a category name once, however often a file repeats it", () => {
    const repeated = Array.from({ length: 14 }, (_, index) => category("Governance", 60 + index));
    const card = glow(
      grade("2026-01-15", { overallPct: 50, categories: [category("Governance", 40), category("Governance", 10), category("Naming", 50)] }),
      grade("2026-12-15", { overallPct: 70, categories: [...repeated, category("Naming", 55)] }),
    );
    expect(card?.categories).toEqual([
      { name: "Governance", before: 40, after: 60, top: true },
      { name: "Naming", before: 50, after: 55, top: false },
    ]);
  });

  it("counts the findings of the first grade that the last grade no longer has", () => {
    const card = glow(
      grade("2026-01-15", { overallPct: 50, findings: [finding("R1"), finding("R2"), finding("R2"), finding("R3")] }),
      grade("2026-12-15", { overallPct: 70, findings: [finding("R3"), finding("R4")] }),
    );
    expect(card?.findingsStopped).toBe(2);
  });
});
