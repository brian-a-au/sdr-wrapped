/**
 * What the model says about one year. Every card reads this, so the cards agree with each other
 * on which snapshots count, and on what "created" and "edited" mean.
 *
 * Only segments and calculated metrics carry dates. A year is a calendar year in the zone the
 * person chose. A time the file gives no zone for stays on its own day in every zone.
 */
import type { BuiltComponent, Model, Snapshot } from "../read/model.ts";
import { millisOf } from "../read/time.ts";
import { byDate, cutIn, type LocalDate, sameDate } from "../read/zone.ts";
import { changeIsFromFiles, holdsMore, unevenSnapshots } from "./uneven.ts";

export type DatedFamily = "segment" | "calculatedMetric";

/** The families that carry dates, in this order wherever they are listed. */
export const FAMILIES: readonly DatedFamily[] = ["segment", "calculatedMetric"];

/** A segment or a calculated metric, as the newest snapshot that has it shows it. */
export interface Dated {
  family: DatedFamily;
  component: BuiltComponent;
  /** The created date, from the first snapshot that gives one. */
  created: string | null;
}

/** One change to a component that is not its creation. */
export interface Edit {
  item: Dated;
  time: string;
  /** False when the component was itself created in the year. */
  existedBefore: boolean;
}

export interface YearView {
  year: number;
  /** The zone the days, months and years are cut in, e.g., "UTC". */
  zone: string;
  /** The date of a model time in the zone. Each time is cut once for the view, since cutting is the slow part. */
  dateOf: (time: string) => LocalDate;
  /** The snapshots taken in the year, oldest first by their days in the zone, then by their digits. */
  inYear: Snapshot[];
  /**
   * The snapshot that the one-snapshot cards read: the newest one taken in the year. When no
   * snapshot was taken in the year, it is the first one taken after it, which still holds the
   * dates of that year.
   */
  reference: Snapshot;
  /** Every segment and calculated metric that was created in the year, in any snapshot. */
  created: Dated[];
  /** Every edit in the year that a snapshot saw. One snapshot shows only the last edit of each component. */
  edits: Edit[];
  /** The families that carry dates in these files. AA calculated metrics do not. */
  counted: DatedFamily[];
  /**
   * The families that carry created dates. aa_auto_sdr often writes only modified dates, and
   * then a change cannot be told from a creation: every change is in `edits`.
   */
  withCreated: DatedFamily[];
  /**
   * The last month of the year that the files know about, 0 for January: the month of the snapshot
   * the cards read, or of a later change they count. It is 11 once a snapshot was taken after the year.
   */
  knownThrough: number;
  /**
   * True when the change between the first and the last snapshot of the year is most likely from
   * the files: one of them, or another of the same day, was saved in part.
   */
  changeIsFromFiles: boolean;
  /** True when a snapshot was taken after the year. Then the files know the whole year. */
  afterYear: boolean;
  /**
   * The newest modified date of each segment and calculated metric, by `keyOf`, across every
   * snapshot, also those after the year. A component no snapshot gives a modified date for is not in it.
   */
  lastModified: Map<string, string>;
}

const MINUTE = 60_000;
const DECEMBER = 11;

/**
 * True when two times are less than a minute apart. A component is "modified" at the moment it
 * is created, and the flat shape of cja_auto_sdr cuts a time to the minute, so a closer match
 * would call a creation an edit.
 */
function sameMoment(a: string, b: string): boolean {
  return Math.abs(millisOf(a) - millisOf(b)) < MINUTE;
}

/** The segments and calculated metrics of a snapshot, each with its family. */
export function datedOf(snapshot: Snapshot): Array<[DatedFamily, BuiltComponent]> {
  return [
    ...snapshot.segments.map((component): [DatedFamily, BuiltComponent] => ["segment", component]),
    ...snapshot.calculatedMetrics.map((component): [DatedFamily, BuiltComponent] => ["calculatedMetric", component]),
  ];
}

/** A segment and a calculated metric can share an ID, so the family is part of the key. */
export function keyOf(family: DatedFamily, id: string): string {
  return `${family} ${id}`;
}

/**
 * The time of every create and edit in the year: the created date of each component created in
 * it, and each edit. The busiest month and the busiest day count these, so they never disagree.
 */
export function changeTimes(view: Pick<YearView, "created" | "edits">): string[] {
  return [...view.created.flatMap((item) => (item.created === null ? [] : [item.created])), ...view.edits.map((edit) => edit.time)];
}

/**
 * The key of every component that was created or edited in the year: each one that
 * `changeTimes` gives a time for. A component is in it once, however many times it changed.
 */
