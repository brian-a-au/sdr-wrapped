/**
 * The words of each card, as the mockup has them. These are plain functions with no DOM, so
 * unit tests can check every word.
 *
 * Rules for the words: celebrate, never shame. Say what a number counts. Never call a component
 * unused. Show no ID, and no owner unless the person turns names on.
 */
import type { ApprovedCard } from "./approved.ts";
import type { ArchetypeCard } from "./archetype.ts";
import { ARCHETYPE_LABELS } from "./archetype-rules.ts";
import type { BusiestDayCard } from "./busiest-day.ts";
import type { BusiestMonthCard } from "./busiest-month.ts";
import type { FamilyGrewCard, PlainFamily } from "./family-grew.ts";
import type { FavoriteFunctionCard, FunctionFamily } from "./favorite-function.ts";
import { type GlowUpCard, sameLetter } from "./glow-up.ts";
import type { Cards } from "./index.ts";
import type { MostComplexCard } from "./most-complex.ts";
import type { MostSharedCard } from "./most-shared.ts";
import { EXAMPLE_OF, NAMING_RULES, type NamingLabel, type NamingStyle } from "./naming-rules.ts";
import type { NamingStyleCard } from "./naming-style.ts";
import type { TopBuildersCard } from "./top-builders.ts";
import type { TagFamily, TopTagsCard } from "./top-tags.ts";
import type { VintageCard } from "./vintage.ts";
import type { YearInNumbersCard } from "./year-in-numbers.ts";
import type { DatedFamily } from "./year-view.ts";
import { type LocalDate, localDate } from "../read/zone.ts";

export type CardKey =
  | "year-in-numbers"
  | "busiest-month"
  | "busiest-day"
  | "top-builders"
  | "vintage"
  | "most-complex"
  | "naming-style"
  | "favorite-function"
  | "top-tags"
  | "most-shared"
  | "approved"
  | "family-grew"
  | "glow-up"
  | "archetype";

/** The cards that show the name of a component, or a tag. Each has a switch on the page to hide it. */
export const CARDS_WITH_NAMES: readonly CardKey[] = ["vintage", "most-complex", "top-tags", "most-shared", "family-grew"];

/** A big number or word, and the small text that says what it is. */
export interface Row {
  big: string;
  label: string;
}

interface Common<K extends CardKey | "summary"> {
  key: K;
  /** The card's name on the page. */
  name: string;
  /** The small line that says what was counted. */
  footnote: string;
}

export interface YearInNumbersWords extends Common<"year-in-numbers"> {
  title: string;
  rows: Row[];
}

export interface BusiestMonthWords extends Common<"busiest-month"> {
  lead: string;
  month: string;
  detail: string;
  /** The chart in one sentence, for people who cannot see it. */
  chartLabel: string;
  /** One bar for each month. `top` marks the busiest month. */
  bars: Array<{ letter: string; short: string; value: number; top: boolean }>;
}

export interface BusiestDayWords extends Common<"busiest-day"> {
  lead: string;
  /** The day, e.g., "October 14". */
  day: string;
  /** Its weekday and what its count counts. */
  detail: string;
  weekdayLead: string;
  /** The favorite weekday and its count, e.g., "Tuesdays" and "104 creates and edits". */
  weekdays: Row;
  /**
   * The year day by day. `firstWeekday` is the weekday of January 1, 0 for Monday. `levels` has one
   * entry for each day: null after the files end, 0 for a day with no change, and 1 to 4 by its
   * share of the busiest day.
   */
  grid: { firstWeekday: number; levels: Array<number | null> };
  /** What the grid shows, in one or two sentences, for people who cannot see it. */
  gridLabel: string;
}

export interface TopBuildersWords extends Common<"top-builders"> {
  title: string;
  lead: string;
  /** `share` is this builder's count as a share of the first builder's, from 0 to 1. */
  rows: Array<{ rank: string; builder: string; count: string; share: number }>;
}

export interface VintageWords extends Common<"vintage"> {
  lead: string;
  kind: string;
  /** The component's name. Null when the file has none. */
  component: string | null;
  year: string;
  detail: string;
}

export interface MostComplexWords extends Common<"most-complex"> {
  lead: string;
  component: string | null;
  kind: string;
  score: string;
  outOf: string;
  /** The score as a share of the highest score, from 0 to 1. */
  share: number;
  chips: string[];
}

export interface NamingStyleWords extends Common<"naming-style"> {
  lead: string;
  label: string;
  blurb: string;
  /** One made-up name for each style in use. A real component name is never shown here. */
  examples: Array<{ style: NamingStyle; text: string }>;
  stats: Row[];
}

/** One row of a ranked list. `share` is its count as a share of the first one's, from 0 to 1. */
export interface RankedRow {
  rank: string;
  name: string;
  count: string;
  share: number;
}

export interface FavoriteFunctionWords extends Common<"favorite-function"> {
  lead: string;
  /** The name of the function used by the most components. */
  favorite: string;
  /** The families it is in, each with its count, then how many functions are in use. */
  detail: string;
  /** The next four functions. */
  rows: RankedRow[];
}

export interface TopTagsWords extends Common<"top-tags"> {
  title: string;
  lead: string;
  rows: RankedRow[];
}

export interface MostSharedWords extends Common<"most-shared"> {
  lead: string;
  kind: string;
  /** The component's name. Null when the file has none, or the person hid it. */
  component: string | null;
  /** How many people or groups it is shared with. */
  detail: string;
  /** How many components are shared with one or more. */
  stat: Row;
}

export interface ApprovedWords extends Common<"approved"> {
  /** How many are approved, and what that counts. */
  big: string;
  label: string;
  /** The approved ones of each family, e.g., "112" "segments". Empty when only one family has an approved one. */
  split: Row[];
  /**
   * How many of them were created or edited this year, e.g., "150 of them were created or edited
   * this year.", or "It was created or edited this year." for the one approved. For none, "All of
   * them held steady this year, with no edits." when the card says so, and else empty.
   */
  thisYear: string;
}

