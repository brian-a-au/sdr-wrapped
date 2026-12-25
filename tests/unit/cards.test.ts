/** The rules of each card, on small hand-made models. */
import { describe, expect, it } from "vitest";
import { archetype } from "../../src/cards/archetype.ts";
import { ARCHETYPE_LABELS, ARCHETYPE_RULES } from "../../src/cards/archetype-rules.ts";
import { buildCards, cardsOf } from "../../src/cards/index.ts";
import { cardWords, summaryWords } from "../../src/cards/text.ts";
import { viewYear } from "../../src/cards/year-view.ts";
import { at, built, derived, field, modelOf, snapshot } from "./helpers/model.ts";

const YEAR = 2026;

/** The naming style card of a data view with this many snake_case dimensions, and the extra names. Each has a description. */
function named(count: number, extra: string[] = []) {
  const names = [...Array.from({ length: count }, (_, index) => `page_name_${index}x`), ...extra];
  return buildCards(modelOf(snapshot("2026-04-30", { dimensions: names.map((name) => field(name, { description: "Has one" })) })), YEAR)
    .namingStyle;
}

describe("your year in numbers", () => {
  it("counts a component as created by its created date, and as edited when it was there before", () => {
    const cards = buildCards(
      modelOf(
        snapshot("2026-06-30", {
          segments: [
            built("new", { created: at("2026-03-01"), modified: at("2026-03-01") }),
            built("old-edited", { created: at("2024-03-01"), modified: at("2026-05-01") }),
            built("old-untouched", { created: at("2024-03-01"), modified: at("2025-05-01") }),
            built("no-created-date", { modified: at("2026-02-01") }),
          ],
        }),
      ),
      YEAR,
    );
    expect(cards.yearInNumbers).toEqual({ created: 1, edited: 2, change: null, snapshots: 1, counted: ["segment"], undated: null });
  });

  it("does not count an edit to a component made this year as an edit to one you already had", () => {
    const cards = buildCards(
      modelOf(snapshot("2026-06-30", { segments: [built("new", { created: at("2026-03-01"), modified: at("2026-04-01") })] })),
      YEAR,
    );
    expect(cards.yearInNumbers).toMatchObject({ created: 1, edited: 0 });
    // The edit is still something that happened in April.
    expect(cards.busiestMonth?.months.slice(0, 4)).toEqual([0, 0, 1, 1]);
  });

  it("counts each change that the snapshots saw, and a component that was removed later", () => {
    const march = snapshot("2026-03-31", {
      segments: [
        built("a", { created: at("2020-01-01"), modified: at("2026-02-01") }),
        built("gone", { created: at("2026-01-05"), modified: at("2026-01-05") }),
      ],
    });
    const june = snapshot("2026-06-30", { segments: [built("a", { created: at("2020-01-01"), modified: at("2026-05-01") })] });
    expect(buildCards(modelOf(march, june), YEAR).yearInNumbers).toEqual({
      created: 1,
      edited: 2,
      change: { count: -1, sinceMonth: 2 },
      snapshots: 2,
      counted: ["segment"],
      undated: null,
    });
  });

  it("gives the change only with snapshots from two months of the year", () => {
    const one = snapshot("2026-03-02", { segments: [built("a", { created: at("2026-01-05") })] });
    const two = snapshot("2026-03-30", {
      segments: [built("a", { created: at("2026-01-05") }), built("b", { created: at("2026-03-20") })],
    });
    expect(buildCards(modelOf(one, two), YEAR).yearInNumbers).toMatchObject({ created: 2, change: null, snapshots: 2 });
  });

  it("gives no change when one of the two snapshots did not collect a family", () => {
    // An empty list can mean that the tool was run without that part. It is not a count of zero.
    const march = snapshot("2026-03-31", { segments: [built("a", { created: at("2026-01-05") })] });
    const june = snapshot("2026-06-30", {
      segments: [built("a", { created: at("2026-01-05") })],
      calculatedMetrics: [built("c", { created: at("2020-01-05") })],
    });
    expect(buildCards(modelOf(march, june), YEAR).yearInNumbers).toMatchObject({ created: 1, change: null, snapshots: 2 });
    expect(
      buildCards(modelOf(june, snapshot("2026-09-30", { segments: [built("a", { created: at("2026-01-05") })] })), YEAR).yearInNumbers
        ?.change,
    ).toBeNull();
  });

  it("counts one edit once when two files write its time to the second and to the minute", () => {
    const march = snapshot("2026-03-31", {
      segments: [
        built("old", { created: "2020-01-01T08:00:00.000Z", modified: "2026-02-01T09:15:41.000Z" }),
        built("new", { created: "2026-03-01T09:00:41.000Z", modified: "2026-03-01T09:00:41.000Z" }),
        built("new-late", { created: "2026-03-02T09:00:58.000Z", modified: "2026-03-02T09:01:02.000Z" }),
      ],
    });
    // The flat shape of cja_auto_sdr cuts a time to the minute.
    const june = snapshot("2026-06-30", {
      segments: [
        built("old", { created: "2020-01-01T08:00:00.000Z", modified: "2026-02-01T09:15:00.000Z" }),
        built("new", { created: "2026-03-01T09:00:00.000Z", modified: "2026-03-01T09:00:00.000Z" }),
        built("new-late", { created: "2026-03-02T09:00:00.000Z", modified: "2026-03-02T09:01:00.000Z" }),
      ],
    });
    const cards = buildCards(modelOf(march, june), YEAR);
    expect(cards.yearInNumbers).toMatchObject({ created: 2, edited: 1 });
    // One edit in February and two creates in March. No time is counted twice.
    expect(cards.busiestMonth?.months.slice(0, 3)).toEqual([0, 1, 2]);
  });

  it("calls a modified time with no zone the creation when its digits match a created time with Z", () => {
    const cards = buildCards(
      modelOf(
        snapshot("2026-03-31", { segments: [built("new", { created: "2026-03-01T09:00:41.000Z", modified: "2026-03-01T09:00:41.000" })] }),
      ),
      YEAR,
    );
    expect(cards.yearInNumbers).toMatchObject({ created: 1, edited: 0 });
  });

  it("is missing when no segment or calculated metric has a date, or nothing happened", () => {
    expect(buildCards(modelOf(snapshot("2026-06-30", { segments: [built("a")] })), YEAR).yearInNumbers).toBeNull();
    expect(
      buildCards(
        modelOf(snapshot("2026-06-30", { segments: [built("a", { created: at("2020-01-01"), modified: at("2021-01-01") })] })),
        YEAR,
      ).yearInNumbers,
    ).toBeNull();
    expect(buildCards(modelOf(snapshot("2026-06-30")), YEAR).yearInNumbers).toBeNull();
  });

  it("names both families when both have dates", () => {
    const cards = buildCards(
      modelOf(
        snapshot("2026-06-30", {
          segments: [built("s", { created: at("2026-01-02") })],
          calculatedMetrics: [built("s", { created: at("2026-01-03") })],
        }),
      ),
      YEAR,
    );
    // A segment and a calculated metric can share an ID. They are two components.
    expect(cards.yearInNumbers).toMatchObject({ created: 2, counted: ["segment", "calculatedMetric"] });
  });

  it("uses UTC for the year", () => {
    const cards = buildCards(
      modelOf(
        snapshot("2026-06-30", {
          segments: [
            built("last-second", { created: "2025-12-31T23:59:59.000Z" }),
            built("first-second", { created: "2026-01-01T00:00:00.000Z" }),
          ],
        }),
      ),
      YEAR,
    );
    expect(cards.yearInNumbers?.created).toBe(1);
  });
});

describe("files with modified dates and no created dates, as aa_auto_sdr writes them", () => {
  // Every segment and calculated metric has a modified date and no created date.
  const model = modelOf(
    snapshot("2026-02-28", {
      platform: "aa",
      segments: [built("s1", { owner: "7001", modified: at("2025-11-03") }), built("s2", { owner: "7002", modified: at("2026-02-10") })],
      calculatedMetrics: [built("c1", { modified: at("2026-01-20") })],
    }),
    snapshot("2026-05-31", {
      platform: "aa",
      segments: [
        built("s1", { owner: "7001", modified: at("2026-04-02") }),
        built("s2", { owner: "7002", modified: at("2026-02-10") }),
        built("s3", { owner: "7001", modified: at("2026-05-12") }),
      ],
      calculatedMetrics: [built("c1", { modified: at("2026-01-20") })],
    }),
  );
  const cards = buildCards(model, YEAR);

  it("count creates and edits together, since a change cannot be told from a creation", () => {
    expect(cards.yearInNumbers).toEqual({
      created: null,
      // s2 in February, c1 in January, s1 in April and s3 in May.
      edited: 4,
      change: { count: 1, sinceMonth: 1 },
      snapshots: 2,
      counted: ["segment", "calculatedMetric"],
      undated: null,
    });
  });

  it("still find the busiest month, and say that no created date is known", () => {
    expect(cards.busiestMonth?.months.slice(0, 5)).toEqual([1, 1, 0, 1, 1]);
    expect(cards.busiestMonth?.createdKnown).toBe(false);
  });

  it("have no vintage award when every component was edited this year", () => {
    expect(cards.vintage).toBeNull();
  });

  it("still find the vintage award, from the modified date alone", () => {
    const withOld = buildCards(
      modelOf(
        snapshot("2026-05-31", {
          platform: "aa",
          segments: [built("s1", { modified: at("2026-04-02") }), built("old", { name: "Old one", modified: at("2023-06-01") })],
        }),
      ),
      YEAR,
    );
    expect(withOld.vintage).toMatchObject({ name: "Old one", neverEdited: false });
  });

  it("have no top builders, since nobody is known to have created anything", () => {
    expect(cards.topBuilders).toBeNull();
  });

  it("count created and edited for the families that have created dates only", () => {
    const mixed = buildCards(
      modelOf(
        snapshot("2026-05-31", {
          platform: "aa",
          segments: [
            built("s1", { owner: "7001", created: at("2026-03-01"), modified: at("2026-03-01") }),
            built("s2", { created: at("2024-01-01"), modified: at("2026-04-01") }),
          ],
          calculatedMetrics: [built("c1", { owner: "7001", modified: at("2026-02-01") }), built("c2", { modified: at("2026-02-02") })],
        }),
      ),
      YEAR,
    );
    expect(mixed.yearInNumbers).toMatchObject({ created: 1, edited: 1, counted: ["segment"] });
    // Top builders counts creations, so it names only the families with created dates too.
    expect(mixed.topBuilders?.counted).toEqual(["segment"]);
    // The busiest month counts every change it knows of.
    expect(mixed.busiestMonth?.months.slice(0, 4)).toEqual([0, 2, 1, 1]);
  });
});

