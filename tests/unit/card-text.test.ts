/** The words of each card. The CJA year must read as the mockup does. */
import { describe, expect, it } from "vitest";
import { buildCards, type Cards } from "../../src/cards/index.ts";
import { cardTexts, type CardText, cardWords, looksLikeId, summaryWords } from "../../src/cards/text.ts";
import { altText } from "../../src/page/describe.ts";
import { expectedCounts, loadFixtures, modelOf as fixtureModel } from "./helpers/fixtures.ts";
import { at, built, derived, field, grade, modelOf, snapshot, withGrades } from "./helpers/model.ts";

const { cja, aa } = expectedCounts();
const YEAR = 2026;

function byKey(texts: CardText[]): Record<string, CardText> {
  return Object.fromEntries(texts.map((text) => [text.key, text]));
}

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

/** The words of an approved card with one approved segment, and this many of them changed this year. */
function oneApproved(changed: number, heldSteady = false) {
  return cardWords({
    ...none,
    approved: {
      approved: 1,
      byFamily: [{ family: "segment", approved: 1 }],
      changedThisYear: changed,
      heldSteady,
      fromLaterSnapshot: false,
    },
  })[0];
}

/** The lines of an approved card with this many approved segments and calculated metrics, and this many of them changed this year. */
function approvedOf(segments: number, metrics: number, changed: number, heldSteady = false): string[] | undefined {
  return byKey(
    cardTexts({
      ...none,
      approved: {
        approved: segments + metrics,
        byFamily: [
          { family: "segment", approved: segments },
          { family: "calculatedMetric", approved: metrics },
        ],
        changedThisYear: changed,
        heldSteady,
        fromLaterSnapshot: false,
      },
    }),
  ).approved?.lines;
}

const withChange = (count: number) =>
  byKey(
    cardTexts({
      ...none,
      yearInNumbers: { created: 2, edited: 3, change: { count, sinceMonth: 0 }, snapshots: 4, counted: ["segment"] },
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
        asWritten: false,
        counted: ["segment", "calculatedMetric"],
        fromLaterSnapshot: false,
        ...parts,
      },
    }),
  ).vintage?.lines;

/** The lead of top tags with this many tagged components and different tags. */
const tagsLead = (tagged: number, different: number) =>
  byKey(
    cardTexts({
      ...none,
      topTags: {
        tags: [
          { name: "web", components: tagged },
          { name: "app", components: tagged },
        ].slice(0, different),
        tagged,
        different,
        counted: ["dimension"],
        fromLaterSnapshot: false,
      },
    }),
  )["top-tags"]?.lines[1];

type Family = "segment" | "calculatedMetric" | "derivedField";

/** The line under the favorite function, which names the families it is in and counts the functions in use. */
const functionsDetail = (favoriteIn: Array<{ family: Family; components: number }>, inUse: number) =>
  byKey(
    cardTexts({
      ...none,
      favoriteFunction: {
        functions: [{ name: "Trim", components: favoriteIn.reduce((total, one) => total + one.components, 0) }],
        favoriteIn,
        inUse,
        counted: favoriteIn.map((one) => one.family),
        fromLaterSnapshot: false,
      },
    }),
  )["favorite-function"]?.lines[2];

/** The busiest day card of March 1, a Sunday with 2, and Monday as the favorite weekday. */
const busiestDayText = (createdKnown: boolean, count: number) =>
  byKey(
    cardTexts({
      ...none,
      busiestDay: {
        day: "2026-03-01",
        weekday: "Sunday",
        count: 2,
        favorite: { weekday: "Monday", count },
        asWritten: false,
        counted: ["segment"],
        createdKnown,
        days: Array.from({ length: 365 }, (_, index) => (index === 59 ? 2 : 0)),
        knownDays: 365,
        end: null,
      },
    }),
  )["busiest-day"];

const archetypeText = (archetype: Cards["archetype"]) => byKey(cardTexts({ ...none, archetype })).archetype;

/** The line of the archetype card that names its five labels, the words its chips draw. */
const ONE_OF = "One of five archetypes: the architect, the collaborator, the builder, the refiner and the keeper.";

const style = (label: Cards["namingStyle"] & object) => byKey(cardTexts({ ...none, namingStyle: label }))["naming-style"];

