/**
 * The made-up year of one CJA data view, as twelve files in the shape of cja_auto_sdr JSON
 * output. The numbers are the ones on the mockup's cards.
 */
import { NameMaker } from "./names.ts";
import { makeRandom, sum } from "./random.ts";
import { buildYear, DECEMBER, type Item, itemsAt, modifiedAt, type YearSpec } from "./year.ts";

export const CJA_YEAR = 2026;
export const CJA_DATA_VIEW = { id: "dv_sdrwrapped_sample_cja", name: "Sample CJA data view" };

const OLDEST = {
  family: "segment",
  name: "Visits from the old mobile app",
  created: "2017-05-09T15:12:44Z",
  modified: "2019-03-14T10:41:07Z",
} as const;
const TOP = { family: "calculatedMetric", name: "Checkout funnel, multi-touch", score: 94, month: 9 } as const;
const TOP_FUNCTIONS = ["Segment Filter", "Conditional (If)", "Division", "Rolling Window"];
const TOP_METRIC_REFERENCES = 6;
const NEWEST = ["Loyalty tier", "Return reason", "App version"];
const DERIVED_FIELDS = 24;

const SPEC: YearSpec = {
  seed: 2026_01,
  year: CJA_YEAR,
  plain: [
    {
      family: "dimension",
      january: 201,
      addedByMonth: [0, 4, 5, 4, 4, 3, 2, 4, 8, 1, 1, 1],
      removedByMonth: [0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0],
      named: [
        { month: 9, name: "App version" },
        { month: 10, name: "Return reason" },
        { month: 11, name: "Loyalty tier" },
      ],
    },
    {
      family: "metric",
      january: 86,
      addedByMonth: [0, 2, 3, 2, 3, 2, 1, 1, 1, 0, 0, 0],
      removedByMonth: [0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0],
    },
  ],
  dated: {
    groups: [
      { family: "segment", edited: 262, removed: 20, untouched: 38, created: 96 },
      { family: "calculatedMetric", edited: 150, removed: 10, untouched: 20, created: 52 },
    ],
    createdByMonth: [7, 9, 14, 11, 12, 9, 5, 8, 17, 21, 18, 17],
    editedByMonth: [23, 25, 38, 33, 35, 27, 17, 23, 45, 50, 48, 48],
    removedByMonth: [0, 3, 2, 3, 3, 2, 3, 3, 2, 3, 3, 3],
    builders: [
      ["Ana P.", 42],
      ["Marcus L.", 31],
      ["Priya S.", 19],
      ["Jonas W.", 16],
      ["Mei T.", 14],
      ["Omar K.", 11],
      ["Lena F.", 9],
      ["Tomas R.", 6],
    ],
    otherOwners: ["Ines D.", "Hugo B."],
    oldest: OLDEST,
    oldestOtherModified: "2019-06-01T00:00:00Z",
    complexity: { top: TOP, highestOther: 89, untouchedScore: 97 },
  },
  naming: { described: 389, tagged: 218, versionEndings: 12, styles: { spaces: 380, snake: 237, pascal: 190, kebab: 142 } },
};

const FUNCTIONS = [
  "Division",
  "Multiplication",
  "Addition",
  "Subtraction",
  "Segment Filter",
  "Conditional (If)",
  "Column Sum",
  "Cumulative",
];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** The snapshot is taken at 06:00 Pacific on the 28th. Pacific time is PDT from March to October. */
function snapshotTime(month: number): { local: string; utc: string } {
  const summer = month >= 2 && month <= 9;
  const day = `${CJA_YEAR}-${String(month + 1).padStart(2, "0")}-28`;
  return { local: `${day} 06:00:00 ${summer ? "PDT" : "PST"}`, utc: `${day}T${summer ? "13" : "14"}:00:00.000Z` };
}

function id(item: Item): string {
  const serial = String(item.serial).padStart(4, "0");
  switch (item.family) {
    case "dimension":
      return `variables/sample_dimension_${serial}`;
    case "metric":
      return `metrics/sample_metric_${serial}`;
    case "segment":
      return `s_sample_${serial}`;
    case "calculatedMetric":
      return `cm_sample_${serial}`;
  }
}

export interface CjaYear {
  files: Array<[path: string, content: string]>;
  expected: Record<string, unknown>;
  /** How many components each snapshot has, for the grade files. */
  componentsByMonth: number[];
}

