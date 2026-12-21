import { describe, expect, it } from "vitest";
import {
  altText,
  cardsNote,
  chipsFor,
  imageName,
  fileRows,
  formatDay,
  playerCount,
  playerSays,
  summaryLine,
  yearsToTry,
} from "../../src/page/describe.ts";
import { buildCards, type Cards } from "../../src/cards/index.ts";
import {
  type BusiestMonthWords,
  CARDS_WITH_NAMES,
  cardWords,
  type CardWords,
  linesOf,
  type MostComplexWords,
  summaryWords,
  type SummaryWords,
  type TextOptions,
  type TopTagsWords,
  type VintageWords,
} from "../../src/cards/text.ts";
import { buildModel } from "../../src/read/build-model.ts";
import type { Loaded, Model } from "../../src/read/model.ts";
import { readFile } from "../../src/read/read-file.ts";
import { loadFixtures, modelOf } from "./helpers/fixtures.ts";
import { at as day, built, modelOf as modelOfSnapshots, snapshot } from "./helpers/model.ts";
import { aaSnapshot, cjaOutput, cjaSnapshot, graderOutput, text } from "./helpers/samples.ts";

type Json = Record<string, unknown>;

function cjaAt(time: string): string {
  const data = cjaOutput();
  (data.metadata as Json)["Generated Date & timestamp and timezone"] = time;
  return text(data);
}

function gradeAt(time: string, rubric: Json | null = { pack: "default", version: "2.0" }): string {
  const data = graderOutput();
  data.generated_at = time;
  if (rubric) data.rubric = rubric;
  else delete data.rubric;
  return text(data);
}

function load(files: Array<[string, string]>): Loaded {
  return buildModel(files.map(([name, content]) => readFile(name, content)));
}

/** The names of the files, in the order of the file list. */
function rowNames(files: Array<[string, string]>): string[] {
  return fileRows(load(files).files, "UTC").map((row) => row.name);
}

function model(files: string[]): Model {
  const loaded = load(files.map((content, index) => [`${index}.json`, content]));
  if (!loaded.ok || !loaded.model) throw new Error("no model");
  return loaded.model;
}

describe("formatDay", () => {
  it("writes the day in the zone", () => {
    expect(formatDay("2026-01-28T14:00:00.000Z", "UTC")).toBe("Jan 28, 2026");
    expect(formatDay("2026-12-31T23:59:59.000Z", "UTC")).toBe("Dec 31, 2026");
    expect(formatDay("2026-03-01T00:00:00.000Z", "UTC")).toBe("Mar 1, 2026");
    // 20:00 in UTC is 05:00 the next day in Tokyo.
    expect(formatDay("2026-12-31T20:00:00.000Z", "Asia/Tokyo")).toBe("Jan 1, 2027");
  });

  it("writes a time the file gives no zone for as written, in every zone", () => {
    for (const zone of ["UTC", "Asia/Tokyo", "America/Los_Angeles"])
      expect(formatDay("2026-12-31T20:00:00.000", zone), zone).toBe("Dec 31, 2026");
  });
});

