/**
 * Reads the text of one file into a snapshot or a grade, or into a plain message that says why
 * not. It never throws: a file is untrusted, and a bad one must not break the page.
 */
import { readAaSnapshot } from "./aa.ts";
import { readCjaOutput } from "./cja.ts";
import { detectKind } from "./detect.ts";
import { isRecord } from "./fields.ts";
import { readGraderOutput } from "./grader.ts";
import { MAX_FILE_BYTES, MAX_FILE_NAME } from "./limits.ts";
import type { FileReading } from "./model.ts";

export const TOO_LARGE = "This file is larger than 100 MB, which is more than this page reads.";
const UNKNOWN = "This is not a file this page knows. It reads cja_auto_sdr JSON output, aa_auto_sdr snapshots and sdr-grader JSON output.";

/** A file's name, cut to a length that is safe to show. */
export function shownName(name: string): string {
  return name.slice(0, MAX_FILE_NAME);
}

export function readFile(name: string, text: string): FileReading {
  const shown = shownName(name);
  try {
    return readText(shown, text);
  } catch {
    // The checks below should leave nothing to catch. This is the last guard.
    return { name: shown, status: "bad", message: "This file could not be read." };
  }
}

function readText(name: string, text: string): FileReading {
  const bad = (message: string): FileReading => ({ name, status: "bad", message });
  // A text never has more characters than its file has bytes, so this limit is never the stricter one.
  if (text.length > MAX_FILE_BYTES) return bad(TOO_LARGE);
  if (text.trim() === "") return bad("This file is empty.");

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return bad("This is not a JSON file.");
  }
  if (!isRecord(data)) return bad(UNKNOWN);

  const kind = detectKind(data);
  if (kind === "cja" || kind === "aa") {
    const read = kind === "cja" ? readCjaOutput(data) : readAaSnapshot(data);
    return read.ok ? { name, status: "read", item: read.value, notes: read.notes } : bad(read.message);
  }
  if (kind === "grader") {
    const read = readGraderOutput(data);
    return read.status === "read" ? { name, status: "read", item: read.value, notes: read.notes } : { name, ...read };
  }
  if (kind === "cja-diff-snapshot") {
    return bad("This is a cja_auto_sdr diff snapshot. This page reads the JSON output of cja_auto_sdr, which has a metadata section.");
  }
  if (kind === "aa-sdr-json") {
    return bad(
      'This is the SDR JSON output of aa_auto_sdr. This page reads aa_auto_sdr snapshot files, which start with a "schema" field.',
    );
  }
  return bad(UNKNOWN);
}