describe("busiest month", () => {
  it("takes the earlier month when two are level, and looks for the quietest only up to the newest snapshot", () => {
    const cards = buildCards(
      modelOf(
        snapshot("2026-04-30", {
          segments: [
            built("a", { created: at("2026-01-05") }),
            built("b", { created: at("2026-01-06") }),
            built("b2", { created: at("2026-02-06") }),
            built("c", { created: at("2026-03-05") }),
            built("d", { created: at("2026-03-06") }),
            built("e", { created: at("2026-04-06") }),
            built("f", { created: at("2026-04-07") }),
          ],
        }),
      ),
      YEAR,
    );
    // May to December have no data yet, so February is the quietest, not May.
    expect(cards.busiestMonth).toEqual({
      months: [2, 1, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0],
      busiest: 0,
      quietest: 1,
      total: 7,
      counted: ["segment"],
      createdKnown: true,
    });
  });

  it("knows the whole year when a snapshot was taken after it", () => {
    const firstHalf = ["2025-01-05", "2025-02-05", "2025-02-06", "2025-03-05", "2025-04-05", "2025-05-05", "2025-06-05"];
    const segments = firstHalf.map((day) => built(day, { created: at(day) }));
    const cards = buildCards(modelOf(snapshot("2025-06-30", { segments }), snapshot("2026-01-31", { segments })), 2025);
    // The later snapshot shows that nothing was made from July on. July to December are level at none, so no month is the quietest.
    expect(cards.busiestMonth).toMatchObject({ months: [1, 2, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0], busiest: 1, quietest: null });
    // With a change in July and none in January, January and August to December are still level at none.
    const withJuly = [...segments.filter((one) => one.id !== "2025-01-05"), built("july", { created: at("2025-07-05") })];
    const both = buildCards(modelOf(snapshot("2025-06-30", { segments: withJuly }), snapshot("2026-01-31", { segments: withJuly })), 2025);
    expect(both.busiestMonth).toMatchObject({ months: [0, 2, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], quietest: null });
  });

  it("names no quietest month when two or more are level at the fewest, and no busiest month for one change", () => {
    const one = buildCards(modelOf(snapshot("2026-04-30", { segments: [built("a", { created: at("2026-01-05") })] })), YEAR);
    expect(one.busiestMonth).toBeNull();
    const four = ["2026-01-05", "2026-02-05", "2026-02-06", "2026-03-05"].map((day) => built(day, { created: at(day) }));
    expect(buildCards(modelOf(snapshot("2026-03-31", { segments: four })), YEAR).busiestMonth).toMatchObject({
      busiest: 1,
      quietest: null,
    });
  });

  it("is missing when nothing was created or edited in the year", () => {
    expect(
      buildCards(modelOf(snapshot("2026-04-30", { segments: [built("a", { created: at("2025-01-05") })] })), YEAR).busiestMonth,
    ).toBeNull();
  });
});

describe("top builders", () => {
  it("ranks owners by what they created this year, and leaves out components with no owner", () => {
    const segments = [
      built("a", { created: at("2026-01-05"), owner: "Owner A" }),
      built("b", { created: at("2026-01-06"), owner: "Owner B" }),
      built("c", { created: at("2026-01-07"), owner: "Owner B" }),
      built("d", { created: at("2026-01-08"), owner: "Owner C" }),
      built("e", { created: at("2026-01-09"), owner: "Owner D" }),
      built("f", { created: at("2026-01-09") }),
      built("g", { created: at("2025-01-09"), owner: "Owner A", modified: at("2026-02-02") }),
    ];
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments })), YEAR).topBuilders).toEqual({
      builders: [
        { owner: "Owner B", created: 2 },
        // Level owners come in the order of their names, so the card is the same every time.
        { owner: "Owner A", created: 1 },
        { owner: "Owner C", created: 1 },
        { owner: "Owner D", created: 1 },
      ],
      owners: 4,
      created: 5,
      ownersAreNames: true,
      counted: ["segment"],
      fromLaterSnapshot: false,
    });
  });

  it("says when the year has no snapshot of its own and is read from a later one", () => {
    const segments = [built("a", { created: at("2025-06-01"), owner: "Owner A" })];
    const later = modelOf(snapshot("2026-04-30", { segments }));
    expect(buildCards(later, YEAR - 1).topBuilders).toMatchObject({ owners: 1, created: 1, fromLaterSnapshot: true });
    const own = modelOf(snapshot("2025-12-30", { segments }), snapshot("2026-04-30", { segments }));
    expect(buildCards(own, YEAR - 1).topBuilders).toMatchObject({ owners: 1, created: 1, fromLaterSnapshot: false });
  });

  it("counts every person who created and what they created, also past the fifth, and leaves a component with no owner out of both", () => {
    // Owner 1 created 7, Owner 2 created 6, and so on down to Owner 7, who created 1: 28 in all.
    const segments = Array.from({ length: 7 }, (_, owner) =>
      Array.from({ length: 7 - owner }, (__, index) =>
        built(`s${owner}-${index}`, { created: at("2026-02-03"), owner: `Owner ${owner + 1}` }),
      ),
    ).flat();
    segments.push(built("no-owner", { created: at("2026-02-03") }));
    const cards = buildCards(modelOf(snapshot("2026-04-30", { segments })), YEAR);
    expect(cards.topBuilders?.builders).toEqual([
      { owner: "Owner 1", created: 7 },
      { owner: "Owner 2", created: 6 },
      { owner: "Owner 3", created: 5 },
      { owner: "Owner 4", created: 4 },
      { owner: "Owner 5", created: 3 },
    ]);
    expect(cards.topBuilders?.owners).toBe(7);
    expect(cards.topBuilders?.created).toBe(28);
    // The year in numbers counts the component with no owner too.
    expect(cards.yearInNumbers?.created).toBe(29);
  });

  it("leaves the sixth out by name at a level count at the fifth place, and still counts it", () => {
    const owners = ["Owner A", "Owner B", "Owner C", "Owner D", "Owner F", "Owner E"];
    const segments = owners.map((owner, index) => built(`s${index}`, { created: at("2026-02-03"), owner }));
    segments.push(built("s-extra", { created: at("2026-02-04"), owner: "Owner A" }));
    const card = buildCards(modelOf(snapshot("2026-04-30", { segments })), YEAR).topBuilders;
    // Five owners have one each. The level ones come by name, so "Owner E" is fifth and "Owner F" is left out.
    expect(card?.builders).toEqual([
      { owner: "Owner A", created: 2 },
      { owner: "Owner B", created: 1 },
      { owner: "Owner C", created: 1 },
      { owner: "Owner D", created: 1 },
      { owner: "Owner E", created: 1 },
    ]);
    expect(card?.owners).toBe(6);
    expect(card?.created).toBe(7);
  });

  it("shows one row and four rows when there are one and four owners", () => {
    const one = buildCards(
      modelOf(snapshot("2026-04-30", { segments: [built("a", { created: at("2026-01-05"), owner: "Owner A" })] })),
      YEAR,
    );
    expect(one.topBuilders).toEqual({
      builders: [{ owner: "Owner A", created: 1 }],
      owners: 1,
      created: 1,
      ownersAreNames: true,
      counted: ["segment"],
      fromLaterSnapshot: false,
    });
    const segments = ["Owner A", "Owner B", "Owner C", "Owner D"].map((owner, index) =>
      built(`s${index}`, { created: at("2026-01-05"), owner }),
    );
    const four = buildCards(modelOf(snapshot("2026-04-30", { segments })), YEAR).topBuilders;
    expect(four?.builders).toHaveLength(4);
    expect(four?.owners).toBe(4);
  });

  it("is missing when nobody who created is named", () => {
    expect(
      buildCards(modelOf(snapshot("2026-04-30", { segments: [built("a", { created: at("2026-01-05") })] })), YEAR).topBuilders,
    ).toBeNull();
  });

  it("counts the same people as the collaborator", () => {
    const segments = ["Owner A", "Owner B", "Owner C", "Owner D", "Owner E"].map((owner, index) =>
      built(`s${index}`, { created: at("2026-01-05"), owner }),
    );
    segments.push(built("no-owner", { created: at("2026-01-06") }));
    const cards = buildCards(modelOf(snapshot("2026-04-30", { segments, dimensions: [field("d1")] })), YEAR);
    expect(cards.topBuilders?.owners).toBe(5);
    expect(cards.archetype).toMatchObject({ label: "The collaborator", owners: 5 });
  });

  it("holds AA owner numbers and never calls them names", () => {
    const segments = ["900101", "900102", "900103"].map((owner, index) => built(`s${index}`, { created: at("2026-01-05"), owner }));
    const card = buildCards(modelOf(snapshot("2026-04-30", { platform: "aa", segments })), YEAR).topBuilders;
    expect(card).toMatchObject({ owners: 3, created: 3, ownersAreNames: false });
  });
});