describe("chipsFor", () => {
  it("names the implementation, the snapshots and the grades", () => {
    const chips = chipsFor(
      model([
        cjaAt("2026-01-28 06:00:00 UTC"),
        cjaAt("2026-12-28 06:00:00 UTC"),
        gradeAt("2026-01-28T06:00:00Z"),
        gradeAt("2026-12-28T06:00:00Z"),
      ]),
      "UTC",
    );
    expect(chips).toEqual(["Test data view", "2 snapshots, Jan to Dec", "2 grades, pack 2.0"]);
  });

  it("writes one snapshot and one grade in the singular", () => {
    expect(chipsFor(model([cjaAt("2026-03-28 06:00:00 UTC"), gradeAt("2026-03-28T06:00:00Z")]), "UTC")).toEqual([
      "Test data view",
      "1 snapshot, Mar 2026",
      "1 grade, pack 2.0",
    ]);
  });

  it("adds the years when the snapshots span more than one", () => {
    expect(chipsFor(model([cjaAt("2025-11-28 06:00:00 UTC"), cjaAt("2026-12-28 06:00:00 UTC")]), "UTC")).toEqual([
      "Test data view",
      "2 snapshots, Nov 2025 to Dec 2026",
    ]);
  });

  it("names the month once when all snapshots are from one month", () => {
    expect(chipsFor(model([cjaAt("2026-03-02 06:00:00 UTC"), cjaAt("2026-03-28 06:00:00 UTC")]), "UTC")).toEqual([
      "Test data view",
      "2 snapshots, Mar 2026",
    ]);
  });

  it("leaves out the snapshot chip for grades alone", () => {
    expect(chipsFor(model([gradeAt("2026-03-28T06:00:00Z")]), "UTC")).toEqual(["Test data view", "1 grade, pack 2.0"]);
  });

  it("names the months of the snapshots in the zone, and a time with no zone as written", () => {
    // 20:00 on March 31 in UTC is April 1 in Tokyo.
    const files = [cjaAt("2026-01-28 06:00:00 UTC"), cjaAt("2026-03-31 20:00:00 UTC")];
    expect(chipsFor(model(files), "UTC")[1]).toBe("2 snapshots, Jan to Mar");
    expect(chipsFor(model(files), "Asia/Tokyo")[1]).toBe("2 snapshots, Jan to Apr");
    const written = [cjaAt("2026-01-28 06:00:00"), cjaAt("2026-03-31 20:00:00")];
    expect(chipsFor(model(written), "Asia/Tokyo")[1]).toBe("2 snapshots, Jan to Mar");
    // 20:00 on December 31 in UTC is in the next year in Tokyo.
    expect(chipsFor(model([cjaAt("2026-12-31 20:00:00 UTC")]), "Asia/Tokyo")[1]).toBe("1 snapshot, Jan 2027");
  });

  it("says when the grades are from more than one rubric, or name none", () => {
    expect(
      chipsFor(model([gradeAt("2026-01-28T06:00:00Z"), gradeAt("2026-02-28T06:00:00Z", { pack: "default", version: "3.0" })]), "UTC")[1],
    ).toBe("2 grades, 2 packs");
    expect(
      chipsFor(model([gradeAt("2026-01-28T06:00:00Z"), gradeAt("2026-02-28T06:00:00Z", { pack: "strict", version: "2.0" })]), "UTC")[1],
    ).toBe("2 grades, 2 packs");
    expect(chipsFor(model([gradeAt("2026-01-28T06:00:00Z", null)]), "UTC")[1]).toBe("1 grade");
  });
});

