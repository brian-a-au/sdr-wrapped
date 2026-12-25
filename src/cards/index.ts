/**
 * The cards of one year. Each card is a pure function: the same files, the same year and the
 * same zone give the same numbers on every computer. A card whose input is missing is null, and
 * the page leaves it out.
 */
import type { Model } from "../read/model.ts";
import { approved, type ApprovedCard } from "./approved.ts";
import { archetype, type ArchetypeCard } from "./archetype.ts";
import { busiestDay, type BusiestDayCard } from "./busiest-day.ts";
import { busiestMonth, type BusiestMonthCard } from "./busiest-month.ts";
import { favoriteFunction, type FavoriteFunctionCard } from "./favorite-function.ts";
import { familyGrew, type FamilyGrewCard } from "./family-grew.ts";
import { glowUp, type GlowUpCard } from "./glow-up.ts";
import { mostComplex, type MostComplexCard } from "./most-complex.ts";
import { mostShared, type MostSharedCard } from "./most-shared.ts";
import { namingStyle, type NamingStyleCard } from "./naming-style.ts";
import { topBuilders, type TopBuildersCard } from "./top-builders.ts";
import { topTags, type TopTagsCard } from "./top-tags.ts";
import { vintage, type VintageCard } from "./vintage.ts";
import { yearInNumbers, type YearInNumbersCard } from "./year-in-numbers.ts";
import { viewYear } from "./year-view.ts";

export interface Cards {
  year: number;
  /** The zone the days, months and years are cut in, e.g., "UTC". The words name it where they show a day. */
  zone: string;
  /**
   * How many snapshots were taken in the year, in the zone. 0 when the year is read from a later
   * snapshot, and null when no snapshot was taken in or after the year. The summary says where its tiles are from.
   */
  snapshots: number | null;
  yearInNumbers: YearInNumbersCard | null;
  busiestMonth: BusiestMonthCard | null;
  busiestDay: BusiestDayCard | null;
  topBuilders: TopBuildersCard | null;
  vintage: VintageCard | null;
  mostComplex: MostComplexCard | null;
  namingStyle: NamingStyleCard | null;
  favoriteFunction: FavoriteFunctionCard | null;
  topTags: TopTagsCard | null;
  mostShared: MostSharedCard | null;
  approved: ApprovedCard | null;
  familyGrew: FamilyGrewCard | null;
  glowUp: GlowUpCard | null;
  /**
   * The last card. Null when no snapshot was taken in or after the year, or when the snapshot
   * holds no component. The keeper is given only for a year with a snapshot of its own.
   */
  archetype: ArchetypeCard | null;
}

export function buildCards(model: Model, year: number, zone = "UTC"): Cards {
  const view = viewYear(model, year, zone);
  // With no snapshot for the year, the glow-up can still be made, since it reads only the grades.
  if (!view) {
    return {
      year,
      zone,
      snapshots: null,
      yearInNumbers: null,
      busiestMonth: null,
      busiestDay: null,
      topBuilders: null,
      vintage: null,
      mostComplex: null,
      namingStyle: null,
      favoriteFunction: null,
      topTags: null,
      mostShared: null,
      approved: null,
      familyGrew: null,
      glowUp: glowUp(model, year, zone),
      archetype: null,
    };
  }
  return {
    year,
    zone,
    snapshots: view.inYear.length,
    yearInNumbers: yearInNumbers(view),
    busiestMonth: busiestMonth(view),
    busiestDay: busiestDay(view),
    topBuilders: topBuilders(view),
    vintage: vintage(view),
    mostComplex: mostComplex(view),
    namingStyle: namingStyle(view),
    favoriteFunction: favoriteFunction(view),
    topTags: topTags(view),
    mostShared: mostShared(view),
    approved: approved(view),
    familyGrew: familyGrew(view),
    glowUp: glowUp(model, year, zone),
    archetype: archetype(view),
  };
}

/** The cards built from each model, by year, in the zone they were last built in. */
const built = new WeakMap<Model, { zone: string; byYear: Map<number, Cards> }>();

/**
 * The cards of a year, built once. The page draws the cards again on each letter typed in the name
 * field and on each switch, and none of those changes a card. The cards of one zone are kept, and
 * they are let go with the model, e.g., on "Start over". Nothing may change what this gives.
 */
export function cardsOf(model: Model, year: number, zone: string): Cards {
  let kept = built.get(model);
  if (kept?.zone !== zone) {
    kept = { zone, byYear: new Map() };
    built.set(model, kept);
  }
  let cards = kept.byYear.get(year);
  if (!cards) {
    cards = buildCards(model, year, zone);
    kept.byYear.set(year, cards);
  }
  return cards;
}
