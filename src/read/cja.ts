/**
 * Reads cja_auto_sdr JSON output, and the snapshots cja_auto_sdr saves with `--snapshot`.
 *
 * cja_auto_sdr writes segments, calculated metrics and derived fields in two shapes, and this
 * reader takes both, as sdr-visualizer's adapter does:
 * - from its inventory objects: { summary, segments: [{ segment_id, segment_name, ... }] }, with
 *   ISO dates, a list of tags, true or false, and shared_to_count
 * - from its sheet rows: { segments: [{ id, name, ... }] }, with "-" for nothing, "Yes" or "No",
 *   tags in one text, dates like "2026-01-12 16:30", and shared_to
 *
 * The snapshot time is metadata."Generated Date & timestamp and timezone", local time with a
 * zone name, e.g., "2026-03-28 06:00:00 PDT". Other spellings of the key are read too.
 *
 * A snapshot keeps the data view at the top level, with its time in created_at. Its segments and
 * calculated metrics are in segments_inventory and calculated_metrics_inventory, in the inventory
 * shape above, when it was saved with --include-segments and --include-calculated. It has no
 * derived fields list.
 */
import {
  collectedFamilies,
  HAS_NO_TIME,
  type Json,
  isRecord,
  notesOf,
  optionalCount,
  optionalDate,
  optionalFlag,
  optionalNumber,
  optionalText,
  own,
  pick,
  Problems,
  records,
  requiredText,
  SeenIds,
  textList,
} from "./fields.ts";
import { MAX_DESCRIPTION, MAX_ENTRIES, MAX_ID, MAX_NAME, MAX_OWNER } from "./limits.ts";
import type { BuiltComponent, Component, DerivedField, HeldFamily, Snapshot } from "./model.ts";
import { type ParsedTime, parseTimestamp } from "./time.ts";

const ID_KEYS = ["Data View ID", "data_view_id", "dataViewId"] as const;
const NAME_KEYS = ["Data View Name", "data_view_name", "dataViewName"] as const;
const TIME_KEYS = ["Generated Date & timestamp and timezone", "Generation Timestamp", "Generated At", "generated_at"] as const;

const ID = { max: MAX_ID, tooLong: "fail" } as const;
const NAME = { max: MAX_NAME, tooLong: "cut" } as const;
const DESCRIPTION = { max: MAX_DESCRIPTION, tooLong: "cut", empties: ["-"] } as const;
const OWNER = { max: MAX_OWNER, tooLong: "cut", empties: ["-"] } as const;

/** How the two shapes name the ID and the name of a record in one section. */
interface Section {
  /** The key of the section, and of the list inside it, e.g., "calculated_metrics" and "metrics". */
  key: string;
  listKey: string;
  idKeys: readonly [string, string];
  nameKeys: readonly [string, string];
  /** True when the section is the list itself, as in a snapshot, and never an object around it. */
  listOnly?: boolean;
}

const SEGMENTS: Section = { key: "segments", listKey: "segments", idKeys: ["segment_id", "id"], nameKeys: ["segment_name", "name"] };
const CALCULATED_METRICS: Section = {
  key: "calculated_metrics",
  listKey: "metrics",
  idKeys: ["metric_id", "id"],
  nameKeys: ["metric_name", "name"],
};
const DERIVED_FIELDS: Section = {
  key: "derived_fields",
  listKey: "fields",
  idKeys: ["component_id", "id"],
  nameKeys: ["component_name", "name"],
};

const SNAPSHOT_SEGMENTS: Section = { ...SEGMENTS, key: "segments_inventory", listOnly: true };
const SNAPSHOT_CALCULATED_METRICS: Section = { ...CALCULATED_METRICS, key: "calculated_metrics_inventory", listOnly: true };

export type Read<T> = { ok: true; value: T; notes: string[] } | { ok: false; message: string };

