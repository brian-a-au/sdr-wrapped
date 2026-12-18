/**
 * The words of each card, as the mockup has them. These are plain functions with no DOM, so
 * unit tests can check every word.
 *
 * Rules for the words: celebrate, never shame. Say what a number counts. Never call a component
 * unused. Show no ID, and no owner unless the person turns names on.
 */
import type { BusiestMonthCard } from "./busiest-month.ts";
import type { Cards } from "./index.ts";
import type { MostComplexCard } from "./most-complex.ts";
import { EXAMPLE_OF, NAMING_RULES, type NamingLabel, type NamingStyle } from "./naming-rules.ts";
import type { NamingStyleCard } from "./naming-style.ts";
import type { TopBuildersCard } from "./top-builders.ts";
import type { VintageCard } from "./vintage.ts";
import type { YearInNumbersCard } from "./year-in-numbers.ts";
import type { DatedFamily } from "./year-view.ts";

export type CardKey = "year-in-numbers" | "busiest-month" | "top-builders" | "vintage" | "most-complex" | "naming-style";

export interface CardText {
  key: CardKey;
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
}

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

/** A day in UTC, e.g., "March 14, 2019". */
function longDay(iso: string): string {
  return `${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ""} ${Number(iso.slice(8, 10))}, ${iso.slice(0, 4)}`;
}

function yearInNumbersText(card: YearInNumbersCard): CardText {
  const lines = [
    `${number(card.created)} ${families(card.counted, card.created)} created`,
    card.edited === 1 ? "1 edit to one you already had" : `${number(card.edited)} edits to the ones you already had`,
  ];
  if (card.change) {
    // The change compares snapshots by count, so it has both families even when only one has dates.
    const { count, sinceMonth } = card.change;
    const month = MONTHS[sinceMonth] ?? "";
    const things = families(BOTH, Math.abs(count));
    if (count > 0) lines.push(`+${number(count)} more ${things} than in ${month}`);
    else if (count < 0) lines.push(`${number(-count)} fewer ${things} than in ${month}`);
    else lines.push(`The same number of ${families(BOTH)} as in ${month}`);
  }
  // A year with no snapshot of its own is read from the first snapshot taken after it.
  const snapshots =
    card.snapshots === 0 ? "from a later snapshot" : `${number(card.snapshots)} ${card.snapshots === 1 ? "snapshot" : "snapshots"}`;
  const footnote =
    card.counted.length === BOTH.length
      ? `${capital(families(BOTH))}, ${snapshots}.`
      : `Created and edited count ${families(card.counted)} only. ${capital(snapshots)}.`;
  return { key: "year-in-numbers", name: "Your year in numbers", lines, footnote };
}

function busiestMonthText(card: BusiestMonthCard): CardText {
  const at = (month: number) => `${MONTHS[month] ?? ""} at ${number(card.months[month] ?? 0)}`;
  const most = card.months[card.busiest] ?? 0;
  const lowest = card.quietest === card.busiest ? "" : `, lowest in ${at(card.quietest)}`;
  return {
    key: "busiest-month",
    name: "Busiest month",
    lines: [
      "Your busiest month was",
      MONTHS[card.busiest] ?? "",
      `${most === 1 ? "1 create or edit" : `${number(most)} creates and edits`}. Something was launching.`,
      `Creates and edits by month: highest in ${at(card.busiest)}${lowest}.`,
      card.months.map((count, month) => `${(MONTHS[month] ?? "").slice(0, 3)} ${number(count)}`).join(", "),
    ],
    footnote: `${capital(families(card.counted))}, by created and modified dates.`,
  };
}

function topBuildersText(card: TopBuildersCard, options: TextOptions): CardText {
  // An AA owner is a number, and an ID never goes on a card.
  const named = options.showNames === true && card.ownersAreNames;
  return {
    key: "top-builders",
    name: "Top builders",
    lines: [
      card.builders.length === 1 ? "The person who made the most this year." : "The people who made the most this year.",
      ...card.builders.map(
        (builder, index) => `${index + 1}. ${named ? builder.owner : `Builder ${index + 1}`}, ${number(builder.created)} created`,
      ),
    ],
    footnote: `${capital(families(card.counted))} by owner.${named ? "" : " Names hidden."}`,
  };
}

