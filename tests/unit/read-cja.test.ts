import { describe, expect, it } from "vitest";
import type { Snapshot } from "../../src/read/model.ts";
import { readFile } from "../../src/read/read-file.ts";
import { cjaFlatOutput, cjaOutput, cjaSnapshot, text } from "./helpers/samples.ts";

type Json = Record<string, unknown>;

function readSnapshot(data: unknown): { snapshot: Snapshot; notes: string[] } {
  const reading = readFile("any-name.json", text(data));
  if (reading.status !== "read" || reading.item.kind !== "snapshot") throw new Error(`not read: ${JSON.stringify(reading)}`);
  return { snapshot: reading.item, notes: reading.notes };
}

function badMessage(data: unknown): string {
  const reading = readFile("any-name.json", text(data));
  if (reading.status !== "bad") throw new Error(`read without a problem: ${reading.status}`);
  return reading.message;
}

/** The first record of a section that holds its records under a key, e.g. segments.segments[0]. */
function firstRecord(data: Json, section: string, key: string): Json {
  return ((data[section] as Json)[key] as Json[])[0]!;
}

/** Made-up tags, e.g., "t0", "t1". */
function names(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `t${index}`);
}

describe("cja_auto_sdr JSON output", () => {
  it("reads the data view, the time inside the file, and every family", () => {
    const { snapshot, notes } = readSnapshot(cjaOutput());
    expect(snapshot.platform).toBe("cja");
    expect(snapshot.implementationId).toBe("dv_test_one");
    expect(snapshot.implementationName).toBe("Test data view");
    expect(snapshot.takenAt).toBe("2026-03-28T13:00:00.000Z");
    expect(snapshot.metrics.map((m) => m.id)).toEqual(["metrics/test_orders", "metrics/test_revenue"]);
    expect(snapshot.dimensions.map((d) => d.name)).toEqual(["Page name", "marketing_channel"]);
    expect(snapshot.segments).toHaveLength(2);
    expect(snapshot.calculatedMetrics).toHaveLength(1);
    expect(snapshot.derivedFields).toEqual([
      { id: "variables/test_derived", name: "Channel group", complexityScore: 41.5, functionsUsed: ["Case When", "Lowercase"] },
    ]);
    expect(notes).toEqual([]);
  });

  it('reads "-", an empty text and null as no description', () => {
    const { snapshot } = readSnapshot(cjaOutput());
    expect(snapshot.metrics.map((m) => m.description)).toEqual(["Completed orders", null]);
    expect(snapshot.dimensions.map((d) => d.description)).toEqual([null, null]);
    expect(snapshot.segments.map((s) => s.description)).toEqual([null, "People who used the app"]);
  });

  it("reads the fields of a segment and of a calculated metric", () => {
    const { snapshot } = readSnapshot(cjaOutput());
    expect(snapshot.segments[0]).toEqual({
      id: "s_test_1",
      name: "Returning visitors",
      description: null,
      tags: [],
      owner: "Test Owner B",
      created: "2021-06-01T09:00:00.000Z",
      modified: "2026-01-12T16:30:00.123Z",
      approved: false,
      sharedTo: 0,
      complexityScore: 12,
      functionsUsed: ["And", "Equals"],
      metricReferences: null,
    });
    expect(snapshot.segments[1]).toMatchObject({ owner: null, created: null, modified: null, tags: ["app"] });
    expect(snapshot.calculatedMetrics[0]).toMatchObject({
      id: "cm_test_1",
      name: "Conversion rate",
      owner: "Test Owner A",
      approved: true,
      sharedTo: 3,
      complexityScore: 22.5,
      tags: ["kpi"],
    });
  });

  it("reads tags written as a list, as a JSON list in text, and as a comma list", () => {
    const { snapshot } = readSnapshot(cjaOutput());
    expect(snapshot.dimensions[0]?.tags).toEqual(["web", "core"]);
    const flat = readSnapshot(cjaFlatOutput()).snapshot;
    expect(flat.segments[0]?.tags).toEqual(["loyalty", "web"]);
    expect(flat.calculatedMetrics[0]?.tags).toEqual([]);
  });

  it("reads the flat shape too: id, name, Yes and No, shared_to, and times with no zone", () => {
    const { snapshot } = readSnapshot(cjaFlatOutput());
    expect(snapshot.takenAt).toBe("2026-03-28T13:00:00.000Z");
    expect(snapshot.segments[0]).toMatchObject({
      id: "s_test_1",
      name: "Returning visitors",
      description: null,
      approved: false,
      sharedTo: null,
      created: "2021-06-01T09:00:00.000",
      modified: "2026-01-12T16:30:00.000",
    });
    expect(snapshot.calculatedMetrics[0]).toMatchObject({ id: "cm_test_1", owner: null, approved: true, sharedTo: 3 });
    expect(snapshot.derivedFields[0]).toEqual({
      id: "variables/test_derived",
      name: "Channel group",
      complexityScore: 41.5,
      functionsUsed: [],
    });
  });

  it("reads the functions a component uses, and counts the metrics a calculated metric is made of", () => {
    const { snapshot } = readSnapshot(cjaOutput());
    expect(snapshot.calculatedMetrics[0]).toMatchObject({ functionsUsed: ["Division", "Segment Filter"], metricReferences: 2 });
    expect(snapshot.segments[1]).toMatchObject({ functionsUsed: [], metricReferences: null });

    const flat = readSnapshot(cjaFlatOutput()).snapshot;
    expect(flat.calculatedMetrics[0]).toMatchObject({ functionsUsed: ["Division", "Segment Filter"], metricReferences: 2 });
    expect(flat.segments[0]).toMatchObject({ functionsUsed: [], metricReferences: null });
  });

  it('reads "-" and an empty text as metric references the file does not give, not as none', () => {
    for (const empty of ["-", "", " - "]) {
      const flat = cjaFlatOutput();
      firstRecord(flat, "calculated_metrics", "metrics").metric_references = empty;
      expect(readSnapshot(flat).snapshot.calculatedMetrics[0]?.metricReferences).toBeNull();
    }
  });

  it("counts every metric reference, also when there are more than the most tags it keeps", () => {
    const many = cjaOutput();
    ((many.calculated_metrics as Json).metrics as Json[])[0]!.metric_references = Array.from(
      { length: 75 },
      (_, index) => `metrics/test_${index}`,
    );
    expect(readSnapshot(many).snapshot.calculatedMetrics[0]?.metricReferences).toBe(75);
  });

  it("says when a list of tags or metric references has more than 50,000 entries, written as a list, a comma list or a JSON list in text", () => {
    const ways: Array<[string, (count: number) => unknown]> = [
      ["a list", (count) => names(count)],
      ["a comma list", (count) => names(count).join(",")],
      ["a JSON list in text", (count) => JSON.stringify(names(count))],
    ];
    for (const [way, write] of ways) {
      const tags = cjaOutput();
      firstRecord(tags, "segments", "segments").tags = write(50_001);
      expect(badMessage(tags), way).toBe(
        "This looks like cja_auto_sdr output, but segments.segments[0].tags has more than 50,000 entries.",
      );
      const references = cjaOutput();
      firstRecord(references, "calculated_metrics", "metrics").metric_references = write(50_001);
      expect(badMessage(references), way).toBe(
        "This looks like cja_auto_sdr output, but calculated_metrics.metrics[0].metric_references has more than 50,000 entries.",
      );

      const most = cjaOutput();
      firstRecord(most, "segments", "segments").tags = write(50_000);
      firstRecord(most, "calculated_metrics", "metrics").metric_references = write(50_000);
      const { snapshot } = readSnapshot(most);
      expect(snapshot.segments[0]?.tags, way).toEqual(names(50));
      expect(snapshot.calculatedMetrics[0]?.metricReferences, way).toBe(50_000);
    }
  });

  it("reads a comma list of 60 tags, and keeps the first 50", () => {
    const sixty = cjaOutput();
    const tags = Array.from({ length: 60 }, (_, index) => `tag ${index}`);
    firstRecord(sixty, "segments", "segments").tags = tags.join(", ");
    expect(readSnapshot(sixty).snapshot.segments[0]?.tags).toEqual(tags.slice(0, 50));
  });

  it("says when a share count is not a whole number of 0 or more, and reads 3.0 as 3", () => {
    for (const [key, value] of [
      ["shared_to_count", 3.5],
      ["shared_to_count", -1],
      ["shared_to", 0.5],
    ] as const) {
      const data = cjaOutput();
      const record = firstRecord(data, "segments", "segments");
      delete record.shared_to_count;
      record[key] = value;
      expect(badMessage(data), `${key} ${value}`).toBe(
        `This looks like cja_auto_sdr output, but segments.segments[0].${key} is not a whole number of 0 or more.`,
      );
    }
    for (const [written, count] of [
      ["3.0", 3],
      ["0", 0],
    ] as const) {
      const data = cjaOutput();
      firstRecord(data, "segments", "segments").shared_to_count = "COUNT";
      const reading = readFile("any-name.json", text(data).replace('"COUNT"', written));
      expect(reading.status === "read" && reading.item.kind === "snapshot" && reading.item.segments[0]?.sharedTo, written).toBe(count);
    }
  });

  it("says when the functions or the metric references are of the wrong type", () => {
    const functions = cjaOutput();
    ((functions.calculated_metrics as Json).metrics as Json[])[0]!.functions_used = 4;
    expect(readFile("a.json", text(functions))).toMatchObject({
      status: "bad",
      message: "This looks like cja_auto_sdr output, but calculated_metrics.metrics[0].functions_used is not a list or text.",
    });
    const references = cjaOutput();
    ((references.calculated_metrics as Json).metrics as Json[])[0]!.metric_references = ["metrics/test_orders", 7];
    expect(readFile("a.json", text(references))).toMatchObject({
      status: "bad",
      message: "This looks like cja_auto_sdr output, but calculated_metrics.metrics[0].metric_references[1] is not text.",
    });
  });

  it("reads a file with no segments, calculated metrics or derived fields", () => {
    const data = cjaOutput();
    data.segments = {};
    data.calculated_metrics = {};
    delete data.derived_fields;
    const { snapshot } = readSnapshot(data);
    expect(snapshot.segments).toEqual([]);
    expect(snapshot.calculatedMetrics).toEqual([]);
    expect(snapshot.derivedFields).toEqual([]);
    // An empty object is a family cja_auto_sdr did not collect, not a count of zero.
    expect(snapshot.holds).toEqual([]);
  });

  it("holds every family whose section has its list, also an empty one", () => {
    expect(readSnapshot(cjaOutput()).snapshot.holds).toEqual(["segments", "calculatedMetrics", "derivedFields"]);
    const empty = cjaOutput();
    empty.segments = { summary: {}, segments: [] };
    expect(readSnapshot(empty).snapshot.holds).toEqual(["segments", "calculatedMetrics", "derivedFields"]);
  });

  it("takes the families it holds from collected_components when the file has the list", () => {
    const data = cjaOutput();
    data.collected_components = ["metrics", "dimensions", "segments"];
    data.calculated_metrics = { summary: {}, metrics: [] };
    expect(readSnapshot(data).snapshot.holds).toEqual(["segments"]);
    // A list that is not of texts is not read, and the sections tell instead.
    data.collected_components = [7];
    expect(readSnapshot(data).snapshot.holds).toEqual(["segments", "calculatedMetrics", "derivedFields"]);
  });

  it("says so when the zone name after the time is one it does not know", () => {
    const data = cjaOutput();
    (data.metadata as Json)["Generated Date & timestamp and timezone"] = "2026-03-28 06:00:00 CST";
    const { snapshot, notes } = readSnapshot(data);
    expect(snapshot.takenAt).toBe("2026-03-28T06:00:00.000");
    expect(notes).toEqual(['The time zone "CST" is not one this page knows, so the snapshot time is used as the file writes it.']);
  });

  it("reads a time with a long zone name, as Windows writes it, and says so in the zone note", () => {
    const data = cjaOutput();
    (data.metadata as Json)["Generated Date & timestamp and timezone"] = "2026-03-28 06:00:00 Pacific Daylight Time";
    const { snapshot, notes } = readSnapshot(data);
    expect(snapshot.takenAt).toBe("2026-03-28T06:00:00.000");
    expect(notes).toEqual([
      'The time zone "Pacific Daylight Time" is not one this page knows, so the snapshot time is used as the file writes it.',
    ]);
  });

  it("keeps a date it cannot read as no date, and counts it in a note", () => {
    const data = cjaOutput();
    firstRecord(data, "segments", "segments").created = "last spring";
    const { snapshot, notes } = readSnapshot(data);
    expect(snapshot.segments[0]?.created).toBeNull();
    expect(notes).toEqual(["1 date could not be read and was left empty."]);
  });

  it("keeps the first row of a repeated ID, leaves the later rows out, and counts them in a note", () => {
    const data = cjaOutput();
    const metrics = data.metrics as Json[];
    metrics.push({ ...metrics[0]!, name: "Orders copy" }, { ...metrics[0]!, name: "Orders second copy" });
    const segments = (data.segments as Json).segments as Json[];
    segments.push({ ...segments[0]!, segment_name: "Segment copy", created: "last spring" });
    const { snapshot, notes } = readSnapshot(data);
    expect(snapshot.metrics.map((metric) => metric.id)).toEqual(["metrics/test_orders", "metrics/test_revenue"]);
    expect(snapshot.metrics[0]?.name).toBe("Orders");
    expect(snapshot.segments.map((segment) => segment.id)).toEqual(["s_test_1", "s_test_2"]);
    expect(snapshot.segments[0]?.name).toBe("Returning visitors");
    // The date of a row that is left out is not read, so it is not counted.
    expect(notes).toEqual(["3 rows repeat the ID of an earlier row and were left out."]);
  });

  it("cuts text that is too long", () => {
    const data = cjaOutput();
    firstRecord(data, "segments", "segments").segment_name = "n".repeat(5000);
    firstRecord(data, "segments", "segments").description = "d".repeat(50_000);
    (data.metadata as Json)["Data View Name"] = "v".repeat(9000);
    const { snapshot } = readSnapshot(data);
    expect(snapshot.segments[0]?.name).toHaveLength(300);
    expect(snapshot.segments[0]?.description).toHaveLength(2000);
    expect(snapshot.implementationName).toHaveLength(300);
  });

  it("gives no name, never the ID, to a component that has none", () => {
    const data = cjaOutput();
    delete firstRecord(data, "segments", "segments").segment_name;
    expect(readSnapshot(data).snapshot.segments[0]?.name).toBeNull();
  });

  describe("a file with a problem", () => {
    const cases: Array<[string, (data: Json) => void, string]> = [
      [
        "no data view ID",
        (d) => delete (d.metadata as Json)["Data View ID"],
        'This looks like cja_auto_sdr output, but metadata."Data View ID" is missing.',
      ],
      [
        "a data view ID that is not text",
        (d) => ((d.metadata as Json)["Data View ID"] = 42),
        'This looks like cja_auto_sdr output, but metadata."Data View ID" is not text.',
      ],
      [
        "no snapshot time",
        (d) => delete (d.metadata as Json)["Generated Date & timestamp and timezone"],
        "This looks like cja_auto_sdr output, but it has no time this page can read. The page takes the time from inside the file.",
      ],
      [
        "a snapshot time that is not a time",
        (d) => ((d.metadata as Json)["Generated Date & timestamp and timezone"] = "N/A"),
        "This looks like cja_auto_sdr output, but it has no time this page can read. The page takes the time from inside the file.",
      ],
      ["metrics that are not a list", (d) => (d.metrics = "none"), "This looks like cja_auto_sdr output, but metrics is not a list."],
      [
        "a metric that is not an object",
        (d) => ((d.metrics as unknown[])[1] = "Revenue"),
        "This looks like cja_auto_sdr output, but metrics[1] is not an object.",
      ],
      [
        "a dimension with no ID",
        (d) => delete (d.dimensions as Json[])[0]!.id,
        "This looks like cja_auto_sdr output, but dimensions[0].id is missing.",
      ],
      [
        "a name that is not text",
        (d) => ((d.dimensions as Json[])[1]!.name = { first: "x" }),
        "This looks like cja_auto_sdr output, but dimensions[1].name is not text.",
      ],
      [
        "a description that is not text",
        (d) => ((d.metrics as Json[])[0]!.description = 7),
        "This looks like cja_auto_sdr output, but metrics[0].description is not text.",
      ],
      [
        "segments that are not an object or a list",
        (d) => (d.segments = 12),
        "This looks like cja_auto_sdr output, but segments is not an object or a list.",
      ],
      [
        "a segment list that is not a list",
        (d) => ((d.segments as Json).segments = {}),
        "This looks like cja_auto_sdr output, but segments.segments is not a list.",
      ],
      [
        "a segment with no ID",
        (d) => delete firstRecord(d, "segments", "segments").segment_id,
        "This looks like cja_auto_sdr output, but segments.segments[0].segment_id is missing.",
      ],
      [
        "an owner that is not text",
        (d) => (firstRecord(d, "segments", "segments").owner = ["a"]),
        "This looks like cja_auto_sdr output, but segments.segments[0].owner is not text.",
      ],
      [
        "a created date that is not text",
        (d) => (firstRecord(d, "segments", "segments").created = 1_700_000_000),
        "This looks like cja_auto_sdr output, but segments.segments[0].created is not text.",
      ],
      [
        "tags that are not a list or text",
        (d) => (firstRecord(d, "segments", "segments").tags = 5),
        "This looks like cja_auto_sdr output, but segments.segments[0].tags is not a list or text.",
      ],
      [
        "a tag that is not text",
        (d) => (firstRecord(d, "segments", "segments").tags = ["a", 3]),
        "This looks like cja_auto_sdr output, but segments.segments[0].tags[1] is not text.",
      ],
      [
        "an approved flag that is not yes or no",
        (d) => (firstRecord(d, "segments", "segments").approved = "maybe"),
        "This looks like cja_auto_sdr output, but segments.segments[0].approved is not true, false, Yes or No.",
      ],
      [
        "a share count that is not a number",
        (d) => (firstRecord(d, "segments", "segments").shared_to_count = "many"),
        "This looks like cja_auto_sdr output, but segments.segments[0].shared_to_count is not a number.",
      ],
      [
        "a complexity score that is not a number",
        (d) => (firstRecord(d, "calculated_metrics", "metrics").complexity_score = "high"),
        "This looks like cja_auto_sdr output, but calculated_metrics.metrics[0].complexity_score is not a number.",
      ],
      [
        "a derived field with no ID",
        (d) => delete firstRecord(d, "derived_fields", "fields").component_id,
        "This looks like cja_auto_sdr output, but derived_fields.fields[0].component_id is missing.",
      ],
      [
        "an ID that is too long",
        (d) => ((d.metrics as Json[])[0]!.id = "x".repeat(600)),
        "This looks like cja_auto_sdr output, but metrics[0].id is longer than 512 characters.",
      ],
    ];
    it.each(cases)("%s", (_name, change, message) => {
      const data = cjaOutput();
      change(data);
      expect(badMessage(data)).toBe(message);
    });
  });
});

