/**
 * The words the page shows for what it read. These are plain functions with no DOM, so unit
 * tests can check every word. Nothing here shows an ID.
 */
import { SIZE } from "../render/scene.ts";
import type { FileReading, Grade, Model, Snapshot } from "../read/model.ts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function monthOf(iso: string): string {
  return MONTHS[Number(iso.slice(5, 7)) - 1] ?? "";
}

function yearOf(iso: string): string {
  return iso.slice(0, 4);
}

/** A day in UTC, e.g., "Jan 28, 2026". The times in the model are ISO texts in UTC. */
export function formatDay(iso: string): string {
  return `${monthOf(iso)} ${Number(iso.slice(8, 10))}, ${yearOf(iso)}`;
}

/** A count with its word, e.g., "1 metric" or "1,204 metrics". */
function count(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}

function snapshotChip(snapshots: readonly Snapshot[]): string | null {
  const first = snapshots[0]?.takenAt;
  const last = snapshots.at(-1)?.takenAt;
  if (first === undefined || last === undefined) return null;
  const start = `${count(snapshots.length, "snapshot")}, `;
  if (yearOf(first) !== yearOf(last)) return `${start}${monthOf(first)} ${yearOf(first)} to ${monthOf(last)} ${yearOf(last)}`;
  if (monthOf(first) === monthOf(last)) return `${start}${monthOf(first)} ${yearOf(first)}`;
  return `${start}${monthOf(first)} to ${monthOf(last)}`;
}

function rubricOf(grade: Grade): string {
  return `${grade.rubricPack ?? ""} ${grade.rubricVersion ?? ""}`;
}

function gradeChip(grades: readonly Grade[]): string | null {
  const first = grades[0];
  if (!first) return null;
  const start = count(grades.length, "grade");
  const rubrics = new Set(grades.map(rubricOf));
  if (rubrics.size > 1) return `${start}, ${rubrics.size} packs`;
  return first.rubricVersion === null ? start : `${start}, pack ${first.rubricVersion}`;
}

/** The short labels after "Loaded:". */
export function chipsFor(model: Model): string[] {
  return [model.implementation.name, snapshotChip(model.snapshots), gradeChip(model.grades)].filter((chip) => chip !== null);
}

export interface FileRow {
  name: string;
  status: FileReading["status"];
  label: "Read" | "Left out" | "Not read";
  detail: string;
  notes: string[];
}

function describeSnapshot(snapshot: Snapshot): string {
  const parts = [
    count(snapshot.dimensions.length, "dimension"),
    count(snapshot.metrics.length, "metric"),
    count(snapshot.segments.length, "segment"),
    count(snapshot.calculatedMetrics.length, "calculated metric"),
  ];
  // Only CJA has derived fields.
  if (snapshot.platform === "cja") parts.push(count(snapshot.derivedFields.length, "derived field"));
  const what = snapshot.platform === "cja" ? "Data view snapshot" : "Report suite snapshot";
  return `${what}, ${formatDay(snapshot.takenAt)}. ${parts.join(", ")}.`;
}

function describeGrade(grade: Grade): string {
  const pack = grade.rubricVersion === null ? "" : `, pack ${grade.rubricVersion}`;
  return `Grade, ${formatDay(grade.generatedAt)}. ${grade.grade}, ${grade.overallPct}%${pack}.`;
}

function timeOf(file: FileReading): string {
  if (file.status !== "read") return "";
  return file.item.kind === "snapshot" ? file.item.takenAt : file.item.generatedAt;
}

const ORDER = { read: 0, skipped: 1, bad: 2 } as const;

/** One row for each file: the files that were read first, in order of time, then the rest. */
export function fileRows(files: readonly FileReading[]): FileRow[] {
  const sorted = files.toSorted((a, b) => ORDER[a.status] - ORDER[b.status] || timeOf(a).localeCompare(timeOf(b)));
  return sorted.map((file): FileRow => {
    if (file.status === "read") {
      const detail = file.item.kind === "snapshot" ? describeSnapshot(file.item) : describeGrade(file.item);
      return { name: file.name, status: "read", label: "Read", detail, notes: file.notes };
    }
    return {
      name: file.name,
      status: file.status,
      label: file.status === "skipped" ? "Left out" : "Not read",
      detail: file.message,
      notes: [],
    };
  });
}

export function summaryLine(files: readonly FileReading[]): string {
  const read = files.filter((file) => file.status === "read").length;
  return `Read ${read.toLocaleString("en-US")} of ${count(files.length, "file")}.`;
}

/**
 * The years the page can try for cards, newest first: each year that has a snapshot or a grade,
 * the years between them, and the year before the oldest snapshot, whose dates that snapshot
 * still holds. A grade holds no dates of an earlier year, so no year comes before the oldest grade.
 */
export function yearsToTry(model: Model): number[] {
  const newest = Math.max(model.year, ...model.grades.map((grade) => Number(yearOf(grade.generatedAt))));
  const oldest = Math.min(
    ...model.snapshots.slice(0, 1).map((snapshot) => Number(yearOf(snapshot.takenAt)) - 1),
    ...model.grades.slice(0, 1).map((grade) => Number(yearOf(grade.generatedAt))),
  );
  return Array.from({ length: Math.max(1, newest - oldest + 1) }, (_, index) => newest - index);
}

/** The line under "Your cards". */
export function cardsNote(cards: number, year: number): string {
  return `${cards} ${cards === 1 ? "card" : "cards"} and a summary for ${year}. Each is a ${SIZE} by ${SIZE} image.`;
}

/**
 * The file name of a card's image, e.g., "sdr-wrapped-2026-2-busiest-month.png". It holds the
 * year and the card, and nothing from the files: no name and no ID of the implementation.
 */
export function imageName(year: number, key: string, index: number): string {
  return key === "summary" ? `sdr-wrapped-${year}-summary.png` : `sdr-wrapped-${year}-${index + 1}-${key}.png`;
}

/** The kind of a component, as a card draws it in capitals. */
const KINDS = new Set(["SEGMENT", "CALCULATED METRIC", "DERIVED FIELD"]);

/** A text in capitals in sentence case, e.g., "BUSIEST MONTH" as "Busiest month". */
function sentenceCase(text: string): string {
  return text.charAt(0) + text.slice(1).toLowerCase();
}

/**
 * A card's words as one paragraph to paste as the alt text of its image, e.g., "Your busiest month
 * was October. 71 creates and edits." Each line becomes a sentence. A lead that ends in "is", "was"
 * or "to" runs into the next line. A kind or a label in capitals is written in sentence case, so it
 * is read as a word. A name from the files is left as it is.
 */
export function altText(lines: readonly string[]): string {
  let text = "";
  let runOn = false;
  for (const raw of lines) {
    let line = raw.trim().replaceAll(" / ", " of ");
    if (line === "") continue;
    if (KINDS.has(line)) line = runOn ? `a ${line.toLowerCase()}` : sentenceCase(line);
    else line = line.replace(/^[A-Z][A-Z -]*[A-Z](?=: )/, sentenceCase);
    text += (text === "" ? "" : " ") + line;
    runOn = /\b(?:is|was|to)$/.test(line);
    if (!runOn && !/[.!?]$/.test(line)) text += ".";
  }
  return runOn ? `${text}.` : text;
}
