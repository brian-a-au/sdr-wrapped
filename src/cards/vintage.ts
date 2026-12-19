/**
 * Card 4, vintage award: the segment or calculated metric that has gone longest with no change,
 * among those nobody changed this year. The date is the modified date, or else the created date.
 *
 * The card never says a component is unused. The files cannot show that.
 */
import { digitsOf, isWritten } from "../read/time.ts";
import type { LocalDate } from "../read/zone.ts";
import { datedOf, type DatedFamily, keyOf, type YearView } from "./year-view.ts";

export interface VintageCard {
  family: DatedFamily;
  name: string | null;
  /** When it was last changed. */
  lastChanged: string;
  /** True when the file has no modified date for it, so the date is when it was created. */
  neverEdited: boolean;
  /** True when the date is as the file writes it, so it is not cut in the zone. */
  asWritten: boolean;
  /** Whole years from the day of the last change to the day of the snapshot, in the zone. */
  fullYears: number;
  counted: DatedFamily[];
}

/** A year is full on the day of the year it began on. */
function fullYearsBetween(from: LocalDate, to: LocalDate): number {
  const years = to.year - from.year;
  return to.month < from.month || (to.month === from.month && to.day < from.day) ? years - 1 : years;
}

export function vintage(view: YearView): VintageCard | null {
  const changedThisYear = new Set(
    [...view.edits.map((edit) => edit.item), ...view.created].map((item) => keyOf(item.family, item.component.id)),
  );

  let oldest: VintageCard | null = null;
  for (const [family, component] of datedOf(view.reference)) {
    const lastChanged = component.modified ?? component.created;
    if (lastChanged === null || view.dateOf(lastChanged).year >= view.year || changedThisYear.has(keyOf(family, component.id))) continue;
    const older =
      oldest === null ||
      digitsOf(lastChanged) < digitsOf(oldest.lastChanged) ||
      (digitsOf(lastChanged) === digitsOf(oldest.lastChanged) && (component.name ?? "") < (oldest.name ?? ""));
    if (older) {
      oldest = {
        family,
        name: component.name,
        lastChanged,
        neverEdited: component.modified === null,
        asWritten: isWritten(lastChanged),
        fullYears: fullYearsBetween(view.dateOf(lastChanged), view.dateOf(view.reference.takenAt)),
        counted: view.counted,
      };
    }
  }
  return oldest;
}
