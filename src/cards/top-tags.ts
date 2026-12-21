/**
 * Top tags: the five tags on the most components, in the snapshot the cards of the year read,
 * over dimensions, metrics, segments and calculated metrics.
 *
 * A tag is the person's own text, so the card has a switch that hides it. A tag keeps its
 * letter case, so "KPI" and "kpi" are two tags. The reader has already trimmed its outer spaces.
 */
import type { Component } from "../read/model.ts";
import type { YearView } from "./year-view.ts";

export type TagFamily = "dimension" | "metric" | "segment" | "calculatedMetric";

const HOW_MANY = 5;

export interface TopTagsCard {
  /** At most five, the one on the most components first. */
  tags: Array<{ name: string; components: number }>;
  /** How many components have one tag or more. */
  tagged: number;
  /** How many different tags there are, shown or not. */
  different: number;
  /** The families the snapshot has, in the order dimensions, metrics, segments, calculated metrics. */
  counted: TagFamily[];
  /** True when no snapshot was taken in the year, so the tags come from the first snapshot after it. */
  fromLaterSnapshot: boolean;
}

export function topTags(view: YearView): TopTagsCard | null {
  const { reference } = view;
  const families: Array<[TagFamily, Component[]]> = [
    ["dimension", reference.dimensions],
    ["metric", reference.metrics],
    ["segment", reference.segments],
    ["calculatedMetric", reference.calculatedMetrics],
  ];
  // An empty list is not a count of zero: the file may have been made without that family.
  const counted = families.filter(([, components]) => components.length > 0);
  const counts = new Map<string, number>();
  let tagged = 0;
  for (const [, components] of counted) {
    for (const component of components) {
      if (component.tags.length > 0) tagged += 1;
      // The reader keeps each tag once in a component, so a component counts once for it.
      for (const tag of component.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  if (counts.size === 0) return null;

  // Level tags come in the order of their names, so the same files always give the same card.
  const tags = [...counts]
    .map(([name, components]) => ({ name, components }))
    .toSorted((a, b) => b.components - a.components || (a.name < b.name ? -1 : 1))
    .slice(0, HOW_MANY);
  return { tags, tagged, different: counts.size, counted: counted.map(([family]) => family), fromLaterSnapshot: view.inYear.length === 0 };
}
