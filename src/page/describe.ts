/**
 * The words the page shows for what it read. These are plain functions with no DOM, so unit
 * tests can check every word. Nothing here shows an ID.
 */
import { type Shape, SIZE, STORY_HEIGHT } from "../render/scene.ts";
import type { FileReading, Grade, Model, Snapshot } from "../read/model.ts";
import { type CardWords, linesOf, type SummaryWords } from "../cards/text.ts";
import { byDate, cutIn, type LocalDate, localDate, sameDate } from "../read/zone.ts";
import { unevenGrades, unevenSnapshots } from "../cards/uneven.ts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function monthOf(date: LocalDate): string {
  return MONTHS[date.month - 1] ?? "";
}

/**
 * A day, e.g., "Jan 28, 2026", in the zone the cards use, so a file's day in the list agrees
 * with its cards. A time the file gives no zone for is as written.
 */
export function formatDay(time: string, zone: string): string {
  const date = localDate(time, zone);
  return `${monthOf(date)} ${date.day}, ${date.year}`;
}

/** A count with its word, e.g., "1 metric" or "1,204 metrics". */
function count(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}

/** The months of the first and the last snapshot by their days in the zone, as the cards take them. */
function snapshotChip(snapshots: readonly Snapshot[], zone: string): string | null {
  const dateOf = cutIn(zone);
  const times = snapshots.map((snapshot) => snapshot.takenAt).toSorted(byDate(dateOf));
  const [firstTime, lastTime] = [times[0], times.at(-1)];
  if (firstTime === undefined || lastTime === undefined) return null;
  const [first, last] = [dateOf(firstTime), dateOf(lastTime)];
  const start = `${count(snapshots.length, "snapshot")}, `;
  if (first.year !== last.year) return `${start}${monthOf(first)} ${first.year} to ${monthOf(last)} ${last.year}`;
  if (first.month === last.month) return `${start}${monthOf(first)} ${first.year}`;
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

/** The short labels after "Loaded:". The months are in the zone the cards use. */
export function chipsFor(model: Model, zone: string): string[] {
  return [model.implementation.name, snapshotChip(model.snapshots, zone), gradeChip(model.grades)].filter((chip) => chip !== null);
}

export interface FileRow {
  name: string;
  status: FileReading["status"];
  label: "Read" | "Left out" | "Not read";
  detail: string;
  notes: string[];
}

function describeSnapshot(snapshot: Snapshot, zone: string): string {
  const parts = [count(snapshot.dimensions.length, "dimension"), count(snapshot.metrics.length, "metric")];
  // A family the file does not hold is left out: an empty list is not a count of zero. Only CJA has derived fields.
  if (snapshot.holds.includes("segments")) parts.push(count(snapshot.segments.length, "segment"));
  if (snapshot.holds.includes("calculatedMetrics")) parts.push(count(snapshot.calculatedMetrics.length, "calculated metric"));
  if (snapshot.platform === "cja" && snapshot.holds.includes("derivedFields"))
    parts.push(count(snapshot.derivedFields.length, "derived field"));
  const what = snapshot.platform === "cja" ? "Data view snapshot" : "Report suite snapshot";
  return `${what}, ${formatDay(snapshot.takenAt, zone)}. ${parts.join(", ")}.`;
}

function describeGrade(grade: Grade, zone: string): string {
  const pack = grade.rubricVersion === null ? "" : `, pack ${grade.rubricVersion}`;
  return `Grade, ${formatDay(grade.generatedAt, zone)}. ${grade.grade}, ${grade.overallPct}%${pack}.`;
}

/** The model time of a file that was read, or null for one that was not. */
function timeOf(file: FileReading): string | null {
  if (file.status !== "read") return null;
  return file.item.kind === "snapshot" ? file.item.takenAt : file.item.generatedAt;
}

/** The largest of a list, or 0 for an empty one. */
function most(sizes: readonly number[]): number {
  return sizes.reduce((largest, size) => Math.max(largest, size), 0);
}

function sizeOf(snapshot: Snapshot): number {
  return snapshot.dimensions.length + snapshot.metrics.length;
}

function covers(grade: Grade): number {
  return grade.componentsEvaluated ?? 0;
}

const FROM_FILES = "The cards leave out a change over the year that is most likely from such a difference.";

/**
 * What to say about a file when a larger one of the same day in the zone has more than double of
 * what it holds, or null. The larger one has no note: the smaller one is most likely saved in part.
 */
function unevenNote(item: Snapshot | Grade, items: ReadonlyArray<Snapshot | Grade>, dateOf: (time: string) => LocalDate): string | null {
  if (item.kind === "snapshot") {
    const larger = items.filter(
      (other): other is Snapshot =>
        other.kind === "snapshot" &&
        sizeOf(other) > sizeOf(item) &&
        unevenSnapshots(item, other) &&
        sameDate(dateOf(other.takenAt), dateOf(item.takenAt)),
    );
    if (larger.length === 0) return null;
    return `Another file of this day has ${count(most(larger.map(sizeOf)), "dimension or metric", "dimensions and metrics")}, and this one ${sizeOf(item).toLocaleString("en-US")}. ${FROM_FILES}`;
  }
  const larger = items.filter(
    (other): other is Grade =>
      other.kind === "grade" &&
      rubricOf(other) === rubricOf(item) &&
      covers(other) > covers(item) &&
      unevenGrades(item, other) &&
      sameDate(dateOf(other.generatedAt), dateOf(item.generatedAt)),
  );
  if (larger.length === 0) return null;
  return `Another grade of this day covers ${count(most(larger.map(covers)), "component")}, and this one ${covers(item).toLocaleString("en-US")}. ${FROM_FILES}`;
}

const ORDER = { read: 0, skipped: 1, bad: 2 } as const;

/**
 * One row for each file: the files that were read first, by their days in the zone and then by
 * their times, as the chip and the cards take them, then the rest. Each day is in the zone the cards use.
 */
export function fileRows(files: readonly FileReading[], zone: string): FileRow[] {
  const dateOf = cutIn(zone);
  const order = byDate(dateOf);
  const items = files.flatMap((file) => (file.status === "read" ? [file.item] : []));
  const byTime = (a: FileReading, b: FileReading) => {
    const [first, second] = [timeOf(a), timeOf(b)];
    return first === null || second === null ? 0 : order(first, second);
  };
  const sorted = files.toSorted((a, b) => ORDER[a.status] - ORDER[b.status] || byTime(a, b));
  return sorted.map((file): FileRow => {
    if (file.status === "read") {
      const detail = file.item.kind === "snapshot" ? describeSnapshot(file.item, zone) : describeGrade(file.item, zone);
      const uneven = unevenNote(file.item, items, dateOf);
      return { name: file.name, status: "read", label: "Read", detail, notes: uneven === null ? file.notes : [...file.notes, uneven] };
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
 * Each year is cut in the zone, as the cards cut it.
 */
export function yearsToTry(model: Model, zone = "UTC"): number[] {
  const yearIn = (time: string) => localDate(time, zone).year;
  const snapshots = model.snapshots.map((snapshot) => yearIn(snapshot.takenAt));
  const grades = model.grades.map((grade) => yearIn(grade.generatedAt));
  const newest = Math.max(...snapshots, ...grades);
  const oldest = Math.min(...snapshots.map((year) => year - 1), ...grades);
  // A model always has a snapshot or a grade, so both are numbers.
  return Array.from({ length: Math.max(1, newest - oldest + 1) }, (_, index) => newest - index);
}

/** The line under "Your cards". `summary` is false when no card has a tile, so there is no summary card. */
export function cardsNote(cards: number, year: number, shape: Shape = "square", summary = true): string {
  const height = shape === "story" ? STORY_HEIGHT : SIZE;
  const each = cards === 1 && !summary ? "It is" : "Each is";
  return `${cards} ${cards === 1 ? "card" : "cards"}${summary ? " and a summary" : ""} for ${year}. ${each} a ${SIZE} by ${height} image.`;
}

/** Where the player is in the cards, e.g., "4 of 12" for the fourth card. `index` counts from 0. */
export function playerCount(index: number, total: number): string {
  return `${index + 1} of ${total}`;
}

/** What the player says to a screen reader as it shows a card, e.g., "Busiest month, 4 of 12." */
export function playerSays(name: string, index: number, total: number): string {
  return `${name}, ${playerCount(index, total)}.`;
}

/**
 * The file name of a card's image, e.g., "sdr-wrapped-2026-2-busiest-month.png", or
 * "sdr-wrapped-2026-2-busiest-month-story.png" for a story. It holds the year, the card and the
 * shape, and nothing from the files: no name and no ID of the implementation.
 */
export function imageName(year: number, key: string, index: number, shape: Shape = "square"): string {
  const end = shape === "story" ? "-story.png" : ".png";
  return key === "summary" ? `sdr-wrapped-${year}-summary${end}` : `sdr-wrapped-${year}-${index + 1}-${key}${end}`;
}

/** A text the page wrote in capitals, in sentence case, e.g., "BUSIEST MONTH" as "Busiest month". */
function sentenceCase(text: string): string {
  return text.charAt(0) + text.slice(1).toLowerCase();
}

/** One sentence of the alt text. `runsOn` is true for a lead the page wrote that runs into the next line. */
interface AltLine {
  text: string;
  runsOn: boolean;
}

function plain(text: string): AltLine {
  return { text, runsOn: false };
}

/** A lead the page wrote, e.g., "Your busiest month was". It runs on when it ends in "is", "was" or "to". */
function lead(text: string): AltLine {
  return { text, runsOn: /\b(?:is|was|to)$/.test(text) };
}

/** The kind the card draws in capitals: "a segment" after a lead that runs on, else "Segment". */
function kind(text: string, afterRunOn: boolean): AltLine {
  return plain(afterRunOn ? `a ${text.toLowerCase()}` : sentenceCase(text));
}

/**
 * The lines of a card for its alt text. Only the page's own words are changed: a lead, a kind, the
 * labels of the summary's tiles, and the most complex card's "out of". Every text from the files,
 * and the name the person typed, is passed through as it is.
 */
function altLines(words: CardWords | SummaryWords): AltLine[] {
  switch (words.key) {
    case "vintage": {
      const first = lead(words.lead);
      const component = words.component === null ? [] : [plain(words.component)];
      return [first, kind(words.kind, first.runsOn), ...component, plain(words.year), plain(words.detail)];
    }
    case "most-shared": {
      const first = lead(words.lead);
      const component = words.component === null ? [] : [plain(words.component)];
      return [first, kind(words.kind, first.runsOn), ...component, plain(words.detail), plain(`${words.stat.big} ${words.stat.label}`)];
    }
    case "most-complex": {
      const first = lead(words.lead);
      const component = words.component === null ? [] : [plain(words.component)];
      // The image draws "94" and "/ 100 complexity". Read aloud, "of" says what the slash means.
      const outOf = words.outOf.replace(/^\/ /, "of ");
      return [first, ...component, kind(words.kind, false), plain(`${words.score} ${outOf}`), ...words.chips.map(plain)];
    }
    case "summary":
      return [
        plain(`${words.title}, ${words.year}`),
        ...words.tiles.map((tile) => plain(`${sentenceCase(tile.label)}: ${tile.big}, ${tile.small}`)),
      ];
    default: {
      const lines = linesOf(words).map(plain);
      const [first] = lines;
      if (first && "lead" in words && first.text === words.lead) first.runsOn = lead(words.lead).runsOn;
      return lines;
    }
  }
}

/**
 * A card's words as one paragraph to paste as the alt text of its image, e.g., "Your busiest month
 * was October. 71 creates and edits." Each line becomes a sentence, with a period added where it
 * has none. It is made from the same words as the image, so a name hidden on the card is not in it.
 */
export function altText(words: CardWords | SummaryWords): string {
  const sentences: string[] = [];
  let runOn = false;
  for (const line of altLines(words)) {
    if (line.text.trim() === "") continue;
    const text = runOn ? `${sentences.pop() ?? ""} ${line.text}` : line.text;
    runOn = line.runsOn;
    sentences.push(runOn || /[.!?]$/.test(text) ? text : `${text}.`);
  }
  if (runOn) sentences.push(`${sentences.pop() ?? ""}.`);
  return sentences.join(" ");
}
