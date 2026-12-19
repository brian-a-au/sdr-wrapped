import { describe, expect, it } from "vitest";
import { altText, cardsNote, chipsFor, imageName, fileRows, formatDay, summaryLine, yearsToTry } from "../../src/page/describe.ts";
import { buildModel } from "../../src/read/build-model.ts";
import type { Loaded, Model } from "../../src/read/model.ts";
import { readFile } from "../../src/read/read-file.ts";
import { aaSnapshot, cjaOutput, graderOutput, text } from "./helpers/samples.ts";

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

function model(files: string[]): Model {
  const loaded = load(files.map((content, index) => [`${index}.json`, content]));
  if (!loaded.ok || !loaded.model) throw new Error("no model");
  return loaded.model;
}

describe("formatDay", () => {
  it("writes the day in UTC", () => {
    expect(formatDay("2026-01-28T14:00:00.000Z")).toBe("Jan 28, 2026");
    expect(formatDay("2026-12-31T23:59:59.000Z")).toBe("Dec 31, 2026");
    expect(formatDay("2026-03-01T00:00:00.000Z")).toBe("Mar 1, 2026");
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
    );
    expect(chips).toEqual(["Test data view", "2 snapshots, Jan to Dec", "2 grades, pack 2.0"]);
  });

  it("writes one snapshot and one grade in the singular", () => {
    expect(chipsFor(model([cjaAt("2026-03-28 06:00:00 UTC"), gradeAt("2026-03-28T06:00:00Z")]))).toEqual([
      "Test data view",
      "1 snapshot, Mar 2026",
      "1 grade, pack 2.0",
    ]);
  });

  it("adds the years when the snapshots span more than one", () => {
    expect(chipsFor(model([cjaAt("2025-11-28 06:00:00 UTC"), cjaAt("2026-12-28 06:00:00 UTC")]))).toEqual([
      "Test data view",
      "2 snapshots, Nov 2025 to Dec 2026",
    ]);
  });

  it("names the month once when all snapshots are from one month", () => {
    expect(chipsFor(model([cjaAt("2026-03-02 06:00:00 UTC"), cjaAt("2026-03-28 06:00:00 UTC")]))).toEqual([
      "Test data view",
      "2 snapshots, Mar 2026",
    ]);
  });

  it("leaves out the snapshot chip for grades alone", () => {
    expect(chipsFor(model([gradeAt("2026-03-28T06:00:00Z")]))).toEqual(["Test data view", "1 grade, pack 2.0"]);
  });

  it("says when the grades are from more than one rubric, or name none", () => {
    expect(
      chipsFor(model([gradeAt("2026-01-28T06:00:00Z"), gradeAt("2026-02-28T06:00:00Z", { pack: "default", version: "3.0" })]))[1],
    ).toBe("2 grades, 2 packs");
    expect(chipsFor(model([gradeAt("2026-01-28T06:00:00Z"), gradeAt("2026-02-28T06:00:00Z", { pack: "strict", version: "2.0" })]))[1]).toBe(
      "2 grades, 2 packs",
    );
    expect(chipsFor(model([gradeAt("2026-01-28T06:00:00Z", null)]))[1]).toBe("1 grade");
  });
});

describe("fileRows", () => {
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

  it("describes a report suite snapshot, with no derived fields", () => {
    const rows = fileRows(load([["aa.json", text(aaSnapshot())]]).files);
    expect(rows[0]?.detail).toBe("Report suite snapshot, Mar 28, 2026. 2 dimensions, 1 metric, 1 segment, 1 calculated metric.");
  });

  it("keeps the notes of a file", () => {
    const rows = fileRows(load([["a.json", cjaAt("2026-01-28 06:00:00 CST")]]).files);
    expect(rows[0]?.notes).toEqual(['The time zone "CST" is not one this page knows, so the snapshot time was read as UTC.']);
  });

  it("never shows an ID", () => {
    const rows = fileRows(
      load([
        ["a.json", cjaAt("2026-01-28 06:00:00 UTC")],
        ["g.json", gradeAt("2026-01-28T06:00:00Z")],
      ]).files,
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
});

describe("imageName", () => {
  it("names a file by the year and the card, with the cards in order", () => {
    expect(imageName(2026, "year-in-numbers", 0)).toBe("sdr-wrapped-2026-1-year-in-numbers.png");
    expect(imageName(2026, "naming-style", 4)).toBe("sdr-wrapped-2026-5-naming-style.png");
    expect(imageName(2025, "summary", 5)).toBe("sdr-wrapped-2025-summary.png");
  });
});

describe("altText", () => {
  it("joins a card's lines into sentences, with a period where a line has none", () => {
    expect(altText(["148 segments and calculated metrics created", "412 edits to the ones you already had"])).toBe(
      "148 segments and calculated metrics created. 412 edits to the ones you already had.",
    );
    expect(altText(["Shared with 31 people or groups.", "143 shared"])).toBe("Shared with 31 people or groups. 143 shared.");
  });

  it("runs a lead that ends in is, was or to into the next line", () => {
    expect(altText(["Your busiest month was", "October", "71 creates and edits."])).toBe(
      "Your busiest month was October. 71 creates and edits.",
    );
    expect(altText(["Your naming style is", "Chaotic Neutral"])).toBe("Your naming style is Chaotic Neutral.");
    expect(altText(["The vintage award goes to", "SEGMENT", "2019"])).toBe("The vintage award goes to a segment. 2019.");
  });

  it("writes a capital label in sentence case, and a score as words", () => {
    expect(altText(["CALCULATED METRIC", "94 / 100 complexity"])).toBe("Calculated metric. 94 of 100 complexity.");
    expect(altText(["Sample CJA data view, 2026", "CREATED: 148, segments", "GLOW-UP: C+ to B+, 68% to 84%"])).toBe(
      "Sample CJA data view, 2026. Created: 148, segments. Glow-up: C+ to B+, 68% to 84%.",
    );
  });

  it("keeps a name in capitals that is not a label", () => {
    expect(altText(["Your most shared build", "SEGMENT", "ACME CART"])).toBe("Your most shared build. Segment. ACME CART.");
  });

  it("leaves out empty lines", () => {
    expect(altText(["Top tags", "", "  "])).toBe("Top tags.");
    expect(altText(["Your naming style is", ""])).toBe("Your naming style is.");
  });
});