describe("fileRows", () => {
  it("leaves out a family the file does not hold, since an empty list is not a count of zero", () => {
    // A cja_auto_sdr snapshot never holds derived fields, and this one was saved without inventories.
    const bare = cjaSnapshot();
    delete bare.segments_inventory;
    delete bare.calculated_metrics_inventory;
    bare.created_at = "2026-03-29T13:00:00Z";
    const details = fileRows(
      load([
        ["full.json", text(cjaSnapshot())],
        ["bare.json", text(bare)],
      ]).files,
      "UTC",
    ).map((row) => row.detail);
    expect(details).toEqual([
      "Data view snapshot, Mar 28, 2026. 2 dimensions, 2 metrics, 2 segments, 1 calculated metric.",
      "Data view snapshot, Mar 29, 2026. 2 dimensions, 2 metrics.",
    ]);
  });

  it("says what each file is, with read files first and in order of time", () => {
    const fallback = graderOutput();
    fallback.generated_at_source = "fallback";
    const rows = fileRows(
      load([
        ["bad.txt", "not json"],
        ["fallback.json", text(fallback)],
        ["dec.json", cjaAt("2026-12-28 06:00:00 UTC")],
        ["grade.json", gradeAt("2026-01-28T06:00:00Z")],
        ["jan.json", cjaAt("2026-01-28 06:00:00 UTC")],
      ]).files,
      "UTC",
    );
    expect(rows).toEqual([
      { name: "grade.json", status: "read", label: "Read", detail: "Grade, Jan 28, 2026. B-, 81%, pack 2.0.", notes: [] },
      {
        name: "jan.json",
        status: "read",
        label: "Read",
        detail: "Data view snapshot, Jan 28, 2026. 2 dimensions, 2 metrics, 2 segments, 1 calculated metric, 1 derived field.",
        notes: [],
      },
      {
        name: "dec.json",
        status: "read",
        label: "Read",
        detail: "Data view snapshot, Dec 28, 2026. 2 dimensions, 2 metrics, 2 segments, 1 calculated metric, 1 derived field.",
        notes: [],
      },
      {
        name: "fallback.json",
        status: "skipped",
        label: "Left out",
        detail: "This grade has no real snapshot time, so it was left out.",
        notes: [],
      },
      { name: "bad.txt", status: "bad", label: "Not read", detail: "This is not a JSON file.", notes: [] },
    ]);
  });

  it("keeps two files in load order when one time has no zone and the other has Z, with the same digits", () => {
    const withZone = gradeAt("2026-01-28T06:00:00Z", { pack: "alpha", version: "1.0" });
    const noZone = gradeAt("2026-01-28T06:00:00", { pack: "beta", version: "1.0" });
    expect(
      rowNames([
        ["with-zone.json", withZone],
        ["no-zone.json", noZone],
      ]),
    ).toEqual(["with-zone.json", "no-zone.json"]);
    expect(
      rowNames([
        ["no-zone.json", noZone],
        ["with-zone.json", withZone],
      ]),
    ).toEqual(["no-zone.json", "with-zone.json"]);
  });

  it("lists the read files by their days in the zone, as the chip and the cards take them", () => {
    // By digits, the time as written is first. In Los Angeles, the moment falls on June 30.
    const files = load([
      ["written.json", cjaAt("2026-07-01 00:30:00")],
      ["moment.json", cjaAt("2026-07-01 01:00:00 UTC")],
    ]).files;
    const days = (zone: string) => fileRows(files, zone).map((row) => `${row.name} ${row.detail.split(".")[0] ?? ""}`);
    expect(days("America/Los_Angeles")).toEqual([
      "moment.json Data view snapshot, Jun 30, 2026",
      "written.json Data view snapshot, Jul 1, 2026",
    ]);
    expect(days("UTC")).toEqual(["written.json Data view snapshot, Jul 1, 2026", "moment.json Data view snapshot, Jul 1, 2026"]);
  });

  it("writes each day in the zone, and a time with no zone as written", () => {
    const files = load([
      ["moment.json", cjaAt("2026-01-28 20:00:00 UTC")],
      ["grade.json", gradeAt("2026-01-28T20:00:00Z")],
    ]).files;
    expect(
      fileRows(files, "UTC")
        .map((row) => row.detail.slice(0, row.detail.indexOf(".")))
        .toSorted(),
    ).toEqual(["Data view snapshot, Jan 28, 2026", "Grade, Jan 28, 2026"]);
    expect(
      fileRows(files, "Asia/Tokyo")
        .map((row) => row.detail.slice(0, row.detail.indexOf(".")))
        .toSorted(),
    ).toEqual(["Data view snapshot, Jan 29, 2026", "Grade, Jan 29, 2026"]);
    const written = fileRows(load([["written.json", cjaAt("2026-01-28 20:00:00")]]).files, "Asia/Tokyo");
    expect(written[0]?.detail).toMatch(/^Data view snapshot, Jan 28, 2026\./);
  });

  it("describes a report suite snapshot, with no derived fields", () => {
    const rows = fileRows(load([["aa.json", text(aaSnapshot())]]).files, "UTC");
    expect(rows[0]?.detail).toBe("Report suite snapshot, Mar 28, 2026. 2 dimensions, 1 metric, 1 segment, 1 calculated metric.");
  });

  it("keeps the notes of a file", () => {
    const rows = fileRows(load([["a.json", cjaAt("2026-01-28 06:00:00 CST")]]).files, "UTC");
    expect(rows[0]?.notes).toEqual(['The time zone "CST" is not one this page knows, so the snapshot time is used as the file writes it.']);
  });

  it("never shows an ID", () => {
    const rows = fileRows(
      load([
        ["a.json", cjaAt("2026-01-28 06:00:00 UTC")],
        ["g.json", gradeAt("2026-01-28T06:00:00Z")],
      ]).files,
      "UTC",
    );
    expect(JSON.stringify(rows)).not.toMatch(/dv_test_one|s_test_1|cm_test_1|TEST-001/);
  });
});

