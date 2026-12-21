/**
 * Reads the text of one file into a snapshot or a grade, or into a plain message that says why
 * not. It never throws: a file is untrusted, and a bad one must not break the page.
 */
import { readAaOutput, readAaSnapshot } from "./aa.ts";
import { readCjaOutput, readCjaSnapshot } from "./cja.ts";
import { detectKind } from "./detect.ts";
import { isRecord } from "./fields.ts";
import { readGraderOutput } from "./grader.ts";
import { MAX_FILE_BYTES, MAX_FILE_NAME } from "./limits.ts";
import type { FileReading } from "./model.ts";
import { nanAsNull, NOT_A_NUMBER_NOTE } from "./not-a-number.ts";

export const TOO_LARGE = "This file is larger than 100 MB, which is more than this page reads.";
const UNKNOWN =
  "This is not a file this page knows. It reads aa_auto_sdr or cja_auto_sdr JSON output or snapshots, and sdr-grader JSON output.";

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

/** The JSON of a file, and true when it had NaN values that were read as empty. Null when it is not JSON. */
function parse(text: string): { data: unknown; hadNaN: boolean } | null {
  try {
    return { data: JSON.parse(text), hadNaN: false };
  } catch {
    // Only a file that is not JSON is walked for NaN, so a good file is read once.
    const fixed = nanAsNull(text);
    if (fixed === null) return null;
    try {
      return { data: JSON.parse(fixed), hadNaN: true };
    } catch {
      return null;
    }
  }
}

/** The reader of each kind of snapshot. */
const READERS = { cja: readCjaOutput, "cja-snapshot": readCjaSnapshot, aa: readAaSnapshot, "aa-output": readAaOutput } as const;

function readText(name: string, text: string): FileReading {
  const bad = (message: string): FileReading => ({ name, status: "bad", message });
  // A text never has more characters than its file has bytes, so this limit is never the stricter one.
  if (text.length > MAX_FILE_BYTES) return bad(TOO_LARGE);
  if (text.trim() === "") return bad("This file is empty.");

  const parsed = parse(text);
  if (!parsed) return bad("This is not a JSON file.");
  const { data, hadNaN } = parsed;
  const withNote = (notes: string[]) => (hadNaN ? [...notes, NOT_A_NUMBER_NOTE] : notes);
  if (!isRecord(data)) return bad(UNKNOWN);

  const kind = detectKind(data);
  if (kind === "cja" || kind === "cja-snapshot" || kind === "aa" || kind === "aa-output") {
    const read = READERS[kind](data);
    return read.ok ? { name, status: "read", item: read.value, notes: withNote(read.notes) } : bad(read.message);
  }
  if (kind === "grader") {
    const read = readGraderOutput(data);
    return read.status === "read" ? { name, status: "read", item: read.value, notes: withNote(read.notes) } : { name, ...read };
  }
  return bad(UNKNOWN);
}
