/** The rules of each card, on small hand-made models. */
import { describe, expect, it } from "vitest";
import { buildCards } from "../../src/cards/index.ts";
import { at, built, derived, field, modelOf, snapshot } from "./helpers/model.ts";

const YEAR = 2026;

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
    expect(cards.yearInNumbers).toEqual({ created: 1, edited: 2, change: null, snapshots: 1, counted: ["segment"] });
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
    });
  });

  it("gives the change only with snapshots from two months of the year", () => {
    const one = snapshot("2026-03-02", { segments: [built("a", { created: at("2026-01-05") })] });
    const two = snapshot("2026-03-30", {
      segments: [built("a", { created: at("2026-01-05") }), built("b", { created: at("2026-03-20") })],
    });
    expect(buildCards(modelOf(one, two), YEAR).yearInNumbers).toMatchObject({ created: 2, change: null, snapshots: 2 });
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

describe("busiest month", () => {
  it("takes the earlier month when two are level, and looks for the quietest only up to the newest snapshot", () => {
    const cards = buildCards(
      modelOf(
        snapshot("2026-04-30", {
          segments: [
            built("a", { created: at("2026-01-05") }),
            built("b", { created: at("2026-01-06") }),
            built("c", { created: at("2026-03-05") }),
            built("d", { created: at("2026-03-06") }),
            built("e", { created: at("2026-04-06") }),
          ],
        }),
      ),
      YEAR,
    );
    expect(cards.busiestMonth).toEqual({
      months: [2, 0, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0],
      busiest: 0,
      quietest: 1,
      total: 5,
      counted: ["segment"],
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
      ],
      ownersAreNames: true,
      counted: ["segment"],
    });
  });

  it("shows fewer than three when there are fewer, and is missing when nobody is named", () => {
    const one = buildCards(
      modelOf(snapshot("2026-04-30", { segments: [built("a", { created: at("2026-01-05"), owner: "Owner A" })] })),
      YEAR,
    );
    expect(one.topBuilders?.builders).toEqual([{ owner: "Owner A", created: 1 }]);
    expect(
      buildCards(modelOf(snapshot("2026-04-30", { segments: [built("a", { created: at("2026-01-05") })] })), YEAR).topBuilders,
    ).toBeNull();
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
      fullYears: 6,
      counted: ["segment", "calculatedMetric"],
    });
  });

  it("is missing when everything was changed this year", () => {
    expect(buildCards(modelOf(snapshot("2026-04-30", { segments: [built("a", { created: at("2026-01-05") })] })), YEAR).vintage).toBeNull();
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
    expect(cards.mostComplex).toEqual({ family: "segment", name: "Edited", score: 61.4, functionsUsed: ["And"], metricReferences: null });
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
    });
    // One snapshot cannot tell when a derived field was made.
    expect(buildCards(modelOf(june), YEAR).mostComplex).toBeNull();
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
      styles: ["spaces"],
      separators: 1,
      label: "Purist",
    });
  });

  it("is missing when there is nothing to name", () => {
    expect(buildCards(modelOf(snapshot("2026-04-30")), YEAR).namingStyle).toBeNull();
  });
});
