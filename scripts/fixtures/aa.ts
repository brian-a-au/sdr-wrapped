/**
 * The made-up year of one Adobe Analytics report suite, as twelve aa_auto_sdr snapshot files.
 * Its numbers differ from the CJA year on purpose, so a card that mixes the two up is caught.
 *
 * AA files have no owner names, only numbers, and no complexity scores. Calculated metrics
 * carry no dates.
 */
import { makeRandom, sum } from "./random.ts";
import { buildYear, DECEMBER, type Item, itemsAt, modifiedAt, type YearSpec } from "./year.ts";

const AA_YEAR = 2026;
const AA_REPORT_SUITE = { id: "sdrwrappedsampleaa", name: "Sample AA report suite" };

const OLDEST = {
  family: "segment",
  name: "Visits from the retired kiosk",
  created: "2016-11-02T09:30:12Z",
  modified: "2018-06-05T14:22:51Z",
} as const;
const NEWEST = ["Subscription plan", "Delivery method"];
const OWNERS: ReadonlyArray<readonly [number, number]> = [
  [900101, 14],
  [900102, 9],
  [900103, 6],
  [900104, 4],
  [900105, 3],
];

const SPEC: YearSpec = {
  seed: 2026_02,
  year: AA_YEAR,
  plain: [
    {
      family: "dimension",
      january: 112,
      addedByMonth: [0, 1, 2, 2, 1, 2, 1, 1, 2, 1, 1, 1],
      removedByMonth: [0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0],
      named: [
        { month: 10, name: "Delivery method" },
        { month: 11, name: "Subscription plan" },
      ],
    },
    {
      family: "metric",
      january: 52,
      addedByMonth: [0, 1, 1, 0, 1, 0, 0, 1, 1, 1, 0, 0],
      removedByMonth: [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    },
    {
      family: "calculatedMetric",
      january: 48,
      addedByMonth: [0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1],
      removedByMonth: [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0],
    },
  ],
  dated: {
    groups: [{ family: "segment", edited: 95, removed: 6, untouched: 59, created: 36 }],
    createdByMonth: [2, 3, 4, 3, 2, 3, 1, 2, 5, 4, 4, 3],
    editedByMonth: [6, 7, 9, 8, 8, 7, 4, 6, 12, 9, 9, 10],
    removedByMonth: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1],
    builders: OWNERS,
    otherOwners: [900106, 900107],
    oldest: OLDEST,
    oldestOtherModified: "2018-09-01T00:00:00Z",
  },
  naming: { described: 264, tagged: 149, versionEndings: 3, styles: { spaces: 213, snake: 107, pascal: 64, kebab: 42 } },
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

function id(item: Item): string {
  const serial = String(item.serial).padStart(4, "0");
  switch (item.family) {
    case "dimension":
      return `variables/sampledimension${serial}`;
    case "metric":
      return `metrics/samplemetric${serial}`;
    case "segment":
      return `s_sample_aa_${serial}`;
    case "calculatedMetric":
      return `cm_sample_aa_${serial}`;
  }
}

export function aaYear(): { files: Array<[path: string, content: string]>; expected: Record<string, unknown> } {
  const items = buildYear(SPEC);
  const random = makeRandom(SPEC.seed + 1);
  const allOwners = [...OWNERS.map(([owner]) => owner), 900106, 900107];
  const metricOwners = new Map(items.filter((item) => item.family === "calculatedMetric").map((item) => [item, random.pick(allOwners)]));

  // aa_auto_sdr keeps tags as the API sends them: objects with an id and a name.
  const tagIds = new Map<string, number>();
  const tags = (item: Item) =>
    item.tags.map((name) => {
      if (!tagIds.has(name)) tagIds.set(name, 5001 + tagIds.size);
      return { id: tagIds.get(name), name };
    });
  const plain = (item: Item) => ({
    id: id(item),
    name: item.name,
    type: item.family === "metric" ? "int" : "string",
    category: null,
    description: item.description,
    tags: tags(item),
    extra: {},
  });

  const files: Array<[string, string]> = [];
  const snapshotTimes: string[] = [];
  const sizes: Array<{ dimensions: number; metrics: number; segments: number; calculatedMetrics: number }> = [];
  for (let month = 0; month <= DECEMBER; month += 1) {
    const day = `${AA_YEAR}-${String(month + 1).padStart(2, "0")}-28`;
    const [dimensions, metrics, segments, calculatedMetrics] = (["dimension", "metric", "segment", "calculatedMetric"] as const).map(
      (family) => itemsAt(items, month, family),
    ) as [Item[], Item[], Item[], Item[]];
    const snapshot = {
      schema: "aa-sdr-snapshot/v5",
      rsid: AA_REPORT_SUITE.id,
      captured_at: `${day}T09:00:00+00:00`,
      tool_version: "sample",
      components: {
        report_suite: { rsid: AA_REPORT_SUITE.id, name: AA_REPORT_SUITE.name, timezone: "UTC", currency: "USD", parent_rsid: null },
        dimensions: dimensions.map(plain),
        metrics: metrics.map(plain),
        segments: segments.map((item) => {
          if (!item.dates) throw new Error(`${item.name} has no dates.`);
          return {
            id: id(item),
            name: item.name,
            description: item.description,
            rsid: AA_REPORT_SUITE.id,
            owner_id: item.dates.owner,
            definition: {},
            compatibility: {},
            tags: tags(item),
            created: item.dates.created,
            modified: modifiedAt(item.dates, month),
            extra: {},
          };
        }),
        calculated_metrics: calculatedMetrics.map((item) => ({
          id: id(item),
          name: item.name,
          description: item.description,
          rsid: AA_REPORT_SUITE.id,
          owner_id: metricOwners.get(item),
          polarity: "positive",
          precision: 0,
          type: "decimal",
          definition: {},
          tags: tags(item),
          categories: [],
          extra: {},
        })),
        virtual_report_suites: [],
        classifications: [],
      },
    };
    files.push([`aa/aa-snapshot-${AA_YEAR}-${String(month + 1).padStart(2, "0")}.json`, `${JSON.stringify(snapshot)}\n`]);
    snapshotTimes.push(`${day}T09:00:00.000Z`);
    sizes.push({
      dimensions: dimensions.length,
      metrics: metrics.length,
      segments: segments.length,
      calculatedMetrics: calculatedMetrics.length,
    });
  }

  const { dated, naming } = SPEC;
  const [dimensionSpec, metricSpec, calculatedMetricSpec] = SPEC.plain;
  const activityByMonth = dated.createdByMonth.map((count, month) => count + (dated.editedByMonth[month] ?? 0));
  const busiest = activityByMonth.indexOf(Math.max(...activityByMonth));
  const quietest = activityByMonth.indexOf(Math.min(...activityByMonth));
  const first = sizes[0];
  const last = sizes[DECEMBER];
  if (!first || !last || !dimensionSpec || !metricSpec || !calculatedMetricSpec) throw new Error("The year has no snapshots.");
  const namesInDecember = last.dimensions + last.metrics + last.segments + last.calculatedMetrics;

  const expected = {
    implementation: { platform: "aa", ...AA_REPORT_SUITE },
    year: AA_YEAR,
    snapshots: files.length,
    snapshotTimes,
    january: first,
    december: last,
    /** Segments only. AA calculated metrics carry no dates. */
    segments: {
      created: sum(dated.createdByMonth),
      edited: sum(dated.editedByMonth),
      removed: sum(dated.removedByMonth),
      january: first.segments,
      december: last.segments,
      change: last.segments - first.segments,
      createdByMonth: dated.createdByMonth,
      editedByMonth: dated.editedByMonth,
      activityByMonth,
      busiestMonth: { month: busiest + 1, name: MONTH_NAMES[busiest], count: activityByMonth[busiest] },
      quietestMonth: { month: quietest + 1, name: MONTH_NAMES[quietest], count: activityByMonth[quietest] },
    },
    calculatedMetrics: {
      january: first.calculatedMetrics,
      december: last.calculatedMetrics,
      added: sum(calculatedMetricSpec.addedByMonth),
      removed: sum(calculatedMetricSpec.removedByMonth),
      withDates: 0,
    },
    builders: OWNERS.map(([ownerId, created]) => ({ ownerId: String(ownerId), created })),
    oldest: { kind: "segment", name: OLDEST.name, created: OLDEST.created, lastChanged: OLDEST.modified },
    /** Dimensions and metrics. */
    fields: {
      january: first.dimensions + first.metrics,
      december: last.dimensions + last.metrics,
      added: sum(dimensionSpec.addedByMonth) + sum(metricSpec.addedByMonth),
      removed: sum(dimensionSpec.removedByMonth) + sum(metricSpec.removedByMonth),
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
      stylesInUse: 4,
      separatorsInUse: 3,
      label: "Chaotic Neutral",
    },
  };
  return { files, expected };
}