describe("the words of the cards on the CJA year", () => {
  const model = fixtureModel(loadFixtures("cja", "grader"));
  const texts = cardTexts(buildCards(model, YEAR));
  const cards = byKey(texts);

  it("has the fourteen cards, in order", () => {
    expect(texts.map((text) => [text.key, text.name])).toEqual([
      ["year-in-numbers", "Your year in numbers"],
      ["busiest-month", "Busiest month"],
      ["busiest-day", "Busiest day"],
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
      ["archetype", "Your archetype"],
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
    const [first, second, third, fourth, fifth] = cja.builders;
    expect(cards["top-builders"]).toMatchObject({
      lines: [
        `${cja.topBuilders.owners} people created ${cja.topBuilders.created} segments and calculated metrics this year.`,
        `1. Builder 1, ${first.created} created`,
        `2. Builder 2, ${second.created} created`,
        `3. Builder 3, ${third.created} created`,
        `4. Builder 4, ${fourth.created} created`,
        `5. Builder 5, ${fifth.created} created`,
      ],
      footnote: "Segments and calculated metrics by owner. Names hidden.",
    });
  });

  it("top builders, with names when the person turns them on", () => {
    const named = byKey(cardTexts(buildCards(model, YEAR), { showNames: true }))["top-builders"];
    expect(named?.lines).toEqual([
      `${cja.topBuilders.owners} people created ${cja.topBuilders.created} segments and calculated metrics this year.`,
      ...cja.builders
        .slice(0, 5)
        .map((builder: { name: string; created: number }, index: number) => `${index + 1}. ${builder.name}, ${builder.created} created`),
    ]);
    expect(named?.footnote).toBe("Segments and calculated metrics by owner.");
  });

  it("top builders, read from a later snapshot in a year with none of its own, names off and on", () => {
    const later = buildCards(model, YEAR - 1);
    expect(byKey(cardTexts(later))["top-builders"]?.footnote).toBe(
      "Segments and calculated metrics by owner. Names hidden. From a later snapshot.",
    );
    expect(byKey(cardTexts(later, { showNames: true }))["top-builders"]?.footnote).toBe(
      "Segments and calculated metrics by owner. From a later snapshot.",
    );
    // The lead counts the creations of that year, so it stays as it is.
    expect(byKey(cardTexts(later))["top-builders"]?.lines[0]).toMatch(
      /^\d+ people created \d+ segments and calculated metrics this year\.$/,
    );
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
      footnote: "Oldest segment or calculated metric nobody changed this year. Days in UTC.",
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
    const [first, second, third, fourth, fifth] = cja.functions.top;
    expect(cards["favorite-function"]).toEqual({
      key: "favorite-function",
      name: "Favorite function",
      lines: [
        "Your favorite function is",
        "Division",
        `In ${cja.functions.favorite.byFamily.calculatedMetric} calculated metrics. One of ${cja.functions.inUse} functions in use.`,
        `Segment filter, ${second.components} components`,
        `If, ${third.components} components`,
        `Multiplication, ${fourth.components} components`,
        `Addition, ${fifth.components} components`,
      ],
      footnote: "Calculated metrics and derived fields, by the functions they use.",
    });
    expect(cja.functions.top.map((one: { name: string }) => one.name)).toEqual([
      "Division",
      "Segment Filter",
      "Conditional (If)",
      "Multiplication",
      "Addition",
    ]);
    expect(first.name).toBe(cja.functions.favorite.name);
  });

  it("top tags, with the tags shown", () => {
    expect(cards["top-tags"]).toEqual({
      key: "top-tags",
      name: "Top tags",
      lines: [
        "Top tags",
        `${cja.tags.tagged} components carry ${cja.tags.different} different tags.`,
        ...cja.tags.top.map(
          (tag: { name: string; components: number }, index: number) => `${index + 1}. ${tag.name}, ${tag.components} components`,
        ),
      ],
      footnote: "Dimensions, metrics, segments and calculated metrics, by tag.",
    });
    expect(cja.tags.top).toHaveLength(5);
  });

  it("top tags, with the tags hidden, the counts kept and the lead the same", () => {
    const hidden = byKey(cardTexts(buildCards(model, YEAR), { hideNames: new Set(["top-tags"]) }))["top-tags"];
    expect(hidden?.lines).toEqual([
      "Top tags",
      `${cja.tags.tagged} components carry ${cja.tags.different} different tags.`,
      ...cja.tags.top.map((tag: { components: number }, index: number) => `${index + 1}. Tag ${index + 1}, ${tag.components} components`),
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
        `${cja.approved.approved} segments and calculated metrics approved`,
        `${cja.approved.byFamily.segment} segments`,
        `${cja.approved.byFamily.calculatedMetric} calculated metrics`,
        `${cja.approved.changedThisYear} of them were created or edited this year.`,
      ],
      footnote: "Segments and calculated metrics, by approval, from cja_auto_sdr.",
    });
  });

  it("busiest day", () => {
    expect(cards["busiest-day"]).toEqual({
      key: "busiest-day",
      name: "Busiest day",
      lines: [
        "Your busiest day was",
        cja.busiestDay.name,
        `A ${cja.busiestDay.weekday}, with ${cja.busiestDay.count} creates and edits.`,
        "Each square is a day of 2026. A brighter square had more creates and edits. The files end on December 28.",
        "Your favorite weekday",
        `${cja.favoriteWeekday.weekday}s: ${cja.favoriteWeekday.count} creates and edits`,
      ],
      footnote: "Segments and calculated metrics, by created and modified dates. Days in UTC.",
    });
  });

  it("archetype, which says what its score counts", () => {
    const { functionsInUse, highestComplexityScore } = cja.archetype;
    expect(cards.archetype).toEqual({
      key: "archetype",
      name: "Your archetype",
      lines: [
        "Your archetype is",
        "The architect",
        `${functionsInUse} different functions, and a build in the data view that scores ${highestComplexityScore} of 100. Your data view is built for hard questions.`,
        ONE_OF,
        `${functionsInUse} different functions in use`,
        `${highestComplexityScore} highest complexity score in the data view, of 100`,
      ],
      footnote: "Segments, calculated metrics and derived fields in the data view, built in any year, from cja_auto_sdr.",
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
    expect(cards.vintage?.footnote).toBe("Oldest segment nobody changed this year. Days in UTC.");
    expect(cards["most-complex"]).toBeUndefined();
  });

  it("have no most shared and no approved, since AA files say neither", () => {
    expect(cards["most-shared"]).toBeUndefined();
    expect(cards.approved).toBeUndefined();
  });

  it("busiest day, of segments", () => {
    expect(cards["busiest-day"]).toMatchObject({
      lines: [
        "Your busiest day was",
        aa.busiestDay.name,
        `A ${aa.busiestDay.weekday}, with ${aa.busiestDay.count} creates and edits.`,
        "Each square is a day of 2026. A brighter square had more creates and edits. The files end on December 28.",
        "Your favorite weekday",
        `${aa.favoriteWeekday.weekday}s: ${aa.favoriteWeekday.count} creates and edits`,
      ],
      footnote: "Segments, by created and modified dates. Days in UTC.",
    });
  });

  it("archetype: the collaborator counts owners and names none", () => {
    const owners = aa.archetype.ownersWhoCreated;
    expect(cards.archetype).toMatchObject({
      lines: [
        "Your archetype is",
        "The collaborator",
        `${owners} people created segments this year. Good work is a team effort.`,
        ONE_OF,
        `${owners} people who created segments`,
        `${aa.segments.created} segments created`,
      ],
      footnote: "Segments, by owner. No one is named.",
    });
  });

  it("have top tags and no favorite function", () => {
    expect(cards["top-tags"]?.lines.slice(1)).toEqual([
      `${aa.tags.tagged} components carry ${aa.tags.different} different tags.`,
      ...aa.tags.top.map(
        (tag: { name: string; components: number }, index: number) => `${index + 1}. ${tag.name}, ${tag.components} components`,
      ),
    ]);
    expect(cards["favorite-function"]).toBeUndefined();
  });

  it("count the team on top builders", () => {
    expect(cards["top-builders"]?.lines).toEqual([
      `${aa.topBuilders.owners} people created ${aa.topBuilders.created} segments this year.`,
      ...aa.builders
        .slice(0, 5)
        .map((builder: { created: number }, index: number) => `${index + 1}. Builder ${index + 1}, ${builder.created} created`),
    ]);
  });

  it("say on top builders when the year is read from a later snapshot, names off and on", () => {
    const later = buildCards(model, YEAR - 1);
    expect(byKey(cardTexts(later))["top-builders"]?.footnote).toBe("Segments by owner. Names hidden. From a later snapshot.");
    // An AA owner is a number, so the names stay hidden even with names on.
    expect(byKey(cardTexts(later, { showNames: true }))["top-builders"]?.footnote).toBe(
      "Segments by owner. Names hidden. From a later snapshot.",
    );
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
        topBuilders: {
          builders: [{ owner: "Owner A", created: 1 }],
          owners: 1,
          created: 1,
          ownersAreNames: true,
          counted: ["calculatedMetric"],
          fromLaterSnapshot: false,
        },
        mostComplex: { family: "segment", name: "One", score: 41.5, functionsUsed: [], metricReferences: 1, fromLaterSnapshot: false },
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
          fromLaterSnapshot: false,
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
      lines: ["1 person created 1 calculated metric this year.", "1. Builder 1, 1 created"],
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
        favoriteFunction: {
          functions: [{ name: "Case When", components: 1 }],
          favoriteIn: [{ family: "derivedField", components: 1 }],
          inUse: 1,
          counted: ["derivedField"],
          fromLaterSnapshot: false,
        },
        topTags: { tags: [{ name: "web", components: 1 }], tagged: 1, different: 1, counted: ["dimension"], fromLaterSnapshot: false },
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

  it("count the different tags when there are two or more, and keep the plain lead for one tag", () => {
    expect(tagsLead(1, 2)).toBe("1 component carries 2 different tags.");
    expect(tagsLead(2, 1)).toBe("2 components have a tag.");
    expect(tagsLead(1_234_567, 1_234_567)).toBe("1,234,567 components carry 1,234,567 different tags.");
  });

  it("write one share and one approval in the singular, and name only the families counted", () => {
    const cards = byKey(
      cardTexts({
        ...none,
        mostShared: {
          family: "calculatedMetric",
          name: "Orders",
          sharedTo: 1,
          shared: 1,
          counted: ["calculatedMetric"],
          fromLaterSnapshot: false,
        },
        approved: {
          approved: 1,
          byFamily: [{ family: "segment", approved: 1 }],
          changedThisYear: 1,
          heldSteady: false,
          fromLaterSnapshot: false,
        },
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
      lines: ["1 segment approved", "It was created or edited this year."],
      footnote: "Segments, by approval, from cja_auto_sdr.",
    });
  });

  it("names in the headline and the footnote only the families with an approved one", () => {
    const cards = byKey(
      cardTexts({
        ...none,
        approved: {
          approved: 5,
          byFamily: [{ family: "segment", approved: 5 }],
          changedThisYear: 0,
          heldSteady: false,
          fromLaterSnapshot: false,
        },
      }),
    );
    // No calculated metric is approved, so the card does not name them, whatever their files say.
    expect(cards.approved).toMatchObject({
      lines: ["5 segments approved"],
      footnote: "Segments, by approval, from cja_auto_sdr.",
    });
    const metrics = byKey(
      cardTexts({
        ...none,
        approved: {
          approved: 2,
          byFamily: [{ family: "calculatedMetric", approved: 2 }],
          changedThisYear: 0,
          heldSteady: false,
          fromLaterSnapshot: false,
        },
      }),
    );
    expect(metrics.approved?.footnote).toBe("Calculated metrics, by approval, from cja_auto_sdr.");
    const two = byKey(
      cardTexts({
        ...none,
        approved: {
          approved: 3,
          byFamily: [
            { family: "segment", approved: 1 },
            { family: "calculatedMetric", approved: 2 },
          ],
          changedThisYear: 0,
          heldSteady: false,
          fromLaterSnapshot: false,
        },
      }),
    );
    expect(two.approved?.footnote).toBe("Segments and calculated metrics, by approval, from cja_auto_sdr.");
  });

  it("split the approved ones by family, one in the singular, and say how many of them were changed this year", () => {
    expect(approvedOf(1, 1, 2)).toEqual([
      "2 segments and calculated metrics approved",
      "1 segment",
      "1 calculated metric",
      "2 of them were created or edited this year.",
    ]);
    expect(approvedOf(1, 2, 1)).toEqual([
      "3 segments and calculated metrics approved",
      "1 segment",
      "2 calculated metrics",
      "1 of them was created or edited this year.",
    ]);
    expect(approvedOf(1_234, 2, 0)).toEqual(["1,236 segments and calculated metrics approved", "1,234 segments", "2 calculated metrics"]);
  });

  it('say "It was created or edited this year." for one approved component changed this year, and count for more', () => {
    expect(oneApproved(1)).toMatchObject({ thisYear: "It was created or edited this year." });
    expect(altText(oneApproved(1)!)).toBe("1 segment approved. It was created or edited this year.");
    // None changed: the line is left out.
    expect(oneApproved(0)).toMatchObject({ thisYear: "" });
    // Two approved, one of them changed: the count stays.
    expect(approvedOf(1, 1, 1)?.at(-1)).toBe("1 of them was created or edited this year.");
  });

  it("say that the approved ones held steady when the card says none was changed, for one, for many in one family and in two", () => {
    expect(oneApproved(0, true)).toMatchObject({ thisYear: "It held steady this year, with no edits." });
    expect(altText(oneApproved(0, true)!)).toBe("1 segment approved. It held steady this year, with no edits.");
    expect(
      byKey(
        cardTexts({
          ...none,
          approved: {
            approved: 38,
            byFamily: [{ family: "segment", approved: 38 }],
            changedThisYear: 0,
            heldSteady: true,
            fromLaterSnapshot: false,
          },
        }),
      ).approved?.lines,
    ).toEqual(["38 segments approved", "All of them held steady this year, with no edits."]);
    expect(approvedOf(1_234, 2, 0, true)).toEqual([
      "1,236 segments and calculated metrics approved",
      "1,234 segments",
      "2 calculated metrics",
      "All of them held steady this year, with no edits.",
    ]);
    // Without the card's word for it, none changed gives no line, as before.
    expect(approvedOf(1_234, 2, 0, false)).toEqual([
      "1,236 segments and calculated metrics approved",
      "1,234 segments",
      "2 calculated metrics",
    ]);
    // A line of the year with changes is as before.
    expect(approvedOf(1, 2, 1)?.at(-1)).toBe("1 of them was created or edited this year.");
    expect(oneApproved(1)).toMatchObject({ thisYear: "It was created or edited this year." });
  });

  it("never say on the approved card how many say yes or no", () => {
    // The sample: 618 say yes or no, and 187 of them are approved. No line holds " of 618".
    const texts = byKey(cardTexts(buildCards(fixtureModel(loadFixtures("cja", "grader")), YEAR)));
    const all = [...(texts.approved?.lines ?? []), texts.approved?.footnote ?? ""];
    expect(all.length).toBeGreaterThan(1);
    for (const line of all) expect(line).not.toContain(` of ${cja.approved.saying}`);
    for (const line of all) expect(line).not.toContain(String(cja.approved.saying));
  });

  it("leave out a most shared component's name when the file has none, as the other cards do", () => {
    const lines = byKey(
      cardTexts({
        ...none,
        mostShared: { family: "segment", name: null, sharedTo: 1_234, shared: 2, counted: ["segment"], fromLaterSnapshot: false },
      }),
    )["most-shared"]?.lines;
    expect(lines).toEqual(["Your most shared build", "SEGMENT", "Shared with 1,234 people or groups.", "2 segments shared with others"]);
  });

  it("name each family the favorite function is in, with its count, then how many functions are in use", () => {
    expect(
      functionsDetail(
        [
          { family: "calculatedMetric", components: 2 },
          { family: "derivedField", components: 1 },
        ],
        3,
      ),
    ).toBe("In 2 calculated metrics and 1 derived field. One of 3 functions in use.");
    expect(
      functionsDetail(
        [
          { family: "segment", components: 1 },
          { family: "calculatedMetric", components: 2 },
          { family: "derivedField", components: 3 },
        ],
        4,
      ),
    ).toBe("In 1 segment, 2 calculated metrics and 3 derived fields. One of 4 functions in use.");
    expect(functionsDetail([{ family: "calculatedMetric", components: 1_234 }], 1_234_567)).toBe(
      "In 1,234 calculated metrics. One of 1,234,567 functions in use.",
    );
    // With one function in use, there is no second sentence.
    expect(functionsDetail([{ family: "derivedField", components: 1 }], 1)).toBe("In 1 derived field.");
  });

  it("say fewer, or the same number, when the change is not up", () => {
    expect(withChange(-8)?.[2]).toBe("8 fewer segments and calculated metrics than in January");
    expect(withChange(-1)?.[2]).toBe("1 fewer segment or calculated metric than in January");
    // No change is no row: the card never celebrates a zero.
    expect(withChange(0)?.[2]).toBeUndefined();
    expect(withChange(1200)?.[2]).toBe("+1,200 more segments and calculated metrics than in January");
  });

  it("write one create or edit in the singular", () => {
    const months = [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const lines = byKey(
      cardTexts({ ...none, busiestMonth: { months, busiest: 2, quietest: 0, total: 1, counted: ["segment"], createdKnown: true } }),
    )["busiest-month"]?.lines;
    expect(lines?.[2]).toBe("1 create or edit.");
  });

  it("word the busiest day by what the files know, with no created dates and in the singular", () => {
    expect(busiestDayText(false, 31)).toMatchObject({
      lines: [
        "Your busiest day was",
        "March 1",
        "A Sunday, with 2 segments created or edited.",
        "Each square is a day of 2026. A brighter square had more segments created or edited.",
        "Your favorite weekday",
        "Mondays: 31 segments created or edited",
      ],
      footnote: "Segments, by modified dates. The files give no created dates. Days in UTC.",
    });
    expect(busiestDayText(true, 1)?.lines.slice(2)).toEqual([
      "A Sunday, with 2 creates and edits.",
      "Each square is a day of 2026. A brighter square had more creates and edits.",
      "Your favorite weekday",
      "Mondays: 1 create or edit",
    ]);
    expect(busiestDayText(false, 1)?.lines.at(-1)).toBe("Mondays: 1 segment created or edited");
  });

  it("say the sentence of each archetype, with the numbers its rule read", () => {
    const both = ["segment", "calculatedMetric"] as const;
    expect(
      archetypeText({
        label: "The architect",
        functionsInUse: 8,
        highestScore: 80,
        counted: ["calculatedMetric"],
        fromLaterSnapshot: false,
      }),
    ).toMatchObject({
      lines: [
        "Your archetype is",
        "The architect",
        "8 different functions, and a build in the data view that scores 80 of 100. Your data view is built for hard questions.",
        ONE_OF,
        "8 different functions in use",
        "80 highest complexity score in the data view, of 100",
      ],
      footnote: "Calculated metrics in the data view, built in any year, from cja_auto_sdr.",
    });
    expect(
      archetypeText({ label: "The collaborator", owners: 6, created: 31, counted: [...both], fromLaterSnapshot: false }),
    ).toMatchObject({
      lines: [
        "Your archetype is",
        "The collaborator",
        "6 people created segments and calculated metrics this year. Good work is a team effort.",
        ONE_OF,
        "6 people who created segments and calculated metrics",
        "31 segments and calculated metrics created",
      ],
      footnote: "Segments and calculated metrics, by owner. No one is named.",
    });
    expect(
      archetypeText({ label: "The builder", created: 148, edited: 60, activeMonths: 12, counted: [...both], fromLaterSnapshot: false }),
    ).toMatchObject({
      lines: [
        "Your archetype is",
        "The builder",
        "148 creations to 60 edits. You spent the year making something new.",
        ONE_OF,
        "148 segments and calculated metrics created",
        "60 edits to the ones you already had",
      ],
      footnote: "Segments and calculated metrics, by created and modified dates.",
    });
    expect(
      archetypeText({ label: "The refiner", created: 148, edited: 412, activeMonths: 12, counted: [...both], fromLaterSnapshot: false }),
    ).toMatchObject({
      lines: [
        "Your archetype is",
        "The refiner",
        "412 edits to 148 creations. You spent the year making what you have better.",
        ONE_OF,
        "412 edits to the ones you already had",
        "148 segments and calculated metrics created",
      ],
      footnote: "Segments and calculated metrics, by created and modified dates.",
    });
    expect(archetypeText({ label: "The keeper", components: 1_234, snapshots: 12, platform: "aa" })).toMatchObject({
      lines: [
        "Your archetype is",
        "The keeper",
        "1,234 components in the report suite, and 12 snapshots this year. You keep a record of the report suite.",
        ONE_OF,
        "1,234 components in the report suite",
        "12 snapshots this year",
      ],
      footnote: "Every component in the report suite.",
    });
  });

  it("compare the person with no one in an archetype, and never say what they did not do", () => {
    const all: Array<Cards["archetype"]> = [
      { label: "The architect", functionsInUse: 8, highestScore: 80, counted: ["calculatedMetric"], fromLaterSnapshot: false },
      { label: "The collaborator", owners: 5, created: 5, counted: ["segment"], fromLaterSnapshot: false },
      { label: "The builder", created: 10, edited: 0, activeMonths: 4, counted: ["segment"], fromLaterSnapshot: false },
      { label: "The refiner", created: 0, edited: 10, activeMonths: 3, counted: ["segment"], fromLaterSnapshot: false },
      { label: "The refiner", created: null, edited: 10, activeMonths: 5, counted: ["segment"], fromLaterSnapshot: false },
      { label: "The keeper", components: 3, snapshots: 1, platform: "cja" },
    ];
    for (const archetype of all) {
      const words = (byKey(cardTexts({ ...none, archetype })).archetype?.lines.join(" ") ?? "").toLowerCase();
      expect(words).toContain("archetype");
      expect(words).not.toMatch(/\b(not|no|never|only|than|fewer|less|others|anyone|average|most|0)\b/);
    }
  });

  it("word each archetype in the singular, show active months when a count is none or unknown, and say when the files give no created dates", () => {
    expect(
      archetypeText({
        label: "The builder",
        created: 10,
        edited: 1,
        activeMonths: 3,
        counted: ["segment"],
        fromLaterSnapshot: false,
      })?.lines.slice(2),
    ).toEqual([
      "10 creations to 1 edit. You spent the year making something new.",
      ONE_OF,
      "10 segments created",
      "1 edit to one you already had",
    ]);
    // With no edits, the second stat shows active months instead of a count of none.
    expect(
      archetypeText({
        label: "The builder",
        created: 10,
        edited: 0,
        activeMonths: 1,
        counted: ["segment"],
        fromLaterSnapshot: false,
      })?.lines.slice(2),
    ).toEqual(["10 creations. You spent the year making something new.", ONE_OF, "10 segments created", "1 active month this year"]);
    expect(
      archetypeText({
        label: "The refiner",
        created: 1,
        edited: 10,
        activeMonths: 4,
        counted: ["segment"],
        fromLaterSnapshot: false,
      })?.lines.slice(2),
    ).toEqual([
      "10 edits to 1 creation. You spent the year making what you have better.",
      ONE_OF,
      "10 edits to the ones you already had",
      "1 segment created",
    ]);
    expect(
      archetypeText({
        label: "The refiner",
        created: 0,
        edited: 10,
        activeMonths: 4,
        counted: ["segment"],
        fromLaterSnapshot: false,
      })?.lines.slice(2),
    ).toEqual([
      "10 edits. You spent the year making what you have better.",
      ONE_OF,
      "10 edits to the ones you already had",
      "4 active months this year",
    ]);
    expect(
      archetypeText({ label: "The refiner", created: null, edited: 10, activeMonths: 6, counted: ["segment"], fromLaterSnapshot: false }),
    ).toMatchObject({
      lines: [
        "Your archetype is",
        "The refiner",
        "10 segments created or edited. You spent the year shaping what you have.",
        ONE_OF,
        "10 segments created or edited",
        "6 active months this year",
      ],
      footnote: "Segments, by modified dates. The files give no created dates.",
    });
    expect(archetypeText({ label: "The keeper", components: 1, snapshots: 1, platform: "cja" })?.lines.slice(2)).toEqual([
      "1 component in the data view, and 1 snapshot this year. You keep a record of the data view.",
      ONE_OF,
      "1 component in the data view",
      "1 snapshot this year",
    ]);
  });

  it('end every single-snapshot card footnote with "From a later snapshot." when the year has no snapshot of its own', () => {
    const cards = byKey(
      cardTexts({
        ...none,
        namingStyle: {
          names: 10,
          described: 5,
          describedPercent: 50,
          tagged: 5,
          taggedPercent: 50,
          versionEndings: 0,
          endingsFound: [],
          styles: ["snake"],
          separators: 1,
          label: "Easygoing",
          fromLaterSnapshot: true,
        },
        favoriteFunction: {
          functions: [{ name: "If", components: 2 }],
          favoriteIn: [{ family: "calculatedMetric", components: 2 }],
          inUse: 1,
          counted: ["calculatedMetric"],
          fromLaterSnapshot: true,
        },
        topTags: { tags: [{ name: "web", components: 2 }], tagged: 2, different: 1, counted: ["dimension"], fromLaterSnapshot: true },
        mostShared: { family: "segment", name: "VIP", sharedTo: 4, shared: 2, counted: ["segment"], fromLaterSnapshot: true },
        approved: {
          approved: 2,
          byFamily: [{ family: "segment", approved: 2 }],
          changedThisYear: 1,
          heldSteady: false,
          fromLaterSnapshot: true,
        },
        archetype: { label: "The architect", functionsInUse: 8, highestScore: 80, counted: ["calculatedMetric"], fromLaterSnapshot: true },
      }),
    );
    for (const key of ["naming-style", "favorite-function", "top-tags", "most-shared", "approved", "archetype"] as const) {
      expect(cards[key]?.footnote, key).toMatch(/ From a later snapshot\.$/);
    }
  });

  it("say in the busiest month's footnote when the files give no created dates", () => {
    const months = [0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const footnote = (createdKnown: boolean) =>
      byKey(cardTexts({ ...none, busiestMonth: { months, busiest: 2, quietest: 0, total: 3, counted: ["segment"], createdKnown } }))[
        "busiest-month"
      ]?.footnote;
    expect(footnote(true)).toBe("Segments, by created and modified dates.");
    expect(footnote(false)).toBe("Segments, by modified dates. The files give no created dates.");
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
          fromLaterSnapshot: false,
        },
      }),
    )["most-complex"]?.lines;
    expect(lines?.slice(3)).toEqual(["URL parse", "ISO date", "Case when", "If"]);
  });

  it("leave out the lowest month when only one month has data", () => {
    const months = [0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const lines = byKey(
      cardTexts({ ...none, busiestMonth: { months, busiest: 2, quietest: 2, total: 5, counted: ["segment"], createdKnown: true } }),
    )["busiest-month"]?.lines;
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
          fromLaterSnapshot: false,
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
      fromLaterSnapshot: false,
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
    expect(Object.keys(texts)).toEqual(expect.arrayContaining(["most-shared", "approved", "archetype"]));
    const words = JSON.stringify(texts).toLowerCase();
    expect(words).not.toMatch(/\b(bad|unused|worst|messy|poor|fail|lazy)\b/);
    // The approved card never points at the rest.
    expect(JSON.stringify(texts.approved).toLowerCase()).not.toMatch(/\b(only|unapproved|still|not|yet|missing)\b/);
  });
});

describe("the busiest month with no created dates", () => {
  // Five segments edited in April. The files give modified dates only.
  const april = modelOf(
    snapshot("2026-05-10", {
      segments: ["a", "b", "c", "d", "e"].map((id, index) => built(id, { modified: at(`2026-04-0${index + 1}`) })),
    }),
  );
  const cards = buildCards(april, YEAR);

  it("says created or edited, as the busiest day and the year in numbers do", () => {
    expect(byKey(cardTexts(cards))["busiest-month"]).toMatchObject({
      lines: [
        "Your busiest month was",
        "April",
        "5 segments created or edited. Something was launching.",
        // January to March are level at none, so no month is named the lowest.
        "Created or edited by month: highest in April at 5.",
        "Jan 0, Feb 0, Mar 0, Apr 5, May 0, Jun 0, Jul 0, Aug 0, Sep 0, Oct 0, Nov 0, Dec 0",
      ],
      footnote: "Segments, by modified dates. The files give no created dates.",
    });
    // The tile is small, so it names no family, as "5 creates and edits" names none.
    expect(summaryWords(cards, { implementationName: "Ours", sample: false })?.tiles).toContainEqual({
      label: "BUSIEST MONTH",
      big: "April",
      small: "5 created or edited",
    });
  });

  it("says 1 created or edited on the summary's tile for a busiest month of one change", () => {
    const segments = [built("a", { modified: at("2026-03-01") }), built("b", { modified: at("2026-04-01") })];
    const two = buildCards(modelOf(snapshot("2026-05-10", { segments })), YEAR);
    expect(summaryWords(two, { implementationName: "Ours", sample: false })?.tiles).toContainEqual({
      label: "BUSIEST MONTH",
      big: "March",
      small: "1 created or edited",
    });
    // A month of one change is no launch.
    expect(byKey(cardTexts(two))["busiest-month"]?.lines[2]).toBe("1 segment created or edited.");
    // One change in the year is no busiest month, as one change is no busiest day.
    const one = buildCards(modelOf(snapshot("2026-05-10", { segments: [built("a", { modified: at("2026-04-01") })] })), YEAR);
    expect(one.busiestMonth).toBeNull();
  });

  it("says creates and edits when the files give created dates", () => {
    const created = buildCards(
      modelOf(snapshot("2026-05-10", { segments: ["a", "b"].map((id) => built(id, { created: at("2026-04-01") })) })),
      YEAR,
    );
    expect(byKey(cardTexts(created))["busiest-month"]?.lines.slice(2, 4)).toEqual([
      "2 creates and edits. Something was launching.",
      "Creates and edits by month: highest in April at 2.",
    ]);
    expect(summaryWords(created, { implementationName: "Ours", sample: false })?.tiles).toContainEqual({
      label: "BUSIEST MONTH",
      big: "April",
      small: "2 creates and edits",
    });
  });
});

describe("the summary's footnote", () => {
  const options = { implementationName: "Ours", sample: false };
  const rising = [grade("2026-02-01", { grade: "C", overallPct: 60 }), grade("2026-11-01", { grade: "B", overallPct: 80 })];
  const footnote = (model: Parameters<typeof buildCards>[0]) => summaryWords(buildCards(model, YEAR), options)?.footnote;

  it("counts the snapshots of the year, though no component has a date", () => {
    const fields = { dimensions: [field("page_name", { description: "A page" })], metrics: [field("visits")] };
    const twoSnapshots = modelOf(
      snapshot("2026-03-01", fields),
      snapshot("2026-09-01", { ...fields, dimensions: [...fields.dimensions, field("site_name")] }),
    );
    expect(buildCards(twoSnapshots, YEAR).yearInNumbers).toBeNull();
    expect(footnote(withGrades(twoSnapshots, ...rising))).toBe("From 2 snapshots.");
    expect(footnote(twoSnapshots)).toBe("From 2 snapshots.");
  });

  it("says the year is read from a later snapshot", () => {
    const later = modelOf(
      snapshot("2027-01-15", { segments: [built("a", { created: at("2026-03-02") }), built("b", { created: at("2026-05-02") })] }),
    );
    expect(footnote(withGrades(later, ...rising))).toBe("From a later snapshot.");
    expect(footnote(later)).toBe("From a later snapshot.");
  });

  it("counts the grades only when the year has no snapshot", () => {
    const grades = withGrades({ ...modelOf(snapshot("2025-06-01")), snapshots: [] }, ...rising);
    expect(footnote(grades)).toBe("From 2 grades.");
    expect(summaryWords(buildCards(grades, YEAR), { ...options, sample: true })?.footnote).toBe("Sample data.");
  });

  it("is missing with the summary when no card has a tile", () => {
    // A snapshot whose only content is one derived field has no summary.
    const one = modelOf(snapshot("2026-06-01", { derivedFields: [derived("d", { functionsUsed: ["Case When"], complexityScore: 40 })] }));
    expect(summaryWords(buildCards(one, YEAR), options)).toBeNull();
  });
});

describe("looksLikeId", () => {
  it("knows a UUID, digits alone and a long run of hex digits, with an account domain or none", () => {
    for (const id of [
      "0f3c2b1a-9d8e-4f7a-b6c5-d4e3f2a1b0c9",
      "200123456",
      "0123456789ABCDEF01234567@techacct.adobe.com",
      "abcdef0123456789",
    ]) {
      expect(looksLikeId(id), id).toBe(true);
    }
  });

  it("leaves a name as it is", () => {
    for (const name of ["Ana P.", "Data Team", "Feedface Cafe", "ops-bot 2", "Bea"]) expect(looksLikeId(name), name).toBe(false);
  });
});
