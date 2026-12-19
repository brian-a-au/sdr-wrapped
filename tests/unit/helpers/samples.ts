/**
 * Small made-up files for the reader tests, one per kind. Every name, owner and ID here is
 * invented. Each function returns a fresh object, so a test can change its copy.
 */

type Json = Record<string, unknown>;

/** cja_auto_sdr JSON output, in the shape its inventory objects write (segment_id, metric_id, component_id). */
export function cjaOutput(): Json {
  return {
    metadata: {
      "Generated Date & timestamp and timezone": "2026-03-28 06:00:00 PDT",
      "Data View ID": "dv_test_one",
      "Data View Name": "Test data view",
      "Total Metrics": 2,
      "Total Dimensions": 2,
    },
    data_view: {},
    metrics: [
      { id: "metrics/test_orders", name: "Orders", description: "Completed orders", type: "int" },
      { id: "metrics/test_revenue", name: "Revenue", description: "-", type: "currency" },
    ],
    dimensions: [
      { id: "variables/test_page", name: "Page name", description: null, type: "string", tags: '["web", "core"]' },
      { id: "variables/test_channel", name: "marketing_channel", description: "", type: "string" },
    ],
    data_quality: [],
    derived_fields: {
      summary: { total_derived_fields: 1 },
      fields: [
        {
          component_id: "variables/test_derived",
          component_name: "Channel group",
          description: "",
          complexity_score: 41.5,
          functions_used: ["Case When", "Lowercase"],
        },
      ],
    },
    calculated_metrics: {
      summary: { total_calculated_metrics: 1 },
      metrics: [
        {
          metric_id: "cm_test_1",
          metric_name: "Conversion rate",
          description: "Orders per visit",
          owner: "Test Owner A",
          owner_id: "owner-a",
          approved: true,
          favorite: false,
          tags: ["kpi"],
          created: "2026-02-03T10:15:00Z",
          modified: "2026-02-03T10:15:00Z",
          shares: [],
          shared_to_count: 3,
          complexity_score: 22.5,
          functions_used: ["Division", "Segment Filter"],
          metric_references: ["metrics/test_orders", "metrics/test_visits", "metrics/test_orders"],
        },
      ],
    },
    segments: {
      summary: { total_segments: 2 },
      segments: [
        {
          segment_id: "s_test_1",
          segment_name: "Returning visitors",
          description: "",
          owner: "Test Owner B",
          owner_id: "owner-b",
          approved: false,
          favorite: false,
          tags: [],
          created: "2021-06-01T09:00:00+00:00",
          modified: "2026-01-12T16:30:00.123456+00:00",
          shares: [],
          shared_to_count: 0,
          complexity_score: 12,
          functions_used: ["And", "Equals"],
        },
        {
          segment_id: "s_test_2",
          segment_name: "Mobile app users",
          description: "People who used the app",
          owner: "",
          owner_id: "",
          approved: false,
          favorite: false,
          tags: ["app"],
          created: "",
          modified: "",
          shares: [],
          shared_to_count: 0,
          complexity_score: 8.25,
        },
      ],
    },
  };
}

/** The same data view in the flat shape, which cja_auto_sdr writes when it has only the sheet rows (id, name, "-" for none). */
export function cjaFlatOutput(): Json {
  const data = cjaOutput();
  data.metadata = { "Generation Timestamp": "2026-03-28T13:00:00Z", "Data View ID": "dv_test_one", "Data View Name": "Test data view" };
  data.segments = {
    segments: [
      {
        name: "Returning visitors",
        id: "s_test_1",
        description: "-",
        owner: "Test Owner B",
        approved: "No",
        tags: "loyalty, web",
        complexity_score: 12,
        functions_used: "-",
        created: "2021-06-01 09:00",
        modified: "2026-01-12 16:30",
        shared_to: "-",
      },
    ],
  };
  data.calculated_metrics = {
    metrics: [
      {
        name: "Conversion rate",
        id: "cm_test_1",
        description: "Orders per visit",
        owner: "-",
        approved: "Yes",
        tags: "-",
        complexity_score: 22.5,
        functions_used: "Division, Segment Filter",
        metric_references: "metrics/test_orders, metrics/test_visits",
        created: "2026-02-03 10:15",
        modified: "2026-02-03 10:15",
        shared_to: 3,
      },
    ],
  };
  data.derived_fields = { fields: [{ id: "variables/test_derived", name: "Channel group", complexity_score: 41.5 }] };
  return data;
}

