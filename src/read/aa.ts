/**
 * Reads an aa_auto_sdr snapshot: { schema, rsid, captured_at, components: { report_suite,
 * dimensions, metrics, segments, calculated_metrics } }.
 *
 * aa_auto_sdr keeps created and modified for segments. For calculated metrics it has no such
 * fields, and puts whatever else the API sent into "extra". So this reader takes
 * extra.created and extra.modified when they are there, and leaves the dates empty when not.
 */
import type { Read } from "./cja.ts";
import { AA_SCHEMA_START } from "./detect.ts";
import {
  HAS_NO_TIME,
  type Json,
  isRecord,
  notesOf,
  optionalDate,
  optionalNumber,
  optionalText,
  own,
  Problems,
  records,
  requiredText,
  SeenIds,
  textList,
} from "./fields.ts";
import { MAX_DESCRIPTION, MAX_ID, MAX_NAME } from "./limits.ts";
import type { BuiltComponent, Component, Snapshot } from "./model.ts";
import { parseTimestamp } from "./time.ts";

/** The versions aa_auto_sdr itself reads: v1 to v5, each with an optional minor number. */
const KNOWN_SCHEMA = /^aa-sdr-snapshot\/v[1-5](\.\d+)?$/;

const ID = { max: MAX_ID, tooLong: "fail" } as const;
// Versions before 1.21.5 wrote an empty cell as the text "nan".
const NAME = { max: MAX_NAME, tooLong: "cut", empties: ["nan"] } as const;
const DESCRIPTION = { max: MAX_DESCRIPTION, tooLong: "cut", empties: ["nan", "-"] } as const;

export function readAaSnapshot(data: Json): Read<Snapshot> {
  const schema = own(data, "schema");
  if (typeof schema !== "string" || !KNOWN_SCHEMA.test(schema)) {
    const shown = typeof schema === "string" ? schema.slice(0, AA_SCHEMA_START.length + 20) : "";
    return { ok: false, message: `This is an aa_auto_sdr snapshot in a format this page does not know ("${shown}"). It reads v1 to v5.` };
  }

  const problems = new Problems("This looks like an aa_auto_sdr snapshot, but ");
  const implementationId = requiredText(problems, own(data, "rsid"), "rsid", ID);

  const capturedAt = own(data, "captured_at");
  const time = typeof capturedAt === "string" ? parseTimestamp(capturedAt) : null;
  if (!time) problems.fail("it", HAS_NO_TIME);

  const componentsValue = own(data, "components");
  if (componentsValue === undefined || componentsValue === null) problems.fail("components", "is missing.");
  else if (!isRecord(componentsValue)) problems.fail("components", "is not an object.");
  const all = isRecord(componentsValue) ? componentsValue : {};

  const snapshot: Snapshot = {
    kind: "snapshot",
    platform: "aa",
    implementationId,
    implementationName: reportSuiteName(problems, own(all, "report_suite")) ?? "Report suite",
    takenAt: time?.iso ?? "",
    dimensions: components(problems, own(all, "dimensions"), "components.dimensions"),
    metrics: components(problems, own(all, "metrics"), "components.metrics"),
    segments: built(problems, own(all, "segments"), "components.segments", false),
    calculatedMetrics: built(problems, own(all, "calculated_metrics"), "components.calculated_metrics", true),
    derivedFields: [],
  };
  if (problems.message !== null) return { ok: false, message: problems.message };
  return { ok: true, value: snapshot, notes: notesOf(problems, time?.zoneGuessed ?? null) };
}

function reportSuiteName(problems: Problems, reportSuite: unknown): string | null {
  if (reportSuite === undefined || reportSuite === null) return null;
  if (!isRecord(reportSuite)) {
    problems.fail("components.report_suite", "is not an object.");
    return null;
  }
  return optionalText(problems, own(reportSuite, "name"), "components.report_suite.name", NAME);
}

function component(problems: Problems, seen: SeenIds, record: Json, place: string): Component {
  const id = requiredText(problems, own(record, "id"), `${place}.id`, ID);
  seen.check(problems, id, `${place}.id`);
  return {
    id,
    name: optionalText(problems, own(record, "name"), `${place}.name`, NAME),
    description: optionalText(problems, own(record, "description"), `${place}.description`, DESCRIPTION),
    tags: textList(problems, own(record, "tags"), `${place}.tags`),
  };
}

function components(problems: Problems, value: unknown, where: string): Component[] {
  const seen = new SeenIds();
  return records(problems, value, where).map(([record, place]) => component(problems, seen, record, place));
}

function built(problems: Problems, value: unknown, where: string, datesInExtra: boolean): BuiltComponent[] {
  const seen = new SeenIds();
  return records(problems, value, where).map(([record, place]) => {
    let dated = record;
    let datedPlace = place;
    if (datesInExtra) {
      const extra = own(record, "extra");
      if (extra !== undefined && extra !== null && !isRecord(extra)) problems.fail(`${place}.extra`, "is not an object.");
      dated = isRecord(extra) ? extra : {};
      datedPlace = `${place}.extra`;
    }
    const ownerId = optionalNumber(problems, own(record, "owner_id"), `${place}.owner_id`);
    return {
      ...component(problems, seen, record, place),
      owner: ownerId === null ? null : String(ownerId),
      created: optionalDate(problems, own(dated, "created"), `${datedPlace}.created`),
      modified: optionalDate(problems, own(dated, "modified"), `${datedPlace}.modified`),
      approved: null,
      sharedTo: null,
      complexityScore: null,
      functionsUsed: [],
      metricReferences: null,
    };
  });
}
