import { describe, expect, it } from "vitest";
import { NO_CUSTOM_NOTE } from "../../src/read/aa.ts";
import type { Snapshot } from "../../src/read/model.ts";
import { readFile } from "../../src/read/read-file.ts";
import { aaOutput, aaSnapshot, text } from "./helpers/samples.ts";

type Json = Record<string, unknown>;

function readSnapshot(data: unknown): { snapshot: Snapshot; notes: string[] } {
  const reading = readFile("renamed.txt", text(data));
  if (reading.status !== "read" || reading.item.kind !== "snapshot") throw new Error(`not read: ${JSON.stringify(reading)}`);
  return { snapshot: reading.item, notes: reading.notes };
}

function badMessage(data: unknown): string {
  const reading = readFile("renamed.txt", text(data));
  if (reading.status !== "bad") throw new Error(`read without a problem: ${reading.status}`);
  return reading.message;
}

function components(data: Json): Record<string, Json[]> {
  return data.components as Record<string, Json[]>;
}

describe("aa_auto_sdr snapshot", () => {
  it("reads the report suite, the time inside the file, and every family", () => {
    const { snapshot, notes } = readSnapshot(aaSnapshot());
    expect(snapshot.platform).toBe("aa");
    expect(snapshot.implementationId).toBe("testsuiteone");
    expect(snapshot.implementationName).toBe("Test report suite");
    expect(snapshot.takenAt).toBe("2026-03-28T06:00:00.000Z");
    expect(snapshot.dimensions).toEqual([
      { id: "variables/evar1", name: "Campaign", description: "Tracking code", tags: [] },
      { id: "variables/prop1", name: "page_type", description: null, tags: ["web"] },
    ]);
    expect(snapshot.metrics).toHaveLength(1);
    expect(snapshot.derivedFields).toEqual([]);
    expect(notes).toEqual([]);
  });

  it("reads a segment: the owner ID as text, the dates, and tags given as objects", () => {
    const { snapshot } = readSnapshot(aaSnapshot());
    expect(snapshot.segments).toEqual([
      {
        id: "s300000000_test1",
        name: "Paid search visits",
        description: "Visits from paid search",
        tags: ["marketing"],
        owner: "700001",
        created: "2025-11-02T08:00:00.000Z",
        modified: "2026-02-20T12:00:00.000Z",
        approved: null,
        sharedTo: null,
        complexityScore: null,
        functionsUsed: [],
        metricReferences: null,
      },
    ]);
  });

  it("reads a calculated metric with no dates of its own", () => {
    const { snapshot } = readSnapshot(aaSnapshot());
    expect(snapshot.calculatedMetrics[0]).toMatchObject({ id: "cm300000000_test1", owner: null, created: null, modified: null });
  });

  it("takes the dates of a calculated metric from extra when aa_auto_sdr kept them there", () => {
    const data = aaSnapshot();
    components(data).calculated_metrics![0]!.extra = {
      modified: "2026-05-04T10:00:00Z",
      created: "2024-01-09T10:00:00Z",
      siteTitle: "Test",
    };
    const { snapshot } = readSnapshot(data);
    expect(snapshot.calculatedMetrics[0]).toMatchObject({ created: "2024-01-09T10:00:00.000Z", modified: "2026-05-04T10:00:00.000Z" });
  });

  it("keeps the first row of a repeated ID, leaves the later row out, and says so in a note", () => {
    const data = aaSnapshot();
    const dimensions = components(data).dimensions!;
    dimensions.push({ ...dimensions[0]!, name: "Campaign copy" });
    const { snapshot, notes } = readSnapshot(data);
    expect(snapshot.dimensions).toEqual([
      { id: "variables/evar1", name: "Campaign", description: "Tracking code", tags: [] },
      { id: "variables/prop1", name: "page_type", description: null, tags: ["web"] },
    ]);
    expect(notes).toEqual(["1 row repeats the ID of an earlier row and was left out."]);
  });

  it("reads an older snapshot that has fewer header fields, and one with a family left out", () => {
    const data = aaSnapshot();
    data.schema = "aa-sdr-snapshot/v1";
    delete data.degraded_components;
    delete data.partial_components;
    delete data.quality;
    delete (data.components as Json).calculated_metrics;
    const { snapshot } = readSnapshot(data);
    expect(snapshot.calculatedMetrics).toEqual([]);
    expect(snapshot.segments).toHaveLength(1);
    expect(snapshot.holds).toEqual(["segments"]);
  });

  it("holds the families it has, or those collected_components lists", () => {
    expect(readSnapshot(aaSnapshot()).snapshot.holds).toEqual(["segments", "calculatedMetrics"]);
    const data = aaSnapshot();
    data.collected_components = ["dimensions", "metrics", "calculated_metrics"];
    expect(readSnapshot(data).snapshot.holds).toEqual(["calculatedMetrics"]);
    expect(readSnapshot(aaOutput()).snapshot.holds).toEqual(["segments", "calculatedMetrics"]);
  });

  it('reads the text "nan", which old versions wrote for an empty cell, as nothing', () => {
    const data = aaSnapshot();
    components(data).dimensions![0]!.description = "nan";
    expect(readSnapshot(data).snapshot.dimensions[0]?.description).toBeNull();
  });

  describe("a file with a problem", () => {
    const start = "This looks like an aa_auto_sdr snapshot, but ";
    const cases: Array<[string, (data: Json) => void, string]> = [
      [
        "a format version it does not know",
        (d) => (d.schema = "aa-sdr-snapshot/v9"),
        'This is an aa_auto_sdr snapshot in a format this page does not know ("aa-sdr-snapshot/v9"). It reads v1 to v5.',
      ],
      ["no report suite ID", (d) => delete d.rsid, `${start}rsid is missing.`],
      ["a report suite ID that is not text", (d) => (d.rsid = 9), `${start}rsid is not text.`],
      [
        "no capture time",
        (d) => delete d.captured_at,
        `${start}it has no time this page can read. The page takes the time from inside the file.`,
      ],
      [
        "a capture time that is not a time",
        (d) => (d.captured_at = "garbage+00:00"),
        `${start}it has no time this page can read. The page takes the time from inside the file.`,
      ],
      ["no components", (d) => delete d.components, `${start}components is missing.`],
      ["components that are a list", (d) => (d.components = []), `${start}components is not an object.`],
      ["dimensions that are not a list", (d) => ((d.components as Json).dimensions = {}), `${start}components.dimensions is not a list.`],
      ["a row with no ID", (d) => delete components(d).metrics![0]!.id, `${start}components.metrics[0].id is missing.`],
      ["a row with an empty ID", (d) => (components(d).metrics![0]!.id = ""), `${start}components.metrics[0].id is empty.`],
      [
        "an owner ID that is not a number",
        (d) => (components(d).segments![0]!.owner_id = { id: 1 }),
        `${start}components.segments[0].owner_id is not a number.`,
      ],
      [
        "a modified date that is not text",
        (d) => (components(d).segments![0]!.modified = 20260220),
        `${start}components.segments[0].modified is not text.`,
      ],
      [
        "a report suite name that is not text",
        (d) => (((d.components as Json).report_suite as Json).name = false),
        `${start}components.report_suite.name is not text.`,
      ],
    ];
    it.each(cases)("%s", (_name, change, message) => {
      const data = aaSnapshot();
      change(data);
      expect(badMessage(data)).toBe(message);
    });
  });
});

