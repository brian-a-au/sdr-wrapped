/**
 * The made-up year of one CJA data view, as twelve files in the shape of cja_auto_sdr JSON
 * output. The numbers are the ones on the mockup's cards.
 */
import { NameMaker } from "./names.ts";
import { deal, makeRandom, sum } from "./random.ts";
import {
  buildYear,
  check,
  dayTotals,
  DECEMBER,
  type Item,
  itemsAt,
  modifiedAt,
  OTHER_ZONE,
  plantedDays,
  topOf,
  type YearSpec,
  zonedDays,
} from "./year.ts";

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
const SHARED_TOP = { family: "segment", name: "Returning members, all regions", sharedTo: 31 } as const;
// The weekday is Tuesday. The busiest day, October 14, is a Wednesday.
const DAYS = { busiest: "2026-10-14", busiestCount: 9, weekday: 2, weekdayCount: 104 };

/**
 * How many components in the December snapshot use each function. Calculated metrics use the
 * first list, derived fields the second. Segments list no function. The most complex
 * component's four functions are part of these counts.
 */
const METRIC_FUNCTIONS: ReadonlyArray<readonly [string, number]> = [
  ["Division", 96],
  ["Segment Filter", 71],
  ["Conditional (If)", 48],
  ["Multiplication", 33],
  ["Addition", 27],
  ["Subtraction", 21],
  ["Rolling Window", 15],
  ["Column Sum", 11],
  ["Cumulative", 8],
];
const FIELD_FUNCTIONS: ReadonlyArray<readonly [string, number]> = [
  ["Case When", 17],
  ["Lookup", 12],
  ["Concatenate", 9],
  ["Regex Replace", 6],
  ["URL Parse", 4],
];