export interface FamilyGrewWords extends Common<"family-grew"> {
  title: string;
  lead: string;
  /** The count in the first snapshot of the year, and in the last. */
  before: Row;
  after: Row;
  added: Row;
  removed: Row;
}

export interface ArchetypeWords extends Common<"archetype"> {
  lead: string;
  label: string;
  /** One sentence that says why, with the numbers. */
  why: string;
  /** The five labels in the order of the rules, with the year's one lit. They rank nothing. */
  chips: Array<{ label: string; lit: boolean }>;
  /** The line that names the five labels, the words the chips draw, for the alt text. */
  oneOf: string;
  /** The numbers the label's rule read, and what each counts. A count of none is left out. */
  stats: Row[];
}

export interface GlowUpWords extends Common<"glow-up"> {
  title: string;
  /** The first grade of the year, and the last. */
  before: string;
  after: string;
  detail: string;
  /** `before` and `after` are scores as a share of 100%, from 0 to 1. `top` marks the category that rose most. */
  categories: Array<{ name: string; before: number; after: number; delta: string; top: boolean; line: string }>;
  /** How to read the bars, and how many findings stopped firing. Empty when there is neither. */
  legend: string;
}

export type CardWords =
  | YearInNumbersWords
  | BusiestMonthWords
  | BusiestDayWords
  | TopBuildersWords
  | VintageWords
  | MostComplexWords
  | NamingStyleWords
  | FavoriteFunctionWords
  | TopTagsWords
  | MostSharedWords
  | ApprovedWords
  | FamilyGrewWords
  | GlowUpWords
  | ArchetypeWords;

/** The summary: one tile for each of the first six cards that have their input, on one image. */
export interface SummaryWords extends Common<"summary"> {
  eyebrow: string;
  /** The name of the implementation. The image shows it with the year after it. */
  title: string;
  year: string;
  tiles: Array<{ label: string; big: string; small: string }>;
  /** Where the image came from, with the page's address. */
  credit: string;
}

export interface CardText {
  key: CardKey | "summary";
  /** The card's name on the page. */
  name: string;
  /** The words on the card, top to bottom. */
  lines: string[];
  /** The small line that says what was counted. */
  footnote: string;
}

export interface TextOptions {
  /** Show owner names on the top builders card. Off unless the person turns it on. */
  showNames?: boolean;
  /** The cards whose component name, or tags, the person chose to hide. */
  hideNames?: ReadonlySet<CardKey>;
}

/** The line at the foot of every card. */
export const CREDIT = "Made with sdr-wrapped";
/** Where the page lives. The summary card shows it as text. Nothing is fetched from it. */
const PAGE_ADDRESS = "brian-a-au.github.io/sdr-wrapped";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const NUMBER_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const BOTH: readonly DatedFamily[] = ["segment", "calculatedMetric"];

