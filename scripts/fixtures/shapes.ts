/**
 * A small, quiet, made-up year of one CJA data view, with the shapes that real files showed and
 * the big sample does not have:
 *
 * - calculated metrics with modified dates and no created dates, beside segments with both;
 * - JSON output and a snapshot of one day, where the snapshot holds no derived fields;
 * - an owner whose name is an ID, long tags, long names in capitals and a name two components share;
 * - a dash that stands alone in the name of the data view;
 * - one approved segment, and no change in many months.
 *
 * Every value is made up. The page never loads these files: only the tests read them.
 */
const SHAPES_DATA_VIEW = { id: "dv_sdrwrapped_shapes_cja", name: "Shapes Market - Test" };

const ID_OWNER = "00000000-0000-4000-8000-000000000001";
const LONG_TAG = "Reviewed by the analytics team";
const REPEATED = "CAMPAIGN TRACKING CODE";
const SECOND = "PAGE DETAIL";

interface Dates {
  created?: string;
  modified: string;
}

const plain = (id: string, name: string, tags: string[] = []) => ({
  id,
  name,
  type: "string",
  description: "-",
  tags: JSON.stringify(tags),
});

const segment = (number: number, name: string, owner: string, dates: Dates, approved = false) => ({
  segment_id: `s_shapes_${number}`,
  segment_name: name,
  description: "",
  owner,
  approved,
  tags: number <= 2 ? [LONG_TAG] : [],
  created: dates.created,
  modified: dates.modified,
  shared_to_count: 0,
  complexity_score: 10 * number,
  functions_used: ["Container"],
});

const metric = (number: number, name: string, modified: string) => ({
  metric_id: `cm_shapes_${number}`,
  metric_name: name,
  description: "",
  owner: "Ana P.",
  approved: false,
  tags: [],
  // No created date, as cja_auto_sdr can write them.
  created: "",
  modified,
  shared_to_count: 0,
  complexity_score: 5,
  functions_used: ["Division"],
  metric_references: [],
});

const MARCH_DIMENSIONS = [plain("variables/one", "Page name"), plain("variables/two", "Site section")];
const DECEMBER_DIMENSIONS = [
  ...MARCH_DIMENSIONS,
  plain("variables/three", REPEATED),
  plain("variables/four", REPEATED),
  plain("variables/five", SECOND),
];
const METRICS = [plain("metrics/one", "Orders")];

const OLD = segment(1, "Members", "Ana P.", { created: "2023-02-01T10:00:00Z", modified: "2024-05-06T10:00:00Z" });
const SEGMENTS = [
  OLD,
  segment(2, "New visitors", ID_OWNER, { created: "2026-04-14T10:00:00Z", modified: "2026-04-14T10:00:00Z" }, true),
  segment(3, "Late buyers", ID_OWNER, { created: "2026-04-15T10:00:00Z", modified: "2026-04-15T10:00:00Z" }),
  segment(4, "Weekend visits", "Ana P.", { created: "2026-08-04T10:00:00Z", modified: "2026-08-04T10:00:00Z" }),
];
const CALCULATED_METRICS = [
  metric(1, "Orders per visit", "2026-04-16T10:00:00Z"),
  metric(2, "Units per order", "2026-10-06T10:00:00Z"),
  metric(3, "Old rate", "2024-10-06T10:00:00Z"),
];
const DERIVED_FIELDS = [
  { component_id: "derived_one", component_name: "Channel group", description: "", functions_used: ["Case When"], complexity_score: 20 },
];

/** The JSON output of cja_auto_sdr, at a local time in UTC. */
function output(time: string, dimensions: object[], segments: object[], calculatedMetrics: object[]) {
  return {
    metadata: {
      "Generated Date & timestamp and timezone": time,
      "Data View Name": SHAPES_DATA_VIEW.name,
      "Data View ID": SHAPES_DATA_VIEW.id,
    },
    data_view: SHAPES_DATA_VIEW,
    metrics: METRICS,
    dimensions,
    data_quality: [],
    derived_fields: { summary: {}, fields: DERIVED_FIELDS },
    calculated_metrics: { summary: {}, metrics: calculatedMetrics },
    segments: { summary: {}, segments },
  };
}

export function shapeFiles() {
  const [oldRate] = CALCULATED_METRICS.slice(-1);
  const march = output("2026-03-05 14:00:00 UTC", MARCH_DIMENSIONS, [OLD], [oldRate ?? {}]);
  const december = output("2026-12-15 14:00:00 UTC", DECEMBER_DIMENSIONS, SEGMENTS, CALCULATED_METRICS);
  // Saved two minutes after the JSON output, so it is the newest file of the year.
  const snapshot = {
    snapshot_version: "2.0",
    created_at: "2026-12-15T14:02:00.000000+00:00",
    data_view_id: SHAPES_DATA_VIEW.id,
    data_view_name: SHAPES_DATA_VIEW.name,
    owner: "Ana P.",
    description: "",
    metrics: METRICS,
    dimensions: DECEMBER_DIMENSIONS,
    metadata: { tool_version: "1.0.0" },
    calculated_metrics_inventory: CALCULATED_METRICS,
    segments_inventory: SEGMENTS,
  };
  const files: Array<[string, string]> = [
    ["shapes/shapes-sdr-2026-03.json", march],
    ["shapes/shapes-sdr-2026-12.json", december],
    ["shapes/shapes-snapshot-2026-12.json", snapshot],
  ].map(([file, content]) => [file as string, `${JSON.stringify(content)}\n`]);
  const expected = {
    implementation: { platform: "cja", ...SHAPES_DATA_VIEW },
    year: 2026,
    snapshots: 3,
    /** Segments give created dates. Calculated metrics give modified dates only. */
    segmentsCreated: 3,
    calculatedMetricsChanged: 2,
    /** Three segments and two calculated metrics: three of the five in April, and no other month with more than one. */
    busiestMonth: { name: "April", count: 3, total: 5 },
    /** The functions of the JSON output. The snapshot of the same day has no derived field, so it has one function less. */
    functionsInUse: 3,
    owners: [
      { name: ID_OWNER, created: 2, shown: "Builder 1" },
      { name: "Ana P.", created: 1, shown: "Ana P." },
    ],
    tag: { name: LONG_TAG, components: 2 },
    fields: { march: 3, december: 6, added: 3, removed: 0, newest: [REPEATED, SECOND] },
    approved: 1,
  };
  return { files, expected };
}