describe("vintage award", () => {
  it("picks the component that has gone longest with no change, by modified or else created", () => {
    const cards = buildCards(
      modelOf(
        snapshot("2026-04-30", {
          segments: [built("s1", { name: "Changed in 2020", created: at("2015-01-01"), modified: at("2020-06-01") })],
          calculatedMetrics: [
            built("c1", { name: "Never changed", created: at("2019-08-15") }),
            built("c2", { name: "Changed this year", created: at("2012-01-01"), modified: at("2026-02-01") }),
            built("c3", { name: "No dates" }),
          ],
        }),
      ),
      YEAR,
    );
    expect(cards.vintage).toEqual({
      family: "calculatedMetric",
      name: "Never changed",
      lastChanged: at("2019-08-15"),
      neverEdited: true,
      asWritten: false,
      fullYears: 6,
      counted: ["segment", "calculatedMetric"],
      fromLaterSnapshot: false,
    });
  });

  it("counts a whole year when the snapshot time has no zone and the last change has Z, with the same digits after the year", () => {
    const taken = { takenAt: "2026-04-30T12:00:00.000" };
    const cards = buildCards(
      modelOf(snapshot("2026-04-30", { ...taken, segments: [built("s", { created: "2019-04-30T12:00:00.000Z" })] })),
      YEAR,
    );
    expect(cards.vintage?.fullYears).toBe(7);
  });

  it("breaks a tie by name when one time has no zone and the other has Z, with the same digits", () => {
    const alpha = built("a", { name: "Alpha", created: "2019-08-15T09:00:00.000Z" });
    const beta = built("b", { name: "Beta", created: "2019-08-15T09:00:00.000" });
    for (const segments of [
      [alpha, beta],
      [beta, alpha],
    ]) {
      expect(buildCards(modelOf(snapshot("2026-04-30", { segments })), YEAR).vintage?.name).toBe("Alpha");
    }
  });

  it("is missing when everything was changed this year", () => {
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments: [built("a", { created: at("2026-01-05") })] })), YEAR).vintage).toBeNull();
  });

  it("takes level dates in the order of the names", () => {
    const segments = [built("s2", { name: "Beta", created: at("2019-08-15") }), built("s1", { name: "Alpha", created: at("2019-08-15") })];
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments })), YEAR).vintage?.name).toBe("Alpha");
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments: segments.toReversed() })), YEAR).vintage?.name).toBe("Alpha");
  });

  it("leaves out a component that an older snapshot saw changed this year", () => {
    // Its date went back, e.g., after a restore. It was still changed this year.
    const march = snapshot("2026-03-31", {
      segments: [built("a", { created: at("2015-01-01"), modified: at("2026-02-01") }), built("b", { created: at("2018-01-01") })],
    });
    const june = snapshot("2026-06-30", {
      segments: [built("a", { created: at("2015-01-01"), modified: at("2016-02-01") }), built("b", { created: at("2018-01-01") })],
    });
    expect(buildCards(modelOf(march, june), YEAR).vintage?.name).toBe("b");
  });
});

describe("most complex", () => {
  it("takes the highest score among what was created or edited this year", () => {
    const cards = buildCards(
      modelOf(
        snapshot("2026-04-30", {
          segments: [
            built("s1", {
              name: "Edited",
              created: at("2020-01-01"),
              modified: at("2026-02-01"),
              complexityScore: 61.4,
              functionsUsed: ["And"],
            }),
          ],
          calculatedMetrics: [
            built("c1", { name: "Created", created: at("2026-03-01"), modified: at("2026-03-01"), complexityScore: 55 }),
            built("c2", { name: "Untouched", created: at("2020-01-01"), modified: at("2021-01-01"), complexityScore: 99 }),
            built("c3", { name: "No score", created: at("2026-03-01") }),
          ],
          derivedFields: [derived("d1", { complexityScore: 98 })],
        }),
      ),
      YEAR,
    );
    expect(cards.mostComplex).toEqual({
      family: "segment",
      name: "Edited",
      score: 61.4,
      functionsUsed: ["And"],
      metricReferences: null,
      fromLaterSnapshot: false,
    });
  });

  it("says when the year is read from a later snapshot", () => {
    const later = modelOf(
      snapshot("2026-06-30", { segments: [built("s", { name: "Built", created: at("2025-03-01"), complexityScore: 40 })] }),
    );
    const cards = buildCards(later, YEAR - 1);
    expect(cards.mostComplex).toMatchObject({ name: "Built", fromLaterSnapshot: true });
    expect(cardWords(cards).find((card) => card.key === "most-complex")?.footnote).toBe(
      "Highest score created or edited this year, from cja_auto_sdr. From a later snapshot.",
    );
  });

  it("counts a derived field as made this year when it is new since the first snapshot of the year", () => {
    const january = snapshot("2026-01-31", { derivedFields: [derived("old", { complexityScore: 90 })] });
    const june = snapshot("2026-06-30", {
      derivedFields: [
        derived("old", { complexityScore: 90 }),
        derived("new", { name: "New field", complexityScore: 70, functionsUsed: ["Case When"] }),
      ],
    });
    expect(buildCards(modelOf(january, june), YEAR).mostComplex).toEqual({
      family: "derivedField",
      name: "New field",
      score: 70,
      functionsUsed: ["Case When"],
      metricReferences: null,
      fromLaterSnapshot: false,
    });
    // One snapshot cannot tell when a derived field was made.
    expect(buildCards(modelOf(june), YEAR).mostComplex).toBeNull();
  });

  it("does not call every derived field new when the first snapshot of the year has none", () => {
    // The first file was most likely made without derived fields.
    const january = snapshot("2026-01-31");
    const june = snapshot("2026-06-30", { derivedFields: [derived("old", { complexityScore: 90 })] });
    expect(buildCards(modelOf(january, june), YEAR).mostComplex).toBeNull();
  });

  it("takes level scores in the order of the names, and leaves out a score that is not from 0 to 100", () => {
    const calculatedMetrics = [
      built("c1", { name: "Beta", created: at("2026-03-01"), complexityScore: 80 }),
      built("c2", { name: "Alpha", created: at("2026-03-01"), complexityScore: 80 }),
      built("c3", { name: "Too high", created: at("2026-03-01"), complexityScore: 250 }),
      built("c4", { name: "Too low", created: at("2026-03-01"), complexityScore: -1 }),
    ];
    expect(buildCards(modelOf(snapshot("2026-04-30", { calculatedMetrics })), YEAR).mostComplex).toMatchObject({
      name: "Alpha",
      score: 80,
    });
    expect(buildCards(modelOf(snapshot("2026-04-30", { calculatedMetrics: calculatedMetrics.toReversed() })), YEAR).mostComplex?.name).toBe(
      "Alpha",
    );
  });

  it("is missing for an AA report suite", () => {
    const aa = snapshot("2026-04-30", { platform: "aa", segments: [built("s1", { created: at("2026-01-01"), complexityScore: 50 })] });
    expect(buildCards(modelOf(aa), YEAR).mostComplex).toBeNull();
  });
});

describe("your naming style", () => {
  it("counts names, descriptions and tags over dimensions, metrics, segments and calculated metrics", () => {
    const cards = buildCards(
      modelOf(
        snapshot("2026-04-30", {
          dimensions: [field("d1", { name: "Page Name", description: "The page" }), field("d2", { name: "Site Section", tags: ["web"] })],
          metrics: [field("m1", { name: "Order Count", description: "Orders", tags: ["kpi"] })],
          segments: [built("s1", { name: "New Visitors" })],
          calculatedMetrics: [built("c1", { name: "Conversion Rate" }), built("c2", { name: null })],
          derivedFields: [derived("x1", { name: "not_counted_here" })],
        }),
      ),
      YEAR,
    );
    expect(cards.namingStyle).toEqual({
      names: 6,
      described: 2,
      describedPercent: 33,
      tagged: 2,
      taggedPercent: 33,
      versionEndings: 0,
      endingsFound: [],
      // Five names are too few to tell a style.
      styles: [],
      separators: 0,
      label: "Easygoing",
      fromLaterSnapshot: false,
    });
  });

  it("needs ten names with a style before it tells a style", () => {
    const oneWord = Array.from({ length: 300 }, (_, index) => `word${index}`);
    expect(named(1, oneWord)).toMatchObject({ styles: [], label: "Easygoing" });
    expect(named(9)).toMatchObject({ styles: [], label: "Easygoing" });
    expect(named(10)).toMatchObject({ styles: ["snake"], separators: 1, label: "Purist" });
    expect(named(1, ["Page Name", "page-name"])).toMatchObject({ styles: [], label: "Easygoing" });
  });

  it("gives the label by the percent it shows", () => {
    // 199 of 250 is 79.6%, shown as 80%. The card must not then say there is room to grow to 80%.
    const dimensions = Array.from({ length: 250 }, (_, index) =>
      field(`d${index}`, index < 199 ? { description: "Has one", tags: ["t"] } : {}),
    );
    expect(buildCards(modelOf(snapshot("2026-04-30", { dimensions })), YEAR).namingStyle).toMatchObject({
      describedPercent: 80,
      taggedPercent: 80,
      label: "Librarian",
    });
  });

  it("is missing when there is nothing to name", () => {
    expect(buildCards(modelOf(snapshot("2026-04-30")), YEAR).namingStyle).toBeNull();
  });
});