function number(n: number): string {
  return n.toLocaleString("en-US");
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A small number as a word, e.g., "seven". A larger one in digits. */
function inWords(n: number): string {
  return NUMBER_WORDS[n] ?? number(n);
}

/** "segments and calculated metrics" for many, "segment or calculated metric" for one. */
function families(counted: readonly DatedFamily[], count = 2): string {
  const one = count === 1;
  const names = counted.map((family) => (family === "segment" ? "segment" : "calculated metric") + (one ? "" : "s"));
  return names.join(one ? " or " : " and ");
}

function familyLabel(family: DatedFamily | "derivedField"): string {
  return { segment: "SEGMENT", calculatedMetric: "CALCULATED METRIC", derivedField: "DERIVED FIELD" }[family];
}

function hidden(key: CardKey, options: TextOptions): boolean {
  return options.hideNames?.has(key) ?? false;
}

/** A minus sign as wide as a plus sign. A hyphen is too short beside a big number. */
const MINUS = "\u2212";

/** A change with its sign, e.g., "+52", "\u22128" or "+0". */
function signed(n: number): string {
  return n < 0 ? `${MINUS}${number(-n)}` : `+${number(n)}`;
}

/** A day with no year, e.g., "December 3". */
function dayOf(date: LocalDate): string {
  return `${MONTHS[date.month - 1] ?? ""} ${date.day}`;
}

/**
 * The last sentence of the footnote of a card whose words show a day, e.g., "Days in UTC.". When a
 * day behind the card is as the file writes it, no zone moved that day, and the sentence says so.
 */
function daysIn(zone: string, asWritten: boolean): string {
  return asWritten ? ` Days in ${zone} or as written.` : ` Days in ${zone}.`;
}

/** Appended to a single-snapshot card's footnote when no snapshot was taken in the year. */
function laterSnapshot(fromLater: boolean): string {
  return fromLater ? " From a later snapshot." : "";
}

/** How a card names two times of one year. */
interface TwoTimes {
  first: string;
  last: string;
  /** With the word that goes before it, e.g., "in January". */
  inFirst: string;
  inLast: string;
  /** Both in a few words, e.g., "January to December". */
  range: string;
  /** "month" when the words name months, "day" when they name days, and "one day" when `range` alone names the day. */
  by: "month" | "day" | "one day";
}

/**
 * Two times of one year by month, e.g., "January". When both are in one month, by day, e.g.,
 * "December 3". When both are on one day, as the start and the end of that day. Each is cut in the zone.
 */
function twoTimes(firstTime: string, lastTime: string, zone: string): TwoTimes {
  const [first, last] = [localDate(firstTime, zone), localDate(lastTime, zone)];
  if (first.month !== last.month) {
    const [from, to] = [MONTHS[first.month - 1] ?? "", MONTHS[last.month - 1] ?? ""];
    return { first: from, last: to, inFirst: `in ${from}`, inLast: `in ${to}`, range: `${from} to ${to}`, by: "month" };
  }
  if (first.day !== last.day) {
    const [from, to] = [dayOf(first), dayOf(last)];
    return { first: from, last: to, inFirst: `on ${from}`, inLast: `on ${to}`, range: `${from} to ${to}`, by: "day" };
  }
  return { first: "the start", last: "the end", inFirst: "at the start", inLast: "at the end", range: `on ${dayOf(first)}`, by: "one day" };
}

/** A day with its year, e.g., "March 14, 2019". */
function longDay(date: LocalDate): string {
  return `${dayOf(date)}, ${date.year}`;
}

function yearInNumbersWords(card: YearInNumbersCard): YearInNumbersWords {
  // A row that counts none is left out, so the card never celebrates a zero.
  const rows: Row[] = [];
  // Without created dates, a change cannot be told from a creation, so the two are one number.
  if (card.created === null) {
    if (card.edited > 0) rows.push({ big: number(card.edited), label: `${families(card.counted, card.edited)} created or edited` });
  } else {
    if (card.created > 0) rows.push({ big: number(card.created), label: `${families(card.counted, card.created)} created` });
    if (card.edited > 0) rows.push(editsRow(card.edited));
  }
  // A family with dates but no created dates, beside one that has them, is counted once for each change.
  if (card.undated && card.undated.count > 0)
    rows.push({ big: number(card.undated.count), label: `${families(card.undated.counted, card.undated.count)} created or edited` });
  if (card.change && card.change.count !== 0) {
    // The change compares snapshots by count, so it has both families even when only one has dates.
    const { count, sinceMonth } = card.change;
    const month = MONTHS[sinceMonth] ?? "";
    const things = families(BOTH, Math.abs(count));
    rows.push(
      count > 0
        ? { big: `+${number(count)}`, label: `more ${things} than in ${month}` }
        : { big: number(-count), label: `fewer ${things} than in ${month}` },
    );
  }
  // A year with no snapshot of its own is read from the first snapshot taken after it.
  const snapshots =
    card.snapshots === 0 ? "from a later snapshot" : `${number(card.snapshots)} ${card.snapshots === 1 ? "snapshot" : "snapshots"}`;
  const footnote =
    card.created === null
      ? `The files give no created dates. ${capital(snapshots)}.`
      : card.undated
        ? `The files give no created dates for ${families(card.undated.counted)}, so each of their changes counts once. ${capital(snapshots)}.`
        : card.counted.length === BOTH.length
          ? `${capital(families(BOTH))}, ${snapshots}.`
          : `Created and edited count ${families(card.counted)} only. ${capital(snapshots)}.`;
  return { key: "year-in-numbers", name: "Your year in numbers", title: "Your year in numbers", rows, footnote };
}

function createsAndEdits(count: number): string {
  return count === 1 ? "1 create or edit" : `${number(count)} creates and edits`;
}

/** The families counted, and the dates they were counted by. Files with no created dates give modified dates only. */
function byDates(counted: readonly DatedFamily[], createdKnown = true): string {
  return createdKnown
    ? `${capital(families(counted))}, by created and modified dates.`
    : `${capital(families(counted))}, by modified dates. The files give no created dates.`;
}

function busiestMonthWords(card: BusiestMonthCard): BusiestMonthWords {
  const at = (month: number) => `${MONTHS[month] ?? ""} at ${number(card.months[month] ?? 0)}`;
  const lowest = card.quietest === null || card.quietest === card.busiest ? "" : `, lowest in ${at(card.quietest)}`;
  return {
    key: "busiest-month",
    name: "Busiest month",
    lead: "Your busiest month was",
    month: MONTHS[card.busiest] ?? "",
    // One change is no launch, so the sentence is said only for a month with more.
    detail: `${changes(card.months[card.busiest] ?? 0, card.createdKnown, card.counted)}.${(card.months[card.busiest] ?? 0) > 1 ? " Something was launching." : ""}`,
    chartLabel: `${card.createdKnown ? "Creates and edits" : "Created or edited"} by month: highest in ${at(card.busiest)}${lowest}.`,
    bars: card.months.map((value, month) => {
      const name = MONTHS[month] ?? "";
      return { letter: name.charAt(0), short: name.slice(0, 3), value, top: month === card.busiest };
    }),
    footnote: byDates(card.counted, card.createdKnown),
  };
}

/** What a count of changes counts: creates and edits, or, with no created dates, the families created or edited. */
function changes(count: number, createdKnown: boolean, counted: readonly DatedFamily[]): string {
  return createdKnown ? createsAndEdits(count) : `${number(count)} ${families(counted, count)} created or edited`;
}

/** The levels of the grid: a day's share of the busiest day, as 1 to 4, and null after the files end. */
const GRID_LEVELS = 4;

function busiestDayWords(card: BusiestDayCard, zone: string): BusiestDayWords {
  const { favorite } = card;
  const year = Number(card.day.slice(0, 4));
  const more = card.createdKnown ? "creates and edits" : `${families(card.counted)} created or edited`;
  const ends = card.end === null ? "" : ` The files end on ${dayOf(card.end)}.`;
  return {
    key: "busiest-day",
    name: "Busiest day",
    lead: "Your busiest day was",
    // The day is already cut in the zone. It has no "Z", so it keeps its digits.
    day: dayOf(localDate(card.day, zone)),
    detail: `A ${card.weekday}, with ${changes(card.count, card.createdKnown, card.counted)}.`,
    weekdayLead: "Your favorite weekday",
    weekdays: { big: `${favorite.weekday}s`, label: changes(favorite.count, card.createdKnown, card.counted) },
    grid: {
      // A date with no zone keeps its own digits, so this is the weekday of January 1 of the year.
      firstWeekday: localDate(`${year}-01-01`, zone).weekday,
      levels: card.days.map((count, index) => (index < card.knownDays ? Math.ceil((GRID_LEVELS * count) / card.count) : null)),
    },
    gridLabel: `Each square is a day of ${year}. A brighter square had more ${more}.${ends}`,
    // A day is taken in the zone, and the footnote names it. No time of day is shown: its zone is often a guess.
    footnote: `${byDates(card.counted, card.createdKnown)}${daysIn(zone, card.asWritten)}`,
  };
}

/**
 * True for an owner "name" that is an ID, as an API client or a technical account can have in
 * place of a name: a UUID, digits alone, or 16 or more hex digits, with an Adobe account domain
 * or none, e.g., "0123456789ABCDEF01234567@techacct.adobe.com".
 */
export function looksLikeId(owner: string): boolean {
  const text = owner.trim();
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(text) || /^\d+$/.test(text) || /^[0-9a-f]{16,}(?:@[\w.-]+)?$/i.test(text);
}

/** "Builder 1", or the owner's name when names are on. An AA owner is a number, and an ID never goes on a card, also when a file gives one as a name. */
function builderName(card: TopBuildersCard, index: number, options: TextOptions): string {
  const owner = card.builders[index]?.owner;
  return options.showNames === true && card.ownersAreNames && owner !== undefined && !looksLikeId(owner) ? owner : `Builder ${index + 1}`;
}

function topBuildersWords(card: TopBuildersCard, options: TextOptions): TopBuildersWords {
  const named = options.showNames === true && card.ownersAreNames;
  const most = card.builders[0]?.created ?? 0;
  return {
    key: "top-builders",
    name: "Top builders",
    title: "Top builders",
    // The team is counted, never named: the lead says how many people created how many.
    lead: `${number(card.owners)} ${card.owners === 1 ? "person" : "people"} created ${number(card.created)} ${families(card.counted, card.created)} this year.`,
    rows: card.builders.map((builder, index) => ({
      rank: String(index + 1),
      builder: builderName(card, index, options),
      count: `${number(builder.created)} created`,
      share: most === 0 ? 0 : builder.created / most,
    })),
    // The owners of a year with no snapshot of its own come from a later one, and the footnote says so.
    footnote: `${capital(families(card.counted))} by owner.${named ? "" : " Names hidden."}${laterSnapshot(card.fromLaterSnapshot)}`,
  };
}

function vintageWords(card: VintageCard, zone: string, options: TextOptions): VintageWords {
  const date = localDate(card.lastChanged, zone);
  const day = longDay(date);
  const since = card.neverEdited ? `Created ${day}, and not changed since.` : `Last changed ${day}.`;
  const years =
    card.fullYears === 0 ? "" : ` ${capital(inWords(card.fullYears))} ${card.fullYears === 1 ? "year" : "years"} without a single edit.`;
  return {
    key: "vintage",
    name: "Vintage award",
    lead: "The vintage award goes to",
    kind: familyLabel(card.family),
    component: hidden("vintage", options) ? null : card.name,
    year: String(date.year),
    detail: `${since}${years}`,
    // The footnote ends with the zone of the day it shows, as every card that shows a day does.
    footnote: `Oldest ${families(card.counted, 1)} nobody changed this year.${laterSnapshot(card.fromLaterSnapshot)}${daysIn(zone, card.asWritten)}`,
  };
}

const MOST_FUNCTIONS = 4;
const MAX_SCORE = 100;

/**
 * cja_auto_sdr's name for a function, in the page's sentence case, e.g., "Segment Filter" as
 * "Segment filter". A word in capitals stays as it is, e.g., "URL Parse" as "URL parse".
 */
function functionName(name: string): string {
  if (name === "Conditional (If)") return "If";
  return name
    .split(" ")
    .map((word, index) => (index > 0 && /^\p{Lu}\p{Ll}+$/u.test(word) ? word.toLowerCase() : word))
    .join(" ");
}

function mostComplexWords(card: MostComplexCard, options: TextOptions): MostComplexWords {
  const chips = card.functionsUsed.slice(0, MOST_FUNCTIONS).map(functionName);
  if (card.metricReferences !== null && card.metricReferences > 0)
    chips.push(`${number(card.metricReferences)} ${card.metricReferences === 1 ? "metric" : "metrics"}`);
  const score = Math.round(card.score);
  return {
    key: "most-complex",
    name: "Most complex",
    lead: "Your most complex build this year",
    component: hidden("most-complex", options) ? null : card.name,
    kind: familyLabel(card.family),
    score: String(score),
    outOf: `/ ${MAX_SCORE} complexity`,
    share: score / MAX_SCORE,
    chips,
    footnote: `Highest score created or edited this year, from cja_auto_sdr.${laterSnapshot(card.fromLaterSnapshot)}`,
  };
}

/** "v2", "v2 and final", "v2, final and old". With `or`, "v2, final or old". */
function joined(words: readonly string[], or: boolean): string {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} ${or ? "or" : "and"} ${words.at(-1) ?? ""}`;
}

function versionRow(card: NamingStyleCard): Row {
  const verb = card.versionEndings === 1 ? "name ends" : "names end";
  return {
    big: number(card.versionEndings),
    label: `${verb} in ${card.endingsFound.length === 0 ? "a version word" : joined(card.endingsFound, true)}`,
  };
}

function namingBlurb(card: NamingStyleCard): string {
  const version = versionRow(card);
  const blurbs: Record<NamingLabel, string> = {
    Librarian: "Described, tagged and easy to find. Everything is on its shelf.",
    Purist: "One style, used almost everywhere. Easy on the eyes.",
    "Chaotic Neutral": `${capital(inWords(card.styles.length))} casing ${card.styles.length === 1 ? "style" : "styles"}, ${inWords(card.separators)} ${card.separators === 1 ? "separator" : "separators"}, and the confidence to use them all.`,
    "Version Collector": `${version.big} ${version.label}. Every draft gets to stay.`,
    Minimalist: "Few descriptions, and names that speak for themselves.",
    Easygoing: "A little of everything, and nothing to extremes.",
  };
  return blurbs[card.label];
}

/** The order of the examples on the mockup. */
const EXAMPLE_ORDER: readonly NamingStyle[] = ["snake", "spaces", "pascal", "kebab"];

function namingStyleWords(card: NamingStyleCard): NamingStyleWords {
  const stats: Row[] = [
    { big: `${card.describedPercent}%`, label: "have a description" },
    { big: `${card.taggedPercent}%`, label: "have a tag" },
  ];
  if (card.versionEndings > 0) stats.push(versionRow(card));
  const share = NAMING_RULES.librarianShare;
  return {
    key: "naming-style",
    name: "Your naming style",
    lead: "Your naming style is",
    label: card.label,
    blurb: namingBlurb(card),
    examples: EXAMPLE_ORDER.filter((style) => card.styles.includes(style)).map((style) => ({ style, text: EXAMPLE_OF[style] })),
    stats,
    footnote:
      (card.label === "Librarian"
        ? `Librarians describe and tag ${share}% or more.`
        : `Room to grow: Librarians describe and tag ${share}%.`) + laterSnapshot(card.fromLaterSnapshot),
  };
}

const FAMILY_NAMES: Readonly<Record<FunctionFamily | TagFamily, string>> = {
  dimension: "dimension",
  metric: "metric",
  segment: "segment",
  calculatedMetric: "calculated metric",
  derivedField: "derived field",
};

/** "segments, calculated metrics and derived fields" for many, "segment, calculated metric or derived field" for one. */
function familyNames(counted: ReadonlyArray<FunctionFamily | TagFamily>, count = 2): string {
  const one = count === 1;
  return joined(
    counted.map((family) => FAMILY_NAMES[family] + (one ? "" : "s")),
    one,
  );
}

function components(count: number): string {
  return `${number(count)} ${count === 1 ? "component" : "components"}`;
}

/**
 * "In 96 calculated metrics. One of 14 functions in use.": each family the favorite is in, with
 * its count, then how many functions are in use when there are two or more.
 */
function functionDetail(card: FavoriteFunctionCard): string {
  const parts = card.favoriteIn.map(({ family, components: count }) => `${number(count)} ${FAMILY_NAMES[family]}${count === 1 ? "" : "s"}`);
  const inUse = card.inUse > 1 ? ` One of ${number(card.inUse)} functions in use.` : "";
  return `In ${joined(parts, false)}.${inUse}`;
}

function favoriteFunctionWords(card: FavoriteFunctionCard): FavoriteFunctionWords {
  const [first, ...next] = card.functions;
  const most = first?.components ?? 0;
  return {
    key: "favorite-function",
    name: "Favorite function",
    lead: "Your favorite function is",
    favorite: functionName(first?.name ?? ""),
    detail: functionDetail(card),
    rows: next.map((one, index) => ({
      rank: String(index + 2),
      name: functionName(one.name),
      count: components(one.components),
      share: most === 0 ? 0 : one.components / most,
    })),
    footnote: `${capital(familyNames(card.counted))}, by the functions they use.${laterSnapshot(card.fromLaterSnapshot)}`,
  };
}

function topTagsWords(card: TopTagsCard, options: TextOptions): TopTagsWords {
  const hide = hidden("top-tags", options);
  const most = card.tags[0]?.components ?? 0;
  return {
    key: "top-tags",
    name: "Top tags",
    title: "Top tags",
    // The lead counts the tags and names none, so it stays when the tags are hidden.
    lead:
      card.different > 1
        ? `${components(card.tagged)} ${card.tagged === 1 ? "carries" : "carry"} ${number(card.different)} different tags.`
        : `${components(card.tagged)} ${card.tagged === 1 ? "has" : "have"} a tag.`,
    rows: card.tags.map((tag, index) => ({
      rank: String(index + 1),
      name: hide ? `Tag ${index + 1}` : tag.name,
      count: components(tag.components),
      share: most === 0 ? 0 : tag.components / most,
    })),
    footnote: `${capital(familyNames(card.counted))}, by tag.${hide ? " Tags hidden." : ""}${laterSnapshot(card.fromLaterSnapshot)}`,
  };
}

function mostSharedWords(card: MostSharedCard, options: TextOptions): MostSharedWords {
  // The files give a count of shares, never who they are, so the card says only the count.
  const people = card.sharedTo === 1 ? "person or group" : "people or groups";
  return {
    key: "most-shared",
    name: "Most shared",
    lead: "Your most shared build",
    kind: familyLabel(card.family),
    component: hidden("most-shared", options) ? null : card.name,
    detail: `Shared with ${number(card.sharedTo)} ${people}.`,
    stat: { big: number(card.shared), label: `${families(card.counted, card.shared)} shared with others` },
    footnote: `${capital(families(card.counted))}, by how many people or groups each is shared with.${laterSnapshot(card.fromLaterSnapshot)}`,
  };
}

/**
 * How many of the approved ones were created or edited this year, e.g., "150 of them were created
 * or edited this year.". "It was created or edited this year." when the one approved was. With
 * none, it says that they held steady when the card knows it, as the vintage award celebrates
 * what nobody needed to change, and is empty when it does not.
 */
function changedLine(approved: number, changed: number, heldSteady: boolean): string {
  if (changed === 0) {
    if (!heldSteady) return "";
    return approved === 1 ? "It held steady this year, with no edits." : "All of them held steady this year, with no edits.";
  }
  if (approved === 1) return "It was created or edited this year.";
  return `${number(changed)} of them ${changed === 1 ? "was" : "were"} created or edited this year.`;
}

/**
 * The approved ones, each family's count, and how many of them were changed this year. No word
 * here judges the rest, and none says how many say yes or no.
 */
function approvedWords(card: ApprovedCard): ApprovedWords {
  const named = card.byFamily.map(({ family }) => family);
  const changed = card.changedThisYear;
  return {
    key: "approved",
    name: "Approved",
    big: number(card.approved),
    label: `${families(named, card.approved)} approved`,
    split:
      card.byFamily.length < 2
        ? []
        : card.byFamily.map(({ family, approved }) => ({ big: number(approved), label: families([family], approved) })),
    thisYear: changedLine(card.approved, changed, card.heldSteady),
    // The footnote names the families of the headline, so it never points at a family with none approved.
    footnote: `${capital(families(named))}, by approval, from cja_auto_sdr.${laterSnapshot(card.fromLaterSnapshot)}`,
  };
}

function plainFamilies(counted: readonly PlainFamily[]): string {
  return counted.map((family) => `${family}s`).join(" and ");
}

function familyGrewWords(card: FamilyGrewCard, zone: string, options: TextOptions): FamilyGrewWords {
  const times = twoTimes(card.first.takenAt, card.last.takenAt, zone);
  const net = card.last.count - card.first.count;
  const names = hidden("family-grew", options) ? [] : newestThatFit(card.newest);
  const where = card.platform === "cja" ? "data view" : "report suite";
  // The name on the page says what the image says.
  const title = net > 0 ? "The family grew" : net < 0 ? "The family slimmed down" : "The family held steady";
  return {
    key: "family-grew",
    name: title,
    title,
    lead: `${capital(plainFamilies(card.counted))} in the ${where}, ${times.range}.`,
    before: { big: number(card.first.count), label: times.inFirst },
    after: { big: number(card.last.count), label: times.inLast },
    added: { big: signed(card.added), label: names.length === 0 ? "added during the year" : `added, newest: ${names.join(", ")}` },
    removed: { big: card.removed === 0 ? "0" : signed(-card.removed), label: "removed during the year" },
    footnote: `Compared by component ID across ${number(card.snapshots)} snapshots.${times.by === "month" ? "" : daysIn(zone, card.asWritten)}`,
  };
}

/** The most letters of the newest names on the family grew card, so its box shows them whole, also in capitals. */
const MOST_NEWEST_LETTERS = 50;
/** The most letters of the one newest name that is too long for the box. */
const MOST_NEWEST_NAME = 40;

/** The newest names that fit in the family grew box: the first always, cut when it is too long, then each that fits whole. */
function newestThatFit(names: readonly string[]): string[] {
  const [first, ...rest] = names;
  if (first === undefined) return [];
  const kept = [cut(first, MOST_NEWEST_NAME)];
  let used = kept[0]?.length ?? 0;
  for (const name of rest) {
    if (used + 2 + name.length > MOST_NEWEST_LETTERS) break;
    kept.push(name);
    used += 2 + name.length;
  }
  return kept;
}

const WHOLE = 100;
const MOST_VERSION = 16;
const MOST_PACK = 24;

/** Text from a file cut to a length, with three dots when it was cut. */
function cut(text: string, most: number): string {
  return text.length > most ? `${text.slice(0, most)}…` : text;
}

function glowUpWords(card: GlowUpCard, zone: string): GlowUpWords {
  const times = twoTimes(card.first.generatedAt, card.last.generatedAt, zone);
  const stopped =
    card.findingsStopped === 0
      ? []
      : [`${number(card.findingsStopped)} ${card.findingsStopped === 1 ? "finding" : "findings"} stopped firing.`];
  // The bars are explained only when there are bars.
  const bars = card.categories.length === 0 ? [] : [`White mark: ${times.first}. Bar: ${times.last}.`];
  const percents = sameLetter(card.first, card.last);
  // A pack version is text from a file. A long one is cut, so the line that follows it stays on the card.
  const version = cut(card.rubricVersion, MOST_VERSION);
  // The pack is named only when the files hold more than one, as the mockup shows the version alone.
  const pack = card.packNamed ? `${cut(card.rubricPack, MOST_PACK)} ` : "";
  return {
    key: "glow-up",
    name: "Glow-up",
    title: "The glow-up",
    // With one letter for both, the percents are the headline, and the letter is not said.
    before: percents ? `${card.first.percent}%` : card.first.grade,
    after: percents ? `${card.last.percent}%` : card.last.grade,
    detail: percents
      ? `${card.last.percent - card.first.percent} points higher ${times.inLast} than ${times.inFirst}.`
      : `${card.first.percent}% ${times.inFirst}, ${card.last.percent}% ${times.inLast}.`,
    categories: card.categories.map((category) => ({
      name: category.name,
      before: category.before / WHOLE,
      after: category.after / WHOLE,
      delta: signed(category.after - category.before),
      top: category.top,
      line: `${category.name}: ${category.before}% to ${category.after}%`,
    })),
    legend: [...bars, ...stopped].join(" "),
    // The glow-up never uses `range`, so it shows a day only when the two grades are on two days of one month.
    footnote: `By sdr-grader's rubric, pack ${pack}${version}. A review aid, not a certificate.${times.by === "day" ? daysIn(zone, card.asWritten) : ""}`,
  };
}