/** How many calculated metrics and derived fields in the December snapshot use a function, with a family left out where it is none. */
function byFamily(name: string): { calculatedMetric?: number; derivedField?: number } {
  const metric = METRIC_FUNCTIONS.find(([one]) => one === name)?.[1] ?? 0;
  const field = FIELD_FUNCTIONS.find(([one]) => one === name)?.[1] ?? 0;
  return { ...(metric > 0 && { calculatedMetric: metric }), ...(field > 0 && { derivedField: field }) };
}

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
    shared: { count: 143, top: SHARED_TOP },
    approved: [
      { family: "segment", approved: 112, changedThisYear: 88 },
      { family: "calculatedMetric", approved: 75, changedThisYear: 62 },
    ],
  },
  naming: {
    described: 389,
    tagged: 218,
    versionEndings: 12,
    styles: { spaces: 380, snake: 237, pascal: 190, kebab: 142 },
    tags: [
      ["kpi", 74],
      ["marketing", 52],
      ["web", 37],
      ["app", 29],
      ["finance", 24],
      ["core", 21],
      ["product", 18],
      ["exec", 14],
      ["legacy", 11],
      ["qa", 8],
    ],
  },
  days: DAYS,
};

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
  const fields = Array.from({ length: DERIVED_FIELDS }, (_, index) => ({
    component_id: `variables/sample_derived_${String(index + 1).padStart(2, "0")}`,
    component_name: names.next("spaces"),
    complexity_score: random.int(100, 800) / 10,
  }));
  const fieldFunctions = deal(random.shuffle(fields), FIELD_FUNCTIONS);
  const derivedFields = fields.map((field) => ({ ...field, functions_used: fieldFunctions.get(field) ?? [] }));

  // What a calculated metric is made of stays the same all year. It uses metrics that are there all year.
  // The metrics in the December snapshot get the functions of the spec, one or two each. The most
  // complex one keeps its own four, and the others get one less of each of those.
  const metrics = items.filter((item) => item.family === "calculatedMetric");
  const top = metrics.find((item) => item.name === TOP.name);
  if (!top || top.last !== DECEMBER) throw new Error("The most complex calculated metric is not in the December snapshot.");
  const metricFunctions = deal(
    random.shuffle(metrics.filter((item) => item.last === DECEMBER && item !== top)),
    METRIC_FUNCTIONS.map(([name, count]) => [name, TOP_FUNCTIONS.includes(name) ? count - 1 : count] as const),
  );
  const steadyMetrics = items.filter((item) => item.family === "metric" && item.first === 0 && item.last === DECEMBER).map(id);
  const formulas = new Map<Item, { functions_used: string[]; metric_references: string[] }>();
  for (const item of metrics) {
    formulas.set(item, {
      functions_used:
        item === top
          ? TOP_FUNCTIONS
          : (metricFunctions.get(item) ?? random.shuffle(METRIC_FUNCTIONS.map(([name]) => name)).slice(0, random.int(1, 2))),
      metric_references: random.shuffle(steadyMetrics).slice(0, item === top ? TOP_METRIC_REFERENCES : random.int(1, 2)),
    });
  }
  const metricLists = metrics.filter((item) => item.last === DECEMBER).map((item) => formulas.get(item)?.functions_used ?? []);
  const fieldLists = derivedFields.map((field) => field.functions_used);
  const functionLists = [...metricLists, ...fieldLists];
  const functions = [...METRIC_FUNCTIONS, ...FIELD_FUNCTIONS];
  for (const [name, count] of functions) {
    check(`components that use ${name} in December`, functionLists.filter((list) => list.includes(name)).length, count);
    // Each family on its own too, since the favorite function card names the families its favorite is in.
    const using = byFamily(name);
    check(
      `calculated metrics that use ${name} in December`,
      metricLists.filter((list) => list.includes(name)).length,
      using.calculatedMetric ?? 0,
    );
    check(`derived fields that use ${name} in December`, fieldLists.filter((list) => list.includes(name)).length, using.derivedField ?? 0);
  }
  check("functions in use in December", new Set(functionLists.flat()).size, functions.length);
  const [favorite] = topOf(functions, 1);
  if (!favorite) throw new Error("No function is in use in December.");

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
  const approvals = dated.approved ?? [];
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
    /** Everyone who created a segment or calculated metric in the year, and what they created, shown or not. */
    topBuilders: { owners: dated.builders.length, created: sum(dated.builders.map(([, created]) => created)) },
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
    /** The functions in the December snapshot, by how many components use each. */
    functions: {
      families: ["calculatedMetric", "derivedField"],
      inUse: functions.length,
      top: topOf(functions, 5),
      /** The first function, with how many components of each family use it. A family that does not use it is left out. */
      favorite: { name: favorite.name, byFamily: byFamily(favorite.name) },
    },
    /** The tags in the December snapshot, over dimensions, metrics, segments and calculated metrics. */
    tags: { tagged: naming.tagged, different: naming.tags.length, top: topOf(naming.tags, 5) },
    /** Segments and calculated metrics in the December snapshot. */
    shared: {
      families: ["segment", "calculatedMetric"],
      shared: dated.shared?.count,
      top: { kind: SHARED_TOP.family, name: SHARED_TOP.name, count: SHARED_TOP.sharedTo },
    },
    /**
     * Segments and calculated metrics in the December snapshot. Every one of them says yes or no.
     * `changedThisYear` counts the approved ones created or edited in the year, each once.
     */
    approved: {
      families: ["segment", "calculatedMetric"],
      approved: sum(approvals.map(({ approved }) => approved)),
      saying: builtInDecember,
      byFamily: Object.fromEntries(approvals.map(({ family, approved }) => [family, approved])),
      changedThisYear: sum(approvals.map(({ changedThisYear }) => changedThisYear)),
    },
    ...plantedDays(DAYS, ["segment", "calculatedMetric"], MONTH_NAMES),
    ...dayTotals(items, CJA_YEAR),
    /**
     * The first rule of the archetype table that the year meets: 8 or more functions in use, and
     * a complexity score of 80 or more. The highest score in December is on a component nobody
     * touched this year. The most complex card's own score, 94, is above 80 as well.
     */
    archetype: {
      label: "The architect",
      functionsInUse: functions.length,
      highestComplexityScore: dated.complexity?.untouchedScore,
    },
    /** The busiest day, the favorite weekday and the busiest month, cut in a zone ahead of UTC where the days move. */
    zoned: zonedDays(items, CJA_YEAR, OTHER_ZONE),
  };
  return { files, expected, componentsByMonth };
}