export function readCjaOutput(data: Json): Read<Snapshot> {
  const problems = new Problems("This looks like cja_auto_sdr output, but ");
  const metadata = own(data, "metadata");
  const meta = isRecord(metadata) ? metadata : {};

  const [idKey, idValue] = pick(meta, ID_KEYS);
  const implementationId = requiredText(problems, idValue, `metadata."${idKey}"`, ID);
  const [nameKey, nameValue] = pick(meta, NAME_KEYS);
  const implementationName = optionalText(problems, nameValue, `metadata."${nameKey}"`, NAME) ?? "Data view";

  const time = snapshotTime(meta);
  if (!time) problems.fail("it", HAS_NO_TIME);

  const snapshot: Snapshot = {
    kind: "snapshot",
    platform: "cja",
    implementationId,
    implementationName,
    takenAt: time?.iso ?? "",
    dimensions: components(problems, own(data, "dimensions"), "dimensions"),
    metrics: components(problems, own(data, "metrics"), "metrics"),
    segments: built(problems, data, SEGMENTS),
    calculatedMetrics: built(problems, data, CALCULATED_METRICS),
    derivedFields: derived(problems, data),
    holds: outputHolds(data),
  };
  if (problems.message !== null) return { ok: false, message: problems.message };
  return { ok: true, value: snapshot, notes: notesOf(problems, time?.zoneGuessed ?? null, "snapshot") };
}

export function readCjaSnapshot(data: Json): Read<Snapshot> {
  const problems = new Problems("This looks like a cja_auto_sdr snapshot, but ");
  const implementationId = requiredText(problems, own(data, "data_view_id"), "data_view_id", ID);
  const implementationName = optionalText(problems, own(data, "data_view_name"), "data_view_name", NAME) ?? "Data view";
  const createdAt = own(data, "created_at");
  const time = typeof createdAt === "string" ? parseTimestamp(createdAt) : null;
  if (!time) problems.fail("it", HAS_NO_TIME);

  const snapshot: Snapshot = {
    kind: "snapshot",
    platform: "cja",
    implementationId,
    implementationName,
    takenAt: time?.iso ?? "",
    dimensions: components(problems, own(data, "dimensions"), "dimensions"),
    metrics: components(problems, own(data, "metrics"), "metrics"),
    segments: built(problems, data, SNAPSHOT_SEGMENTS),
    calculatedMetrics: built(problems, data, SNAPSHOT_CALCULATED_METRICS),
    derivedFields: [],
    // A snapshot keeps segments and calculated metrics only when it was saved with them, and never derived fields.
    holds: HELD.filter(([, section]) => section !== DERIVED_FIELDS && Array.isArray(own(data, snapshotSection(section).key))).map(
      ([family]) => family,
    ),
  };
  if (problems.message !== null) return { ok: false, message: problems.message };
  return { ok: true, value: snapshot, notes: notesOf(problems, time?.zoneGuessed ?? null, "snapshot") };
}

/** Each family a file can be made without, with its section in the JSON output. */
const HELD: ReadonlyArray<readonly [HeldFamily, Section]> = [
  ["segments", SEGMENTS],
  ["calculatedMetrics", CALCULATED_METRICS],
  ["derivedFields", DERIVED_FIELDS],
];

function snapshotSection(section: Section): Section {
  return section === SEGMENTS ? SNAPSHOT_SEGMENTS : SNAPSHOT_CALCULATED_METRICS;
}

/**
 * The families a JSON output holds: those whose section has the list, since cja_auto_sdr writes
 * an empty object for a family it did not collect, and, in a newer file, that collected_components
 * names, since it can write an empty list for one too.
 */
function outputHolds(data: Json): HeldFamily[] {
  const collected = collectedFamilies(data);
  return HELD.filter(([, section]) => {
    const value = own(data, section.key);
    const hasList = Array.isArray(value) || (isRecord(value) && Array.isArray(own(value, section.listKey)));
    return hasList && (collected === null || collected.has(section.key));
  }).map(([family]) => family);
}