export function changedKeys(view: Pick<YearView, "created" | "edits">): Set<string> {
  return new Set([...view.created, ...view.edits.map((edit) => edit.item)].map((item) => keyOf(item.family, item.component.id)));
}

/**
 * Of the snapshots taken on the day of `chosen`, in the zone, the one that holds the most
 * families, or `chosen` when none holds more. JSON output and a snapshot are often saved together,
 * and a cja_auto_sdr snapshot holds no derived fields: its empty list must not take the place of
 * the JSON output's derived fields. Nor must a file saved in part take the place of a whole one.
 */
function fullestOnDay(snapshots: readonly Snapshot[], chosen: Snapshot, dateOf: (time: string) => LocalDate): Snapshot {
  const day = dateOf(chosen.takenAt);
  let fullest = chosen;
  for (const snapshot of snapshots) {
    if (!sameDate(dateOf(snapshot.takenAt), day)) continue;
    const more = snapshot.holds.length - fullest.holds.length;
    // With the same families, a file with less than half of another's fields was most likely saved in part.
    if (more > 0 || (more === 0 && holdsMore(snapshot, fullest))) fullest = snapshot;
  }
  return fullest;
}

export function viewYear(model: Model, year: number, zone: string): YearView | null {
  const dateOf = cutIn(zone);
  const yearOf = (time: string) => dateOf(time).year;
  const inYear = (time: string | null) => time !== null && yearOf(time) === year;
  // The snapshots by their days in the zone, so the first and the last never run backwards.
  const order = byDate(dateOf);
  const snapshots = model.snapshots.toSorted((a, b) => order(a.takenAt, b.takenAt));
  const taken = snapshots.filter((snapshot) => inYear(snapshot.takenAt));
  const chosen = taken.at(-1) ?? snapshots.find((snapshot) => yearOf(snapshot.takenAt) > year);
  if (!chosen) return null;
  const reference = fullestOnDay(snapshots, chosen, dateOf);

  // Every snapshot is read, also those of other years: a later snapshot can show a component
  // that was created at the end of this year. In the same order, so a component is as the
  // newest snapshot by day shows it, as the snapshot the cards read does.
  // The modified dates of a component are kept once for each minute, since one file can give a
  // time to the second and the next file the same time to the minute.
  const seen = new Map<string, { item: Dated; modified: Map<string, string> }>();
  for (const snapshot of snapshots) {
    for (const [family, component] of datedOf(snapshot)) {
      const key = keyOf(family, component.id);
      const entry = seen.get(key) ?? { item: { family, component, created: null }, modified: new Map<string, string>() };
      entry.item.component = component;
      entry.item.created ??= component.created;
      const minute = component.modified?.slice(0, "2026-01-31T09:00".length);
      if (component.modified !== null && minute !== undefined && !entry.modified.has(minute))
        entry.modified.set(minute, component.modified);
      seen.set(key, entry);
    }
  }

  const created: Dated[] = [];
  const edits: Edit[] = [];
  const lastModified = new Map<string, string>();
  const counted = new Set<DatedFamily>();
  const withCreated = new Set<DatedFamily>();
  for (const [key, { item, modified }] of seen) {
    for (const time of modified.values()) {
      const newest = lastModified.get(key);
      if (newest === undefined || order(newest, time) < 0) lastModified.set(key, time);
    }
    if (item.created !== null || modified.size > 0) counted.add(item.family);
    if (item.created !== null) withCreated.add(item.family);
    const createdThisYear = inYear(item.created);
    if (createdThisYear) created.push(item);
    for (const time of modified.values()) {
      // A component is "modified" when it is created. That is not an edit.
      const isCreation = item.created !== null && sameMoment(time, item.created);
      if (inYear(time) && !isCreation) edits.push({ item, time, existedBefore: !createdThisYear });
    }
  }
  const afterYear = snapshots.some((snapshot) => yearOf(snapshot.takenAt) > year);
  // The files know at least up to the last change they count, as the busiest day's grid does.
  const lastMonth = changeTimes({ created, edits }).reduce(
    (month, time) => Math.max(month, dateOf(time).month),
    dateOf(reference.takenAt).month,
  );
  const knownThrough = afterYear ? DECEMBER : lastMonth - 1;
  return {
    year,
    zone,
    dateOf,
    inYear: taken,
    reference,
    created,
    edits,
    counted: FAMILIES.filter((family) => counted.has(family)),
    withCreated: FAMILIES.filter((family) => withCreated.has(family)),
    knownThrough,
    changeIsFromFiles: changeIsFromFiles(taken, (snapshot) => dateOf(snapshot.takenAt), unevenSnapshots),
    afterYear,
    lastModified,
  };
}
