/**
 * Card 7, the family grew: how many dimensions and metrics the first and the last snapshot of
 * the year have, and how many were added and removed in between.
 *
 * Components are compared by ID. A dimension and a metric can share an ID, so the family is
 * part of the key. The card needs two snapshots taken in the year, and two snapshots of one day
 * must show a change: JSON output and a snapshot saved together say nothing about the year.
 */
import type { Component, Platform, Snapshot } from "../read/model.ts";
import { isWritten } from "../read/time.ts";
import { sameDate } from "../read/zone.ts";
import type { YearView } from "./year-view.ts";

export type PlainFamily = "dimension" | "metric";

/** In this order wherever the families are listed. */
const FAMILIES: readonly PlainFamily[] = ["dimension", "metric"];
const MOST_NAMES = 3;

export interface FamilyGrewCard {
  platform: Platform;
  /** The families that both snapshots have. A file can be made without one. */
  counted: PlainFamily[];
  /** When the first and the last snapshot of the year were taken, and how many components each has. */
  first: { takenAt: string; count: number };
  last: { takenAt: string; count: number };
  /** True when either time is as the file writes it, so its day is not cut in the zone. */
  asWritten: boolean;
  /** In the last snapshot and not in the first. */
  added: number;
  /** In the first snapshot and not in the last. */
  removed: number;
  /** The names of up to three added components, the newest first. */
  newest: string[];
  /** How many snapshots were taken in the year. */
  snapshots: number;
}

function listOf(snapshot: Snapshot, family: PlainFamily): Component[] {
  return family === "dimension" ? snapshot.dimensions : snapshot.metrics;
}

function keysOf(snapshot: Snapshot, counted: readonly PlainFamily[]): Map<string, Component> {
  const keys = new Map<string, Component>();
  for (const family of counted) {
    for (const component of listOf(snapshot, family)) keys.set(`${family} ${component.id}`, component);
  }
  return keys;
}

export function familyGrew(view: YearView): FamilyGrewCard | null {
  const first = view.inYear[0];
  const last = view.inYear.at(-1);
  if (!first || !last || first === last || view.changeIsFromFiles) return null;

  // An empty list is not a count of zero: the file may have been made without that family.
  const counted = FAMILIES.filter((family) => listOf(first, family).length > 0 && listOf(last, family).length > 0);
  if (counted.length === 0) return null;

  const before = keysOf(first, counted);
  const after = keysOf(last, counted);
  const removed = [...before.keys()].filter((key) => !after.has(key)).length;
  const added = [...after].filter(([key]) => !before.has(key));
  if (added.length + removed === 0 && sameDate(view.dateOf(first.takenAt), view.dateOf(last.takenAt))) return null;

  // An added component is as new as the first snapshot of the year that has it.
  const firstSeen = new Map<string, number>();
  view.inYear.forEach((snapshot, index) => {
    for (const key of keysOf(snapshot, counted).keys()) {
      if (!firstSeen.has(key)) firstSeen.set(key, index);
    }
  });
  // The newest first. Components that came in one snapshot are in the order of their names, so the same files always give the same card.
  const newest = added
    .map(([key, component]) => ({ name: component.name, seen: firstSeen.get(key) ?? 0 }))
    .filter((entry): entry is { name: string; seen: number } => entry.name !== null)
    .toSorted((a, b) => b.seen - a.seen || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .map((entry) => entry.name)
    // Two components can share a name, e.g., a segment copied from another. A name is listed once.
    .filter((name, index, all) => all.indexOf(name) === index)
    .slice(0, MOST_NAMES);

  return {
    platform: last.platform,
    counted,
    first: { takenAt: first.takenAt, count: before.size },
    last: { takenAt: last.takenAt, count: after.size },
    asWritten: isWritten(first.takenAt) || isWritten(last.takenAt),
    added: added.length,
    removed,
    newest,
    snapshots: view.inYear.length,
  };
}