describe("cja_auto_sdr snapshots", () => {
  it("reads the data view, the time, the components and the inventories, as the JSON output gives them", () => {
    const { snapshot } = readSnapshot(cjaSnapshot());
    const output = readSnapshot(cjaOutput()).snapshot;
    expect(snapshot).toMatchObject({ platform: "cja", implementationId: "dv_test_one", implementationName: "Test data view" });
    expect(snapshot.takenAt).toBe("2026-03-28T13:00:00.000Z");
    expect(snapshot.dimensions).toEqual(output.dimensions);
    expect(snapshot.metrics).toEqual(output.metrics);
    expect(snapshot.segments).toEqual(output.segments);
    expect(snapshot.calculatedMetrics).toEqual(output.calculatedMetrics);
    // A snapshot has no derived fields list.
    expect(snapshot.derivedFields).toEqual([]);
  });

  it("reads a snapshot saved without inventories, with only dimensions and metrics", () => {
    const bare = cjaSnapshot();
    delete bare.segments_inventory;
    delete bare.calculated_metrics_inventory;
    bare.snapshot_version = "1.0";
    const { snapshot } = readSnapshot(bare);
    expect(snapshot.segments).toEqual([]);
    expect(snapshot.calculatedMetrics).toEqual([]);
    expect(snapshot.metrics).toHaveLength(2);
    expect(snapshot.holds).toEqual([]);
  });

  it("holds the inventories it has, and never derived fields", () => {
    expect(readSnapshot(cjaSnapshot()).snapshot.holds).toEqual(["segments", "calculatedMetrics"]);
  });

  it("says what is wrong with a snapshot, and where", () => {
    const noId = cjaSnapshot();
    delete noId.data_view_id;
    expect(badMessage(noId)).toBe("This looks like a cja_auto_sdr snapshot, but data_view_id is missing.");

    const noTime = cjaSnapshot();
    noTime.created_at = "yesterday";
    expect(badMessage(noTime)).toBe(
      "This looks like a cja_auto_sdr snapshot, but it has no time this page can read. The page takes the time from inside the file.",
    );

    const badSegment = cjaSnapshot();
    (badSegment.segments_inventory as Json[])[0]!.segment_id = 7;
    expect(badMessage(badSegment)).toBe("This looks like a cja_auto_sdr snapshot, but segments_inventory[0].segment_id is not text.");

    // A snapshot holds each inventory as a list, never as an object around one.
    for (const wrong of [{ segments: [] }, { error: true }, 7]) {
      const shaped = cjaSnapshot();
      shaped.segments_inventory = wrong;
      expect(badMessage(shaped)).toBe("This looks like a cja_auto_sdr snapshot, but segments_inventory is not a list.");
    }
  });

  it("reads an inventory of null as not collected, and keeps a time with no zone as the file writes it", () => {
    const snapshot = cjaSnapshot();
    snapshot.segments_inventory = null;
    snapshot.calculated_metrics_inventory = null;
    snapshot.created_at = "2026-03-28T13:00:00.000000";
    const read = readSnapshot(snapshot).snapshot;
    expect(read.segments).toEqual([]);
    expect(read.calculatedMetrics).toEqual([]);
    expect(read.holds).toEqual([]);
    expect(read.takenAt).toBe("2026-03-28T13:00:00.000");
  });
});