describe("favorite function", () => {
  it("counts the components that use each function, once each, and takes level counts in the order of the names", () => {
    const model = modelOf(
      snapshot("2026-04-30", {
        segments: [built("s1", { functionsUsed: ["Trim"] })],
        calculatedMetrics: [
          built("c1", { functionsUsed: ["Division", "Absolute Value"] }),
          built("c2", { functionsUsed: ["Division", "Trim"] }),
          built("c3", { functionsUsed: ["Division", "Absolute Value", "Ceiling"] }),
        ],
        derivedFields: [derived("d1", { functionsUsed: ["Case When"] }), derived("d2", { functionsUsed: [] })],
      }),
    );
    expect(buildCards(model, YEAR).favoriteFunction).toEqual({
      functions: [
        { name: "Division", components: 3 },
        { name: "Absolute Value", components: 2 },
        { name: "Trim", components: 2 },
        { name: "Case When", components: 1 },
        { name: "Ceiling", components: 1 },
      ],
      favoriteIn: [{ family: "calculatedMetric", components: 3 }],
      inUse: 5,
      counted: ["segment", "calculatedMetric", "derivedField"],
      fromLaterSnapshot: false,
    });
  });

  it("names the favorite's families, each with its count, in two families and in three", () => {
    // Two families: the segments list a function, but not the favorite, so they are counted and not named.
    const two = modelOf(
      snapshot("2026-04-30", {
        segments: [built("s1", { functionsUsed: ["Trim"] })],
        calculatedMetrics: [built("c1", { functionsUsed: ["Division"] }), built("c2", { functionsUsed: ["Division", "Trim"] })],
        derivedFields: [derived("d1", { functionsUsed: ["Division"] })],
      }),
    );
    expect(buildCards(two, YEAR).favoriteFunction).toMatchObject({
      favoriteIn: [
        { family: "calculatedMetric", components: 2 },
        { family: "derivedField", components: 1 },
      ],
      inUse: 2,
      counted: ["segment", "calculatedMetric", "derivedField"],
    });
    const three = modelOf(
      snapshot("2026-04-30", {
        segments: [built("s1", { functionsUsed: ["Division"] })],
        calculatedMetrics: [built("c1", { functionsUsed: ["Division"] }), built("c2", { functionsUsed: ["Division", "Trim"] })],
        derivedFields: [
          derived("d1", { functionsUsed: ["Division"] }),
          derived("d2", { functionsUsed: ["Division"] }),
          derived("d3", { functionsUsed: ["Division", "Case When"] }),
        ],
      }),
    );
    expect(buildCards(three, YEAR).favoriteFunction).toMatchObject({
      functions: [
        { name: "Division", components: 6 },
        { name: "Case When", components: 1 },
        { name: "Trim", components: 1 },
      ],
      favoriteIn: [
        { family: "segment", components: 1 },
        { family: "calculatedMetric", components: 2 },
        { family: "derivedField", components: 3 },
      ],
      inUse: 3,
    });
  });

  it("counts every function in use, also past the fifth, and leaves the sixth out by name at a level count", () => {
    const uses = { Division: 3, Trim: 2, "Absolute Value": 1, Ceiling: 1, Floor: 1, Lowercase: 1, Uppercase: 1 };
    const calculatedMetrics = Object.entries(uses).flatMap(([name, count]) =>
      Array.from({ length: count }, (_, index) => built(`${name} ${index}`, { functionsUsed: [name] })),
    );
    const card = buildCards(modelOf(snapshot("2026-04-30", { calculatedMetrics })), YEAR).favoriteFunction;
    // Floor is fifth and Lowercase sixth, level at 1, so Lowercase is left out by its name. Both are counted.
    expect(card?.functions).toEqual([
      { name: "Division", components: 3 },
      { name: "Trim", components: 2 },
      { name: "Absolute Value", components: 1 },
      { name: "Ceiling", components: 1 },
      { name: "Floor", components: 1 },
    ]);
    expect(card?.inUse).toBe(7);
  });

  it("counts the same functions as the architect", () => {
    const functionsUsed = ["A", "B", "C", "D", "E", "F", "G", "H"];
    const model = modelOf(
      snapshot("2026-06-30", {
        segments: [built("s1", { functionsUsed: functionsUsed.slice(0, 3) })],
        calculatedMetrics: [built("c1", { created: at("2020-01-01"), functionsUsed: functionsUsed.slice(2), complexityScore: 80 })],
      }),
    );
    const cards = buildCards(model, YEAR);
    expect(cards.archetype).toMatchObject({ label: "The architect", functionsInUse: 8 });
    expect(cards.favoriteFunction?.inUse).toBe(8);
  });

  it("reads the newest snapshot of the year only", () => {
    const march = snapshot("2026-03-31", {
      calculatedMetrics: [built("c1", { functionsUsed: ["Trim"] }), built("c2", { functionsUsed: ["Trim"] })],
    });
    const june = snapshot("2026-06-30", { calculatedMetrics: [built("c1", { functionsUsed: ["Division"] })] });
    expect(buildCards(modelOf(march, june), YEAR).favoriteFunction?.functions).toEqual([{ name: "Division", components: 1 }]);
  });

  it("names only the families that list a function, and shows fewer than five when there are fewer", () => {
    const model = modelOf(
      snapshot("2026-04-30", {
        segments: [built("s1"), built("s2")],
        derivedFields: [derived("d1", { functionsUsed: ["Lowercase"] })],
      }),
    );
    expect(buildCards(model, YEAR).favoriteFunction).toEqual({
      functions: [{ name: "Lowercase", components: 1 }],
      favoriteIn: [{ family: "derivedField", components: 1 }],
      inUse: 1,
      counted: ["derivedField"],
      fromLaterSnapshot: false,
    });
  });

  it("is missing when no component lists a function, and when the year has no snapshot", () => {
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments: [built("s1")] })), YEAR).favoriteFunction).toBeNull();
    expect(
      buildCards(modelOf(snapshot("2026-04-30", { calculatedMetrics: [built("c1", { functionsUsed: ["Trim"] })] })), YEAR + 1)
        .favoriteFunction,
    ).toBeNull();
  });
});

describe("top tags", () => {
  it("counts the components that carry each tag over four families, keeps letter case, and takes level counts in the order of the names", () => {
    const model = modelOf(
      snapshot("2026-04-30", {
        dimensions: [field("d1", { tags: ["web", "KPI"] }), field("d2", { tags: ["web"] }), field("d3")],
        metrics: [field("m1", { tags: ["kpi"] })],
        segments: [built("s1", { tags: ["web", "app"] })],
        calculatedMetrics: [built("c1", { tags: ["app"] })],
        // A derived field carries no tags in the model, and no family but these four is read.
      }),
    );
    expect(buildCards(model, YEAR).topTags).toEqual({
      tags: [
        { name: "web", components: 3 },
        { name: "app", components: 2 },
        { name: "KPI", components: 1 },
        { name: "kpi", components: 1 },
      ],
      tagged: 5,
      different: 4,
      counted: ["dimension", "metric", "segment", "calculatedMetric"],
      fromLaterSnapshot: false,
    });
  });

  it("names only the families the snapshot has, and shows fewer than five when there are fewer", () => {
    const model = modelOf(snapshot("2026-04-30", { metrics: [field("m1", { tags: ["core"] }), field("m2")], segments: [built("s1")] }));
    expect(buildCards(model, YEAR).topTags).toEqual({
      tags: [{ name: "core", components: 1 }],
      tagged: 1,
      different: 1,
      counted: ["metric", "segment"],
      fromLaterSnapshot: false,
    });
  });

  it("counts every different tag, also past the fifth, and leaves the sixth out by name at a level count", () => {
    // "web" is on two, and five more tags are on one each. "tag-e" is fifth by name, and "tag-f" is left out.
    const model = modelOf(
      snapshot("2026-04-30", {
        dimensions: [
          field("d1", { tags: ["web", "tag-f"] }),
          field("d2", { tags: ["web", "tag-e"] }),
          field("d3", { tags: ["tag-d", "tag-c"] }),
          field("d4", { tags: ["tag-b"] }),
          field("d5"),
        ],
      }),
    );
    expect(buildCards(model, YEAR).topTags).toEqual({
      tags: [
        { name: "web", components: 2 },
        { name: "tag-b", components: 1 },
        { name: "tag-c", components: 1 },
        { name: "tag-d", components: 1 },
        { name: "tag-e", components: 1 },
      ],
      tagged: 4,
      different: 6,
      counted: ["dimension"],
      fromLaterSnapshot: false,
    });
  });

  it("counts one tag as one different tag", () => {
    const model = modelOf(snapshot("2026-04-30", { dimensions: [field("d1", { tags: ["web"] }), field("d2", { tags: ["web"] })] }));
    expect(buildCards(model, YEAR).topTags).toMatchObject({ tags: [{ name: "web", components: 2 }], tagged: 2, different: 1 });
  });

  it("is missing when no component has a tag, and when the year has no snapshot", () => {
    expect(buildCards(modelOf(snapshot("2026-04-30", { dimensions: [field("d1")] })), YEAR).topTags).toBeNull();
    expect(buildCards(modelOf(snapshot("2026-04-30", { dimensions: [field("d1", { tags: ["web"] })] })), YEAR + 1).topTags).toBeNull();
  });
});

