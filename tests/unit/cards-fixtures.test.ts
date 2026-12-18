/**
 * The cards on the fixture years, checked against expected.json: the counts the fixture script
 * planted. No count here comes from the page.
 */
import { describe, expect, it } from "vitest";
import { buildCards } from "../../src/cards/index.ts";
import { expectedCounts, loadFixtureFiles, loadFixtures, modelOf } from "./helpers/fixtures.ts";

const { cja, aa } = expectedCounts();
const YEAR = 2026;

function topThree(builders: Array<{ name?: string; ownerId?: string; created: number }>) {
  return builders.slice(0, 3).map((builder) => ({ owner: builder.name ?? builder.ownerId, created: builder.created }));
}

describe("the cards on the CJA year", () => {
  const cards = buildCards(modelOf(loadFixtures("cja", "grader")), YEAR);

  it("your year in numbers", () => {
    expect(cards.yearInNumbers).toEqual({
      created: cja.built.created,
      edited: cja.built.edited,
      change: { count: cja.built.change, sinceMonth: 0 },
      snapshots: cja.snapshots,
      counted: ["segment", "calculatedMetric"],
    });
  });

  it("busiest month", () => {
    expect(cards.busiestMonth).toEqual({
      months: cja.built.activityByMonth,
      busiest: cja.built.busiestMonth.month - 1,
      quietest: cja.built.quietestMonth.month - 1,
      total: cja.built.created + cja.built.edited,
      counted: ["segment", "calculatedMetric"],
    });
    expect(cards.busiestMonth?.months[cards.busiestMonth.busiest]).toBe(cja.built.busiestMonth.count);
  });

  it("top builders", () => {
    expect(cards.topBuilders).toEqual({ builders: topThree(cja.builders), ownersAreNames: true, counted: ["segment", "calculatedMetric"] });
  });

  it("vintage award", () => {
    expect(cards.vintage).toEqual({
      family: cja.oldest.kind,
      name: cja.oldest.name,
      lastChanged: cja.oldest.lastChanged.replace("Z", ".000Z"),
      neverEdited: false,
      fullYears: 7,
      counted: ["segment", "calculatedMetric"],
    });
  });

  it("most complex, which is not the higher score on a component nobody touched this year", () => {
    expect(cards.mostComplex).toEqual({
      family: cja.mostComplex.kind,
      name: cja.mostComplex.name,
      score: cja.mostComplex.score,
      functionsUsed: cja.mostComplex.functions,
      metricReferences: cja.mostComplex.metricReferences,
    });
    expect(cja.mostComplex.higherScoreNotTouchedThisYear).toBeGreaterThan(cja.mostComplex.score);
  });

  it("your naming style", () => {
    expect(cards.namingStyle).toMatchObject({
      names: cja.naming.names,
      described: cja.naming.described,
      describedPercent: cja.naming.describedPercent,
      tagged: cja.naming.tagged,
      taggedPercent: cja.naming.taggedPercent,
      versionEndings: cja.naming.versionEndings,
      endingsFound: ["v2", "final"],
      separators: cja.naming.separatorsInUse,
      label: cja.naming.label,
    });
    expect(cards.namingStyle?.styles).toHaveLength(cja.naming.stylesInUse);
    // The most used style comes first.
    expect(cards.namingStyle?.styles[0]).toBe("spaces");
  });
});

