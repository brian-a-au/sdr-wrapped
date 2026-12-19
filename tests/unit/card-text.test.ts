/** The words of each card. The CJA year must read as the mockup does. */
import { describe, expect, it } from "vitest";
import { buildCards, type Cards } from "../../src/cards/index.ts";
import { cardTexts, type CardText } from "../../src/cards/text.ts";
import { expectedCounts, loadFixtures, modelOf as fixtureModel } from "./helpers/fixtures.ts";
import { at, built, field, modelOf, snapshot } from "./helpers/model.ts";

const { cja, aa } = expectedCounts();
const YEAR = 2026;

function byKey(texts: CardText[]): Record<string, CardText> {
  return Object.fromEntries(texts.map((text) => [text.key, text]));
}

const none: Cards = {
  year: YEAR,
  yearInNumbers: null,
  busiestMonth: null,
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
};

const withChange = (count: number) =>
  byKey(
    cardTexts({
      ...none,
      yearInNumbers: { created: 0, edited: 3, change: { count, sinceMonth: 0 }, snapshots: 4, counted: ["segment"] },
    }),
  )["year-in-numbers"]?.lines;

const vintageLines = (parts: { neverEdited: boolean; fullYears: number; name?: string | null }) =>
  byKey(
    cardTexts({
      ...none,
      vintage: {
        family: "calculatedMetric",
        name: "Old one",
        lastChanged: "2014-08-05T10:00:00.000Z",
        counted: ["segment", "calculatedMetric"],
        ...parts,
      },
    }),
  ).vintage?.lines;

/** The line under the favorite function, which names the families it counted. */
const functionsDetail = (counted: Array<"segment" | "calculatedMetric" | "derivedField">, components: number) =>
  byKey(cardTexts({ ...none, favoriteFunction: { functions: [{ name: "Trim", components }], counted } }))["favorite-function"]?.lines[2];

const style = (label: Cards["namingStyle"] & object) => byKey(cardTexts({ ...none, namingStyle: label }))["naming-style"];