describe("most shared", () => {
  it("picks the segment or calculated metric shared with the most people or groups, and counts those shared with one or more", () => {
    const model = modelOf(
      snapshot("2026-04-30", {
        segments: [built("s1", { name: "Web visits", sharedTo: 4 }), built("s2", { sharedTo: 0 }), built("s3")],
        calculatedMetrics: [built("c1", { name: "Revenue per visit", sharedTo: 9 }), built("c2", { sharedTo: 1 })],
      }),
    );
    expect(buildCards(model, YEAR).mostShared).toEqual({
      family: "calculatedMetric",
      name: "Revenue per visit",
      sharedTo: 9,
      shared: 3,
      counted: ["segment", "calculatedMetric"],
      fromLaterSnapshot: false,
    });
  });

  it("takes level counts in the order of the names", () => {
    const segments = [built("s2", { name: "Beta", sharedTo: 5 }), built("s1", { name: "Alpha", sharedTo: 5 })];
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments })), YEAR).mostShared?.name).toBe("Alpha");
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments: segments.toReversed() })), YEAR).mostShared?.name).toBe("Alpha");
  });

  it("reads the newest snapshot of the year only, and names only the families that give a count", () => {
    const march = snapshot("2026-03-31", { segments: [built("s1", { sharedTo: 20 })] });
    const june = snapshot("2026-06-30", {
      segments: [built("s1")],
      calculatedMetrics: [built("c1", { name: "Orders", sharedTo: 2 })],
    });
    expect(buildCards(modelOf(march, june), YEAR).mostShared).toEqual({
      family: "calculatedMetric",
      name: "Orders",
      sharedTo: 2,
      shared: 1,
      counted: ["calculatedMetric"],
      fromLaterSnapshot: false,
    });
  });

  it("takes a named component before one with no name at a level count, in either file order", () => {
    const segments = [built("s1", { name: null, sharedTo: 5 }), built("s2", { name: "Beta", sharedTo: 5 })];
    for (const order of [segments, segments.toReversed()])
      expect(buildCards(modelOf(snapshot("2026-04-30", { segments: order })), YEAR).mostShared?.name).toBe("Beta");
  });

  it("gives the same card for level components with the same name, or none, in either file order", () => {
    for (const name of ["Visits", null]) {
      const segments = [built("s2", { name, sharedTo: 5 }), built("s1", { name, sharedTo: 5 })];
      const calculatedMetrics = [built("c1", { name, sharedTo: 5 })];
      const cards = [segments, segments.toReversed()].map(
        (order) => buildCards(modelOf(snapshot("2026-04-30", { segments: order, calculatedMetrics: calculatedMetrics })), YEAR).mostShared,
      );
      expect(cards[0]).toEqual(cards[1]);
      expect(cards[0]).toMatchObject({ family: "segment", name, sharedTo: 5, shared: 3 });
    }
  });

  it("keeps a component with no name, and never puts its ID in its place", () => {
    const model = modelOf(snapshot("2026-04-30", { segments: [built("s1", { name: null, sharedTo: 3 })] }));
    expect(buildCards(model, YEAR).mostShared).toMatchObject({ family: "segment", name: null, sharedTo: 3 });
  });

  it("is missing when nothing is shared, when the files do not say, and when the year has no snapshot", () => {
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments: [built("s1", { sharedTo: 0 })] })), YEAR).mostShared).toBeNull();
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments: [built("s1")] })), YEAR).mostShared).toBeNull();
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments: [built("s1", { sharedTo: 3 })] })), YEAR + 1).mostShared).toBeNull();
  });
});

/** Two approved segments last changed before the year, and one not approved that was created in it. */
function steady() {
  return [
    built("old", { created: at("2020-01-01"), modified: at("2024-05-01"), approved: true }),
    built("older", { created: at("2019-01-01"), modified: at("2019-01-01"), approved: true }),
    built("new", { created: at("2026-02-01"), modified: at("2026-02-01"), approved: false }),
  ];
}

/** A snapshot of the steady segments in the year, then one after it in which "old" was last modified at this time. */
function seenAfterYear(modified: string) {
  return modelOf(
    snapshot("2026-03-31", { segments: steady() }),
    snapshot("2027-02-01", { segments: steady().map((one) => (one.id === "old" ? { ...one, modified } : one)) }),
  );
}

/** The words of the approved card of a year. */
function thisYear(model: ReturnType<typeof modelOf>, year = YEAR) {
  return cardWords(buildCards(model, year)).find((one) => one.key === "approved");
}