describe("the cards on one CJA snapshot", () => {
  it("give the planted counts from the December snapshot alone, with no change since January", () => {
    const december = buildCards(modelOf(loadFixtureFiles("cja/cja-sdr-2026-12.json")), YEAR);
    expect(december.yearInNumbers).toEqual({
      created: cja.built.created,
      edited: cja.built.edited,
      change: null,
      snapshots: 1,
      counted: ["segment", "calculatedMetric"],
    });
    expect(december.busiestMonth).toMatchObject({
      months: cja.built.activityByMonth,
      busiest: cja.built.busiestMonth.month - 1,
      quietest: cja.built.quietestMonth.month - 1,
    });
    expect(december.topBuilders?.builders).toEqual(topThree(cja.builders));
    expect(december.vintage).toMatchObject({ family: cja.oldest.kind, name: cja.oldest.name, fullYears: 7 });
    expect(december.mostComplex).toMatchObject({
      name: cja.mostComplex.name,
      score: cja.mostComplex.score,
      metricReferences: cja.mostComplex.metricReferences,
    });
    expect(december.namingStyle).toMatchObject({
      names: cja.naming.names,
      describedPercent: cja.naming.describedPercent,
      taggedPercent: cja.naming.taggedPercent,
      versionEndings: cja.naming.versionEndings,
      label: cja.naming.label,
    });
  });

  it("count only what had happened by the January snapshot", () => {
    const january = buildCards(modelOf(loadFixtureFiles("cja/cja-sdr-2026-01.json")), YEAR);
    expect(january.yearInNumbers).toMatchObject({
      created: cja.built.createdByMonth[0],
      edited: cja.built.editedByMonth[0],
      change: null,
      snapshots: 1,
    });
    expect(january.busiestMonth).toMatchObject({ busiest: 0, quietest: 0, total: cja.built.activityByMonth[0] });
    expect(january.vintage?.name).toBe(cja.oldest.name);
  });
});

describe("the cards on the AA year", () => {
  const cards = buildCards(modelOf(loadFixtures("aa")), YEAR);

  it("your year in numbers: dates from segments, and the change from segments and calculated metrics", () => {
    const calculatedMetrics = aa.calculatedMetrics.december - aa.calculatedMetrics.january;
    expect(cards.yearInNumbers).toEqual({
      created: aa.segments.created,
      edited: aa.segments.edited,
      change: { count: aa.segments.change + calculatedMetrics, sinceMonth: 0 },
      snapshots: aa.snapshots,
      counted: ["segment"],
    });
  });

  it("busiest month", () => {
    expect(cards.busiestMonth).toMatchObject({
      months: aa.segments.activityByMonth,
      busiest: aa.segments.busiestMonth.month - 1,
      quietest: aa.segments.quietestMonth.month - 1,
      counted: ["segment"],
    });
  });

  it("top builders, by owner number", () => {
    expect(cards.topBuilders).toEqual({ builders: topThree(aa.builders), ownersAreNames: false, counted: ["segment"] });
  });

  it("vintage award", () => {
    expect(cards.vintage).toMatchObject({
      family: aa.oldest.kind,
      name: aa.oldest.name,
      lastChanged: aa.oldest.lastChanged.replace("Z", ".000Z"),
      fullYears: 8,
    });
  });

  it("has no most complex card, since AA files carry no complexity score", () => {
    expect(cards.mostComplex).toBeNull();
  });

  it("your naming style", () => {
    expect(cards.namingStyle).toMatchObject({
      names: aa.naming.names,
      describedPercent: aa.naming.describedPercent,
      taggedPercent: aa.naming.taggedPercent,
      versionEndings: aa.naming.versionEndings,
      separators: aa.naming.separatorsInUse,
      label: aa.naming.label,
    });
  });
});

describe("the cards for another year", () => {
  const model = modelOf(loadFixtures("cja"));

  it("are all missing for a year after the newest snapshot", () => {
    const cards = buildCards(model, YEAR + 1);
    expect(Object.values(cards).filter((card) => card !== null && typeof card === "object")).toEqual([]);
  });

  it("read the first snapshot after a year that has none", () => {
    const cards = buildCards(model, YEAR - 1);
    // What the January 2026 snapshot knows about 2025: dates, but no change between snapshots.
    expect(cards.yearInNumbers).toMatchObject({ change: null, snapshots: 0 });
    expect(cards.namingStyle?.names).toBe(
      cja.january.dimensions + cja.january.metrics + cja.january.segments + cja.january.calculatedMetrics,
    );
  });
});