function vintageText(card: VintageCard): CardText {
  const day = longDay(card.lastChanged);
  const since = card.neverEdited ? `Created ${day}, and not changed since.` : `Last changed ${day}.`;
  const years =
    card.fullYears === 0 ? "" : ` ${capital(inWords(card.fullYears))} ${card.fullYears === 1 ? "year" : "years"} without a single edit.`;
  return {
    key: "vintage",
    name: "Vintage award",
    lines: [
      "The vintage award goes to",
      familyLabel(card.family),
      ...(card.name === null ? [] : [card.name]),
      card.lastChanged.slice(0, 4),
      `${since}${years}`,
    ],
    footnote: `Oldest ${families(card.counted, 1)} nobody changed this year.`,
  };
}

const MOST_FUNCTIONS = 4;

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

function mostComplexText(card: MostComplexCard): CardText {
  const lines = [
    "Your most complex build this year",
    ...(card.name === null ? [] : [card.name]),
    familyLabel(card.family),
    `${Math.round(card.score)} / 100 complexity`,
  ];
  lines.push(...card.functionsUsed.slice(0, MOST_FUNCTIONS).map(functionName));
  if (card.metricReferences !== null && card.metricReferences > 0)
    lines.push(`${number(card.metricReferences)} ${card.metricReferences === 1 ? "metric" : "metrics"}`);
  return { key: "most-complex", name: "Most complex", lines, footnote: "Highest score created or edited this year, from cja_auto_sdr." };
}

/** "v2", "v2 or final", "v2, final or old". */
function orList(words: readonly string[]): string {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} or ${words.at(-1) ?? ""}`;
}

function versionLine(card: NamingStyleCard): string {
  const subject = card.versionEndings === 1 ? "1 name ends" : `${number(card.versionEndings)} names end`;
  return `${subject} in ${card.endingsFound.length === 0 ? "a version word" : orList(card.endingsFound)}`;
}

function namingBlurb(card: NamingStyleCard): string {
  const blurbs: Record<NamingLabel, string> = {
    Librarian: "Described, tagged and easy to find. Everything is on its shelf.",
    Purist: "One style, used almost everywhere. Easy on the eyes.",
    "Chaotic Neutral": `${capital(inWords(card.styles.length))} casing ${card.styles.length === 1 ? "style" : "styles"}, ${inWords(card.separators)} ${card.separators === 1 ? "separator" : "separators"}, and the confidence to use them all.`,
    "Version Collector": `${versionLine(card)}. Every draft gets to stay.`,
    Minimalist: "Few descriptions, and names that speak for themselves.",
    Easygoing: "A little of everything, and nothing to extremes.",
  };
  return blurbs[card.label];
}

/** The order of the examples on the mockup. */
const EXAMPLE_ORDER: readonly NamingStyle[] = ["snake", "spaces", "pascal", "kebab"];

function namingStyleText(card: NamingStyleCard): CardText {
  const lines = ["Your naming style is", card.label, namingBlurb(card)];
  // The examples are made-up names in the styles in use. Real component names stay off this card.
  const examples = EXAMPLE_ORDER.filter((style) => card.styles.includes(style)).map((style) => EXAMPLE_OF[style]);
  if (examples.length > 0) lines.push(examples.join(", "));
  lines.push(`${card.describedPercent}% have a description`, `${card.taggedPercent}% have a tag`);
  if (card.versionEndings > 0) lines.push(versionLine(card));
  const share = NAMING_RULES.librarianShare;
  const footnote =
    card.label === "Librarian" ? `Librarians describe and tag ${share}% or more.` : `Room to grow: Librarians describe and tag ${share}%.`;
  return { key: "naming-style", name: "Your naming style", lines, footnote };
}

/** The words of every card that has its input, in the order of the cards. */
export function cardTexts(cards: Cards, options: TextOptions = {}): CardText[] {
  return [
    cards.yearInNumbers && yearInNumbersText(cards.yearInNumbers),
    cards.busiestMonth && busiestMonthText(cards.busiestMonth),
    cards.topBuilders && topBuildersText(cards.topBuilders, options),
    cards.vintage && vintageText(cards.vintage),
    cards.mostComplex && mostComplexText(cards.mostComplex),
    cards.namingStyle && namingStyleText(cards.namingStyle),
  ].filter((text) => text !== null);
}
