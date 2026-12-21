/**
 * Checks for one field at a time. Every reader goes through these, so each field of a file has
 * its type checked and its length capped before it reaches the model.
 *
 * A reader never throws. The first problem is kept in a Problems object as a plain message, the
 * check gives back a harmless value, and the reader goes on to its end and then reports.
 */
import { MAX_ENTRIES, MAX_TAG, MAX_TAGS } from "./limits.ts";
import { parseTimestamp } from "./time.ts";

export type Json = Record<string, unknown>;

export function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The value of a key the object itself has. A name like "toString" is never found on a parsed file by mistake. */
export function own(record: Json, key: string): unknown {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

/** The first of the keys that the record has with a value, and that value. With none, the first key and undefined. */
export function pick(record: Json, keys: readonly [string, ...string[]]): [string, unknown] {
  for (const key of keys) {
    const value = own(record, key);
    if (value !== undefined && value !== null) return [key, value];
  }
  return [keys[0], undefined];
}

export class Problems {
  /** Dates that were text but not a time. They are left empty and counted in a note. */
  unreadableDates = 0;
  /** Rows whose ID an earlier row of the same family already used. They are left out and counted in a note. */
  repeatedIds = 0;
  private first: string | null = null;
  private readonly start: string;

  /** The start of every message, e.g., "This looks like cja_auto_sdr output, but ". */
  constructor(start: string) {
    this.start = start;
  }

  /** Keeps the first problem, as "<start><where> <what>". */
  fail(where: string, what: string): void {
    this.first ??= `${this.start}${where} ${what}`;
  }

  /** Keeps the first problem, as the whole message given. */
  failWith(message: string): void {
    this.first ??= message;
  }

  get message(): string | null {
    return this.first;
  }
}

interface TextRule {
  max: number;
  /** A text over the limit is cut, or it makes the file bad. */
  tooLong: "cut" | "fail";
  /** Texts that stand for nothing, e.g., "-". */
  empties?: readonly string[];
}

/** A text that must be there and not be empty. Gives "" after a problem. */
export function requiredText(problems: Problems, value: unknown, where: string, rule: TextRule): string {
  if (value === undefined || value === null) {
    problems.fail(where, "is missing.");
    return "";
  }
  if (typeof value !== "string") {
    problems.fail(where, "is not text.");
    return "";
  }
  const text = value.trim();
  if (text === "") {
    problems.fail(where, "is empty.");
    return "";
  }
  if (text.length > rule.max) {
    if (rule.tooLong === "cut") return text.slice(0, rule.max);
    problems.fail(where, `is longer than ${rule.max} characters.`);
    return "";
  }
  return text;
}

/** A text that may be missing. Null, an empty text and the rule's empties all give null. */
export function optionalText(problems: Problems, value: unknown, where: string, rule: TextRule): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    problems.fail(where, "is not text.");
    return null;
  }
  const text = value.trim();
  if (text === "" || rule.empties?.includes(text)) return null;
  if (text.length > rule.max) {
    if (rule.tooLong === "cut") return text.slice(0, rule.max);
    problems.fail(where, `is longer than ${rule.max} characters.`);
    return null;
  }
  return text;
}

/** A number that may be missing. With dashIsNothing, the text "-" also gives null. */
export function optionalNumber(problems: Problems, value: unknown, where: string, dashIsNothing = false): number | null {
  if (value === undefined || value === null) return null;
  if (dashIsNothing && typeof value === "string" && ["", "-"].includes(value.trim())) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    problems.fail(where, "is not a number.");
    return null;
  }
  return value;
}

/** A count that may be missing: a whole number of 0 or more. The text "-" gives null. */
export function optionalCount(problems: Problems, value: unknown, where: string): number | null {
  const count = optionalNumber(problems, value, where, true);
  if (count === null || (Number.isInteger(count) && count >= 0)) return count;
  problems.fail(where, "is not a whole number of 0 or more.");
  return null;
}

/** A number from 0 to 100 that must be there. Gives 0 after a problem. */
export function requiredPercent(problems: Problems, value: unknown, where: string): number {
  if (value === undefined) {
    problems.fail(where, "is missing.");
    return 0;
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    problems.fail(where, "is not a number.");
    return 0;
  }
  if (value < 0 || value > 100) {
    problems.fail(where, "is not between 0 and 100.");
    return 0;
  }
  return value;
}

/** What to say, after a list's place, about a list longer than MAX_ENTRIES. */
const TOO_MANY = `has more than ${MAX_ENTRIES.toLocaleString("en-US")} entries.`;

/** A list. A missing list gives an empty one unless it is required. */
function list(problems: Problems, value: unknown, where: string, required = false): unknown[] {
  if (value === undefined || (value === null && !required)) {
    if (required) problems.fail(where, "is missing.");
    return [];
  }
  if (!Array.isArray(value)) {
    problems.fail(where, "is not a list.");
    return [];
  }
  if (value.length > MAX_ENTRIES) {
    problems.fail(where, TOO_MANY);
    return [];
  }
  return value;
}

