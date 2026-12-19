/**
 * What the model says about one year. Every card reads this, so the cards agree with each other
 * on which snapshots count, and on what "created" and "edited" mean.
 *
 * Only segments and calculated metrics carry dates. A year is a calendar year, read from the
 * digits of each time: in UTC for a moment, and as written for a time with no zone.
 */
import type { BuiltComponent, Model, Snapshot } from "../read/model.ts";
import { millisOf } from "../read/time.ts";

export type DatedFamily = "segment" | "calculatedMetric";

/** In this order wherever families are listed. */
const FAMILIES: readonly DatedFamily[] = ["segment", "calculatedMetric"];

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
  /** The snapshots taken in the year, oldest first. */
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
  /** The last month of the year that the files know about, 0 for January. It is 11 once a snapshot was taken after the year. */
  knownThrough: number;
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

function inYear(time: string | null, year: number): boolean {
  return time !== null && time.startsWith(`${year}-`);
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
export function changeTimes(view: YearView): string[] {
  return [...view.created.flatMap((item) => (item.created === null ? [] : [item.created])), ...view.edits.map((edit) => edit.time)];
}

export function viewYear(model: Model, year: number): YearView | null {
  const taken = model.snapshots.filter((snapshot) => inYear(snapshot.takenAt, year));
  const reference = taken.at(-1) ?? model.snapshots.find((snapshot) => snapshot.takenAt > `${year}-`);
  if (!reference) return null;

  // Every snapshot is read, also those of other years: a later snapshot can show a component
  // that was created at the end of this year.
  // The modified dates of a component are kept once for each minute, since one file can give a
  // time to the second and the next file the same time to the minute.
  const seen = new Map<string, { item: Dated; modified: Map<string, string> }>();
  for (const snapshot of model.snapshots) {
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
  const counted = new Set<DatedFamily>();
  const withCreated = new Set<DatedFamily>();
  for (const { item, modified } of seen.values()) {
    if (item.created !== null || modified.size > 0) counted.add(item.family);
    if (item.created !== null) withCreated.add(item.family);
    const createdThisYear = inYear(item.created, year);
    if (createdThisYear) created.push(item);
    for (const time of modified.values()) {
      // A component is "modified" when it is created. That is not an edit.
      const isCreation = item.created !== null && sameMoment(time, item.created);
      if (inYear(time, year) && !isCreation) edits.push({ item, time, existedBefore: !createdThisYear });
    }
  }
  const afterYear = model.snapshots.some((snapshot) => snapshot.takenAt >= `${year + 1}-`);
  const knownThrough = afterYear ? DECEMBER : Number(reference.takenAt.slice(5, 7)) - 1;
  return {
    year,
    inYear: taken,
    reference,
    created,
    edits,
    counted: FAMILIES.filter((family) => counted.has(family)),
    withCreated: FAMILIES.filter((family) => withCreated.has(family)),
    knownThrough,
  };
}