describe("the words of the cards on the CJA year", () => {
  const model = fixtureModel(loadFixtures("cja", "grader"));
  const texts = cardTexts(buildCards(model, YEAR));
  const cards = byKey(texts);

  it("has the twelve cards, in order", () => {
    expect(texts.map((text) => [text.key, text.name])).toEqual([
      ["year-in-numbers", "Your year in numbers"],
      ["busiest-month", "Busiest month"],
      ["top-builders", "Top builders"],
      ["vintage", "Vintage award"],
      ["most-complex", "Most complex"],
      ["naming-style", "Your naming style"],
      ["favorite-function", "Favorite function"],
      ["top-tags", "Top tags"],
      ["most-shared", "Most shared"],
      ["approved", "Approved"],
      ["family-grew", "The family grew"],
      ["glow-up", "Glow-up"],
    ]);
  });

  it("your year in numbers", () => {
    expect(cards["year-in-numbers"]).toMatchObject({
      lines: [
        `${cja.built.created} segments and calculated metrics created`,
        `${cja.built.edited} edits to the ones you already had`,
        `+${cja.built.change} more segments and calculated metrics than in January`,
      ],
      footnote: `Segments and calculated metrics, ${cja.snapshots} snapshots.`,
    });
  });

  it("busiest month", () => {
    const { busiestMonth, quietestMonth, activityByMonth } = cja.built;
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    expect(cards["busiest-month"]).toMatchObject({
      lines: [
        "Your busiest month was",
        busiestMonth.name,
        `${busiestMonth.count} creates and edits. Something was launching.`,
        `Creates and edits by month: highest in ${busiestMonth.name} at ${busiestMonth.count}, lowest in ${quietestMonth.name} at ${quietestMonth.count}.`,
        months.map((month, index) => `${month} ${activityByMonth[index]}`).join(", "),
      ],
      footnote: "Segments and calculated metrics, by created and modified dates.",
    });
  });

  it("top builders, with no name on it", () => {
    const [first, second, third] = cja.builders;
    expect(cards["top-builders"]).toMatchObject({
      lines: [
        "The people who made the most this year.",
        `1. Builder 1, ${first.created} created`,
        `2. Builder 2, ${second.created} created`,
        `3. Builder 3, ${third.created} created`,
      ],
      footnote: "Segments and calculated metrics by owner. Names hidden.",
    });
  });

  it("top builders, with names when the person turns them on", () => {
    const named = byKey(cardTexts(buildCards(model, YEAR), { showNames: true }))["top-builders"];
    expect(named?.lines[1]).toBe(`1. ${cja.builders[0].name}, ${cja.builders[0].created} created`);
    expect(named?.footnote).toBe("Segments and calculated metrics by owner.");
  });

  it("vintage award", () => {
    expect(cards.vintage).toMatchObject({
      lines: [
        "The vintage award goes to",
        "SEGMENT",
        cja.oldest.name,
        "2019",
        "Last changed March 14, 2019. Seven years without a single edit.",
      ],
      footnote: "Oldest segment or calculated metric nobody changed this year.",
    });
  });

  it("most complex", () => {
    expect(cards["most-complex"]).toMatchObject({
      lines: [
        "Your most complex build this year",
        cja.mostComplex.name,
        "CALCULATED METRIC",
        `${cja.mostComplex.score} / 100 complexity`,
        "Segment filter",
        "If",
        "Division",
        "Rolling window",
        `${cja.mostComplex.metricReferences} metrics`,
      ],
      footnote: "Highest score created or edited this year, from cja_auto_sdr.",
    });
  });

  it("your naming style", () => {
    expect(cards["naming-style"]).toMatchObject({
      lines: [
        "Your naming style is",
        cja.naming.label,
        "Four casing styles, three separators, and the confidence to use them all.",
        "page_name, Page Name, PageName, page-name",
        `${cja.naming.describedPercent}% have a description`,
        `${cja.naming.taggedPercent}% have a tag`,
        `${cja.naming.versionEndings} names end in v2 or final`,
      ],
      footnote: "Room to grow: Librarians describe and tag 80%.",
    });
  });

  it("favorite function", () => {
    const [first, second, third] = cja.functions.top;
    expect(cards["favorite-function"]).toEqual({
      key: "favorite-function",
      name: "Favorite function",
      lines: [
        "Your favorite function is",
        "Division",
        `In ${first.components} calculated metrics and derived fields.`,
        `Segment filter, ${second.components} components`,
        `If, ${third.components} components`,
      ],
      footnote: "Calculated metrics and derived fields, by the functions they use.",
    });
    expect([first.name, second.name, third.name]).toEqual(["Division", "Segment Filter", "Conditional (If)"]);
  });

  it("top tags, with the tags shown", () => {
    const [first, second, third] = cja.tags.top;
    expect(cards["top-tags"]).toEqual({
      key: "top-tags",
      name: "Top tags",
      lines: [
        "Top tags",
        `${cja.tags.tagged} components have a tag.`,
        `1. ${first.name}, ${first.components} components`,
        `2. ${second.name}, ${second.components} components`,
        `3. ${third.name}, ${third.components} components`,
      ],
      footnote: "Dimensions, metrics, segments and calculated metrics, by tag.",
    });
  });

  it("top tags, with the tags hidden and the counts kept", () => {
    const hidden = byKey(cardTexts(buildCards(model, YEAR), { hideNames: new Set(["top-tags"]) }))["top-tags"];
    const [first, second, third] = cja.tags.top;
    expect(hidden?.lines).toEqual([
      "Top tags",
      `${cja.tags.tagged} components have a tag.`,
      `1. Tag 1, ${first.components} components`,
      `2. Tag 2, ${second.components} components`,
      `3. Tag 3, ${third.components} components`,
    ]);
    expect(hidden?.footnote).toBe("Dimensions, metrics, segments and calculated metrics, by tag. Tags hidden.");
  });

  it("most shared, with the name shown", () => {
    expect(cards["most-shared"]).toEqual({
      key: "most-shared",
      name: "Most shared",
      lines: [
        "Your most shared build",
        "SEGMENT",
        cja.shared.top.name,
        `Shared with ${cja.shared.top.count} people or groups.`,
        `${cja.shared.shared} segments and calculated metrics shared with others`,
      ],
      footnote: "Segments and calculated metrics, by how many people or groups each is shared with.",
    });
  });

  it("most shared, with the name hidden and the counts kept", () => {
    const hidden = byKey(cardTexts(buildCards(model, YEAR), { hideNames: new Set(["most-shared"]) }))["most-shared"];
    expect(hidden).toMatchObject({
      lines: [
        "Your most shared build",
        "SEGMENT",
        `Shared with ${cja.shared.top.count} people or groups.`,
        `${cja.shared.shared} segments and calculated metrics shared with others`,
      ],
      footnote: "Segments and calculated metrics, by how many people or groups each is shared with.",
    });
    expect(JSON.stringify(hidden)).not.toContain(cja.shared.top.name);
  });

  it("approved", () => {
    expect(cards.approved).toEqual({
      key: "approved",
      name: "Approved",
      lines: [
        `${cja.approved.approved} segments and calculated metrics your team approved`,
        `${cja.approved.approved} of ${cja.approved.saying} marked yes or no`,
      ],
      footnote: "Segments and calculated metrics, by approval, from cja_auto_sdr.",
    });
  });

  it("shows no ID, and no owner while names are off", () => {
    const words = JSON.stringify(texts);
    const snapshots = model.snapshots;
    const ids = snapshots.flatMap((s) =>
      [...s.dimensions, ...s.metrics, ...s.segments, ...s.calculatedMetrics, ...s.derivedFields].map((c) => c.id),
    );
    expect(ids.length).toBeGreaterThan(10_000);
    expect([...new Set(ids), model.implementation.id].filter((id) => words.includes(id))).toEqual([]);
    const owners = new Set(
      snapshots.flatMap((s) => [...s.segments, ...s.calculatedMetrics].flatMap((c) => (c.owner === null ? [] : [c.owner]))),
    );
    expect(owners.size).toBe(10);
    expect([...owners].filter((owner) => words.includes(owner))).toEqual([]);
  });
});