describe("approved", () => {
  it("counts the approved segments and calculated metrics, of those that say yes or no", () => {
    const model = modelOf(
      snapshot("2026-04-30", {
        segments: [built("s1", { approved: true }), built("s2", { approved: false }), built("s3")],
        calculatedMetrics: [built("c1", { approved: true }), built("c2", { approved: false }), built("c3", { approved: false })],
      }),
    );
    expect(buildCards(model, YEAR).approved).toEqual({
      approved: 2,
      byFamily: [
        { family: "segment", approved: 1 },
        { family: "calculatedMetric", approved: 1 },
      ],
      changedThisYear: 0,
      // The files give no modified dates, so the card cannot say that none was edited.
      heldSteady: false,
      fromLaterSnapshot: false,
    });
  });

  it("counts each family's approved ones, and leaves out a family with none", () => {
    const model = modelOf(
      snapshot("2026-04-30", {
        segments: [built("s1", { approved: true }), built("s2", { approved: true }), built("s3", { approved: false })],
        calculatedMetrics: [built("c1", { approved: false }), built("c2")],
      }),
    );
    expect(buildCards(model, YEAR).approved).toEqual({
      approved: 2,
      byFamily: [{ family: "segment", approved: 2 }],
      changedThisYear: 0,
      // The files give no modified dates, so the card cannot say that none was edited.
      heldSteady: false,
      fromLaterSnapshot: false,
    });
  });

  it("reads the newest snapshot of the year only", () => {
    const march = snapshot("2026-03-31", { calculatedMetrics: [built("c1", { approved: true }), built("c2", { approved: true })] });
    const june = snapshot("2026-06-30", {
      segments: [built("s1", { approved: true }), built("s2", { approved: false })],
      calculatedMetrics: [built("c1"), built("c2")],
    });
    expect(buildCards(modelOf(march, june), YEAR).approved).toEqual({
      approved: 1,
      byFamily: [{ family: "segment", approved: 1 }],
      changedThisYear: 0,
      // The files give no modified dates, so the card cannot say that none was edited.
      heldSteady: false,
      fromLaterSnapshot: false,
    });
  });

  it("counts an approved component created and then edited in the year once, and one changed only in another year not at all", () => {
    const march = snapshot("2026-03-31", {
      segments: [built("made", { created: at("2026-02-01"), modified: at("2026-02-01"), approved: true })],
    });
    const june = snapshot("2026-06-30", {
      segments: [
        // Created in February and edited in May: one of the year's, not two.
        built("made", { created: at("2026-02-01"), modified: at("2026-05-01"), approved: true }),
        // Last changed in 2024: none of the year's.
        built("old", { created: at("2020-01-01"), modified: at("2024-05-01"), approved: true }),
      ],
      calculatedMetrics: [built("edited", { created: at("2020-01-01"), modified: at("2026-04-10"), approved: true })],
    });
    expect(buildCards(modelOf(march, june), YEAR).approved).toMatchObject({ approved: 3, changedThisYear: 2 });
  });

  it("counts the year's changes when the year is read from a later snapshot", () => {
    const later = snapshot("2026-03-31", {
      segments: [
        built("made-2025", { created: at("2025-06-01"), modified: at("2025-06-01"), approved: true }),
        built("edited-2025", { created: at("2020-01-01"), modified: at("2025-08-01"), approved: true }),
        built("edited-2026", { created: at("2020-01-01"), modified: at("2026-02-01"), approved: true }),
      ],
    });
    expect(buildCards(modelOf(later), YEAR - 1).approved).toMatchObject({ approved: 3, changedThisYear: 2 });
    expect(buildCards(modelOf(later), YEAR).approved).toMatchObject({ approved: 3, changedThisYear: 1 });
  });

  it("counts the edits of the year when the files give no created dates", () => {
    const model = modelOf(
      snapshot("2026-06-30", {
        segments: [
          built("s1", { modified: at("2026-02-01"), approved: true }),
          built("s2", { modified: at("2025-01-01"), approved: true }),
        ],
        calculatedMetrics: [built("c1", { modified: at("2026-03-01"), approved: true })],
      }),
    );
    expect(buildCards(model, YEAR).approved).toMatchObject({ approved: 3, changedThisYear: 2 });
    const words = cardWords(buildCards(model, YEAR)).find((one) => one.key === "approved");
    expect(words).toMatchObject({ thisYear: "2 of them were created or edited this year." });
  });

  describe("held steady", () => {
    it("says that every approved one held steady when none was created or edited in a year with a snapshot of its own", () => {
      const model = modelOf(snapshot("2026-06-30", { segments: steady() }));
      expect(buildCards(model, YEAR).approved).toMatchObject({ approved: 2, changedThisYear: 0, heldSteady: true });
      expect(thisYear(model)).toMatchObject({ thisYear: "All of them held steady this year, with no edits." });
      const one = modelOf(snapshot("2026-06-30", { segments: steady().slice(0, 1) }));
      expect(buildCards(one, YEAR).approved).toMatchObject({ approved: 1, changedThisYear: 0, heldSteady: true });
      expect(thisYear(one)).toMatchObject({ thisYear: "It held steady this year, with no edits." });
    });

    it("needs a modified date for every approved one, and no created date", () => {
      // A created date alone cannot show that the component was never edited.
      const segments = [...steady(), built("dateless", { created: at("2018-01-01"), approved: true })];
      const model = modelOf(snapshot("2026-06-30", { segments }));
      expect(buildCards(model, YEAR).approved).toMatchObject({ approved: 3, changedThisYear: 0, heldSteady: false });
      expect(thisYear(model)).toMatchObject({ thisYear: "" });
      // A modified date with no created date is enough: nothing is created after its last change.
      const noCreated = [...steady(), built("modified-only", { modified: at("2023-03-01"), approved: true })];
      expect(buildCards(modelOf(snapshot("2026-06-30", { segments: noCreated })), YEAR).approved).toMatchObject({
        approved: 3,
        heldSteady: true,
      });
    });

    it("is not said for a year read from a later snapshot, which shows only the last edit of each", () => {
      const model = modelOf(snapshot("2026-06-30", { segments: steady() }));
      expect(buildCards(model, YEAR - 1).approved).toMatchObject({ approved: 2, changedThisYear: 0, heldSteady: false });
      expect(thisYear(model, YEAR - 1)).toMatchObject({ thisYear: "" });
    });

    it("is not said when one approved component was changed this year, and the line counts it as before", () => {
      const segments = [...steady(), built("edited", { created: at("2020-01-01"), modified: at("2026-03-01"), approved: true })];
      const model = modelOf(snapshot("2026-06-30", { segments }));
      expect(buildCards(model, YEAR).approved).toMatchObject({ approved: 3, changedThisYear: 1, heldSteady: false });
      expect(thisYear(model)).toMatchObject({ thisYear: "1 of them was created or edited this year." });
    });

    it("is not said when an approved one was created this year, even with its dates read and the year's own snapshot", () => {
      // Odd dates, a creation in the year with a modified date before it: only the count of the year stops the line.
      const segments = [...steady(), built("odd", { created: at("2026-02-01"), modified: at("2025-06-01"), approved: true })];
      const model = modelOf(snapshot("2026-06-30", { segments }));
      expect(buildCards(model, YEAR).approved).toMatchObject({ approved: 3, changedThisYear: 1, heldSteady: false });
      expect(thisYear(model)).toMatchObject({ thisYear: "1 of them was created or edited this year." });
    });

    it("is not said when a later snapshot of the year shows an edit", () => {
      const later = steady().map((one) => (one.id === "old" ? { ...one, modified: at("2026-09-01") } : one));
      const model = modelOf(snapshot("2026-03-31", { segments: steady() }), snapshot("2026-10-31", { segments: later }));
      expect(buildCards(model, YEAR).approved).toMatchObject({ approved: 2, changedThisYear: 1, heldSteady: false });
    });

    it("reads each approved one's newest modified date across all the snapshots, also those after the year", () => {
      // A snapshot in the year, then one after it: an edit between them is hidden, and the newer date shows it may be.
      expect(buildCards(seenAfterYear(at("2027-01-15")), YEAR).approved).toMatchObject({
        approved: 2,
        changedThisYear: 0,
        heldSteady: false,
      });
      expect(thisYear(seenAfterYear(at("2027-01-15")))).toMatchObject({ thisYear: "" });
      // The newer date is still before the year, so nothing changed in it.
      expect(buildCards(seenAfterYear(at("2025-11-01")), YEAR).approved).toMatchObject({
        approved: 2,
        changedThisYear: 0,
        heldSteady: true,
      });
      expect(thisYear(seenAfterYear(at("2025-11-01")))).toMatchObject({ thisYear: "All of them held steady this year, with no edits." });
    });

    it("is not said when an approved one was last changed after the year", () => {
      // A time with no zone stays as written, so it can fall after a snapshot of the year.
      const segments = [...steady(), built("later", { created: at("2020-01-01"), modified: "2027-01-01T09:00:00", approved: true })];
      expect(buildCards(modelOf(snapshot("2026-06-30", { segments })), YEAR).approved).toMatchObject({ approved: 3, heldSteady: false });
    });
  });

  it("is missing when nothing is approved, when the files do not say, and when the year has no snapshot", () => {
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments: [built("s1", { approved: false })] })), YEAR).approved).toBeNull();
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments: [built("s1")] })), YEAR).approved).toBeNull();
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments: [built("s1", { approved: true })] })), YEAR + 1).approved).toBeNull();
  });
});

describe("busiest day", () => {
  it("counts the creates and edits of each day in UTC, and the weekday with the most over the year", () => {
    const model = modelOf(
      snapshot("2026-06-30", {
        segments: [
          // Wednesday, March 4, twice: a creation, and an edit late in the day, in UTC.
          built("a", { created: at("2026-03-04") }),
          built("b", { created: at("2024-01-01"), modified: "2026-03-04T23:59:00.000Z" }),
          // Monday, March 2, once.
          built("c", { created: at("2026-03-02") }),
        ],
        calculatedMetrics: [
          // Tuesdays: March 3 and March 10.
          built("m1", { created: at("2026-03-03") }),
          built("m2", { created: at("2026-03-10") }),
          // Wednesday, March 11.
          built("m3", { created: at("2026-03-11") }),
        ],
      }),
    );
    expect(buildCards(model, YEAR).busiestDay).toEqual({
      day: "2026-03-04",
      weekday: "Wednesday",
      count: 2,
      favorite: { weekday: "Wednesday", count: 3 },
      counted: ["segment", "calculatedMetric"],
      createdKnown: true,
      asWritten: false,
      days: expect.any(Array),
      // June 30 is the 181st day of 2026.
      knownDays: 181,
      end: expect.objectContaining({ key: "2026-06-30" }),
    });
  });

  it("takes the earlier day when two are level, and the weekday from Monday first", () => {
    const model = modelOf(
      snapshot("2026-06-30", {
        segments: [
          // Sunday, March 8, and Friday, March 6, twice each.
          built("a", { created: at("2026-03-08") }),
          built("b", { created: at("2026-03-08") }),
          built("c", { created: at("2026-03-06") }),
          built("d", { created: at("2026-03-06") }),
        ],
      }),
    );
    expect(buildCards(model, YEAR).busiestDay).toMatchObject({
      day: "2026-03-06",
      weekday: "Friday",
      count: 2,
      favorite: { weekday: "Friday", count: 2 },
    });
    // Monday and Sunday level: Monday comes first.
    const level = modelOf(
      snapshot("2026-06-30", {
        segments: [
          built("a", { created: at("2026-03-08") }),
          built("b", { created: at("2026-03-08") }),
          built("c", { created: at("2026-03-09") }),
          built("d", { created: at("2026-03-16") }),
        ],
      }),
    );
    expect(buildCards(level, YEAR).busiestDay).toMatchObject({
      day: "2026-03-08",
      weekday: "Sunday",
      favorite: { weekday: "Monday", count: 2 },
    });
  });

  it("counts the same times as the busiest month, and says when the files give no created dates", () => {
    const model = modelOf(
      snapshot("2026-05-31", {
        platform: "aa",
        segments: [built("s1", { modified: at("2026-04-02") }), built("s2", { modified: at("2026-04-02") })],
      }),
    );
    const cards = buildCards(model, YEAR);
    expect(cards.busiestDay).toEqual({
      day: "2026-04-02",
      weekday: "Thursday",
      count: 2,
      favorite: { weekday: "Thursday", count: 2 },
      counted: ["segment"],
      createdKnown: false,
      asWritten: false,
      days: expect.any(Array),
      knownDays: 151,
      end: expect.objectContaining({ key: "2026-05-31" }),
    });
    expect(cards.busiestMonth?.months[3]).toBe(2);
  });

  it("counts a time on its own UTC day and weekday, on both sides of midnight UTC", () => {
    const model = modelOf(
      snapshot("2026-06-30", {
        segments: [
          // Wednesday, March 4, late in the day in UTC, twice.
          built("a", { created: "2026-03-04T23:30:00.000Z" }),
          built("b", { created: "2026-03-04T23:59:00.000Z" }),
          // Thursday, March 5, early in the day in UTC, three times.
          built("c", { created: "2026-03-05T00:30:00.000Z" }),
          built("d", { created: "2026-03-05T00:00:00.000Z" }),
          built("e", { created: "2026-03-05T00:45:00.000Z" }),
        ],
      }),
    );
    expect(buildCards(model, YEAR).busiestDay).toMatchObject({
      day: "2026-03-05",
      weekday: "Thursday",
      count: 3,
      favorite: { weekday: "Thursday", count: 3 },
    });
  });

  it("is missing with no create and no edit in the year, and when the busiest day has only one", () => {
    expect(
      buildCards(modelOf(snapshot("2026-04-30", { segments: [built("a", { created: at("2025-01-05") })] })), YEAR).busiestDay,
    ).toBeNull();
    const ones = [built("a", { created: at("2026-01-05") }), built("b", { created: at("2026-02-05") })];
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments: ones })), YEAR).busiestDay).toBeNull();
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments: ones })), YEAR + 1).busiestDay).toBeNull();
  });
});