function plural(count: number, one: string, many: string): string {
  return `${number(count)} ${count === 1 ? one : many}`;
}

/** The edits row, as the year in numbers words it. */
function editsRow(edited: number): Row {
  return { big: number(edited), label: edited === 1 ? "edit to one you already had" : "edits to the ones you already had" };
}

function createdRow(created: number, counted: readonly DatedFamily[]): Row {
  return { big: number(created), label: `${families(counted, created)} created` };
}

/** Shown as the second stat of The builder or The refiner when the other count is zero or unknown. */
function activeMonthsRow(months: number): Row {
  return { big: number(months), label: months === 1 ? "active month this year" : "active months this year" };
}

/**
 * The words of each archetype: the label, one sentence that says why, and the numbers its rule
 * read. Each sentence celebrates. None compares the person with anyone, and a count of none is
 * left out, so no card says what the person did not do.
 */
function archetypeWords(card: ArchetypeCard): ArchetypeWords {
  const common = {
    key: "archetype",
    name: "Your archetype",
    lead: "Your archetype is",
    label: card.label,
    // The chips and the line of the alt text come from one list, so they say the same labels.
    chips: ARCHETYPE_LABELS.map((label) => ({ label, lit: label === card.label })),
    oneOf: `One of ${inWords(ARCHETYPE_LABELS.length)} archetypes: ${joined(
      ARCHETYPE_LABELS.map((label) => label.charAt(0).toLowerCase() + label.slice(1)),
      false,
    )}.`,
  } as const;
  switch (card.label) {
    case "The architect": {
      const functions = number(card.functionsInUse);
      const score = String(Math.round(card.highestScore));
      // The most complex card shows the highest score touched this year. This one is over the
      // whole data view, so the words say so, and the two numbers do not read as a mistake.
      return {
        ...common,
        why: `${functions} different functions, and a build in the data view that scores ${score} of ${MAX_SCORE}. Your data view is built for hard questions.`,
        stats: [
          { big: functions, label: "different functions in use" },
          { big: score, label: `highest complexity score in the data view, of ${MAX_SCORE}` },
        ],
        footnote: `${capital(familyNames(card.counted))} in the data view, built in any year, from cja_auto_sdr.${laterSnapshot(card.fromLaterSnapshot)}`,
      };
    }
    case "The collaborator": {
      const things = families(card.counted);
      // The owners are counted, never named.
      return {
        ...common,
        why: `${number(card.owners)} ${card.owners === 1 ? "person" : "people"} created ${things} this year. Good work is a team effort.`,
        stats: [
          { big: number(card.owners), label: `${card.owners === 1 ? "person" : "people"} who created ${things}` },
          createdRow(card.created, card.counted),
        ],
        footnote: `${capital(things)}, by owner. No one is named.${laterSnapshot(card.fromLaterSnapshot)}`,
      };
    }
    case "The builder": {
      const creations = plural(card.created, "creation", "creations");
      const why = card.edited === 0 ? creations : `${creations} to ${plural(card.edited, "edit", "edits")}`;
      return {
        ...common,
        why: `${why}. You spent the year making something new.`,
        stats: [createdRow(card.created, card.counted), card.edited === 0 ? activeMonthsRow(card.activeMonths) : editsRow(card.edited)],
        footnote: `${byDates(card.counted)}${laterSnapshot(card.fromLaterSnapshot)}`,
      };
    }
    case "The refiner": {
      // With no created dates, a creation cannot be told from an edit, so the two are one number.
      if (card.created === null) {
        const changed = `${number(card.edited)} ${families(card.counted, card.edited)} created or edited`;
        return {
          ...common,
          why: `${changed}. You spent the year shaping what you have.`,
          stats: [
            { big: number(card.edited), label: `${families(card.counted, card.edited)} created or edited` },
            activeMonthsRow(card.activeMonths),
          ],
          footnote: `${byDates(card.counted, false)}${laterSnapshot(card.fromLaterSnapshot)}`,
        };
      }
      const edits = plural(card.edited, "edit", "edits");
      const why = card.created === 0 ? edits : `${edits} to ${plural(card.created, "creation", "creations")}`;
      return {
        ...common,
        why: `${why}. You spent the year making what you have better.`,
        stats: [editsRow(card.edited), card.created === 0 ? activeMonthsRow(card.activeMonths) : createdRow(card.created, card.counted)],
        footnote: `${byDates(card.counted)}${laterSnapshot(card.fromLaterSnapshot)}`,
      };
    }
    case "The keeper":
    default: {
      const where = card.platform === "cja" ? "data view" : "report suite";
      // The components are the count in one snapshot. The keeper is given only for a year with a snapshot of its own.
      const held = `${plural(card.components, "component", "components")} in the ${where}`;
      const snapshots = `${plural(card.snapshots, "snapshot", "snapshots")} this year`;
      return {
        ...common,
        why: `${held}, and ${snapshots}. You keep a record of the ${where}.`,
        stats: [
          { big: number(card.components), label: `${card.components === 1 ? "component" : "components"} in the ${where}` },
          { big: number(card.snapshots), label: `${card.snapshots === 1 ? "snapshot" : "snapshots"} this year` },
        ],
        footnote: `Every component in the ${where}.`,
      };
    }
  }
}