/** An aa_auto_sdr snapshot. */
export function aaSnapshot(): Json {
  return {
    schema: "aa-sdr-snapshot/v4",
    rsid: "testsuiteone",
    captured_at: "2026-03-28T06:00:00+00:00",
    tool_version: "1.21.5",
    collected_components: ["calculated_metrics", "classifications", "dimensions", "metrics", "segments", "virtual_report_suites"],
    degraded_components: [],
    partial_components: {},
    quality: null,
    components: {
      report_suite: { rsid: "testsuiteone", name: "Test report suite", timezone: "UTC", currency: "USD", parent_rsid: null },
      dimensions: [
        {
          id: "variables/evar1",
          name: "Campaign",
          type: "string",
          category: null,
          parent: "",
          pathable: false,
          description: "Tracking code",
          tags: [],
          extra: {},
        },
        {
          id: "variables/prop1",
          name: "page_type",
          type: "string",
          category: null,
          parent: "",
          pathable: true,
          description: null,
          tags: ["web"],
          extra: {},
        },
      ],
      metrics: [
        {
          id: "metrics/event1",
          name: "Sign ups",
          type: "int",
          category: null,
          precision: 0,
          segmentable: true,
          description: null,
          tags: [],
          extra: {},
        },
      ],
      segments: [
        {
          id: "s300000000_test1",
          name: "Paid search visits",
          description: "Visits from paid search",
          rsid: "testsuiteone",
          owner_id: 700001,
          definition: {},
          compatibility: {},
          tags: [{ id: 1, name: "marketing" }],
          created: "2025-11-02T08:00:00Z",
          modified: "2026-02-20T12:00:00Z",
          extra: {},
        },
      ],
      calculated_metrics: [
        {
          id: "cm300000000_test1",
          name: "Sign up rate",
          description: null,
          rsid: "testsuiteone",
          owner_id: null,
          polarity: "positive",
          precision: 2,
          type: "percent",
          definition: {},
          tags: [],
          categories: [],
          extra: {},
        },
      ],
      virtual_report_suites: [],
      classifications: [],
    },
  };
}

/** sdr-grader JSON output, schema version 1. */
export function graderOutput(): Json {
  return {
    schema_version: 1,
    id: "SDR-2026-0328-TEST",
    instance_name: "Test data view",
    instance_id: "dv_test_one",
    grade: "B-",
    overall_pct: 81,
    components_evaluated: 7,
    components_skipped: 0,
    components_skipped_reason: null,
    adapter: { platform: "CJA", tool: "cja_auto_sdr", version: "3.15.0" },
    rubric: { pack: "default", version: "2.0" },
    generated_at: "2026-03-28T13:00:00Z",
    generated_at_source: "snapshot",
    tldr_html: "<b>Made-up summary</b>",
    categories: [
      { name: "Governance", pct: 70, grade: "C" },
      { name: "Naming consistency", pct: 90, grade: "A-" },
    ],
    remediations: [],
    findings: [
      { id: "TEST-001", severity: "high", category: "Governance", title: "Components without an owner", body: [], actions: [] },
      { id: "TEST-002", severity: "low", category: "Naming consistency", title: "Mixed separators", body: [], actions: [] },
    ],
    methodology: { paragraphs: [], skipped: [] },
    distribution: null,
    tool_version: "1.3.0",
    tool_url: "https://github.com/brian-a-au/sdr-grader",
  };
}

/** The file's text, as the page gets it from a dropped file. */
export function text(data: unknown): string {
  return JSON.stringify(data);
}

/**
 * aa_auto_sdr JSON output: what `aa_auto_sdr <rsid> --format json` writes. It holds the same
 * components as a snapshot, at the top level, with no schema field.
 */
export function aaOutput(): Json {
  const snapshot = aaSnapshot();
  return {
    report_suite: { rsid: "testsuiteone", name: "Test report suite", timezone: "UTC", currency: "USD", parent_rsid: null },
    captured_at: snapshot.captured_at,
    tool_version: snapshot.tool_version,
    collected_components: snapshot.collected_components,
    coverage: { families: [], quality: { state: "skipped" } },
    fetch_status: {},
    quality: null,
    references: { segments: [], calculated_metrics: [], virtual_report_suites: [] },
    classifications: [],
    virtual_report_suites: [],
    ...(snapshot.components as Json),
  };
}

/**
 * A cja_auto_sdr snapshot, as `--snapshot` saves it with --include-segments and --include-calculated:
 * the data view at the top level, and the inventories as lists.
 */
export function cjaSnapshot(): Json {
  const output = cjaOutput();
  return {
    snapshot_version: "2.0",
    created_at: "2026-03-28T13:00:00.000000+00:00",
    data_view_id: "dv_test_one",
    data_view_name: "Test data view",
    owner: "Test Owner A",
    description: "",
    metrics: output.metrics,
    dimensions: output.dimensions,
    metadata: { tool_version: "1.0.0", metrics_count: 2, dimensions_count: 2 },
    calculated_metrics_inventory: (output.calculated_metrics as Json).metrics,
    segments_inventory: (output.segments as Json).segments,
  };
}
