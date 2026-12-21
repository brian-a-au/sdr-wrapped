/** The words of each card in the parts the images are drawn from, and the words of the summary. */
import { describe, expect, it } from "vitest";
import type { BusiestDayCard } from "../../src/cards/busiest-day.ts";
import type { FamilyGrewCard } from "../../src/cards/family-grew.ts";
import type { GlowUpCard } from "../../src/cards/glow-up.ts";
import { buildCards, type Cards } from "../../src/cards/index.ts";
import {
  type CardKey,
  CARDS_WITH_NAMES,
  cardWords,
  type CardWords,
  linesOf,
  summaryWords,
  type TextOptions,
} from "../../src/cards/text.ts";
import { localDate } from "../../src/read/zone.ts";
import { expectedCounts, loadFixtures, modelOf } from "./helpers/fixtures.ts";

const { cja, aa } = expectedCounts();
const YEAR = 2026;
const cjaCards = buildCards(modelOf(loadFixtures("cja", "grader")), YEAR);
const aaCards = buildCards(modelOf(loadFixtures("aa")), YEAR);

/** The line of the archetype card that names its five labels, the words its chips draw. */
const ONE_OF = "One of five archetypes: the architect, the collaborator, the builder, the refiner and the keeper.";

/** The five chips of the archetype card, in the order of the rules, with one lit. */
function chipsLit(label: string) {
  return ["The architect", "The collaborator", "The builder", "The refiner", "The keeper"].map((chip) => ({
    label: chip,
    lit: chip === label,
  }));
}

/** No card at all, for a test that gives one card by hand. */
const noCards: Cards = {
  year: YEAR,
  zone: "UTC",
  snapshots: null,
  yearInNumbers: null,
  busiestMonth: null,
  busiestDay: null,
  topBuilders: null,
  vintage: null,
  mostComplex: null,
  namingStyle: null,
  favoriteFunction: null,
  topTags: null,
  mostShared: null,
  approved: null,
  familyGrew: null,
  glowUp: null,
  archetype: null,
};

