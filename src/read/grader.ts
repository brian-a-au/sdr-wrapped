/**
 * Reads sdr-grader JSON output, schema version 1 (sdr-grader's docs/JSON_OUTPUT.md).
 *
 * generated_at is the time of the snapshot that was graded. When sdr-grader found no time in
 * that snapshot, it writes a fixed date and sets generated_at_source to "fallback". Such a file
 * has no real time, so it is left out.
 */
import {
  HAS_NO_TIME,
  type Json,
  isRecord,
  notesOf,
  optionalCount,
  optionalText,
  own,
  Problems,
  records,
  requiredPercent,
  requiredText,
} from "./fields.ts";
import { MAX_GRADE, MAX_ID, MAX_LABEL, MAX_NAME } from "./limits.ts";
import type { Grade, Platform } from "./model.ts";
import { parseTimestamp } from "./time.ts";

const KNOWN_SCHEMA_VERSION = 1;

const ID = { max: MAX_ID, tooLong: "fail" } as const;
const GRADE = { max: MAX_GRADE, tooLong: "fail" } as const;
const NAME = { max: MAX_NAME, tooLong: "cut" } as const;
const LABEL = { max: MAX_LABEL, tooLong: "cut" } as const;

export type GradeRead =
  | { status: "read"; value: Grade; notes: string[] }
  | { status: "skipped"; message: string }
  | { status: "bad"; message: string };

export function readGraderOutput(data: Json): GradeRead {
  const problems = new Problems("This looks like sdr-grader output, but ");

  const version = own(data, "schema_version");
  if (typeof version !== "number") problems.fail("schema_version", "is not a number.");
  else if (version !== KNOWN_SCHEMA_VERSION) {
    return {
      status: "bad",
      message: `This is sdr-grader output with schema version ${String(version)}. This page reads version ${KNOWN_SCHEMA_VERSION}.`,
    };
  }

  const generatedAt = own(data, "generated_at");
  const time = typeof generatedAt === "string" ? parseTimestamp(generatedAt) : null;

  const rubric = part(problems, data, "rubric");
  const adapter = part(problems, data, "adapter");
  const platform = optionalText(problems, own(adapter, "platform"), "adapter.platform", LABEL)?.toLowerCase();

  const grade: Grade = {
    kind: "grade",
    implementationId: requiredText(problems, own(data, "instance_id"), "instance_id", ID),
    implementationName: optionalText(problems, own(data, "instance_name"), "instance_name", NAME) ?? "Implementation",
    platform: platform === "cja" || platform === "aa" ? (platform satisfies Platform) : null,
    grade: requiredText(problems, own(data, "grade"), "grade", GRADE),
    overallPct: requiredPercent(problems, own(data, "overall_pct"), "overall_pct"),
    categories: records(problems, own(data, "categories"), "categories", true).map(([record, place]) => ({
      name: requiredText(problems, own(record, "name"), `${place}.name`, LABEL),
      pct: requiredPercent(problems, own(record, "pct"), `${place}.pct`),
      grade: requiredText(problems, own(record, "grade"), `${place}.grade`, GRADE),
    })),
    findings: records(problems, own(data, "findings"), "findings", true).map(([record, place]) => ({
      id: requiredText(problems, own(record, "id"), `${place}.id`, ID),
      severity: requiredText(problems, own(record, "severity"), `${place}.severity`, LABEL),
      category: requiredText(problems, own(record, "category"), `${place}.category`, LABEL),
      title: requiredText(problems, own(record, "title"), `${place}.title`, NAME),
    })),
    componentsEvaluated: optionalCount(problems, own(data, "components_evaluated"), "components_evaluated"),
    generatedAt: time?.iso ?? "",
    rubricPack: optionalText(problems, own(rubric, "pack"), "rubric.pack", LABEL),
    rubricVersion: optionalText(problems, own(rubric, "version"), "rubric.version", LABEL),
  };

  // Files from versions before the field existed have a real time.
  const source = own(data, "generated_at_source");
  if (source !== undefined && source !== "snapshot" && source !== "fallback")
    problems.fail("generated_at_source", 'is not "snapshot" or "fallback".');
  if (!time) problems.fail("it", HAS_NO_TIME);

  if (problems.message !== null) return { status: "bad", message: problems.message };
  if (source === "fallback") return { status: "skipped", message: "This grade has no real snapshot time, so it was left out." };
  return { status: "read", value: grade, notes: notesOf(problems, time?.zoneGuessed ?? null, "grade") };
}

/** An object inside the file that may be missing, e.g., rubric. */
function part(problems: Problems, data: Json, key: string): Json {
  const value = own(data, key);
  if (value !== undefined && value !== null && !isRecord(value)) problems.fail(key, "is not an object.");
  return isRecord(value) ? value : {};
}