describe("the year day by day on the busiest day card", () => {
  /** Two creates on March 4, three on July 1 and one on December 30, by day of the year from 0. */
  const changes = [
    ...["a", "b"].map((id) => built(id, { created: at("2026-03-04") })),
    ...["c", "d", "e"].map((id) => built(id, { created: at("2026-07-01") })),
    built("f", { created: at("2026-12-30") }),
  ];

  it("counts the creates and edits of each day, January 1 first, and zero on every other day", () => {
    const days = buildCards(modelOf(snapshot("2027-01-15", { segments: changes })), YEAR).busiestDay?.days ?? [];
    expect(days).toHaveLength(365);
    expect([days[62], days[181], days[363]]).toEqual([2, 3, 1]);
    expect(days.reduce((total, count) => total + count, 0)).toBe(6);
  });

  it("has 366 days in a leap year", () => {
    const leap = changes.map((one) => ({ ...one, created: one.created?.replace("2026", "2028") ?? null }));
    const days = buildCards(modelOf(snapshot("2029-01-15", { segments: leap })), 2028).busiestDay?.days ?? [];
    expect(days).toHaveLength(366);
    // March 4 is a day later in a leap year.
    expect([days[63], days[182], days[364]]).toEqual([2, 3, 1]);
  });

  it("knows the days up to the snapshot it reads, and the whole year when a snapshot was taken after it", () => {
    const early = changes.slice(0, 5);
    expect(buildCards(modelOf(snapshot("2026-10-05", { segments: early })), YEAR).busiestDay?.knownDays).toBe(278);
    expect(buildCards(modelOf(snapshot("2027-01-15", { segments: changes })), YEAR).busiestDay?.knownDays).toBe(365);
    // A snapshot of the next year shows the changes after the snapshot of this year, so it knows the whole year.
    const both = modelOf(snapshot("2026-10-05", { segments: early }), snapshot("2027-01-15", { segments: changes }));
    expect(buildCards(both, YEAR).busiestDay?.knownDays).toBe(365);
  });

  it("knows every day that has a change, even one after the snapshot", () => {
    // A time as written is not moved by the zone, so it can fall on a day after the snapshot.
    const late = [
      built("a", { created: at("2026-10-01") }),
      built("b", { created: at("2026-10-01") }),
      built("c", { created: "2026-10-06T01:00:00.000" }),
    ];
    const card = buildCards(modelOf(snapshot("2026-10-05", { segments: late })), YEAR).busiestDay;
    expect(card?.knownDays).toBe(279);
    expect(card?.days[278]).toBe(1);
    // The files end on the day of that change, not of the snapshot.
    expect(card?.end?.key).toBe("2026-10-06");
  });
});

/** Components that give a year the numbers the archetype rules read. Every name is made up. */
function archetypeOf(parts: {
  created?: number;
  edited?: number;
  owners?: number;
  functions?: number;
  score?: number | null;
  platform?: "cja" | "aa";
}) {
  const { created = 0, edited = 0, owners = 0, functions = 0, score = null, platform = "cja" } = parts;
  const segments = [
    ...Array.from({ length: created }, (_, index) =>
      built(`new${index}`, { created: at("2026-03-02"), owner: index < owners ? `Owner ${index}` : null }),
    ),
    ...Array.from({ length: edited }, (_, index) => built(`old${index}`, { created: at("2024-03-02"), modified: at("2026-04-02") })),
  ];
  const calculatedMetrics = [
    built("cm", {
      created: at("2020-01-01"),
      functionsUsed: Array.from({ length: functions }, (_, index) => `Function ${index}`),
      complexityScore: score,
    }),
  ];
  return buildCards(modelOf(snapshot("2026-06-30", { platform, segments, calculatedMetrics, dimensions: [field("d1")] })), YEAR).archetype;
}

/** The archetype of a year whose files give no created date at all, with this many changes, each by its own owner. */
function noCreatedArchetype(changed: number) {
  const segments = Array.from({ length: changed }, (_, index) =>
    built(`s${index}`, { owner: `${7000 + index}`, modified: at("2026-04-02") }),
  );
  return buildCards(modelOf(snapshot("2026-06-30", { platform: "aa", segments })), YEAR).archetype;
}

describe("archetype", () => {
  it("lists the five labels in the order of the rules", () => {
    expect(ARCHETYPE_LABELS).toEqual(["The architect", "The collaborator", "The builder", "The refiner", "The keeper"]);
  });

  it("keeps every threshold in one table", () => {
    expect(ARCHETYPE_RULES).toEqual({
      architectFunctions: 8,
      architectScore: 80,
      collaboratorOwners: 5,
      builderCreated: 10,
      refinerEdited: 10,
      refinerTimes: 2,
    });
  });

  it("is the architect with 8 or more functions in use and a score of 80 or more, on CJA only", () => {
    expect(archetypeOf({ functions: 8, score: 80, created: 20, owners: 9 })).toEqual({
      label: "The architect",
      functionsInUse: 8,
      highestScore: 80,
      counted: ["calculatedMetric"],
      fromLaterSnapshot: false,
    });
    expect(archetypeOf({ functions: 7, score: 80 })?.label).toBe("The keeper");
    expect(archetypeOf({ functions: 8, score: 79 })?.label).toBe("The keeper");
    expect(archetypeOf({ functions: 8, score: null })?.label).toBe("The keeper");
    expect(archetypeOf({ functions: 8, score: 80, platform: "aa" })?.label).toBe("The keeper");
  });

  it("reads the functions and the highest score over every component of the snapshot, touched this year or not", () => {
    const model = modelOf(
      snapshot("2026-06-30", {
        segments: [built("s1", { created: at("2019-01-01"), functionsUsed: ["A", "B", "C"], complexityScore: 97 })],
        calculatedMetrics: [built("c1", { created: at("2026-02-01"), functionsUsed: ["C", "D", "E"], complexityScore: 40 })],
        derivedFields: [derived("f1", { functionsUsed: ["F", "G", "H"], complexityScore: 120 })],
      }),
    );
    // A score over 100 is not a score.
    expect(buildCards(model, YEAR).archetype).toEqual({
      label: "The architect",
      functionsInUse: 8,
      highestScore: 97,
      counted: ["segment", "calculatedMetric", "derivedField"],
      fromLaterSnapshot: false,
    });
  });

  it("is the collaborator when 5 or more owners created something this year", () => {
    expect(archetypeOf({ created: 5, owners: 5 })).toEqual({
      label: "The collaborator",
      owners: 5,
      created: 5,
      counted: ["segment", "calculatedMetric"],
      fromLaterSnapshot: false,
    });
    expect(archetypeOf({ created: 5, owners: 4 })?.label).toBe("The keeper");
  });

  it("goes by the order of the rules: the collaborator before the builder when both hold", () => {
    expect(archetypeOf({ created: 10, owners: 5 })).toEqual({
      label: "The collaborator",
      owners: 5,
      created: 10,
      counted: ["segment", "calculatedMetric"],
      fromLaterSnapshot: false,
    });
  });

  it("is the builder with 10 or more created, and no fewer created than edited", () => {
    expect(archetypeOf({ created: 10, edited: 10 })).toEqual({
      label: "The builder",
      created: 10,
      edited: 10,
      activeMonths: 2,
      counted: ["segment", "calculatedMetric"],
      fromLaterSnapshot: false,
    });
    expect(archetypeOf({ created: 9 })?.label).toBe("The keeper");
    expect(archetypeOf({ created: 10, edited: 11 })?.label).toBe("The keeper");
  });

  it("is the refiner with 10 or more edited, and twice as many edited as created or more", () => {
    expect(archetypeOf({ created: 5, edited: 10 })).toEqual({
      label: "The refiner",
      created: 5,
      edited: 10,
      activeMonths: 2,
      counted: ["segment", "calculatedMetric"],
      fromLaterSnapshot: false,
    });
    expect(archetypeOf({ edited: 9 })?.label).toBe("The keeper");
    expect(archetypeOf({ created: 6, edited: 11 })?.label).toBe("The keeper");
  });

  it("with no created dates, is the refiner with 10 or more created or edited, and never the collaborator or the builder", () => {
    expect(noCreatedArchetype(10)).toEqual({
      label: "The refiner",
      created: null,
      edited: 10,
      activeMonths: 1,
      counted: ["segment"],
      fromLaterSnapshot: false,
    });
    expect(noCreatedArchetype(9)?.label).toBe("The keeper");
  });

  it("is the keeper otherwise, with the components in the snapshot and the snapshots of the year", () => {
    expect(archetypeOf({ created: 1 })).toEqual({ label: "The keeper", components: 3, snapshots: 1, platform: "cja" });
  });

  it("is missing when no snapshot was taken in or after the year, and when the snapshot holds no component, since an empty list is not a count", () => {
    expect(buildCards(modelOf(snapshot("2026-04-30", { dimensions: [field("d1")] })), YEAR + 1).archetype).toBeNull();
    expect(buildCards(modelOf(snapshot("2026-04-30")), YEAR).archetype).toBeNull();
  });

  it("for a year read from a later snapshot, gives a label whose numbers the files show, and never the keeper", () => {
    // The year before the oldest snapshot: its snapshot is the first one taken after it.
    const architect = modelOf(
      snapshot("2026-04-30", {
        dimensions: [field("d1", { name: "page_name", tags: ["web"] })],
        segments: [built("s1", { name: "VIP", created: at("2025-03-02"), approved: true, sharedTo: 4 })],
        calculatedMetrics: [
          built("cm", { created: at("2020-01-01"), functionsUsed: ["A", "B", "C", "D", "E", "F", "G", "H"], complexityScore: 90 }),
        ],
      }),
    );
    const past = buildCards(architect, YEAR - 1);
    expect(past.archetype).toMatchObject({ label: "The architect", functionsInUse: 8, highestScore: 90, fromLaterSnapshot: true });
    expect(past.namingStyle?.fromLaterSnapshot).toBe(true);
    expect(past.favoriteFunction?.fromLaterSnapshot).toBe(true);
    expect(past.topTags?.fromLaterSnapshot).toBe(true);
    expect(past.mostShared?.fromLaterSnapshot).toBe(true);
    expect(past.approved?.fromLaterSnapshot).toBe(true);
    const keeper = modelOf(snapshot("2026-04-30", { dimensions: [field("d1")], segments: [built("s1", { created: at("2025-03-02") })] }));
    expect(buildCards(keeper, YEAR - 1).archetype).toBeNull();
    // The same snapshot in its own year is the keeper.
    expect(buildCards(keeper, YEAR).archetype).toMatchObject({ label: "The keeper", snapshots: 1 });
  });

  it("reads the highest score of a very large snapshot, with 50,000 scored components in each of three families", () => {
    const functionsUsed = ["A", "B", "C", "D", "E", "F", "G", "H"];
    const scored = (index: number) => ({ functionsUsed, complexityScore: index === 77_777 ? 93 : index % 80 });
    const model = modelOf(
      snapshot("2026-06-30", {
        segments: Array.from({ length: 50_000 }, (_, index) => built(`s${index}`, scored(index))),
        calculatedMetrics: Array.from({ length: 50_000 }, (_, index) => built(`c${index}`, scored(50_000 + index))),
        derivedFields: Array.from({ length: 50_000 }, (_, index) => derived(`f${index}`, scored(100_000 + index))),
      }),
    );
    const view = viewYear(model, YEAR, "UTC");
    expect(view).not.toBeNull();
    expect(archetype(view!)).toEqual({
      label: "The architect",
      functionsInUse: 8,
      highestScore: 93,
      counted: ["segment", "calculatedMetric", "derivedField"],
      fromLaterSnapshot: false,
    });
  });
});