/** The words of every card that has its input, in the order of the cards, in the parts an image is drawn from. */
export function cardWords(cards: Cards, options: TextOptions = {}): CardWords[] {
  return [
    cards.yearInNumbers && yearInNumbersWords(cards.yearInNumbers),
    cards.busiestMonth && busiestMonthWords(cards.busiestMonth),
    cards.busiestDay && busiestDayWords(cards.busiestDay, cards.zone),
    cards.topBuilders && topBuildersWords(cards.topBuilders, options),
    cards.vintage && vintageWords(cards.vintage, cards.zone, options),
    cards.mostComplex && mostComplexWords(cards.mostComplex, options),
    cards.namingStyle && namingStyleWords(cards.namingStyle),
    cards.favoriteFunction && favoriteFunctionWords(cards.favoriteFunction),
    cards.topTags && topTagsWords(cards.topTags, options),
    cards.mostShared && mostSharedWords(cards.mostShared, options),
    cards.approved && approvedWords(cards.approved),
    cards.familyGrew && familyGrewWords(cards.familyGrew, cards.zone, options),
    cards.glowUp && glowUpWords(cards.glowUp, cards.zone),
    cards.archetype && archetypeWords(cards.archetype),
  ].filter((words) => words !== null);
}

export interface SummaryOptions extends TextOptions {
  /** The name in the title, e.g., the data view's name. */
  implementationName: string;
  /** True for the page's own sample data. The summary then says so. */
  sample: boolean;
}

