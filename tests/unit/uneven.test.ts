/** Files of one day that differ a lot in size, as real files showed, and what the cards leave out for them. */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildCards } from "../../src/cards/index.ts";
import { viewYear } from "../../src/cards/year-view.ts";
import { fileRows } from "../../src/page/describe.ts";
import { readFile } from "../../src/read/read-file.ts";
import { committedFixtures, expectedCounts, loadFixtureFiles, loadFixtures, modelOf } from "./helpers/fixtures.ts";
import { field, grade, modelOf as modelOfSnapshots, snapshot, withGrades } from "./helpers/model.ts";

const { uneven } = expectedCounts();
const YEAR = 2026;

const taken = (time: string, count: number) => ({
  ...snapshot(time.slice(0, 10), { dimensions: Array.from({ length: count }, (_, index) => field(`d${index}`)) }),
  takenAt: time,
});
const grew = (...snapshots: Array<ReturnType<typeof taken>>) => buildCards(modelOfSnapshots(...snapshots), YEAR).familyGrew;

describe("files of one day that differ a lot in size", () => {
  const cards = buildCards(modelOf(loadFixtures("uneven")), uneven.year);

  it("give no growth, no change in numbers and no glow-up", () => {
    expect(cards.familyGrew).toBeNull();
    expect(cards.yearInNumbers?.change).toBeNull();
    expect(cards.glowUp).toBeNull();
    // What the dates say is still there.
    expect(cards.yearInNumbers?.created).toBe(3);
  });

  it("say so on the smaller file of the day alone, with both sizes", () => {
    const readings = [...committedFixtures()]
      .filter(([file]) => file.startsWith("uneven/"))
      .map(([file, text]) => readFile(path.basename(file), text));
    const noted = fileRows(readings, "UTC").filter((row) => row.notes.length > 0);
    const why = "The cards leave out a change over the year that is most likely from such a difference.";
    expect(Object.fromEntries(noted.map((row) => [row.name, row.notes]))).toEqual({
      "uneven-sdr-2026-12-part.json": [
        `Another file of this day has ${uneven.whole} dimensions and metrics, and this one ${uneven.inPart}. ${why}`,
      ],
      "uneven-grade-2026-12-part.json": [
        `Another grade of this day covers ${uneven.gradeWhole} components, and this one ${uneven.gradeInPart}. ${why}`,
      ],
    });
  });

  it("keep a real growth: no two files of one day disagree", () => {
    const months = modelOf(loadFixtureFiles("uneven/uneven-sdr-2026-07.json", "uneven/uneven-sdr-2026-12-whole.json"));
    expect(buildCards(months, YEAR).familyGrew).toMatchObject({ first: { count: uneven.inPart }, last: { count: uneven.whole } });
    const readings = [...committedFixtures()]
      .filter(([file]) => /uneven-sdr.*(?:07|whole)/.test(file))
      .map(([file, text]) => readFile(file, text));
    expect(fileRows(readings, "UTC").every((row) => row.notes.length === 0)).toBe(true);
  });

  it("keep the change when the first and the last file agree, and only a file between them is small", () => {
    expect(
      grew(
        taken("2026-01-10T10:00:00.000Z", 50),
        taken("2026-06-10T10:00:00.000Z", 5),
        taken("2026-06-10T10:10:00.000Z", 52),
        taken("2026-12-10T10:00:00.000Z", 55),
      ),
    ).toMatchObject({ first: { count: 50 }, last: { count: 55 } });
    // The small one is the last of the year.
    expect(
      grew(taken("2026-01-10T10:00:00.000Z", 50), taken("2026-12-10T10:00:00.000Z", 55), taken("2026-12-10T10:10:00.000Z", 5)),
    ).toBeNull();
  });

  it("have every other card read the whole file, also when the one in part is the last of the day", () => {
    const whole = taken("2026-12-10T10:00:00.000Z", 50);
    const inPart = taken("2026-12-10T10:10:00.000Z", 5);
    expect(viewYear(modelOfSnapshots(whole, inPart), YEAR, "UTC")?.reference).toBe(whole);
    expect(viewYear(modelOfSnapshots({ ...inPart, takenAt: "2026-12-10T09:00:00.000Z" }, whole), YEAR, "UTC")?.reference).toBe(whole);
    // A small difference is a change of the day, so the last file counts.
    const later = taken("2026-12-10T10:10:00.000Z", 48);
    expect(viewYear(modelOfSnapshots(whole, later), YEAR, "UTC")?.reference).toBe(later);
  });

  it("need less than half, and one day in the zone", () => {
    const [half, less] = [taken("2026-06-10T10:00:00.000Z", 25), taken("2026-06-10T10:00:00.000Z", 24)];
    const whole = taken("2026-06-10T10:10:00.000Z", 50);
    expect(grew(half, whole)).toMatchObject({ added: 25 });
    expect(grew(less, whole)).toBeNull();
    // 23:00 and 01:00 in UTC are two days there, and one day in Los Angeles.
    const night = modelOfSnapshots(taken("2026-06-10T23:00:00.000Z", 10), taken("2026-06-11T01:00:00.000Z", 50));
    expect(buildCards(night, YEAR, "UTC").familyGrew).toMatchObject({ added: 40 });
    expect(buildCards(night, YEAR, "America/Los_Angeles").familyGrew).toBeNull();
  });

  it("compare only the families both files have, since a file can be made without one", () => {
    const metrics = Array.from({ length: 40 }, (_, index) => field(`m${index}`));
    const without = taken("2026-06-10T10:00:00.000Z", 10);
    const withMetrics = { ...taken("2026-06-10T10:10:00.000Z", 12), metrics };
    expect(grew(without, withMetrics)).toMatchObject({ counted: ["dimension"], added: 2 });
  });

  it("keep a glow-up when the grades do not say how much they cover, or come from two days", () => {
    const base = modelOfSnapshots(snapshot("2026-01-15"));
    const glow = (first: number | null, last: number | null, day = "2026-12-15") =>
      buildCards(
        withGrades(
          base,
          grade("2026-12-15", { overallPct: 60, componentsEvaluated: first, generatedAt: "2026-12-15T10:00:00.000Z" }),
          grade(day, { overallPct: 90, componentsEvaluated: last, generatedAt: `${day}T11:00:00.000Z` }),
        ),
        YEAR,
      ).glowUp;
    expect(glow(100, 1_000)).toBeNull();
    expect(glow(null, 1_000)).not.toBeNull();
    expect(glow(100, 1_000, "2026-12-16")).not.toBeNull();
    expect(glow(900, 1_000)).not.toBeNull();
  });
});