describe("real files, as found on an owner's computer", () => {
  it("reads the JSON output, not a snapshot of the same day that holds fewer families", () => {
    // cja_auto_sdr JSON output and a snapshot saved minutes apart. The snapshot holds no derived fields.
    const output = snapshot("2026-12-21", {
      segments: [built("s1", { created: at("2026-03-02") })],
      derivedFields: [derived("d1", { functionsUsed: ["Case When"] }), derived("d2")],
    });
    const saved = snapshot("2026-12-21", {
      takenAt: "2026-12-21T12:20:00.000Z",
      segments: [built("s1", { created: at("2026-03-02") })],
      holds: ["segments", "calculatedMetrics"],
    });
    const view = viewYear(modelOf(output, saved), YEAR, "UTC");
    expect(view?.reference).toBe(output);
    expect(view?.inYear).toHaveLength(2);
    // On another day, the newest snapshot is read, as before.
    const later = { ...saved, takenAt: "2026-12-22T12:00:00.000Z" };
    expect(viewYear(modelOf(output, later), YEAR, "UTC")?.reference).toBe(later);
  });

  it("counts the vintage award's years to the end of a year read from a later snapshot, and says so", () => {
    const model = modelOf(snapshot("2026-07-28", { segments: [built("s1", { name: "Old one", modified: at("2022-03-31") })] }));
    expect(buildCards(model, YEAR).vintage).toMatchObject({ fullYears: 4, fromLaterSnapshot: false });
    const later = buildCards(model, YEAR - 1);
    expect(later.vintage).toMatchObject({ fullYears: 3, fromLaterSnapshot: true });
    const words = cardWords(later).find((card) => card.key === "vintage");
    expect(words).toMatchObject({
      detail: "Last changed March 31, 2022. Three years without a single edit.",
      footnote: "Oldest segment nobody changed this year. From a later snapshot. Days in UTC.",
    });
  });

  it("never shows an owner whose name is an ID, also with names on", () => {
    const model = modelOf(
      snapshot("2026-06-01", {
        segments: [
          built("s1", { owner: "0f3c2b1a-9d8e-4f7a-b6c5-d4e3f2a1b0c9", created: at("2026-03-02") }),
          built("s2", { owner: "0f3c2b1a-9d8e-4f7a-b6c5-d4e3f2a1b0c9", created: at("2026-03-03") }),
          built("s3", { owner: "Ana P.", created: at("2026-03-04") }),
        ],
      }),
    );
    const cards = buildCards(model, YEAR);
    const builders = cardWords(cards, { showNames: true }).find((card) => card.key === "top-builders");
    expect(builders).toMatchObject({ rows: [{ builder: "Builder 1" }, { builder: "Ana P." }] });
  });
});

describe("your year in numbers on real files", () => {
  // Segments with created dates, and calculated metrics with modified dates only, as cja_auto_sdr can write them.
  const mixed = modelOf(
    snapshot("2026-12-21", {
      segments: [built("s1", { created: at("2026-03-02") }), built("s2", { created: at("2026-04-02") })],
      calculatedMetrics: [
        built("c1", { modified: at("2026-04-03") }),
        built("c2", { modified: at("2026-08-03") }),
        built("c3", { modified: at("2025-08-03") }),
      ],
    }),
  );

  it("counts the changes of a family with no created dates in a row of its own, as the busiest month counts them", () => {
    const cards = buildCards(mixed, YEAR);
    expect(cards.yearInNumbers).toMatchObject({ created: 2, edited: 0, undated: { count: 2, counted: ["calculatedMetric"] } });
    expect(cards.busiestMonth?.total).toBe(4);
    const words = cardWords(cards).find((card) => card.key === "year-in-numbers");
    expect(words).toMatchObject({
      rows: [
        { big: "2", label: "segments created" },
        { big: "2", label: "calculated metrics created or edited" },
      ],
      footnote: "The files give no created dates for calculated metrics, so each of their changes counts once. 1 snapshot.",
    });
  });

  it("leaves out a row that counts none, and the card when every row would", () => {
    const quiet = modelOf(
      snapshot("2026-01-31", { segments: [built("s1", { created: at("2024-03-02") })] }),
      snapshot("2026-12-21", { segments: [built("s1", { created: at("2024-03-02") })] }),
    );
    const cards = buildCards(quiet, YEAR);
    expect(cards.yearInNumbers).toBeNull();
    expect(summaryWords(cards, { implementationName: "Ours", sample: false })?.tiles.map((tile) => tile.label)).not.toContain("CREATED");
    const grown = modelOf(
      snapshot("2026-01-31", { segments: [built("s1", { created: at("2024-03-02") })] }),
      snapshot("2026-12-21", { segments: [built("s1", { created: at("2024-03-02") }), built("s2", { created: at("2025-03-02") })] }),
    );
    const words = cardWords(buildCards(grown, YEAR)).find((card) => card.key === "year-in-numbers");
    expect(words).toMatchObject({ rows: [{ big: "+1", label: "more segment or calculated metric than in January" }] });
  });
});

describe("the cards that are kept", () => {
  // Created on New Year's Eve in Los Angeles, which is January 1 in UTC.
  const late = built("s1", { owner: "Ana P.", created: "2026-01-01T03:00:00.000Z", modified: "2026-05-01T09:00:00.000Z" });
  const model = () =>
    modelOf(snapshot("2025-12-20"), snapshot("2026-12-01", { segments: [late, built("s2", { created: at("2026-02-01") })] }));

  it("are the cards buildCards gives, for each year and zone, in any order", () => {
    const one = model();
    for (const zone of ["UTC", "America/Los_Angeles", "UTC", "Asia/Tokyo"]) {
      for (const year of [2026, 2025, 2024, 2027, 2026]) {
        // A fresh model has nothing kept, so these are built from the start.
        expect(cardsOf(one, year, zone), `${year} in ${zone}`).toEqual(buildCards(model(), year, zone));
      }
    }
    expect(cardsOf(one, 2025, "America/Los_Angeles")).not.toEqual(cardsOf(one, 2025, "UTC"));
  });

  it("are built once for a model, a year and a zone, and never taken for another model", () => {
    const [one, other] = [model(), modelOf(snapshot("2026-12-01", { segments: [late] }))];
    const kept = cardsOf(one, 2026, "UTC");
    expect(cardsOf(one, 2026, "UTC")).toBe(kept);
    expect(cardsOf(other, 2026, "UTC")).toEqual(buildCards(other, 2026, "UTC"));
    expect(cardsOf(other, 2026, "UTC")).not.toEqual(kept);
  });
});