describe("the words of the cards on the AA year", () => {
  const model = fixtureModel(loadFixtures("aa"));
  const cards = byKey(cardTexts(buildCards(model, YEAR)));

  it("say that dates come from segments only", () => {
    expect(cards["year-in-numbers"]?.lines[0]).toBe(`${aa.segments.created} segments created`);
    expect(cards["year-in-numbers"]?.lines[2]).toMatch(/^\+\d+ more segments and calculated metrics than in January$/);
    expect(cards["year-in-numbers"]?.footnote).toBe(`Created and edited count segments only. ${aa.snapshots} snapshots.`);
    expect(cards["busiest-month"]?.footnote).toBe("Segments, by created and modified dates.");
    expect(cards["top-builders"]?.footnote).toBe("Segments by owner. Names hidden.");
    expect(cards.vintage?.footnote).toBe("Oldest segment nobody changed this year.");
    expect(cards["most-complex"]).toBeUndefined();
  });

  it("have no most shared and no approved, since AA files say neither", () => {
    expect(cards["most-shared"]).toBeUndefined();
    expect(cards.approved).toBeUndefined();
  });

  it("have top tags and no favorite function", () => {
    const [first] = aa.tags.top;
    expect(cards["top-tags"]?.lines.slice(1, 3)).toEqual([
      `${aa.tags.tagged} components have a tag.`,
      `1. ${first.name}, ${first.components} components`,
    ]);
    expect(cards["favorite-function"]).toBeUndefined();
  });

  it("never show an owner number, even with names turned on", () => {
    const named = cardTexts(buildCards(model, YEAR), { showNames: true });
    expect(byKey(named)["top-builders"]).toMatchObject({
      lines: expect.arrayContaining([`1. Builder 1, ${aa.builders[0].created} created`]),
      footnote: "Segments by owner. Names hidden.",
    });
    expect(aa.builders.filter((builder: { ownerId: string }) => JSON.stringify(named).includes(builder.ownerId))).toEqual([]);
  });
});