/** The first of the time keys whose value is a time. */
function snapshotTime(meta: Json): ParsedTime | null {
  for (const key of TIME_KEYS) {
    const value = own(meta, key);
    const parsed = typeof value === "string" ? parseTimestamp(value) : null;
    if (parsed) return parsed;
  }
  return null;
}

function components(problems: Problems, value: unknown, where: string): Component[] {
  const seen = new SeenIds();
  return records(problems, value, where, true).flatMap(([record, place]) => {
    const id = requiredText(problems, own(record, "id"), `${place}.id`, ID);
    if (!seen.isFirst(problems, id)) return [];
    const [nameKey, name] = pick(record, ["name", "title"]);
    return {
      id,
      name: optionalText(problems, name, `${place}.${nameKey}`, NAME),
      description: optionalText(problems, own(record, "description"), `${place}.description`, DESCRIPTION),
      tags: textList(problems, own(record, "tags"), `${place}.tags`),
    };
  });
}

/**
 * The records of one section with their places. A section is an object with its list under a
 * key, an empty object when cja_auto_sdr did not collect it, or the list itself.
 */
function sectionRecords(problems: Problems, data: Json, section: Section): Array<[Json, string]> {
  const value = own(data, section.key);
  if (section.listOnly) return records(problems, value, section.key);
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return records(problems, value, section.key);
  if (!isRecord(value)) {
    problems.fail(section.key, "is not an object or a list.");
    return [];
  }
  return records(problems, own(value, section.listKey), `${section.key}.${section.listKey}`);
}

function built(problems: Problems, data: Json, section: Section): BuiltComponent[] {
  const seen = new SeenIds();
  return sectionRecords(problems, data, section).flatMap(([record, place]) => {
    const [idKey, idValue] = pick(record, section.idKeys);
    const id = requiredText(problems, idValue, `${place}.${idKey}`, ID);
    if (!seen.isFirst(problems, id)) return [];
    const [nameKey, name] = pick(record, section.nameKeys);
    const [sharedKey, shared] = pick(record, ["shared_to_count", "shared_to"]);
    const references = own(record, "metric_references");
    return {
      id,
      name: optionalText(problems, name, `${place}.${nameKey}`, NAME),
      description: optionalText(problems, own(record, "description"), `${place}.description`, DESCRIPTION),
      tags: textList(problems, own(record, "tags"), `${place}.tags`),
      owner: optionalText(problems, own(record, "owner"), `${place}.owner`, OWNER),
      created: optionalDate(problems, own(record, "created"), `${place}.created`),
      modified: optionalDate(problems, own(record, "modified"), `${place}.modified`),
      approved: optionalFlag(problems, own(record, "approved"), `${place}.approved`),
      sharedTo: optionalCount(problems, shared, `${place}.${sharedKey}`),
      complexityScore: optionalNumber(problems, own(record, "complexity_score"), `${place}.complexity_score`),
      functionsUsed: textList(problems, own(record, "functions_used"), `${place}.functions_used`),
      metricReferences:
        references === undefined || references === null || (typeof references === "string" && ["", "-"].includes(references.trim()))
          ? null
          : textList(problems, references, `${place}.metric_references`, MAX_ENTRIES).length,
    };
  });
}

function derived(problems: Problems, data: Json): DerivedField[] {
  const seen = new SeenIds();
  return sectionRecords(problems, data, DERIVED_FIELDS).flatMap(([record, place]) => {
    const [idKey, idValue] = pick(record, DERIVED_FIELDS.idKeys);
    const id = requiredText(problems, idValue, `${place}.${idKey}`, ID);
    if (!seen.isFirst(problems, id)) return [];
    const [nameKey, name] = pick(record, DERIVED_FIELDS.nameKeys);
    return {
      id,
      name: optionalText(problems, name, `${place}.${nameKey}`, NAME),
      complexityScore: optionalNumber(problems, own(record, "complexity_score"), `${place}.complexity_score`),
      functionsUsed: textList(problems, own(record, "functions_used"), `${place}.functions_used`),
    };
  });
}