/** The objects of a list, each with its place, e.g., "metrics[3]". An entry that is not an object is a problem. */
export function records(problems: Problems, value: unknown, where: string, required = false): Array<[Json, string]> {
  const out: Array<[Json, string]> = [];
  for (const [index, item] of list(problems, value, where, required).entries()) {
    const place = `${where}[${index}]`;
    if (isRecord(item)) out.push([item, place]);
    else problems.fail(place, "is not an object.");
  }
  return out;
}

/** A date that may be missing. A text that is not a time gives null and is counted. */
export function optionalDate(problems: Problems, value: unknown, where: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    problems.fail(where, "is not text.");
    return null;
  }
  const text = value.trim();
  if (text === "" || text === "-") return null;
  const parsed = parseTimestamp(text);
  if (!parsed) problems.unreadableDates += 1;
  return parsed?.iso ?? null;
}

/** True or false, which the flat CJA shape writes as "Yes" or "No". */
export function optionalFlag(problems: Problems, value: unknown, where: string): boolean | null {
  if (value === undefined || value === null || typeof value === "boolean") return value ?? null;
  const text = typeof value === "string" ? value.trim().toLowerCase() : null;
  if (text === "" || text === "-") return null;
  if (text === "yes" || text === "no") return text === "yes";
  problems.fail(where, "is not true, false, Yes or No.");
  return null;
}

/**
 * A list of short texts, with each text in it once: tags, the functions a component uses, or
 * the metrics it is made of. The files write such a list four ways: a list of texts, a list of
 * objects with a name (AA tags), a JSON list inside a text (CJA dimensions and metrics), and one
 * text with commas (the flat CJA shape).
 */
export function textList(problems: Problems, value: unknown, where: string, most: number = MAX_TAGS): string[] {
  if (value === undefined || value === null) return [];
  let items: unknown[];
  if (Array.isArray(value)) {
    items = value;
  } else if (typeof value === "string") {
    const text = value.trim();
    if (text === "" || text === "-") return [];
    // A text is split into one part more than a list may hold, so a very long one is not walked to its end.
    items = text.startsWith("[") ? jsonList(text) : text.split(",", MAX_ENTRIES + 1);
  } else {
    problems.fail(where, "is not a list or text.");
    return [];
  }
  if (items.length > MAX_ENTRIES) {
    problems.fail(where, TOO_MANY);
    return [];
  }

  const found = new Set<string>();
  for (const [index, item] of items.entries()) {
    const name = isRecord(item) ? own(item, "name") : item;
    if (typeof name !== "string") {
      problems.fail(`${where}[${index}]`, "is not text.");
      return [];
    }
    const tag = name.trim().slice(0, MAX_TAG);
    if (tag !== "" && found.size < most) found.add(tag);
  }
  return [...found];
}

/** The list in a text like '["a", "b"]'. Text that is not a JSON list gives no tags. */
function jsonList(text: string): unknown[] {
  try {
    const parsed: unknown = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Tells the first use of an ID in one family from a later one. Counts that compare snapshots go
 * by ID, so an ID must be there once. As aa_auto_sdr does, the first row is kept and a later row
 * with the same ID is left out. The rows left out are counted on Problems.
 */
export class SeenIds {
  private readonly seen = new Set<string>();

  /** False for a later use of the ID, which is counted. An empty ID is a problem of its own, so it gives true. */
  isFirst(problems: Problems, id: string): boolean {
    if (id === "") return true;
    if (this.seen.has(id)) {
      problems.repeatedIds += 1;
      return false;
    }
    this.seen.add(id);
    return true;
  }
}

/** The notes of a reading that went well. */
export function notesOf(problems: Problems, zoneGuessed: string | null, timeOf: "snapshot" | "grade"): string[] {
  const notes: string[] = [];
  if (zoneGuessed)
    notes.push(`The time zone "${zoneGuessed}" is not one this page knows, so the ${timeOf} time is used as the file writes it.`);
  const dates = problems.unreadableDates;
  if (dates === 1) notes.push("1 date could not be read and was left empty.");
  else if (dates > 1) notes.push(`${dates.toLocaleString("en-US")} dates could not be read and were left empty.`);
  const repeats = problems.repeatedIds;
  if (repeats === 1) notes.push("1 row repeats the ID of an earlier row and was left out.");
  else if (repeats > 1) notes.push(`${repeats.toLocaleString("en-US")} rows repeat the ID of an earlier row and were left out.`);
  return notes;
}

/** What to say, after "it", about a file with no time the page can read. */
export const HAS_NO_TIME = "has no time this page can read. The page takes the time from inside the file.";

/**
 * The families a file says it collected, from the `collected_components` list that newer
 * aa_auto_sdr and cja_auto_sdr files write, e.g., ["metrics", "segments"]. Null when the file has
 * no such list, or when it is not a list of texts.
 */
export function collectedFamilies(data: Json): Set<string> | null {
  const value = own(data, "collected_components");
  if (!Array.isArray(value) || value.length > MAX_ENTRIES || !value.every((item) => typeof item === "string")) return null;
  return new Set(value);
}