describe("the words for other numbers", () => {
  it("leave out a card that is missing", () => {
    expect(cardTexts(none)).toEqual([]);
  });

  it("write one of a thing in the singular", () => {
    const cards = byKey(
      cardTexts({
        ...none,
        yearInNumbers: {
          created: 1,
          edited: 1,
          change: { count: 1, sinceMonth: 2 },
          snapshots: 1,
          counted: ["segment", "calculatedMetric"],
        },
        topBuilders: { builders: [{ owner: "Owner A", created: 1 }], ownersAreNames: true, counted: ["calculatedMetric"] },
        mostComplex: { family: "segment", name: "One", score: 41.5, functionsUsed: [], metricReferences: 1 },
        namingStyle: {
          names: 9,
          described: 1,
          describedPercent: 11,
          tagged: 0,
          taggedPercent: 0,
          versionEndings: 1,
          endingsFound: ["new"],
          styles: ["snake"],
          separators: 1,
          label: "Minimalist",
        },
      }),
    );
    expect(cards["year-in-numbers"]).toMatchObject({
      lines: [
        "1 segment or calculated metric created",
        "1 edit to one you already had",
        "+1 more segment or calculated metric than in March",
      ],
      footnote: "Segments and calculated metrics, 1 snapshot.",
    });
    expect(cards["top-builders"]).toMatchObject({
      lines: ["The person who made the most this year.", "1. Builder 1, 1 created"],
      footnote: "Calculated metrics by owner. Names hidden.",
    });
    expect(cards["most-complex"]?.lines).toEqual([
      "Your most complex build this year",
      "One",
      "SEGMENT",
      "42 / 100 complexity",
      "1 metric",
    ]);
    expect(cards["naming-style"]?.lines.at(-1)).toBe("1 name ends in new");
  });

  it("write one function and one tag alone, with no empty rows", () => {
    const cards = byKey(
      cardTexts({
        ...none,
        favoriteFunction: { functions: [{ name: "Case When", components: 1 }], counted: ["derivedField"] },
        topTags: { tags: [{ name: "web", components: 1 }], tagged: 1, counted: ["dimension"] },
      }),
    );
    expect(cards["favorite-function"]).toMatchObject({
      lines: ["Your favorite function is", "Case when", "In 1 derived field."],
      footnote: "Derived fields, by the functions they use.",
    });
    expect(cards["top-tags"]).toMatchObject({
      lines: ["Top tags", "1 component has a tag.", "1. web, 1 component"],
      footnote: "Dimensions, by tag.",
    });
  });

  it("write one share and one approval in the singular, and name only the families counted", () => {
    const cards = byKey(
      cardTexts({
        ...none,
        mostShared: { family: "calculatedMetric", name: "Orders", sharedTo: 1, shared: 1, counted: ["calculatedMetric"] },
        approved: { approved: 1, saying: 1, counted: ["segment"] },
      }),
    );
    expect(cards["most-shared"]).toMatchObject({
      lines: [
        "Your most shared build",
        "CALCULATED METRIC",
        "Orders",
        "Shared with 1 person or group.",
        "1 calculated metric shared with others",
      ],
      footnote: "Calculated metrics, by how many people or groups each is shared with.",
    });
    expect(cards.approved).toMatchObject({
      lines: ["1 segment your team approved", "1 of 1 marked yes or no"],
      footnote: "Segments, by approval, from cja_auto_sdr.",
    });
  });

  it("leave out a most shared component's name when the file has none, as the other cards do", () => {
    const lines = byKey(
      cardTexts({ ...none, mostShared: { family: "segment", name: null, sharedTo: 1_234, shared: 2, counted: ["segment"] } }),
    )["most-shared"]?.lines;
    expect(lines).toEqual(["Your most shared build", "SEGMENT", "Shared with 1,234 people or groups.", "2 segments shared with others"]);
  });

  it("name one or more of the families the favorite function counted", () => {
    expect(functionsDetail(["segment", "calculatedMetric", "derivedField"], 5)).toBe(
      "In 5 segments, calculated metrics and derived fields.",
    );
    expect(functionsDetail(["segment", "derivedField"], 1)).toBe("In 1 segment or derived field.");
    expect(functionsDetail(["calculatedMetric"], 1_234)).toBe("In 1,234 calculated metrics.");
  });

  it("say fewer, or the same number, when the change is not up", () => {
    expect(withChange(-8)?.[2]).toBe("8 fewer segments and calculated metrics than in January");
    expect(withChange(-1)?.[2]).toBe("1 fewer segment or calculated metric than in January");
    expect(withChange(0)?.[2]).toBe("+0 segments and calculated metrics, the same number as in January");
    expect(withChange(1200)?.[2]).toBe("+1,200 more segments and calculated metrics than in January");
  });

  it("write one create or edit in the singular", () => {
    const months = [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const lines = byKey(cardTexts({ ...none, busiestMonth: { months, busiest: 2, quietest: 0, total: 1, counted: ["segment"] } }))[
      "busiest-month"
    ]?.lines;
    expect(lines?.[2]).toBe("1 create or edit. Something was launching.");
  });

  it("say so when the year has no snapshot of its own", () => {
    const text = byKey(
      cardTexts({
        ...none,
        yearInNumbers: { created: 4, edited: 2, change: null, snapshots: 0, counted: ["segment", "calculatedMetric"] },
      }),
    )["year-in-numbers"];
    expect(text?.footnote).toBe("Segments and calculated metrics, from a later snapshot.");
    const aaText = byKey(
      cardTexts({ ...none, yearInNumbers: { created: 4, edited: 2, change: null, snapshots: 0, counted: ["segment"] } }),
    )["year-in-numbers"];
    expect(aaText?.footnote).toBe("Created and edited count segments only. From a later snapshot.");
  });

  it("keep the capitals of a short form in a function name", () => {
    const lines = byKey(
      cardTexts({
        ...none,
        mostComplex: {
          family: "derivedField",
          name: null,
          score: 70,
          functionsUsed: ["URL Parse", "ISO Date", "Case When", "Conditional (If)"],
          metricReferences: null,
        },
      }),
    )["most-complex"]?.lines;
    expect(lines?.slice(3)).toEqual(["URL parse", "ISO date", "Case when", "If"]);
  });

  it("leave out the lowest month when only one month has data", () => {
    const months = [0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const lines = byKey(cardTexts({ ...none, busiestMonth: { months, busiest: 2, quietest: 2, total: 5, counted: ["segment"] } }))[
      "busiest-month"
    ]?.lines;
    expect(lines?.[3]).toBe("Creates and edits by month: highest in March at 5.");
  });

  it("word the vintage award by what the file knows", () => {
    expect(vintageLines({ neverEdited: false, fullYears: 12 })).toEqual([
      "The vintage award goes to",
      "CALCULATED METRIC",
      "Old one",
      "2014",
      "Last changed August 5, 2014. Twelve years without a single edit.",
    ]);
    expect(vintageLines({ neverEdited: true, fullYears: 13 })?.at(-1)).toBe(
      "Created August 5, 2014, and not changed since. 13 years without a single edit.",
    );
    expect(vintageLines({ neverEdited: false, fullYears: 1 })?.at(-1)).toBe("Last changed August 5, 2014. One year without a single edit.");
    expect(vintageLines({ neverEdited: false, fullYears: 0 })?.at(-1)).toBe("Last changed August 5, 2014.");
    expect(vintageLines({ neverEdited: false, fullYears: 3, name: null })).toHaveLength(4);
  });

  it("show at most four functions on the most complex card, in plain words", () => {
    const lines = byKey(
      cardTexts({
        ...none,
        mostComplex: {
          family: "derivedField",
          name: "Channel group",
          score: 70,
          functionsUsed: ["Case When", "Conditional (If)", "Column Sum", "Lowercase", "Trim", "Concatenate"],
          metricReferences: null,
        },
      }),
    )["most-complex"]?.lines;
    expect(lines).toEqual([
      "Your most complex build this year",
      "Channel group",
      "DERIVED FIELD",
      "70 / 100 complexity",
      "Case when",
      "If",
      "Column sum",
      "Lowercase",
    ]);
  });

  it("have words for every naming label", () => {
    const base = {
      names: 100,
      described: 50,
      describedPercent: 50,
      tagged: 50,
      taggedPercent: 50,
      versionEndings: 0,
      endingsFound: [],
      styles: ["spaces", "snake"],
      separators: 2,
    } as const;
    const texts = (["Librarian", "Purist", "Chaotic Neutral", "Version Collector", "Minimalist", "Easygoing"] as const).map((label) =>
      style({ ...base, styles: [...base.styles], endingsFound: ["v2", "final", "old"], versionEndings: 14, label }),
    );
    expect(texts.map((text) => text?.lines[2])).toEqual([
      "Described, tagged and easy to find. Everything is on its shelf.",
      "One style, used almost everywhere. Easy on the eyes.",
      "Two casing styles, two separators, and the confidence to use them all.",
      "14 names end in v2, final or old. Every draft gets to stay.",
      "Few descriptions, and names that speak for themselves.",
      "A little of everything, and nothing to extremes.",
    ]);
    expect(texts.map((text) => text?.lines[3])).toEqual(Array.from({ length: 6 }, () => "page_name, Page Name"));
    expect(texts[0]?.footnote).toBe("Librarians describe and tag 80% or more.");
    expect(new Set(texts.slice(1).map((text) => text?.footnote))).toEqual(new Set(["Room to grow: Librarians describe and tag 80%."]));
    // No version words, no line about them.
    expect(style({ ...base, styles: [], endingsFound: [], label: "Easygoing" })?.lines).toEqual([
      "Your naming style is",
      "Easygoing",
      "A little of everything, and nothing to extremes.",
      "50% have a description",
      "50% have a tag",
    ]);
  });

  it("never shame: no card says bad, unused, worst or messy", () => {
    const model = modelOf(
      snapshot("2026-06-30", {
        dimensions: [field("d1", { name: "x" })],
        segments: [
          built("s1", { name: "y", created: at("2012-01-01"), approved: false, sharedTo: 0 }),
          built("s2", { name: "z", created: at("2026-02-01"), owner: "Owner A", approved: true, sharedTo: 2 }),
          built("s3", { name: "w", created: at("2026-03-01"), approved: false }),
        ],
      }),
    );
    const texts = byKey(cardTexts(buildCards(model, YEAR)));
    expect(Object.keys(texts)).toEqual(expect.arrayContaining(["most-shared", "approved"]));
    const words = JSON.stringify(texts).toLowerCase();
    expect(words).not.toMatch(/\b(bad|unused|worst|messy|poor|fail|lazy)\b/);
    // The approved card never points at the rest.
    expect(JSON.stringify(texts.approved).toLowerCase()).not.toMatch(/\b(only|unapproved|still|not|yet|missing)\b/);
  });
});