const MOST_TILES = 6;

/** The summary of the cards that have their input, or null when there is none. */
export function summaryWords(cards: Cards, options: SummaryOptions): SummaryWords | null {
  const tiles: SummaryWords["tiles"] = [];
  const { yearInNumbers, busiestMonth, topBuilders, namingStyle, familyGrew, glowUp, vintage, mostComplex } = cards;
  if (yearInNumbers) {
    // "calc metrics" is short for the small tile. The card itself spells it out.
    const count = yearInNumbers.created ?? yearInNumbers.edited;
    const counted =
      yearInNumbers.counted.length === BOTH.length
        ? count === 1
          ? "segment or calc metric"
          : "segments and calc metrics"
        : families(yearInNumbers.counted, count);
    // Only "segments, created or edited" fits the tile. Any other family's name is too long, so the
    // line names none, as the busiest month tile beside it does. The year in numbers card names them.
    if (count === 0) {
      // A zero is no tile: the summary never celebrates one.
    } else if (yearInNumbers.created === null) {
      const segmentsAlone = yearInNumbers.counted.length === 1 && yearInNumbers.counted[0] === "segment";
      const small = segmentsAlone ? `${counted}, created or edited` : "created or edited";
      tiles.push({ label: "CHANGES", big: number(count), small });
    } else tiles.push({ label: "CREATED", big: number(count), small: counted });
  }
  if (busiestMonth) {
    const most = busiestMonth.months[busiestMonth.busiest] ?? 0;
    // The tile is small, so it names no family, as "5 creates and edits" names none. The card names them.
    tiles.push({
      label: "BUSIEST MONTH",
      big: MONTHS[busiestMonth.busiest] ?? "",
      small: busiestMonth.createdKnown ? createsAndEdits(most) : `${number(most)} created or edited`,
    });
  }
  const first = topBuilders?.builders[0];
  if (topBuilders && first)
    tiles.push({ label: "TOP BUILDER", big: builderName(topBuilders, 0, options), small: `${number(first.created)} created` });
  if (namingStyle) tiles.push({ label: "NAMING STYLE", big: namingStyle.label, small: `${namingStyle.describedPercent}% described` });
  if (familyGrew) {
    const net = familyGrew.last.count - familyGrew.first.count;
    const small = plainFamilies(familyGrew.counted);
    if (net === 0) tiles.push({ label: "HELD STEADY AT", big: number(familyGrew.last.count), small });
    else tiles.push({ label: net < 0 ? "CHANGED BY" : "GREW BY", big: signed(net), small });
  }
  if (glowUp) {
    const range = `${glowUp.first.percent}% to ${glowUp.last.percent}%`;
    tiles.push(
      sameLetter(glowUp.first, glowUp.last)
        ? { label: "GLOW-UP", big: range, small: `${glowUp.last.percent - glowUp.first.percent} points higher` }
        : { label: "GLOW-UP", big: `${glowUp.first.grade} to ${glowUp.last.grade}`, small: range },
    );
  }
  // The vintage award and the most complex build get a tile when there is room left.
  if (vintage) {
    const years = vintage.fullYears;
    const small = years === 0 ? "the longest without an edit" : `${number(years)} ${years === 1 ? "year" : "years"} without an edit`;
    tiles.push({ label: "VINTAGE AWARD", big: `Since ${localDate(vintage.lastChanged, cards.zone).year}`, small });
  }
  if (mostComplex) tiles.push({ label: "MOST COMPLEX", big: `${Math.round(mostComplex.score)} / ${MAX_SCORE}`, small: "complexity score" });
  if (tiles.length === 0) return null;

  // The tiles come from the snapshots the cards read. Only a year with no snapshot at all is from its grades. A glow-up has two or more.
  const { snapshots } = cards;
  const from =
    snapshots === null
      ? glowUp
        ? `From ${number(glowUp.grades)} grades.`
        : ""
      : snapshots === 0
        ? "From a later snapshot."
        : `From ${number(snapshots)} ${snapshots === 1 ? "snapshot" : "snapshots"}.`;
  return {
    key: "summary",
    name: "Summary",
    eyebrow: "SDR WRAPPED",
    title: options.implementationName,
    year: String(cards.year),
    tiles: tiles.slice(0, MOST_TILES),
    footnote: options.sample ? "Sample data." : from,
    credit: `${CREDIT} · ${PAGE_ADDRESS}`,
  };
}