describe("aa_auto_sdr JSON output", () => {
  it("reads the same snapshot as the snapshot file of the same report suite", () => {
    const fromOutput = readSnapshot(aaOutput());
    expect(fromOutput.snapshot).toEqual(readSnapshot(aaSnapshot()).snapshot);
    expect(fromOutput.snapshot.implementationId).toBe("testsuiteone");
    expect(fromOutput.snapshot.segments).toHaveLength(1);
    expect(fromOutput.notes).toEqual([]);
  });

  it("goes with snapshot files of the same report suite in one load", () => {
    const later = aaOutput();
    later.captured_at = "2026-04-28T06:00:00+00:00";
    const first = readFile("a.json", text(aaSnapshot()));
    const second = readFile("b.json", text(later));
    expect([first.status, second.status]).toEqual(["read", "read"]);
    if (first.status !== "read" || second.status !== "read") return;
    expect(second.item.implementationId).toBe(first.item.implementationId);
  });

  it("says what is wrong and where, with places from the top of the file", () => {
    const noId = aaOutput();
    noId.report_suite = { name: "Test report suite", rsid: 12 };
    expect(badMessage(noId)).toBe("This looks like aa_auto_sdr JSON output, but report_suite.rsid is not text.");

    const noTime = aaOutput();
    delete noTime.captured_at;
    expect(badMessage(noTime)).toContain("This looks like aa_auto_sdr JSON output, but it has no time");

    const badList = aaOutput();
    badList.segments = "none";
    expect(badMessage(badList)).toBe("This looks like aa_auto_sdr JSON output, but segments is not a list.");

    const badItem = aaOutput();
    (badItem.dimensions as Json[])[1] = { name: "No ID" };
    expect(badMessage(badItem)).toBe("This looks like aa_auto_sdr JSON output, but dimensions[1].id is missing.");
  });

  it("takes the report suite's name when it is there, and a plain one when not", () => {
    const data = aaOutput();
    data.report_suite = { rsid: "testsuiteone" };
    expect(readSnapshot(data).snapshot.implementationName).toBe("Report suite");
  });
});

