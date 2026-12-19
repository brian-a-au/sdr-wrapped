/**
 * Tells the kind of a file from its shape. The file's name is never used: people rename files,
 * and a name is not evidence of what is inside.
 */
import { isRecord, own } from "./fields.ts";

/** The kinds the page reads. */
export type DetectedKind = "cja" | "aa" | "aa-output" | "grader" | "cja-snapshot";

export const AA_SCHEMA_START = "aa-sdr-snapshot/";

export function detectKind(data: unknown): DetectedKind | null {
  if (!isRecord(data)) return null;
  const has = (key: string) => Object.hasOwn(data, key);

  // cja_auto_sdr snapshot: snapshot_version, with data_view_id or metrics at the top level. It has a metadata
  // object, metrics and dimensions too, so it is told apart from the JSON output first. Without its
  // data_view_id it is still a snapshot, so the reader can say what is missing.
  const cjaSnapshot = has("snapshot_version") && (has("data_view_id") || has("metrics"));
  // cja_auto_sdr JSON output: a metadata object, plus metrics and dimensions. The reader then asks for the data view ID.
  const cja = !cjaSnapshot && isRecord(own(data, "metadata")) && has("metrics") && has("dimensions");
  // aa_auto_sdr snapshot: schema starts with "aa-sdr-snapshot/".
  const schema = own(data, "schema");
  const aa = typeof schema === "string" && schema.startsWith(AA_SCHEMA_START);
  // aa_auto_sdr JSON output: the same components at the top level, with a report_suite object that has an rsid.
  const reportSuite = own(data, "report_suite");
  const aaOutput = isRecord(reportSuite) && Object.hasOwn(reportSuite, "rsid") && has("dimensions") && has("metrics");
  // sdr-grader JSON output: schema_version, overall_pct and categories at the top level.
  const grader = has("schema_version") && has("overall_pct") && has("categories");

  const matches = [cja, cjaSnapshot, aa, aaOutput, grader].filter(Boolean).length;
  if (matches > 1) return null;
  if (cja) return "cja";
  if (cjaSnapshot) return "cja-snapshot";
  if (aa) return "aa";
  if (aaOutput) return "aa-output";
  if (grader) return "grader";

  return null;
}
