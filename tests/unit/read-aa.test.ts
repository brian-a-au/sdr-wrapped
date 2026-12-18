import { describe, expect, it } from "vitest";
import type { Snapshot } from "../../src/read/model.ts";
import { readFile } from "../../src/read/read-file.ts";
import { aaSnapshot, text } from "./helpers/samples.ts";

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
