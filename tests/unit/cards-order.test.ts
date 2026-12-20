/**
 * The first and the last snapshot or grade, in the zone. The model orders its times by their digits.
 * A time as written and a moment a few hours apart can then be in one order by digits and in the
 * other by day in a zone, so whatever shows a first and a last day takes them by their day in the zone.
 */
import { describe, expect, it } from "vitest";
import { buildCards } from "../../src/cards/index.ts";
import { cardWords, linesOf } from "../../src/cards/text.ts";
import { viewYear } from "../../src/cards/year-view.ts";
import type { Model } from "../../src/read/model.ts";
import { chipsFor } from "../../src/page/describe.ts";
import { built, field, grade, modelOf, snapshot, withGrades } from "./helpers/model.ts";

const YEAR = 2026;
const LA = "America/Los_Angeles";
const TOKYO = "Asia/Tokyo";
const ZONES = ["UTC", LA, TOKYO] as const;

/** Made-up components: the second snapshot has one dimension and one segment more than the first. */
function takenAt(time: string, size: number) {
  return {
    ...snapshot(time.slice(0, 10)),
    takenAt: time,
    dimensions: Array.from({ length: size }, (_, index) => field(`dim_${index}`)),
    segments: Array.from({ length: size }, (_, index) => built(`seg_${index}`, { modified: "2026-03-02T09:00:00.000Z" })),
  };
}

/** Two snapshots and two grades, the first at the first time, scoring 60, and the second at the second, scoring 80. */
function pair(firstTime: string, lastTime: string): Model {
  return withGrades(
    modelOf(takenAt(firstTime, 2), takenAt(lastTime, 3)),
    { ...grade("2026-07-01", { overallPct: 60, grade: "C" }), generatedAt: firstTime },
    { ...grade("2026-07-01", { overallPct: 80, grade: "B" }), generatedAt: lastTime },
  );
}

function words(model: Model, zone: string) {
  const all = cardWords(buildCards(model, YEAR, zone));
  const of = (key: string) => {
    const found = all.find((card) => card.key === key);
    return found ? linesOf(found) : null;
  };
  return { chip: chipsFor(model, zone)[1], familyGrew: of("family-grew"), yearInNumbers: of("year-in-numbers"), glowUp: of("glow-up") };
}

// The model orders the time as written first, by its digits. In Los Angeles, the moment falls on June 30.
const mixed = pair("2026-07-01T00:30:00.000", "2026-07-01T01:00:00.000Z");

describe("a time as written and a moment, a few hours apart", () => {
  it("in UTC, both are on July 1, in the order of their digits", () => {
    const seen = words(mixed, "UTC");
    expect(seen.chip).toBe("2 snapshots, Jul 2026");
    expect(seen.familyGrew).toEqual(expect.arrayContaining(["Dimensions in the data view, on July 1.", "2 at the start", "3 at the end"]));
    expect(seen.yearInNumbers?.some((line) => line.includes(" than in "))).toBe(false);
    expect(seen.glowUp).toEqual(expect.arrayContaining(["60% at the start, 80% at the end."]));
  });

  it("in Los Angeles, the snapshot of June is the first", () => {
    const seen = words(mixed, LA);
    expect(seen.chip).toBe("2 snapshots, Jun to Jul");
    expect(seen.familyGrew).toEqual(expect.arrayContaining(["Dimensions in the data view, June to July.", "3 in June", "2 in July"]));
    expect(seen.yearInNumbers?.filter((line) => line.includes(" than in "))).toEqual(["1 fewer segment or calculated metric than in June"]);
    // By day, the 80 came first: a fall, so there is no glow-up.
    expect(seen.glowUp).toBeNull();
    const view = viewYear(mixed, YEAR, LA);
    expect(view?.inYear.map((taken) => taken.takenAt)).toEqual(["2026-07-01T01:00:00.000Z", "2026-07-01T00:30:00.000"]);
    expect(view?.reference.takenAt).toBe("2026-07-01T00:30:00.000");
  });

  it("in Tokyo, both are on July 1, in the order of their digits", () => {
    const seen = words(mixed, TOKYO);
    expect(seen.chip).toBe("2 snapshots, Jul 2026");
    expect(seen.familyGrew).toEqual(expect.arrayContaining(["Dimensions in the data view, on July 1."]));
    expect(seen.glowUp).toEqual(expect.arrayContaining(["60% at the start, 80% at the end."]));
  });
});

describe("a glow-up of a time as written and a moment", () => {
  // By digits, the 80 is first and the 60 last: a fall. In Los Angeles, the 60 is on June 30 and the 80 on July 1: a rise.
  const model = withGrades(
    modelOf(takenAt("2026-07-01T00:30:00.000", 1)),
    { ...grade("2026-07-01", { overallPct: 80, grade: "B" }), generatedAt: "2026-07-01T00:30:00.000" },
    { ...grade("2026-07-01", { overallPct: 60, grade: "C" }), generatedAt: "2026-07-01T01:00:00.000Z" },
  );

  it("rises from the earlier day to the later one in Los Angeles", () => {
    expect(words(model, LA).glowUp).toEqual(expect.arrayContaining(["60% in June, 80% in July."]));
  });

  it("is a fall on one day in UTC and in Tokyo, so there is no card", () => {
    expect(words(model, "UTC").glowUp).toBeNull();
    expect(words(model, TOKYO).glowUp).toBeNull();
  });
});

describe("the order of the model, where the times are all of one kind", () => {
  const moments = pair("2026-06-30T23:00:00.000Z", "2026-07-01T01:00:00.000Z");
  const written = pair("2026-06-30T23:00:00.000", "2026-07-01T01:00:00.000");

  for (const zone of ZONES) {
    it(`two moments keep their order in ${zone}`, () => {
      const view = viewYear(moments, YEAR, zone);
      expect(view?.inYear).toEqual(moments.snapshots);
      expect(view?.reference).toBe(moments.snapshots[1]);
      expect(buildCards(moments, YEAR, zone).glowUp?.last.percent).toBe(80);
    });

    it(`two times as written keep their order in ${zone}`, () => {
      const view = viewYear(written, YEAR, zone);
      expect(view?.inYear).toEqual(written.snapshots);
      expect(view?.reference).toBe(written.snapshots[1]);
      expect(buildCards(written, YEAR, zone).glowUp?.last.percent).toBe(80);
      expect(words(written, zone).chip).toBe("2 snapshots, Jun to Jul");
    });
  }
});

describe("the snapshot the cards read", () => {
  it("is the last by day in the zone, and the months the files know and the grid follow it", () => {
    // By digits, the moment is last. In Los Angeles it is a day of June, so the time as written of July 1 is last.
    const view = viewYear(mixed, YEAR, LA);
    expect(view?.reference.takenAt).toBe("2026-07-01T00:30:00.000");
    expect(view?.knownThrough).toBe(6);
    const day = buildCards(mixed, YEAR, LA).busiestDay;
    expect(day?.end?.key).toBe("2026-07-01");
    expect(day?.knownDays).toBe(182);
  });
});