describe("summaryLine", () => {
  it("counts the files that were read", () => {
    expect(
      summaryLine(
        load([
          ["a.json", cjaAt("2026-01-28 06:00:00 UTC")],
          ["b.txt", "x"],
        ]).files,
      ),
    ).toBe("Read 1 of 2 files.");
    expect(summaryLine(load([["a.json", cjaAt("2026-01-28 06:00:00 UTC")]]).files)).toBe("Read 1 of 1 file.");
    expect(summaryLine(load([["b.txt", "x"]]).files)).toBe("Read 0 of 1 file.");
  });
});

describe("yearsToTry", () => {
  it("gives each year from the newest snapshot back to the year before the oldest one", () => {
    const one = model([cjaAt("2026-12-28 06:00:00 PST")]);
    expect(yearsToTry(one)).toEqual([2026, 2025]);
    const three = model([cjaAt("2024-03-01 06:00:00 PST"), cjaAt("2026-12-28 06:00:00 PST")]);
    expect(yearsToTry(three)).toEqual([2026, 2025, 2024, 2023]);
  });

  it("gives each year from the newest grade back to the oldest grade when there is no snapshot", () => {
    const grades = model([gradeAt("2024-01-15T13:00:00Z"), gradeAt("2024-12-15T13:00:00Z"), gradeAt("2026-12-15T13:00:00Z")]);
    expect(yearsToTry(grades)).toEqual([2026, 2025, 2024]);
  });

  it("gives the years of grades newer than the newest snapshot", () => {
    const both = model([
      cjaAt("2025-03-01 06:00:00 PST"),
      cjaAt("2025-12-01 06:00:00 PST"),
      gradeAt("2026-01-15T13:00:00Z"),
      gradeAt("2026-12-15T13:00:00Z"),
    ]);
    expect(yearsToTry(both)).toEqual([2026, 2025, 2024]);
  });
});

describe("cardsNote", () => {
  it("says how many cards there are, and for which year", () => {
    expect(cardsNote(6, 2026)).toBe("6 cards and a summary for 2026. Each is a 1080 by 1080 image.");
    expect(cardsNote(1, 2025)).toBe("1 card and a summary for 2025. Each is a 1080 by 1080 image.");
  });

  it("names the size of the shape chosen", () => {
    expect(cardsNote(6, 2026, "square")).toBe("6 cards and a summary for 2026. Each is a 1080 by 1080 image.");
    expect(cardsNote(6, 2026, "story")).toBe("6 cards and a summary for 2026. Each is a 1080 by 1920 image.");
  });

  it("says no summary when there is none", () => {
    expect(cardsNote(2, 2026, "square", false)).toBe("2 cards for 2026. Each is a 1080 by 1080 image.");
    expect(cardsNote(2, 2026, "square", true)).toBe("2 cards and a summary for 2026. Each is a 1080 by 1080 image.");
    expect(cardsNote(1, 2026, "story", false)).toBe("1 card for 2026. It is a 1080 by 1920 image.");
  });
});

/** A line as the alt text says it: the kind and a tile's label in their own letter case, and "/ 100" as "of 100". */
function said(words: CardWords | SummaryWords, line: string): { text: string; caseless: boolean } {
  if ("kind" in words && line === words.kind) return { text: line, caseless: true };
  if (words.key === "most-complex" && line === `${words.score} ${words.outOf}`)
    return { text: line.replace("/ 100", "of 100"), caseless: false };
  if (words.key === "summary" && words.tiles.some((tile) => line.startsWith(`${tile.label}: `))) return { text: line, caseless: true };
  return { text: line, caseless: false };
}

