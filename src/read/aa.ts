/**
 * Reads the two files aa_auto_sdr writes about one report suite:
 *
 * - a snapshot: { schema, rsid, captured_at, components: { report_suite, dimensions, metrics,
 *   segments, calculated_metrics } }
 * - its JSON output (`--format json`): { report_suite: { rsid, name }, captured_at, dimensions,
 *   metrics, segments, calculated_metrics }, the same components at the top level
 *
 * aa_auto_sdr keeps created and modified for segments. For calculated metrics it has no such
 * fields, and puts whatever else the API sent into "extra". So this reader takes
 * extra.created and extra.modified when they are there, and leaves the dates empty when not.
 */
import type { Read } from "./cja.ts";
import { AA_SCHEMA_START } from "./detect.ts";
import {
  collectedFamilies,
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
import type { BuiltComponent, Component, HeldFamily, Snapshot } from "./model.ts";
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
  const componentsValue = own(data, "components");
  if (componentsValue === undefined || componentsValue === null) problems.fail("components", "is missing.");
  else if (!isRecord(componentsValue)) problems.fail("components", "is not an object.");
  const all = isRecord(componentsValue) ? componentsValue : {};
  return readParts(problems, data, { implementationId, all, reportSuite: own(all, "report_suite"), at: "components." });
}

/** Reads aa_auto_sdr JSON output. Its components are at the top level, and the report suite's ID is in report_suite.rsid. */
export function readAaOutput(data: Json): Read<Snapshot> {
  const problems = new Problems("This looks like aa_auto_sdr JSON output, but ");
  const reportSuite = own(data, "report_suite");
  const implementationId = requiredText(problems, isRecord(reportSuite) ? own(reportSuite, "rsid") : undefined, "report_suite.rsid", ID);
  return readParts(problems, data, { implementationId, all: data, reportSuite, at: "" });
}

/** Where the parts of one AA file are. `at` is put before each place in a message, e.g., "components.". */
interface Parts {
  implementationId: string;
  all: Json;
  reportSuite: unknown;
  at: string;
}

function readParts(problems: Problems, data: Json, parts: Parts): Read<Snapshot> {
  const { implementationId, all, at } = parts;
  const capturedAt = own(data, "captured_at");
  const time = typeof capturedAt === "string" ? parseTimestamp(capturedAt) : null;
  if (!time) problems.fail("it", HAS_NO_TIME);

  const snapshot: Snapshot = {
    kind: "snapshot",
    platform: "aa",
    implementationId,
    implementationName: reportSuiteName(problems, parts.reportSuite, `${at}report_suite`) ?? "Report suite",
    takenAt: time?.iso ?? "",
    dimensions: components(problems, own(all, "dimensions"), `${at}dimensions`),
    metrics: components(problems, own(all, "metrics"), `${at}metrics`),
    segments: built(problems, own(all, "segments"), `${at}segments`, false),
    calculatedMetrics: built(problems, own(all, "calculated_metrics"), `${at}calculated_metrics`, true),
    derivedFields: [],
    holds: aaHolds(data, all),
  };
  if (problems.message !== null) return { ok: false, message: problems.message };
  const notes = notesOf(problems, time?.zoneGuessed ?? null, "snapshot");
  return { ok: true, value: snapshot, notes: hasNoCustom(snapshot) ? [...notes, NO_CUSTOM_NOTE] : notes };
}

export const NO_CUSTOM_NOTE =
  "This file has no eVars, props or custom events. If your report suite has them, the login that made this file may not be allowed to see them, and the cards count less than there is.";

/** The ID of an eVar, a prop or a custom event, and of what comes with one, e.g., "variables/entryprop1" or "metrics/evar1instances". */
const CUSTOM = /^(?:variables|metrics)\/(?:entry|exit)?(?:evar|prop|event)\d/;
/**
 * The IDs of Adobe's own that even a login with little access sees. "variables/page" and
 * "metrics/visits" are not among them: such a login was seen to get neither.
 */
const BUILT_IN = new Set(["variables/daterangeday", "metrics/occurrences"]);

/**
 * True when a file has IDs of Adobe's own and no eVar, prop or custom event. Adobe leaves out what a
 * login may not see and says nothing about it, so aa_auto_sdr writes such a file as if it were whole.
 */
function hasNoCustom({ dimensions, metrics }: Snapshot): boolean {
  const all = [...dimensions, ...metrics];
  return all.some(({ id }) => BUILT_IN.has(id)) && !all.some(({ id }) => CUSTOM.test(id));
}

/**
 * The families an AA file holds: those it has the list of and, in a newer file, that
 * collected_components names, since a family left out can be written as an empty list. AA has no
 * derived fields.
 */
function aaHolds(data: Json, all: Json): HeldFamily[] {
  const collected = collectedFamilies(data) ?? collectedFamilies(all);
  const families: Array<[HeldFamily, string]> = [
    ["segments", "segments"],
    ["calculatedMetrics", "calculated_metrics"],
  ];
  return families.filter(([, key]) => Array.isArray(own(all, key)) && (collected === null || collected.has(key))).map(([family]) => family);
}

function reportSuiteName(problems: Problems, reportSuite: unknown, where: string): string | null {
  if (reportSuite === undefined || reportSuite === null) return null;
  if (!isRecord(reportSuite)) {
    problems.fail(where, "is not an object.");
    return null;
  }
  return optionalText(problems, own(reportSuite, "name"), `${where}.name`, NAME);
}

/** The ID of a row, or null when an earlier row of the family has it. Such a row is left out and not read further. */
function firstId(problems: Problems, seen: SeenIds, record: Json, place: string): string | null {
  const id = requiredText(problems, own(record, "id"), `${place}.id`, ID);
  return seen.isFirst(problems, id) ? id : null;
}

function component(problems: Problems, id: string, record: Json, place: string): Component {
  return {
    id,
    name: optionalText(problems, own(record, "name"), `${place}.name`, NAME),
    description: optionalText(problems, own(record, "description"), `${place}.description`, DESCRIPTION),
    tags: textList(problems, own(record, "tags"), `${place}.tags`),
  };
}

function components(problems: Problems, value: unknown, where: string): Component[] {
  const seen = new SeenIds();
  return records(problems, value, where).flatMap(([record, place]) => {
    const id = firstId(problems, seen, record, place);
    return id === null ? [] : [component(problems, id, record, place)];
  });
}

function built(problems: Problems, value: unknown, where: string, datesInExtra: boolean): BuiltComponent[] {
  const seen = new SeenIds();
  return records(problems, value, where).flatMap(([record, place]) => {
    const id = firstId(problems, seen, record, place);
    if (id === null) return [];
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
      ...component(problems, id, record, place),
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
