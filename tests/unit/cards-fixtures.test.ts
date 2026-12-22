/**
 * The cards on the fixture years, checked against expected.json: the counts the fixture script
 * planted. No count here comes from the page.
 */
import { describe, expect, it } from "vitest";
import { glowUp } from "../../src/cards/glow-up.ts";
import { buildCards } from "../../src/cards/index.ts";
import { expectedCounts, loadFixtureFiles, loadFixtures, modelOf } from "./helpers/fixtures.ts";

const { cja, aa } = expectedCounts();
const YEAR = 2026;

function topFive(builders: Array<{ name?: string; ownerId?: string; created: number }>) {
  return builders.slice(0, 5).map((builder) => ({ owner: builder.name ?? builder.ownerId, created: builder.created }));
}

/** The day of the year of a planted time in UTC, from 1 for January 1, e.g., 362 for "2026-12-28T14:00:00.000Z". */
function dayOfYear(time: string): number {
  return (Date.parse(time.slice(0, 10)) - Date.parse(`${time.slice(0, 4)}-01-01`)) / 86_400_000 + 1;
}

/** The glow-up of the two grader files, from the grades the script planted. */
function plantedGlowUp() {
  const { first, last, rubric, findingsStopped, files } = cja.grades;
  const after = new Map<string, number>(
    last.categories.map((category: { name: string; percent: number }) => [category.name, category.percent]),
  );
  return {
    first: { generatedAt: first.generatedAt, grade: first.grade, percent: first.overallPercent },
    last: { generatedAt: last.generatedAt, grade: last.grade, percent: last.overallPercent },
    asWritten: false,
    categories: first.categories.map((category: { name: string; percent: number }) => ({
      name: category.name,
      before: category.percent,
      after: after.get(category.name),
      top: category.name === "Governance",
    })),
    findingsStopped: findingsStopped.length,
    rubricPack: rubric.pack,
    rubricVersion: rubric.version,
    packNamed: false,
    grades: files,
  };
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
      undated: null,
    });
  });

  it("busiest month", () => {
    expect(cards.busiestMonth).toEqual({
      months: cja.built.activityByMonth,
      busiest: cja.built.busiestMonth.month - 1,
      quietest: cja.built.quietestMonth.month - 1,
      total: cja.built.created + cja.built.edited,
      counted: ["segment", "calculatedMetric"],
      createdKnown: true,
    });
    expect(cards.busiestMonth?.months[cards.busiestMonth.busiest]).toBe(cja.built.busiestMonth.count);
  });

  it("top builders", () => {
    expect(cards.topBuilders).toEqual({
      builders: topFive(cja.builders),
      owners: cja.topBuilders.owners,
      created: cja.topBuilders.created,
      ownersAreNames: true,
      counted: ["segment", "calculatedMetric"],
      fromLaterSnapshot: false,
    });
  });

  it("vintage award", () => {
    expect(cards.vintage).toEqual({
      family: cja.oldest.kind,
      name: cja.oldest.name,
      lastChanged: cja.oldest.lastChanged.replace("Z", ".000Z"),
      neverEdited: false,
      asWritten: false,
      fullYears: 7,
      counted: ["segment", "calculatedMetric"],
      fromLaterSnapshot: false,
    });
  });

  it("most complex, which is not the higher score on a component nobody touched this year", () => {
    expect(cards.mostComplex).toEqual({
      family: cja.mostComplex.kind,
      name: cja.mostComplex.name,
      score: cja.mostComplex.score,
      functionsUsed: cja.mostComplex.functions,
      metricReferences: cja.mostComplex.metricReferences,
      fromLaterSnapshot: false,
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

  it("favorite function, over the families that list a function", () => {
    expect(cards.favoriteFunction).toEqual({
      functions: cja.functions.top,
      // The favorite is in calculated metrics only.
      favoriteIn: [{ family: "calculatedMetric", components: cja.functions.favorite.byFamily.calculatedMetric }],
      inUse: cja.functions.inUse,
      counted: cja.functions.families,
      fromLaterSnapshot: false,
    });
    // Segments list no function in these files, so they are not counted.
    expect(cards.favoriteFunction?.counted).not.toContain("segment");
    expect(cja.functions.favorite.byFamily).toEqual({ calculatedMetric: cja.functions.top[0].components });
  });

  it("top tags", () => {
    expect(cards.topTags).toEqual({
      tags: cja.tags.top,
      tagged: cja.tags.tagged,
      different: cja.tags.different,
      counted: ["dimension", "metric", "segment", "calculatedMetric"],
      fromLaterSnapshot: false,
    });
  });

  it("most shared", () => {
    expect(cards.mostShared).toEqual({
      family: cja.shared.top.kind,
      name: cja.shared.top.name,
      sharedTo: cja.shared.top.count,
      shared: cja.shared.shared,
      counted: cja.shared.families,
      fromLaterSnapshot: false,
    });
  });

  it("approved", () => {
    expect(cards.approved).toEqual({
      approved: cja.approved.approved,
      byFamily: [
        { family: "segment", approved: cja.approved.byFamily.segment },
        { family: "calculatedMetric", approved: cja.approved.byFamily.calculatedMetric },
      ],
      changedThisYear: cja.approved.changedThisYear,
      // Some approved ones were changed in the year, so they did not all hold steady.
      heldSteady: false,
      fromLaterSnapshot: false,
    });
  });

  it("busiest day, and the favorite weekday", () => {
    expect(cards.busiestDay).toEqual({
      day: cja.busiestDay.date,
      weekday: cja.busiestDay.weekday,
      count: cja.busiestDay.count,
      favorite: cja.favoriteWeekday,
      counted: cja.busiestDay.families,
      createdKnown: true,
      asWritten: false,
      days: expect.any(Array),
      knownDays: dayOfYear(cja.snapshotTimes.at(-1)),
      end: expect.objectContaining({ key: cja.snapshotTimes.at(-1)?.slice(0, 10) }),
    });
  });

  it("archetype: the architect, from the highest score in the snapshot, not the most complex card's", () => {
    expect(cards.archetype).toMatchObject({
      label: cja.archetype.label,
      functionsInUse: cja.archetype.functionsInUse,
      highestScore: cja.archetype.highestComplexityScore,
    });
    expect(cards.archetype).toHaveProperty("counted", expect.arrayContaining(cja.functions.families));
    expect(cja.archetype.highestComplexityScore).not.toBe(cja.mostComplex.score);
  });
});

describe("the history cards on the CJA year", () => {
  const cards = buildCards(modelOf(loadFixtures("cja", "grader")), YEAR);

  it("the family grew", () => {
    expect(cards.familyGrew).toEqual({
      platform: "cja",
      counted: ["dimension", "metric"],
      first: { takenAt: cja.snapshotTimes[0], count: cja.fields.january },
      last: { takenAt: cja.snapshotTimes.at(-1), count: cja.fields.december },
      asWritten: false,
      added: cja.fields.added,
      removed: cja.fields.removed,
      newest: cja.fields.newest,
      snapshots: cja.snapshots,
    });
    expect(cja.fields.january).toBe(cja.january.dimensions + cja.january.metrics);
  });

  it("the glow-up", () => {
    expect(cards.glowUp).toEqual(plantedGlowUp());
  });

  it("has no glow-up without the grader files, and no family card from one snapshot", () => {
    expect(buildCards(modelOf(loadFixtures("cja")), YEAR).glowUp).toBeNull();
    expect(buildCards(modelOf(loadFixtureFiles("cja/cja-sdr-2026-12.json")), YEAR).familyGrew).toBeNull();
  });
});

describe("the cards on the two grader files alone", () => {
  it("give the glow-up and no other card", () => {
    const model = modelOf(loadFixtures("grader"));
    const { year, zone, snapshots, glowUp: card, ...others } = buildCards(model, YEAR);
    expect(year).toBe(YEAR);
    expect(zone).toBe("UTC");
    expect(snapshots).toBeNull();
    expect(card).toEqual(glowUp(model, YEAR, "UTC"));
    expect(card).toEqual(plantedGlowUp());
    expect(others).toEqual({
      yearInNumbers: null,
      busiestMonth: null,
      topBuilders: null,
      vintage: null,
      mostComplex: null,
      namingStyle: null,
      favoriteFunction: null,
      topTags: null,
      busiestDay: null,
      mostShared: null,
      approved: null,
      familyGrew: null,
      archetype: null,
    });
  });

  it("give no card from one grade", () => {
    expect(buildCards(modelOf(loadFixtureFiles("grader/grade-2026-12.json")), YEAR).glowUp).toBeNull();
  });
});

describe("the history cards on the AA year", () => {
  const cards = buildCards(modelOf(loadFixtures("aa")), YEAR);

  it("the family grew, and there is no glow-up", () => {
    expect(cards.familyGrew).toEqual({
      platform: "aa",
      counted: ["dimension", "metric"],
      first: { takenAt: aa.snapshotTimes[0], count: aa.fields.january },
      last: { takenAt: aa.snapshotTimes.at(-1), count: aa.fields.december },
      asWritten: false,
      added: aa.fields.added,
      removed: aa.fields.removed,
      newest: expect.any(Array),
      snapshots: aa.snapshots,
    });
    // The script planted the two newest names. The third comes from a month with more than one new component.
    expect(cards.familyGrew?.newest).toHaveLength(3);
    expect(cards.familyGrew?.newest.slice(0, aa.fields.newest.length)).toEqual(aa.fields.newest);
    expect(cards.glowUp).toBeNull();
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
      undated: null,
    });
    expect(december.busiestMonth).toMatchObject({
      months: cja.built.activityByMonth,
      busiest: cja.built.busiestMonth.month - 1,
      quietest: cja.built.quietestMonth.month - 1,
    });
    expect(december.topBuilders).toEqual({
      builders: topFive(cja.builders),
      owners: cja.topBuilders.owners,
      created: cja.topBuilders.created,
      ownersAreNames: true,
      counted: ["segment", "calculatedMetric"],
      fromLaterSnapshot: false,
    });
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
      undated: null,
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
    expect(cards.topBuilders).toEqual({
      builders: topFive(aa.builders),
      owners: aa.topBuilders.owners,
      created: aa.topBuilders.created,
      ownersAreNames: false,
      fromLaterSnapshot: false,
      counted: ["segment"],
    });
  });

  it("busiest day, and the favorite weekday, from segments", () => {
    expect(cards.busiestDay).toEqual({
      day: aa.busiestDay.date,
      weekday: aa.busiestDay.weekday,
      count: aa.busiestDay.count,
      favorite: aa.favoriteWeekday,
      counted: aa.busiestDay.families,
      createdKnown: true,
      asWritten: false,
      days: expect.any(Array),
      knownDays: dayOfYear(aa.snapshotTimes.at(-1)),
      end: expect.objectContaining({ key: aa.snapshotTimes.at(-1)?.slice(0, 10) }),
    });
  });

  it("archetype: the collaborator, from the owners who created something, never named", () => {
    expect(cards.archetype).toEqual({
      label: aa.archetype.label,
      owners: aa.archetype.ownersWhoCreated,
      created: aa.segments.created,
      counted: ["segment"],
      fromLaterSnapshot: false,
    });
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

  it("has no favorite function, since AA files list no functions", () => {
    expect(aa.functions).toBeNull();
    expect(cards.favoriteFunction).toBeNull();
  });

  it("has no most shared and no approved, since AA files say neither", () => {
    expect(aa).toMatchObject({ shared: null, approved: null });
    expect(cards.mostShared).toBeNull();
    expect(cards.approved).toBeNull();
  });

  it("top tags", () => {
    expect(cards.topTags).toEqual({
      tags: aa.tags.top,
      tagged: aa.tags.tagged,
      different: aa.tags.different,
      counted: ["dimension", "metric", "segment", "calculatedMetric"],
      fromLaterSnapshot: false,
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

  it("say on top builders that a year with no snapshot of its own is read from a later one", () => {
    // Every snapshot of both samples was taken in the year, so the year before has none.
    for (const times of [cja.snapshotTimes, aa.snapshotTimes])
      expect(times.every((time: string) => time.startsWith(String(YEAR)))).toBe(true);
    expect(buildCards(model, YEAR - 1).topBuilders).toMatchObject({ fromLaterSnapshot: true });
    expect(buildCards(model, YEAR).topBuilders).toMatchObject({ fromLaterSnapshot: false });
    const aaModel = modelOf(loadFixtures("aa"));
    expect(buildCards(aaModel, YEAR - 1).topBuilders).toMatchObject({ fromLaterSnapshot: true });
    expect(buildCards(aaModel, YEAR).topBuilders).toMatchObject({ fromLaterSnapshot: false });
  });
});

describe("the cards of each sample in the zone planted under zoned", () => {
  for (const [name, folders, counts] of [
    ["CJA", ["cja", "grader"], cja],
    ["AA", ["aa"], aa],
  ] as const) {
    it(`give the busiest day, the favorite weekday and the busiest month planted for the zone, on the ${name} year`, () => {
      const { zoned } = counts;
      // The zone moves days, so these differ from the UTC values, and a page that cut in UTC would fail.
      expect([zoned.busiestDay.day, zoned.busiestDay.count]).not.toEqual([counts.busiestDay.date, counts.busiestDay.count]);
      expect(zoned.favoriteWeekday.count).not.toBe(counts.favoriteWeekday.count);
      const cards = buildCards(modelOf(loadFixtures(...folders)), YEAR, zoned.zone);
      expect(cards.busiestDay).toMatchObject({
        day: zoned.busiestDay.day,
        weekday: zoned.busiestDay.weekday,
        count: zoned.busiestDay.count,
        favorite: zoned.favoriteWeekday,
      });
      expect(cards.busiestMonth?.busiest).toBe(zoned.busiestMonth.month - 1);
      expect(cards.busiestMonth?.months[zoned.busiestMonth.month - 1]).toBe(zoned.busiestMonth.count);
    });
  }
});

describe("the year day by day of each sample", () => {
  for (const [name, folders, counts] of [
    ["CJA", ["cja", "grader"], cja],
    ["AA", ["aa"], aa],
  ] as const) {
    for (const zone of ["UTC", counts.zoned.zone]) {
      const planted = zone === "UTC" ? counts : counts.zoned;
      const busiest = zone === "UTC" ? counts.busiestDay : { date: counts.zoned.busiestDay.day, count: counts.zoned.busiestDay.count };
      it(`has the days with a change and the changes planted, on the ${name} year in ${zone}`, () => {
        const card = buildCards(modelOf(loadFixtures(...folders)), YEAR, zone).busiestDay;
        const days = card?.days ?? [];
        expect(days).toHaveLength(365);
        expect(days.filter((count) => count > 0)).toHaveLength(planted.activeDays);
        expect(days.reduce((total, count) => total + count, 0)).toBe(planted.changes);
        // The busiest day's count is the largest, at its own day.
        expect(Math.max(...days)).toBe(busiest.count);
        expect(days[dayOfYear(busiest.date) - 1]).toBe(busiest.count);
      });
    }
  }
});