describe("imageName", () => {
  it("names a file by the year and the card, with the cards in order", () => {
    expect(imageName(2026, "year-in-numbers", 0)).toBe("sdr-wrapped-2026-1-year-in-numbers.png");
    expect(imageName(2026, "naming-style", 4)).toBe("sdr-wrapped-2026-5-naming-style.png");
    expect(imageName(2025, "summary", 5)).toBe("sdr-wrapped-2025-summary.png");
  });

  it("names the files of the cards with a tag or a name to hide by the year and the card alone", () => {
    expect(imageName(2026, "top-tags", 8)).toBe("sdr-wrapped-2026-9-top-tags.png");
    expect(imageName(2026, "most-shared", 9)).toBe("sdr-wrapped-2026-10-most-shared.png");
  });

  it("ends the name of a story image with -story, and names a square as before", () => {
    // The busiest day is the third card, at index 2.
    expect(imageName(2026, "busiest-day", 2, "story")).toBe("sdr-wrapped-2026-3-busiest-day-story.png");
    expect(imageName(2026, "summary", 14, "story")).toBe("sdr-wrapped-2026-summary-story.png");
    expect(imageName(2026, "busiest-day", 2, "square")).toBe("sdr-wrapped-2026-3-busiest-day.png");
    expect(imageName(2026, "busiest-day", 2)).toBe("sdr-wrapped-2026-3-busiest-day.png");
  });
});

describe("playerCount", () => {
  it("counts from 1", () => {
    expect(playerCount(0, 1)).toBe("1 of 1");
    expect(playerCount(3, 12)).toBe("4 of 12");
  });
});

describe("playerSays", () => {
  it("says the card's name and where it is", () => {
    expect(playerSays("Busiest month", 3, 12)).toBe("Busiest month, 4 of 12.");
  });
});