/** A dimension or a metric with this ID. */
const row = (id: string) => ({ id, name: id, description: null, tags: [] });

/** The JSON output of a report suite with these dimensions and metrics, as it is read. */
const withIds = (dimensions: string[], metrics: string[]) => {
  const data = aaOutput();
  data.dimensions = dimensions.map(row);
  data.metrics = metrics.map(row);
  return readSnapshot(data);
};

describe("an AA file with no eVars, props or custom events", () => {
  it("is read, with a note that the login may not see the rest", () => {
    const { snapshot, notes } = withIds(["variables/daterangeday", "variables/browser"], ["metrics/occurrences"]);
    expect(snapshot.dimensions).toHaveLength(2);
    expect(notes).toEqual([NO_CUSTOM_NOTE]);
    const saved = aaSnapshot();
    components(saved).dimensions = [row("variables/daterangeday")];
    components(saved).metrics = [row("metrics/occurrences")];
    expect(readSnapshot(saved).notes).toEqual([NO_CUSTOM_NOTE]);
  });

  it("has no note with one eVar, prop or custom event, or what comes with one", () => {
    for (const id of [
      "variables/evar7",
      "variables/prop12",
      "variables/entryprop1",
      "variables/evar3.campaign-name",
      "variables/exitprop2",
    ])
      expect(withIds(["variables/daterangeday", id], ["metrics/occurrences"]).notes, id).toEqual([]);
    for (const id of ["metrics/event20", "metrics/evar1instances"])
      expect(withIds(["variables/daterangeday"], ["metrics/occurrences", id]).notes, id).toEqual([]);
  });

  it("has a note when only a built-in ID looks like a custom one", () => {
    expect(withIds(["variables/daterangeday"], ["metrics/occurrences", "metrics/events", "variables/properties"]).notes).toEqual([
      NO_CUSTOM_NOTE,
    ]);
  });

  it("has no note when its IDs are not Adobe's own, or it has no dimensions and metrics", () => {
    expect(withIds(["variables/sampledimension1"], ["metrics/samplemetric1"]).notes).toEqual([]);
    expect(withIds([], []).notes).toEqual([]);
  });
});