function rowLine(row: Row): string {
  return `${row.big} ${row.label}`;
}

function rankedLine(row: RankedRow): string {
  return `${row.rank}. ${row.name}, ${row.count}`;
}

/** The words of one card as plain lines, top to bottom, for people who cannot see the image. */
export function linesOf(words: CardWords | SummaryWords): string[] {
  switch (words.key) {
    case "year-in-numbers":
      return words.rows.map(rowLine);
    case "busiest-month":
      return [
        words.lead,
        words.month,
        words.detail,
        words.chartLabel,
        words.bars.map((bar) => `${bar.short} ${number(bar.value)}`).join(", "),
      ];
    case "busiest-day":
      return [words.lead, words.day, words.detail, words.gridLabel, words.weekdayLead, `${words.weekdays.big}: ${words.weekdays.label}`];
    case "top-builders":
      return [words.lead, ...words.rows.map((row) => `${row.rank}. ${row.builder}, ${row.count}`)];
    case "vintage":
      return [words.lead, words.kind, ...(words.component === null ? [] : [words.component]), words.year, words.detail];
    case "most-complex":
      return [
        words.lead,
        ...(words.component === null ? [] : [words.component]),
        words.kind,
        `${words.score} ${words.outOf}`,
        ...words.chips,
      ];
    case "naming-style":
      return [
        words.lead,
        words.label,
        words.blurb,
        ...(words.examples.length === 0 ? [] : [words.examples.map((example) => example.text).join(", ")]),
        ...words.stats.map(rowLine),
      ];
    case "favorite-function":
      // The image draws no rank on the next rows, up to four, so their lines have none either.
      return [words.lead, words.favorite, words.detail, ...words.rows.map((row) => `${row.name}, ${row.count}`)];
    case "top-tags":
      return [words.title, words.lead, ...words.rows.map(rankedLine)];
    case "most-shared":
      return [words.lead, words.kind, ...(words.component === null ? [] : [words.component]), words.detail, rowLine(words.stat)];
    case "approved":
      return [`${words.big} ${words.label}`, ...words.split.map(rowLine), ...(words.thisYear ? [words.thisYear] : [])];
    case "family-grew":
      return [words.title, words.lead, ...[words.before, words.after, words.added, words.removed].map(rowLine)];
    case "glow-up":
      return [
        words.title,
        `${words.before} to ${words.after}`,
        words.detail,
        ...words.categories.map((category) => `${category.line}, ${category.delta}`),
        ...(words.legend === "" ? [] : [words.legend]),
      ];
    case "archetype":
      return [words.lead, words.label, words.why, words.oneOf, ...words.stats.map(rowLine)];
    case "summary":
    default:
      return [`${words.title}, ${words.year}`, ...words.tiles.map((tile) => `${tile.label}: ${tile.big}, ${tile.small}`)];
  }
}

/** The words of every card that has its input, as plain lines. */
export function cardTexts(cards: Cards, options: TextOptions = {}): CardText[] {
  return cardWords(cards, options).map((words) => ({ key: words.key, name: words.name, lines: linesOf(words), footnote: words.footnote }));
}