describe("altText", () => {
  const common = { name: "Card", footnote: "Counted from the files." };
  const vintage = (component: string | null): VintageWords => ({
    ...common,
    key: "vintage",
    lead: "The vintage award goes to",
    kind: "SEGMENT",
    component,
    year: "2019",
    detail: "Last changed March 14, 2019. Seven years without a single edit.",
  });
  const mostComplex = (component: string): MostComplexWords => ({
    ...common,
    key: "most-complex",
    lead: "Your most complex build this year",
    component,
    kind: "CALCULATED METRIC",
    score: "94",
    outOf: "/ 100 complexity",
    share: 0.94,
    chips: ["If", "Division"],
  });
  const summary = (title: string): SummaryWords => ({
    ...common,
    key: "summary",
    eyebrow: "SDR WRAPPED",
    title,
    year: "2026",
    tiles: [
      { label: "CREATED", big: "148", small: "segments and calc metrics" },
      { label: "GLOW-UP", big: "C+ to B+", small: "68% to 84%" },
    ],
    credit: "Made with sdr-wrapped",
  });

  it("reads the page's own words as sentences: a lead runs on, a kind and a tile label in sentence case", () => {
    expect(altText(vintage("Visits from the old mobile app"))).toBe(
      "The vintage award goes to a segment. Visits from the old mobile app. 2019. Last changed March 14, 2019. Seven years without a single edit.",
    );
    expect(altText(vintage(null))).toBe(
      "The vintage award goes to a segment. 2019. Last changed March 14, 2019. Seven years without a single edit.",
    );
    expect(altText(mostComplex("Checkout funnel"))).toBe(
      "Your most complex build this year. Checkout funnel. Calculated metric. 94 of 100 complexity. If. Division.",
    );
    expect(altText(summary("Sample CJA data view"))).toBe(
      "Sample CJA data view, 2026. Created: 148, segments and calc metrics. Glow-up: C+ to B+, 68% to 84%.",
    );
    const month: BusiestMonthWords = {
      ...common,
      key: "busiest-month",
      lead: "Your busiest month was",
      month: "October",
      detail: "71 creates and edits.",
      chartLabel: "Creates and edits by month.",
      bars: [{ letter: "J", short: "Jan", value: 30, top: true }],
    };
    expect(altText(month)).toBe("Your busiest month was October. 71 creates and edits. Creates and edits by month. Jan 30.");
  });

  it("passes every name from the files through as it is", () => {
    for (const name of ["PROD: Checkout", "Mobile / Web visits", "SEGMENT", "Visits to"]) {
      expect(altText(vintage(name))).toBe(
        `The vintage award goes to a segment. ${name}. 2019. Last changed March 14, 2019. Seven years without a single edit.`,
      );
      expect(altText(mostComplex(name))).toContain(`this year. ${name}. Calculated metric.`);
    }
    expect(altText(summary("ACME: WEB"))).toMatch(/^ACME: WEB, 2026\. Created: 148/);
    expect(altText(summary("Builds / Reports"))).toMatch(/^Builds \/ Reports, 2026\. /);
    const tags: TopTagsWords = {
      ...common,
      key: "top-tags",
      title: "Top tags",
      lead: "218 components have a tag.",
      rows: [{ rank: "1", name: "PII / Email", count: "12 components", share: 1 }],
    };
    expect(altText(tags)).toBe("Top tags. 218 components have a tag. 1. PII / Email, 12 components.");
  });

  it("leaves out empty lines, and a lead that runs on into one still ends with a period", () => {
    const month: BusiestMonthWords = {
      ...common,
      key: "busiest-month",
      lead: "Your busiest month was",
      month: "",
      detail: "  ",
      chartLabel: "",
      bars: [],
    };
    expect(altText(month)).toBe("Your busiest month was.");
    const tags: TopTagsWords = { ...common, key: "top-tags", title: "Top tags", lead: "", rows: [] };
    expect(altText(tags)).toBe("Top tags.");
  });

  describe("says every line of the card, in order", () => {
    const year = 2026;
    const cjaCards = buildCards(modelOf(loadFixtures("cja", "grader")), year);
    const aaCards = buildCards(modelOf(loadFixtures("aa")), year);
    // The CJA year with names the page could misread: a colon prefix in capitals, a slash, and a name that ends in "to".
    const odd: Cards = structuredClone(cjaCards);
    if (odd.vintage) odd.vintage.name = "PROD: Checkout";
    if (odd.mostComplex) odd.mostComplex.name = "Mobile / Web visits";
    if (odd.mostShared) odd.mostShared.name = "Visits to";
    if (odd.familyGrew) odd.familyGrew.newest = ["ACME: WEB", "Builds / Reports", "Return to"];
    if (odd.topTags)
      odd.topTags.tags = odd.topTags.tags.map((tag, index) => ({ ...tag, name: ["PII: EMAIL", "A / B", "Opt in to"][index] ?? tag.name }));
    // A made-up year whose approved ones held steady, so the approved card has that line.
    const steady = buildCards(
      modelOfSnapshots(
        snapshot("2026-06-30", {
          segments: [
            built("old", { name: "Old visits", created: day("2020-01-01"), modified: day("2024-05-01"), approved: true }),
            built("older", { name: "Older visits", created: day("2019-01-01"), modified: day("2019-01-01"), approved: true }),
            built("new", { name: "New visits", owner: "Ana P.", created: day("2026-02-01"), modified: day("2026-02-01"), approved: false }),
          ],
        }),
      ),
      year,
    );
    const optionSets: Array<[string, TextOptions]> = [
      ["as shown", {}],
      ["with names and tags hidden", { hideNames: new Set(CARDS_WITH_NAMES) }],
      ["with names on", { showNames: true }],
    ];

    it("has the line of the year of approved ones that held steady among the lines it checks", () => {
      const approved = cardWords(steady).find((one) => one.key === "approved");
      expect(approved && linesOf(approved)).toContain("All of them held steady this year, with no edits.");
    });

    for (const [name, cards] of [
      ["the CJA sample", cjaCards],
      ["the AA sample", aaCards],
      ["names the page could misread", odd],
      ["approved ones that held steady", steady],
    ] as const) {
      for (const [how, options] of optionSets) {
        it(`on ${name}, ${how}`, () => {
          const all = [...cardWords(cards, options)];
          const theSummary = summaryWords(cards, { ...options, implementationName: "ACME: WEB / Reports to", sample: false });
          const every = theSummary ? [...all, theSummary] : all;
          expect(every.length).toBeGreaterThan(5);
          for (const words of every) {
            const alt = altText(words);
            let from = 0;
            for (const line of linesOf(words)) {
              if (line.trim() === "") continue;
              const { text: expected, caseless } = said(words, line);
              const at = caseless ? alt.toLowerCase().indexOf(expected.toLowerCase(), from) : alt.indexOf(expected, from);
              expect(at, `"${line}" in the alt text of ${words.key}: ${alt}`).toBeGreaterThanOrEqual(from);
              from = at + expected.length;
            }
          }
        });
      }
    }
  });
});
