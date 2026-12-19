/**
 * Card 4, vintage award: the segment or calculated metric that has gone longest with no change,
 * among those nobody changed this year. The date is the modified date, or else the created date.
 *
 * The card never says a component is unused. The files cannot show that.
 */
import { digitsOf } from "../read/time.ts";
import { datedOf, type DatedFamily, keyOf, type YearView } from "./year-view.ts";

export interface VintageCard {
  family: DatedFamily;
  name: string | null;
  /** When it was last changed. */
  lastChanged: string;
  /** True when the file has no modified date for it, so the date is when it was created. */
  neverEdited: boolean;
  /** Whole years from the last change to the snapshot. */
  fullYears: number;
  counted: DatedFamily[];
}

function fullYearsBetween(from: string, to: string): number {
  const years = Number(to.slice(0, 4)) - Number(from.slice(0, 4));
  // The digits after the year, e.g., "-03-14T10:41:07.000", sort as text.
  return digitsOf(to).slice(4) < digitsOf(from).slice(4) ? years - 1 : years;
}

export function vintage(view: YearView): VintageCard | null {
  const yearStart = `${view.year}-`;
  const changedThisYear = new Set(
    [...view.edits.map((edit) => edit.item), ...view.created].map((item) => keyOf(item.family, item.component.id)),
  );

  let oldest: VintageCard | null = null;
  for (const [family, component] of datedOf(view.reference)) {
    const lastChanged = component.modified ?? component.created;
    if (lastChanged === null || lastChanged >= yearStart || changedThisYear.has(keyOf(family, component.id))) continue;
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
        fullYears: fullYearsBetween(lastChanged, view.reference.takenAt),
        counted: view.counted,
      };
    }
  }
  return oldest;
}
