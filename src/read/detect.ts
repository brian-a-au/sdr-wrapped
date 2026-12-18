/**
 * Tells the kind of a file from its shape. The file's name is never used: people rename files,
 * and a name is not evidence of what is inside.
 */
import { isRecord, own } from "./fields.ts";

/** The three kinds the page reads, and two kinds the same tools write that it does not read. */
export type DetectedKind = "cja" | "aa" | "grader" | "cja-diff-snapshot" | "aa-sdr-json";

export const AA_SCHEMA_START = "aa-sdr-snapshot/";

export function detectKind(data: unknown): DetectedKind | null {
  if (!isRecord(data)) return null;
  const has = (key: string) => Object.hasOwn(data, key);

  // cja_auto_sdr JSON output: a metadata object, plus metrics and dimensions. The reader then asks for the data view ID.
  const cja = isRecord(own(data, "metadata")) && has("metrics") && has("dimensions");
  // aa_auto_sdr snapshot: schema starts with "aa-sdr-snapshot/".
  const schema = own(data, "schema");
  const aa = typeof schema === "string" && schema.startsWith(AA_SCHEMA_START);
  // sdr-grader JSON output: schema_version, overall_pct and categories at the top level.
  const grader = has("schema_version") && has("overall_pct") && has("categories");

  const matches = [cja, aa, grader].filter(Boolean).length;
  if (matches > 1) return null;
  if (cja) return "cja";
  if (aa) return "aa";
  if (grader) return "grader";

  if (has("snapshot_version") && has("data_view_id")) return "cja-diff-snapshot";
  const reportSuite = own(data, "report_suite");
  if (isRecord(reportSuite) && Object.hasOwn(reportSuite, "rsid") && has("dimensions") && has("metrics")) return "aa-sdr-json";
  return null;
}