export function cjaYear(): CjaYear {
  const items = buildYear(SPEC);
  const random = makeRandom(SPEC.seed + 1);

  // Derived fields stay the same all year. Their scores are below the top score.
  const names = new NameMaker(random);
  const derivedFields = Array.from({ length: DERIVED_FIELDS }, (_, index) => ({
    component_id: `variables/sample_derived_${String(index + 1).padStart(2, "0")}`,
    component_name: names.next("spaces"),
    complexity_score: random.int(100, 800) / 10,
  }));

  // What a calculated metric is made of stays the same all year. It uses metrics that are there all year.
  const steadyMetrics = items.filter((item) => item.family === "metric" && item.first === 0 && item.last === DECEMBER).map(id);
  const formulas = new Map<Item, { functions_used: string[]; metric_references: string[] }>();
  for (const item of items) {
    if (item.family !== "calculatedMetric") continue;
    const top = item.name === TOP.name;
    formulas.set(item, {
      functions_used: top ? TOP_FUNCTIONS : random.shuffle(FUNCTIONS).slice(0, random.int(1, 2)),
      metric_references: random.shuffle(steadyMetrics).slice(0, top ? TOP_METRIC_REFERENCES : random.int(1, 2)),
    });
  }

  const plain = (item: Item) => ({
    id: id(item),
    name: item.name,
    type: item.family === "metric" ? "int" : "string",
    description: item.description ?? "-",
    // cja_auto_sdr writes the tags of a dimension or a metric as a JSON list inside a text.
    tags: JSON.stringify(item.tags),
  });
  const built = (item: Item, month: number, idKey: string, nameKey: string) => {
    if (!item.dates) throw new Error(`${item.name} has no dates.`);
    return {
      [idKey]: id(item),
      [nameKey]: item.name,
      description: item.description ?? "",
      owner: item.dates.owner,
      approved: item.dates.approved,
      tags: item.tags,
      created: item.dates.created,
      modified: modifiedAt(item.dates, month),
      shared_to_count: item.dates.sharedTo,
      complexity_score: item.dates.complexity,
    };
  };

  const files: Array<[string, string]> = [];
  const snapshotTimes: string[] = [];
  const componentsByMonth: number[] = [];
  const sizes: Array<{ dimensions: number; metrics: number; segments: number; calculatedMetrics: number }> = [];
  for (let month = 0; month <= DECEMBER; month += 1) {
    const time = snapshotTime(month);
    const [dimensions, metrics, segments, calculatedMetrics] = (["dimension", "metric", "segment", "calculatedMetric"] as const).map(
      (family) => itemsAt(items, month, family),
    ) as [Item[], Item[], Item[], Item[]];
    const output = {
      metadata: {
        "Generated Date & timestamp and timezone": time.local,
        "Data View Name": CJA_DATA_VIEW.name,
        "Data View ID": CJA_DATA_VIEW.id,
      },
      data_view: { id: CJA_DATA_VIEW.id, name: CJA_DATA_VIEW.name },
      metrics: metrics.map(plain),
      dimensions: dimensions.map(plain),
      data_quality: [],
      derived_fields: { summary: {}, fields: derivedFields },
      calculated_metrics: {
        summary: {},
        metrics: calculatedMetrics.map((item) => ({ ...built(item, month, "metric_id", "metric_name"), ...formulas.get(item) })),
      },
      segments: { summary: {}, segments: segments.map((item) => built(item, month, "segment_id", "segment_name")) },
    };
    files.push([`cja/cja-sdr-${CJA_YEAR}-${String(month + 1).padStart(2, "0")}.json`, `${JSON.stringify(output)}\n`]);
    snapshotTimes.push(time.utc);
    sizes.push({
      dimensions: dimensions.length,
      metrics: metrics.length,
      segments: segments.length,
      calculatedMetrics: calculatedMetrics.length,
    });
    componentsByMonth.push(dimensions.length + metrics.length + segments.length + calculatedMetrics.length + DERIVED_FIELDS);
  }

  const { dated, naming } = SPEC;
  const activityByMonth = dated.createdByMonth.map((count, month) => count + (dated.editedByMonth[month] ?? 0));
  const busiest = activityByMonth.indexOf(Math.max(...activityByMonth));
  const quietest = activityByMonth.indexOf(Math.min(...activityByMonth));
  const first = sizes[0];
  const last = sizes[DECEMBER];
  if (!first || !last) throw new Error("The year has no snapshots.");
  const builtInJanuary = first.segments + first.calculatedMetrics;
  const builtInDecember = last.segments + last.calculatedMetrics;
  const fieldsInJanuary = first.dimensions + first.metrics;
  const fieldsInDecember = last.dimensions + last.metrics;
  const namesInDecember = builtInDecember + fieldsInDecember;

  const expected = {
    implementation: { platform: "cja", ...CJA_DATA_VIEW },
    year: CJA_YEAR,
    snapshots: files.length,
    snapshotTimes,
    january: first,
    december: last,
    /** Segments and calculated metrics. */
    built: {
      created: sum(dated.createdByMonth),
      edited: sum(dated.editedByMonth),
      removed: sum(dated.removedByMonth),
      january: builtInJanuary,
      december: builtInDecember,
      change: builtInDecember - builtInJanuary,
      createdByMonth: dated.createdByMonth,
      editedByMonth: dated.editedByMonth,
      activityByMonth,
      busiestMonth: { month: busiest + 1, name: MONTH_NAMES[busiest], count: activityByMonth[busiest] },
      quietestMonth: { month: quietest + 1, name: MONTH_NAMES[quietest], count: activityByMonth[quietest] },
    },
    builders: dated.builders.map(([name, created]) => ({ name, created })),
    oldest: { kind: "segment", name: OLDEST.name, created: OLDEST.created, lastChanged: OLDEST.modified },
    mostComplex: {
      kind: "calculatedMetric",
      name: TOP.name,
      score: TOP.score,
      functions: TOP_FUNCTIONS,
      metricReferences: TOP_METRIC_REFERENCES,
      higherScoreNotTouchedThisYear: dated.complexity?.untouchedScore,
    },
    /** Dimensions and metrics. */
    fields: {
      january: fieldsInJanuary,
      december: fieldsInDecember,
      added: sum(SPEC.plain.flatMap((family) => family.addedByMonth)),
      removed: sum(SPEC.plain.flatMap((family) => family.removedByMonth)),
      newest: NEWEST,
    },
    /** The names in the December snapshot: dimensions, metrics, segments and calculated metrics. */
    naming: {
      names: namesInDecember,
      described: naming.described,
      describedPercent: Math.round((100 * naming.described) / namesInDecember),
      tagged: naming.tagged,
      taggedPercent: Math.round((100 * naming.tagged) / namesInDecember),
      versionEndings: naming.versionEndings,
      styles: naming.styles,
      /** All four styles are used often enough to count, and three of them have a separator. */
      stylesInUse: 4,
      separatorsInUse: 3,
      label: "Chaotic Neutral",
    },
    derivedFields: DERIVED_FIELDS,
  };
  return { files, expected, componentsByMonth };
}