function word<K extends CardWords["key"]>(cards: Cards, key: K, options: TextOptions = {}): Extract<CardWords, { key: K }> {
  const found = cardWords(cards, options).find((words): words is Extract<CardWords, { key: K }> => words.key === key);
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

  it("top builders: the lead counts the team, and five bars are each a share of the first builder's count", () => {
    const five = cja.builders.slice(0, 5) as Array<{ name: string; created: number }>;
    const first = five[0]!.created;
    const words = word(cjaCards, "top-builders");
    expect(words.lead).toBe(
      `${cja.topBuilders.owners} people created ${cja.topBuilders.created} segments and calculated metrics this year.`,
    );
    expect(words.rows).toEqual(
      five.map((builder, index) => ({
        rank: String(index + 1),
        builder: `Builder ${index + 1}`,
        count: `${builder.created} created`,
        share: builder.created / first,
      })),
    );
    // With names on, the first five names are shown, and never the sixth.
    const named = word(cjaCards, "top-builders", { showNames: true });
    expect(named.rows.map((row) => row.builder)).toEqual(five.map((builder) => builder.name));
    expect(named.lead).toBe(words.lead);
    for (const builder of cja.builders.slice(5)) expect(JSON.stringify(named)).not.toContain(builder.name);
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

describe("the parts of the most shared and approved cards on the CJA year", () => {
  it("most shared: the component's name and family, how many it is shared with, and a row of how many are shared", () => {
    expect(word(cjaCards, "most-shared")).toEqual({
      key: "most-shared",
      name: "Most shared",
      lead: "Your most shared build",
      kind: "SEGMENT",
      component: cja.shared.top.name,
      detail: `Shared with ${cja.shared.top.count} people or groups.`,
      stat: { big: String(cja.shared.shared), label: "segments and calculated metrics shared with others" },
      footnote: "Segments and calculated metrics, by how many people or groups each is shared with.",
    });
  });

  it("approved: the count is the big number, then each family's count, then how many were changed this year", () => {
    const { approved, byFamily, changedThisYear } = cja.approved;
    expect(word(cjaCards, "approved")).toEqual({
      key: "approved",
      name: "Approved",
      big: String(approved),
      label: "segments and calculated metrics approved",
      split: [
        { big: String(byFamily.segment), label: "segments" },
        { big: String(byFamily.calculatedMetric), label: "calculated metrics" },
      ],
      thisYear: `${changedThisYear} of them were created or edited this year.`,
      footnote: "Segments and calculated metrics, by approval, from cja_auto_sdr.",
    });
  });
});

/** The day of a sample's last snapshot in UTC, e.g., "December 28", from the time planted for it. */
function lastSnapshotDay(snapshotTimes: readonly string[]): string {
  return new Date(snapshotTimes.at(-1) ?? "").toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
}

describe("the parts of the busiest day and archetype cards", () => {
  it("busiest day: the day is the big line, then its weekday and count, then the favorite weekday as a row", () => {
    expect(word(cjaCards, "busiest-day")).toEqual({
      key: "busiest-day",
      name: "Busiest day",
      lead: "Your busiest day was",
      day: cja.busiestDay.name,
      detail: `A ${cja.busiestDay.weekday}, with ${cja.busiestDay.count} creates and edits.`,
      weekdayLead: "Your favorite weekday",
      weekdays: { big: `${cja.favoriteWeekday.weekday}s`, label: `${cja.favoriteWeekday.count} creates and edits` },
      grid: expect.objectContaining({ firstWeekday: 3 }),
      gridLabel: `Each square is a day of 2026. A brighter square had more creates and edits. The files end on ${lastSnapshotDay(cja.snapshotTimes)}.`,
      footnote: "Segments and calculated metrics, by created and modified dates. Days in UTC.",
    });
  });

  it("archetype: the label is the big line, then why, then two rows of numbers", () => {
    const { functionsInUse, highestComplexityScore } = cja.archetype;
    expect(word(cjaCards, "archetype")).toMatchObject({
      lead: "Your archetype is",
      label: "The architect",
      stats: [
        { big: String(functionsInUse), label: "different functions in use" },
        { big: String(highestComplexityScore), label: "highest complexity score in the data view, of 100" },
      ],
    });
    expect(word(aaCards, "archetype")).toMatchObject({
      label: "The collaborator",
      stats: [
        { big: String(aa.archetype.ownersWhoCreated), label: "people who created segments" },
        { big: String(aa.segments.created), label: "segments created" },
      ],
    });
  });

  it("archetype: the five labels as chips, the year's lit, and a line that names them after the sentence", () => {
    const { functionsInUse, highestComplexityScore } = cja.archetype;
    const cjaWords = word(cjaCards, "archetype");
    expect(cjaWords).toMatchObject({ chips: chipsLit("The architect"), oneOf: ONE_OF });
    expect(linesOf(cjaWords)).toEqual([
      "Your archetype is",
      "The architect",
      `${functionsInUse} different functions, and a build in the data view that scores ${highestComplexityScore} of 100. Your data view is built for hard questions.`,
      ONE_OF,
      `${functionsInUse} different functions in use`,
      `${highestComplexityScore} highest complexity score in the data view, of 100`,
    ]);
    const owners = aa.archetype.ownersWhoCreated;
    const aaWords = word(aaCards, "archetype");
    expect(aaWords).toMatchObject({ chips: chipsLit("The collaborator"), oneOf: ONE_OF });
    expect(linesOf(aaWords)).toEqual([
      "Your archetype is",
      "The collaborator",
      `${owners} people created segments this year. Good work is a team effort.`,
      ONE_OF,
      `${owners} people who created segments`,
      `${aa.segments.created} segments created`,
    ]);
  });

  it("archetype: five chips for every label, with only that label lit, and the sentence and the numbers of that label", () => {
    const archetypes: Array<NonNullable<Cards["archetype"]>> = [
      { label: "The architect", functionsInUse: 8, highestScore: 80, counted: ["calculatedMetric"], fromLaterSnapshot: false },
      { label: "The collaborator", owners: 5, created: 5, counted: ["segment"], fromLaterSnapshot: false },
      { label: "The builder", created: 10, edited: 0, activeMonths: 4, counted: ["segment"], fromLaterSnapshot: false },
      { label: "The refiner", created: 0, edited: 10, activeMonths: 3, counted: ["segment"], fromLaterSnapshot: false },
      { label: "The refiner", created: null, edited: 10, activeMonths: 5, counted: ["segment"], fromLaterSnapshot: false },
      { label: "The keeper", components: 3, snapshots: 1, platform: "cja" },
    ];
    const sentences = [
      "8 different functions, and a build in the data view that scores 80 of 100. Your data view is built for hard questions.",
      "5 people created segments this year. Good work is a team effort.",
      "10 creations. You spent the year making something new.",
      "10 edits. You spent the year making what you have better.",
      "10 segments created or edited. You spent the year shaping what you have.",
      "3 components in the data view, and 1 snapshot this year. You keep a record of the data view.",
    ];
    for (const [index, archetype] of archetypes.entries()) {
      const words = word({ ...noCards, archetype }, "archetype");
      expect(words.chips, archetype.label).toEqual(chipsLit(archetype.label));
      expect(words.oneOf).toBe(ONE_OF);
      expect(words.why).toBe(sentences[index]);
      expect(linesOf(words).slice(2, 4)).toEqual([sentences[index], ONE_OF]);
      expect(linesOf(words).slice(4)).toEqual(words.stats.map((stat) => `${stat.big} ${stat.label}`));
    }
  });
});

describe("the parts of the ranked cards on the CJA year", () => {
  it("favorite function: the first function is the big line, and the next four are rows with a share of its count", () => {
    const [first, second, third, fourth, fifth] = cja.functions.top;
    expect(word(cjaCards, "favorite-function")).toEqual({
      key: "favorite-function",
      name: "Favorite function",
      lead: "Your favorite function is",
      favorite: "Division",
      detail: `In ${cja.functions.favorite.byFamily.calculatedMetric} calculated metrics. One of ${cja.functions.inUse} functions in use.`,
      rows: [
        { rank: "2", name: "Segment filter", count: `${second.components} components`, share: second.components / first.components },
        { rank: "3", name: "If", count: `${third.components} components`, share: third.components / first.components },
        { rank: "4", name: "Multiplication", count: `${fourth.components} components`, share: fourth.components / first.components },
        { rank: "5", name: "Addition", count: `${fifth.components} components`, share: fifth.components / first.components },
      ],
      footnote: "Calculated metrics and derived fields, by the functions they use.",
    });
  });

  it("top tags: the lead counts the tags, and five rows are each a share of the first tag's count", () => {
    const top = cja.tags.top as Array<{ name: string; components: number }>;
    const first = top[0]!.components;
    expect(word(cjaCards, "top-tags")).toEqual({
      key: "top-tags",
      name: "Top tags",
      title: "Top tags",
      lead: `${cja.tags.tagged} components carry ${cja.tags.different} different tags.`,
      rows: top.map((tag, index) => ({
        rank: String(index + 1),
        name: tag.name,
        count: `${tag.components} components`,
        share: tag.components / first,
      })),
      footnote: "Dimensions, metrics, segments and calculated metrics, by tag.",
    });
    expect(top).toHaveLength(5);
  });
});

function familyWords(card: FamilyGrewCard) {
  return word({ ...cjaCards, familyGrew: card }, "family-grew");
}

/** Every word of every card of the CJA year, as one text. */
function all(options: TextOptions): string {
  return JSON.stringify(cardWords(cjaCards, options));
}

describe("the words of the history cards", () => {
  it("the family grew, on the CJA year", () => {
    const words = word(cjaCards, "family-grew");
    expect(words).toEqual({
      key: "family-grew",
      name: "The family grew",
      title: "The family grew",
      lead: "Dimensions and metrics in the data view, January to December.",
      before: { big: String(cja.fields.january), label: "in January" },
      after: { big: String(cja.fields.december), label: "in December" },
      added: { big: `+${cja.fields.added}`, label: `added, newest: ${cja.fields.newest.join(", ")}` },
      removed: { big: `\u2212${cja.fields.removed}`, label: "removed during the year" },
      footnote: `Compared by component ID across ${cja.snapshots} snapshots.`,
    });
    expect(linesOf(words)).toEqual([
      "The family grew",
      "Dimensions and metrics in the data view, January to December.",
      `${cja.fields.january} in January`,
      `${cja.fields.december} in December`,
      `+${cja.fields.added} added, newest: ${cja.fields.newest.join(", ")}`,
      `\u2212${cja.fields.removed} removed during the year`,
    ]);
  });

  it("the family grew, on the AA year: a report suite", () => {
    const words = word(aaCards, "family-grew");
    expect(words.lead).toBe("Dimensions and metrics in the report suite, January to December.");
    expect(words.before.big).toBe(String(aa.fields.january));
    expect(words.after.big).toBe(String(aa.fields.december));
    expect(words.added.big).toBe(`+${aa.fields.added}`);
    expect(words.removed.big).toBe(`\u2212${aa.fields.removed}`);
  });

  const family: FamilyGrewCard = {
    platform: "cja",
    counted: ["metric"],
    first: { takenAt: "2026-03-03T10:00:00.000Z", count: 1200 },
    last: { takenAt: "2026-03-28T10:00:00.000Z", count: 1190 },
    asWritten: false,
    added: 0,
    removed: 10,
    newest: [],
    snapshots: 2,
  };

  const newestLabel = (newest: string[]) => familyWords({ ...family, added: 3, newest }).added.label;

  it("the family grew: names only the newest that fit whole in its box, and cuts a first name that is too long", () => {
    const twenty = "n".repeat(20);
    expect(newestLabel([twenty, twenty, twenty])).toBe(`added, newest: ${twenty}, ${twenty}`);
    expect(newestLabel(["a", "b", "c"])).toBe("added, newest: a, b, c");
    expect(newestLabel(["x".repeat(50), "b".repeat(20)])).toBe(`added, newest: ${"x".repeat(40)}\u2026`);
    expect(newestLabel(["x".repeat(50), "b"])).toBe(`added, newest: ${"x".repeat(40)}\u2026, b`);
  });

  it("the family grew: a smaller or a level family gets its own title, and one family is named alone", () => {
    expect(familyWords(family)).toMatchObject({
      title: "The family slimmed down",
      lead: "Metrics in the data view, March 3 to March 28.",
      before: { big: "1,200", label: "on March 3" },
      after: { big: "1,190", label: "on March 28" },
      added: { big: "+0", label: "added during the year" },
      removed: { big: "\u221210", label: "removed during the year" },
      // The card shows days, so it names the zone they are in.
      footnote: "Compared by component ID across 2 snapshots. Days in UTC.",
    });
    // Two snapshots on one day are the start and the end of that day.
    const sameDay = { ...family, last: { takenAt: "2026-03-03T18:00:00.000Z", count: 1200 }, removed: 0 };
    const level = familyWords(sameDay);
    expect(level).toMatchObject({
      name: "The family held steady",
      title: "The family held steady",
      lead: "Metrics in the data view, on March 3.",
      before: { label: "at the start" },
      after: { label: "at the end" },
      removed: { big: "0" },
      footnote: "Compared by component ID across 2 snapshots. Days in UTC.",
    });
    // The card's name on the page says what the image says.
    expect(familyWords(family).name).toBe("The family slimmed down");
    const summary = summaryWords({ ...cjaCards, familyGrew: family }, { implementationName: "Ours", sample: true });
    expect(summary?.tiles[4]).toEqual({ label: "CHANGED BY", big: "\u221210", small: "metrics" });
    const steady = summaryWords({ ...cjaCards, familyGrew: sameDay }, { implementationName: "Ours", sample: true });
    expect(steady?.tiles[4]).toEqual({ label: "HELD STEADY AT", big: "1,200", small: "metrics" });
  });

  it("the glow-up, on the CJA year", () => {
    const { first, last, findingsStopped } = cja.grades;
    const words = word(cjaCards, "glow-up");
    expect(words).toMatchObject({
      key: "glow-up",
      name: "Glow-up",
      title: "The glow-up",
      before: first.grade,
      after: last.grade,
      detail: `${first.overallPercent}% in January, ${last.overallPercent}% in December.`,
      legend: `White mark: January. Bar: December. ${findingsStopped.length} findings stopped firing.`,
      footnote: `By sdr-grader's rubric, pack ${cja.grades.rubric.version}. A review aid, not a certificate.`,
    });
    expect(words.categories).toEqual([
      { name: "Governance", before: 0.52, after: 0.79, delta: "+27", top: true, line: "Governance: 52% to 79%" },
      { name: "Naming consistency", before: 0.61, after: 0.74, delta: "+13", top: false, line: "Naming consistency: 61% to 74%" },
      { name: "Schema hygiene", before: 0.7, after: 0.88, delta: "+18", top: false, line: "Schema hygiene: 70% to 88%" },
      { name: "Segment complexity", before: 0.81, after: 0.9, delta: "+9", top: false, line: "Segment complexity: 81% to 90%" },
    ]);
    expect(linesOf(words)).toContain("Governance: 52% to 79%, +27");
    expect(linesOf(words)).toContain(`${first.grade} to ${last.grade}`);
    // A finding's ID never goes on a card.
    for (const id of findingsStopped) expect(JSON.stringify(words)).not.toContain(id);
  });

  it("the glow-up: one finding in the singular, none left out, and a category that fell or stayed", () => {
    const glow: GlowUpCard = {
      first: { generatedAt: "2026-05-02T10:00:00.000Z", grade: "D", percent: 50 },
      last: { generatedAt: "2026-05-30T10:00:00.000Z", grade: "C", percent: 60 },
      asWritten: false,
      categories: [
        { name: "Fell", before: 70, after: 65, top: false },
        { name: "Stayed", before: 70, after: 70, top: false },
      ],
      findingsStopped: 1,
      rubricPack: "made-up",
      rubricVersion: "3.1",
      packNamed: false,
      grades: 2,
    };
    const words = word({ ...cjaCards, glowUp: glow }, "glow-up");
    expect(words.detail).toBe("50% on May 2, 60% on May 30.");
    expect(words.legend).toBe("White mark: May 2. Bar: May 30. 1 finding stopped firing.");
    expect(words.footnote).toBe("By sdr-grader's rubric, pack 3.1. A review aid, not a certificate. Days in UTC.");
    expect(words.categories.map((one) => one.delta)).toEqual(["\u22125", "+0"]);
    expect(word({ ...cjaCards, glowUp: { ...glow, findingsStopped: 0 } }, "glow-up").legend).toBe("White mark: May 2. Bar: May 30.");

    // With no category to draw, the legend does not explain bars that are not there.
    const bare = word({ ...cjaCards, glowUp: { ...glow, categories: [] } }, "glow-up");
    expect(bare.legend).toBe("1 finding stopped firing.");
    const empty = word({ ...cjaCards, glowUp: { ...glow, categories: [], findingsStopped: 0 } }, "glow-up");
    expect(empty.legend).toBe("");
    expect(linesOf(empty)).toEqual(["The glow-up", "D to C", "50% on May 2, 60% on May 30."]);

    // Two grades on one day, and a pack version too long for the small line: the disclaimer stays.
    const sameDay = word(
      { ...cjaCards, glowUp: { ...glow, last: { ...glow.last, generatedAt: "2026-05-02T18:00:00.000Z" }, rubricVersion: "9".repeat(120) } },
      "glow-up",
    );
    expect(sameDay.detail).toBe("50% at the start, 60% at the end.");
    expect(sameDay.legend).toBe("White mark: the start. Bar: the end. 1 finding stopped firing.");
    expect(sameDay.footnote).toBe(`By sdr-grader's rubric, pack ${"9".repeat(16)}…. A review aid, not a certificate.`);

    // With grades from more than one pack, the footnote names the pack.
    const named = word({ ...cjaCards, glowUp: { ...glow, packNamed: true } }, "glow-up");
    expect(named.footnote).toBe("By sdr-grader's rubric, pack made-up 3.1. A review aid, not a certificate. Days in UTC.");
    const long = word({ ...cjaCards, glowUp: { ...glow, packNamed: true, rubricPack: "p".repeat(120) } }, "glow-up");
    expect(long.footnote).toBe(`By sdr-grader's rubric, pack ${"p".repeat(24)}… 3.1. A review aid, not a certificate. Days in UTC.`);
  });
});

/** A busiest day card of a year with these counts from January 1 on, and zero on the other days. */
function dayCard(counts: number[], knownDays = 365, year = 2026, parts: Partial<BusiestDayCard> = {}): Cards {
  const length = year % 4 === 0 ? 366 : 365;
  const days = Array.from({ length }, (_, index) => counts[index] ?? 0);
  const busiestDay: BusiestDayCard = {
    day: `${year}-01-06`,
    weekday: "Tuesday",
    count: Math.max(...days),
    favorite: { weekday: "Tuesday", count: Math.max(...days) },
    counted: ["segment"],
    createdKnown: true,
    asWritten: false,
    days,
    knownDays,
    end: null,
    ...parts,
  };
  return { ...aaCards, year, busiestDay };
}

describe("the year day by day on the busiest day card", () => {
  it("gives each day a level of four, by its share of the busiest day, and never level 0 to a day with a change", () => {
    const { grid } = word(dayCard([0, 1, 3, 5, 7, 9]), "busiest-day");
    expect(grid.levels.slice(0, 6)).toEqual([0, 1, 2, 3, 4, 4]);
    expect(grid.levels).toHaveLength(365);
    const many = word(dayCard([1000, 1]), "busiest-day").grid.levels;
    expect(many.slice(0, 2)).toEqual([4, 1]);
  });

  it("leaves the days after the files end blank, and says the day they end", () => {
    const words = word(dayCard([0, 2], 278, 2026, { end: localDate("2026-10-05", "UTC") }), "busiest-day");
    expect(words.grid.levels.slice(0, 278).every((level) => level !== null)).toBe(true);
    expect(words.grid.levels.slice(278).every((level) => level === null)).toBe(true);
    expect(words.gridLabel).toBe("Each square is a day of 2026. A brighter square had more creates and edits. The files end on October 5.");
    expect(word(dayCard([0, 2]), "busiest-day").grid.levels).not.toContain(null);
  });

  it("starts the grid on the weekday of January 1, Monday as 0", () => {
    expect(word(dayCard([0, 2]), "busiest-day").grid.firstWeekday).toBe(3);
    expect(word(dayCard([0, 2], 366, 2028), "busiest-day").grid).toMatchObject({ firstWeekday: 5 });
    expect(word(dayCard([0, 2], 366, 2040), "busiest-day").grid).toMatchObject({ firstWeekday: 6 });
    expect(word(dayCard([0, 2], 366, 2040), "busiest-day").gridLabel).toMatch(/^Each square is a day of 2040\./);
  });

  it("says created or edited when the files give no created dates", () => {
    const cards = dayCard([0, 2], 365, 2026, { createdKnown: false, counted: ["segment", "calculatedMetric"] });
    expect(word(cards, "busiest-day").gridLabel).toBe(
      "Each square is a day of 2026. A brighter square had more segments and calculated metrics created or edited.",
    );
  });

  it("puts the grid's line in the words under the image, after the busiest day", () => {
    const words = word(cjaCards, "busiest-day");
    expect(linesOf(words)).toEqual([
      words.lead,
      words.day,
      words.detail,
      words.gridLabel,
      words.weekdayLead,
      `${words.weekdays.big}: ${words.weekdays.label}`,
    ]);
  });
});

describe("the words for files with no created dates", () => {
  const counts = { created: null, edited: 4, change: null, snapshots: 2, counted: ["segment", "calculatedMetric"] } as const;
  const cards: Cards = { ...aaCards, yearInNumbers: { ...counts, counted: [...counts.counted] } };

  it("say creates and edits are counted together, and why", () => {
    const words = word(cards, "year-in-numbers");
    expect(words.rows).toEqual([{ big: "4", label: "segments and calculated metrics created or edited" }]);
    expect(words.footnote).toBe("The files give no created dates. 2 snapshots.");
    const one = word({ ...cards, yearInNumbers: { ...counts, edited: 1, counted: ["segment"] } }, "year-in-numbers");
    expect(one.rows[0]).toEqual({ big: "1", label: "segment created or edited" });
  });

  it("give the summary a tile for changes, not for what was created", () => {
    const summary = summaryWords(cards, { implementationName: "Ours", sample: false });
    // With both families the tile names none, as the busiest month tile beside it. The card names them.
    expect(summary?.tiles[0]).toEqual({ label: "CHANGES", big: "4", small: "created or edited" });
  });

  it("name the one family counted on the tile for changes", () => {
    const segments = { ...cards, yearInNumbers: { ...counts, counted: ["segment" as const] } };
    expect(summaryWords(segments, { implementationName: "Ours", sample: false })?.tiles[0]).toEqual({
      label: "CHANGES",
      big: "4",
      small: "segments, created or edited",
    });
    const one = { ...cards, yearInNumbers: { ...counts, edited: 1, counted: ["segment" as const] } };
    expect(summaryWords(one, { implementationName: "Ours", sample: false })?.tiles[0]).toEqual({
      label: "CHANGES",
      big: "1",
      small: "segment, created or edited",
    });
  });

  it("name no family on the tile for changes with calculated metrics alone", () => {
    for (const edited of [1, 4]) {
      const metrics = { ...cards, yearInNumbers: { ...counts, edited, counted: ["calculatedMetric" as const] } };
      expect(summaryWords(metrics, { implementationName: "Ours", sample: false })?.tiles[0]).toEqual({
        label: "CHANGES",
        big: String(edited),
        small: "created or edited",
      });
    }
  });
});

describe("names on the cards", () => {
  it("are off by default for builders, and on when the person turns them on", () => {
    for (const builder of cja.builders) expect(all({})).not.toContain(builder.name);
    const named = word(cjaCards, "top-builders", { showNames: true });
    expect(named.rows.map((row) => row.builder)).toEqual(cja.builders.slice(0, 5).map((builder: { name: string }) => builder.name));
    expect(named.footnote).toBe("Segments and calculated metrics by owner.");
    const summary = summaryWords(cjaCards, { implementationName: "Ours", sample: true, showNames: true });
    expect(summary?.tiles[2]).toMatchObject({ label: "TOP BUILDER", big: cja.builders[0].name });
  });

  it("never show an AA owner, which is a number, also with names on", () => {
    const text = JSON.stringify([
      cardWords(aaCards, { showNames: true }),
      summaryWords(aaCards, { implementationName: "Ours", sample: true, showNames: true }),
    ]);
    for (const builder of aa.builders) expect(text).not.toContain(builder.ownerId);
    expect(word(aaCards, "top-builders", { showNames: true }).rows[0]?.builder).toBe("Builder 1");
  });

  it("can be hidden on each card that shows the name of a component", () => {
    expect(CARDS_WITH_NAMES).toEqual(["vintage", "most-complex", "top-tags", "most-shared", "family-grew"]);
    const shownNames = [cja.oldest.name, cja.mostComplex.name, cja.shared.top.name, ...cja.fields.newest];
    for (const name of shownNames) expect(all({})).toContain(name);
    expect(word(cjaCards, "vintage", { hideNames: new Set<CardKey>(["vintage"]) }).component).toBeNull();
    expect(word(cjaCards, "most-complex", { hideNames: new Set<CardKey>(["most-complex"]) }).component).toBeNull();
    expect(word(cjaCards, "most-shared", { hideNames: new Set<CardKey>(["most-shared"]) })).toMatchObject({
      component: null,
      kind: "SEGMENT",
      detail: `Shared with ${cja.shared.top.count} people or groups.`,
    });
    expect(word(cjaCards, "family-grew", { hideNames: new Set<CardKey>(["family-grew"]) }).added.label).toBe("added during the year");
    // One switch hides one card's name and no other.
    const one = all({ hideNames: new Set<CardKey>(["vintage"]) });
    expect(one).not.toContain(cja.oldest.name);
    expect(one).toContain(cja.mostComplex.name);
    // With every switch on, no component name is left on any card or on the summary.
    const none =
      all({ hideNames: new Set(CARDS_WITH_NAMES) }) +
      JSON.stringify(summaryWords(cjaCards, { implementationName: "Ours", sample: true, hideNames: new Set(CARDS_WITH_NAMES) }));
    for (const name of shownNames) expect(none).not.toContain(name);
  });

  it("can hide the tags on the top tags card, and keep the counts", () => {
    const tags: string[] = cja.tags.top.map((tag: { name: string }) => tag.name);
    expect(word(cjaCards, "top-tags").rows.map((row) => row.name)).toEqual(tags);
    const hidden = word(cjaCards, "top-tags", { hideNames: new Set<CardKey>(["top-tags"]) });
    expect(hidden.rows.map((row) => [row.name, row.count])).toEqual(
      cja.tags.top.map((tag: { components: number }, index: number) => [`Tag ${index + 1}`, `${tag.components} components`]),
    );
    expect(hidden.footnote).toBe("Dimensions, metrics, segments and calculated metrics, by tag. Tags hidden.");
    // The lead counts the tags and names none, so it stays.
    expect(hidden.lead).toBe(word(cjaCards, "top-tags").lead);
    for (const tag of tags) expect(JSON.stringify(hidden)).not.toContain(`"${tag}"`);
    // The switch of another card leaves the tags shown.
    expect(word(cjaCards, "top-tags", { hideNames: new Set<CardKey>(["vintage"]) }).rows[0]?.name).toBe(tags[0]);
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
        { label: "GREW BY", big: `+${cja.fields.december - cja.fields.january}`, small: "dimensions and metrics" },
        {
          label: "GLOW-UP",
          big: `${cja.grades.first.grade} to ${cja.grades.last.grade}`,
          small: `${cja.grades.first.overallPercent}% to ${cja.grades.last.overallPercent}%`,
        },
      ],
      footnote: "Sample data.",
      credit: "Made with sdr-wrapped · brian-a-au.github.io/sdr-wrapped",
    });
  });

  it("gives the vintage award and the most complex build a tile when there is room", () => {
    const words = summaryWords({ ...cjaCards, glowUp: null, familyGrew: null }, { implementationName: "Ours", sample: true });
    expect(words?.tiles.slice(4)).toEqual([
      { label: "VINTAGE AWARD", big: "Since 2019", small: "7 years without an edit" },
      { label: "MOST COMPLEX", big: `${cja.mostComplex.score} / 100`, small: "complexity score" },
    ]);
  });

  it("has six tiles for the AA year, and counts segments", () => {
    const words = summaryWords(aaCards, { implementationName: aa.implementation.name, sample: false });
    expect(words?.tiles.map((tile) => tile.label)).toEqual([
      "CREATED",
      "BUSIEST MONTH",
      "TOP BUILDER",
      "NAMING STYLE",
      "GREW BY",
      "VINTAGE AWARD",
    ]);
    expect(words?.tiles[4]).toEqual({
      label: "GREW BY",
      big: `+${aa.fields.december - aa.fields.january}`,
      small: "dimensions and metrics",
    });
    expect(words?.tiles[0]).toEqual({ label: "CREATED", big: String(aa.segments.created), small: "segments" });
    expect(words?.footnote).toBe(`From ${aa.snapshots} snapshots.`);
  });

  it("says how many grades it is from when the year has grades and no snapshot", () => {
    const gradeCards = buildCards(modelOf(loadFixtures("grader")), YEAR);
    expect(gradeCards.yearInNumbers).toBeNull();
    expect(summaryWords(gradeCards, { implementationName: "Ours", sample: false })?.footnote).toBe(`From ${cja.grades.files} grades.`);
    expect(summaryWords(gradeCards, { implementationName: "Ours", sample: true })?.footnote).toBe("Sample data.");
    // With snapshots, the footnote counts the snapshots.
    expect(summaryWords(cjaCards, { implementationName: "Ours", sample: false })?.footnote).toBe(`From ${cja.snapshots} snapshots.`);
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
      zone: "UTC",
      snapshots: null,
      yearInNumbers: null,
      busiestMonth: null,
      busiestDay: null,
      topBuilders: null,
      vintage: null,
      mostComplex: null,
      namingStyle: null,
      favoriteFunction: null,
      topTags: null,
      mostShared: null,
      approved: null,
      familyGrew: null,
      glowUp: null,
      archetype: null,
    };
    expect(summaryWords(none, { implementationName: "Ours", sample: false })).toBeNull();
  });

  it("says one snapshot in the singular, and words a vintage award of under a year", () => {
    const one: Cards = {
      year: YEAR,
      zone: "UTC",
      snapshots: 1,
      yearInNumbers: { created: 1, edited: 0, change: null, snapshots: 1, counted: ["segment", "calculatedMetric"] },
      busiestMonth: null,
      busiestDay: null,
      topBuilders: null,
      vintage: {
        family: "segment",
        name: "Old",
        lastChanged: "2025-11-05T10:00:00.000Z",
        neverEdited: false,
        asWritten: false,
        fullYears: 0,
        counted: ["segment"],
        fromLaterSnapshot: false,
      },
      mostComplex: null,
      namingStyle: null,
      favoriteFunction: null,
      topTags: null,
      mostShared: null,
      approved: null,
      familyGrew: null,
      glowUp: null,
      archetype: null,
    };
    const words = summaryWords(one, { implementationName: "Ours", sample: false });
    expect(words?.footnote).toBe("From 1 snapshot.");
    expect(words?.tiles).toEqual([
      { label: "CREATED", big: "1", small: "segment or calc metric" },
      { label: "VINTAGE AWARD", big: "Since 2025", small: "the longest without an edit" },
    ]);
  });
});
