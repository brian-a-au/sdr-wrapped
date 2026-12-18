/** The words of each card in the parts the images are drawn from, and the words of the summary. */
import { describe, expect, it } from "vitest";
import { buildCards, type Cards } from "../../src/cards/index.ts";
import { cardWords, type CardWords, summaryWords } from "../../src/cards/text.ts";
import { expectedCounts, loadFixtures, modelOf } from "./helpers/fixtures.ts";

const { cja, aa } = expectedCounts();
const YEAR = 2026;
const cjaCards = buildCards(modelOf(loadFixtures("cja", "grader")), YEAR);
const aaCards = buildCards(modelOf(loadFixtures("aa")), YEAR);

function word<K extends CardWords["key"]>(cards: Cards, key: K): Extract<CardWords, { key: K }> {
  const found = cardWords(cards).find((words): words is Extract<CardWords, { key: K }> => words.key === key);
  if (!found) throw new Error(`There is no ${key} card.`);
  return found;
}

describe("the parts of each card on the CJA year", () => {
  it("your year in numbers: a big number and what it counts, row by row", () => {
    expect(word(cjaCards, "year-in-numbers")).toMatchObject({
      title: "Your year in numbers",
      rows: [
        { big: String(cja.built.created), label: "segments and calculated metrics created" },
        { big: String(cja.built.edited), label: "edits to the ones you already had" },
        { big: `+${cja.built.change}`, label: "more segments and calculated metrics than in January" },
      ],
    });
  });

  it("busiest month: twelve bars, with the busiest one marked", () => {
    const words = word(cjaCards, "busiest-month");
    expect(words.month).toBe(cja.built.busiestMonth.name);
    expect(words.bars.map((bar) => bar.letter).join("")).toBe("JFMAMJJASOND");
    expect(words.bars.map((bar) => bar.value)).toEqual(cja.built.activityByMonth);
    expect(words.bars.map((bar) => bar.top)).toEqual(
      cja.built.activityByMonth.map((_: number, month: number) => month === cja.built.busiestMonth.month - 1),
    );
  });

  it("top builders: each bar is a share of the first builder's count", () => {
    const [first, second, third] = cja.builders;
    expect(word(cjaCards, "top-builders").rows).toEqual([
      { rank: "1", builder: "Builder 1", count: `${first.created} created`, share: 1 },
      { rank: "2", builder: "Builder 2", count: `${second.created} created`, share: second.created / first.created },
      { rank: "3", builder: "Builder 3", count: `${third.created} created`, share: third.created / first.created },
    ]);
  });

  it("vintage award and most complex", () => {
    expect(word(cjaCards, "vintage")).toMatchObject({ kind: "SEGMENT", component: cja.oldest.name, year: "2019" });
    expect(word(cjaCards, "most-complex")).toMatchObject({
      component: cja.mostComplex.name,
      kind: "CALCULATED METRIC",
      score: String(cja.mostComplex.score),
      outOf: "/ 100 complexity",
      share: cja.mostComplex.score / 100,
      chips: ["Segment filter", "If", "Division", "Rolling window", `${cja.mostComplex.metricReferences} metrics`],
    });
  });

  it("your naming style: one made-up example for each style in use, and three numbers", () => {
    expect(word(cjaCards, "naming-style")).toMatchObject({
      label: cja.naming.label,
      examples: [
        { style: "snake", text: "page_name" },
        { style: "spaces", text: "Page Name" },
        { style: "pascal", text: "PageName" },
        { style: "kebab", text: "page-name" },
      ],
      stats: [
        { big: `${cja.naming.describedPercent}%`, label: "have a description" },
        { big: `${cja.naming.taggedPercent}%`, label: "have a tag" },
        { big: String(cja.naming.versionEndings), label: "names end in v2 or final" },
      ],
    });
  });
});

describe("the words of the summary", () => {
  it("has a tile for each card of the CJA year, and says it is sample data", () => {
    expect(summaryWords(cjaCards, { implementationName: cja.implementation.name, sample: true })).toEqual({
      key: "summary",
      name: "Summary",
      eyebrow: "SDR WRAPPED",
      title: cja.implementation.name,
      year: String(YEAR),
      tiles: [
        { label: "CREATED", big: String(cja.built.created), small: "segments and calc metrics" },
        { label: "BUSIEST MONTH", big: cja.built.busiestMonth.name, small: `${cja.built.busiestMonth.count} creates and edits` },
        { label: "TOP BUILDER", big: "Builder 1", small: `${cja.builders[0].created} created` },
        { label: "NAMING STYLE", big: cja.naming.label, small: `${cja.naming.describedPercent}% described` },
        { label: "VINTAGE AWARD", big: "Since 2019", small: "7 years without an edit" },
        { label: "MOST COMPLEX", big: `${cja.mostComplex.score} / 100`, small: "complexity score" },
      ],
      footnote: "Sample data.",
      credit: "Made with sdr-wrapped · brian-a-au.github.io/sdr-wrapped",
    });
  });

  it("has five tiles for the AA year, and counts segments", () => {
    const words = summaryWords(aaCards, { implementationName: aa.implementation.name, sample: false });
    expect(words?.tiles.map((tile) => tile.label)).toEqual(["CREATED", "BUSIEST MONTH", "TOP BUILDER", "NAMING STYLE", "VINTAGE AWARD"]);
    expect(words?.tiles[0]).toEqual({ label: "CREATED", big: String(aa.segments.created), small: "segments" });
    expect(words?.footnote).toBe(`From ${aa.snapshots} snapshots.`);
  });

  it("shows no owner and no ID", () => {
    const text = JSON.stringify([
      summaryWords(cjaCards, { implementationName: "Ours", sample: true }),
      summaryWords(aaCards, { implementationName: "Ours", sample: true }),
    ]);
    for (const builder of cja.builders) expect(text).not.toContain(builder.name);
    for (const builder of aa.builders) expect(text).not.toContain(builder.ownerId);
    expect(text).not.toContain(cja.implementation.id);
    expect(text).not.toContain(aa.implementation.id);
  });

  it("is missing when there is no card", () => {
    const none: Cards = {
      year: YEAR,
      yearInNumbers: null,
      busiestMonth: null,
      topBuilders: null,
      vintage: null,
      mostComplex: null,
      namingStyle: null,
    };
    expect(summaryWords(none, { implementationName: "Ours", sample: false })).toBeNull();
  });

  it("says one snapshot in the singular, and words a vintage award of under a year", () => {
    const one: Cards = {
      year: YEAR,
      yearInNumbers: { created: 1, edited: 0, change: null, snapshots: 1, counted: ["segment", "calculatedMetric"] },
      busiestMonth: null,
      topBuilders: null,
      vintage: {
        family: "segment",
        name: "Old",
        lastChanged: "2025-11-05T10:00:00.000Z",
        neverEdited: false,
        fullYears: 0,
        counted: ["segment"],
      },
      mostComplex: null,
      namingStyle: null,
    };
    const words = summaryWords(one, { implementationName: "Ours", sample: false });
    expect(words?.footnote).toBe("From 1 snapshot.");
    expect(words?.tiles).toEqual([
      { label: "CREATED", big: "1", small: "segment or calc metric" },
      { label: "VINTAGE AWARD", big: "Since 2025", small: "the longest without an edit" },
    ]);
  });
});
