/**
 * Card 6, your naming style: the share of components with a description and with a tag, how
 * consistent the names are, and a playful label. It reads dimensions, metrics, segments and
 * calculated metrics, the families that carry a description and tags.
 */
import type { Component } from "../read/model.ts";
import {
  labelFor,
  NAMING_RULES,
  type NamingLabel,
  type NamingStyle,
  SEPARATOR_OF,
  styleOf,
  VERSION_ENDINGS,
  type VersionEnding,
  versionEnding,
} from "./naming-rules.ts";
import type { YearView } from "./year-view.ts";

export interface NamingStyleCard {
  /** The components counted. */
  names: number;
  described: number;
  describedPercent: number;
  tagged: number;
  taggedPercent: number;
  /** The names that end in a version word. */
  versionEndings: number;
  /** The version words found, e.g., ["v2", "final"]. */
  endingsFound: VersionEnding[];
  /** The styles in use, the most used first. */
  styles: NamingStyle[];
  /** How many separators the styles in use have between them. */
  separators: number;
  label: NamingLabel;
  /** True when no snapshot was taken in the year, so the names come from the first snapshot after it. */
  fromLaterSnapshot: boolean;
}

function share(part: number, whole: number): number {
  return whole === 0 ? 0 : (100 * part) / whole;
}

export function namingStyle(view: YearView): NamingStyleCard | null {
  const { dimensions, metrics, segments, calculatedMetrics } = view.reference;
  const components: Component[] = [...dimensions, ...metrics, ...segments, ...calculatedMetrics];
  if (components.length === 0) return null;

  const described = components.filter((component) => component.description !== null).length;
  const tagged = components.filter((component) => component.tags.length > 0).length;

  const styleCounts = new Map<NamingStyle, number>();
  const endingCounts = new Map<VersionEnding, number>();
  for (const { name } of components) {
    if (name === null) continue;
    const style = styleOf(name);
    if (style) styleCounts.set(style, (styleCounts.get(style) ?? 0) + 1);
    const ending = versionEnding(name);
    if (ending) endingCounts.set(ending, (endingCounts.get(ending) ?? 0) + 1);
  }
  const withStyle = [...styleCounts.values()].reduce((total, count) => total + count, 0);
  const enough = withStyle >= NAMING_RULES.styleMinNames;
  const inUse = [...styleCounts]
    .filter(([, count]) => enough && share(count, withStyle) >= NAMING_RULES.styleInUseShare)
    .toSorted((a, b) => b[1] - a[1]);
  const styles = inUse.map(([style]) => style);
  const separators = new Set(styles.map((style) => SEPARATOR_OF[style]).filter((separator) => separator !== null)).size;
  const versionEndings = [...endingCounts.values()].reduce((total, count) => total + count, 0);

  const describedPercent = Math.round(share(described, components.length));
  const taggedPercent = Math.round(share(tagged, components.length));
  // The label goes by the whole percents the card shows, so the two never disagree.
  const label = labelFor({
    describedShare: describedPercent,
    taggedShare: taggedPercent,
    stylesInUse: styles.length,
    separatorsInUse: separators,
    topStyleShare: share(inUse[0]?.[1] ?? 0, withStyle),
    versionEndings,
  });
  return {
    names: components.length,
    described,
    describedPercent,
    tagged,
    taggedPercent,
    versionEndings,
    endingsFound: VERSION_ENDINGS.filter((ending) => endingCounts.has(ending)),
    styles,
    separators,
    label,
    fromLaterSnapshot: view.inYear.length === 0,
  };
}
