/**
 * The rules of the naming style card, in one place: how a name's style is told, what counts as
 * a version ending, and which label an implementation gets.
 *
 * Change a threshold in NAMING_RULES. tests/unit/naming-rules.test.ts has a test for each label.
 */

/** Every share is a percent from 0 to 100. */
export const NAMING_RULES = {
  /** No style is told from fewer names with a style than this. One "page_name" among one-word names is not a style. */
  styleMinNames: 10,
  /** A style is in use when at least this share of the names with a style have it. A few stray names do not make a style. */
  styleInUseShare: 5,
  /** Librarian: at least this share has a description, and at least this share has a tag. */
  librarianShare: 80,
  /** Purist: at least this share of the names with a style have the same one. */
  puristShare: 90,
  /** Chaotic Neutral: at least this many styles in use, and this many separators. */
  chaoticStyles: 3,
  chaoticSeparators: 2,
  /** Version Collector: at least this many names end in a version word. */
  versionCollectorNames: 10,
  /** Minimalist: under this share has a description. */
  minimalistShare: 20,
} as const;

export type NamingStyle = "spaces" | "snake" | "kebab" | "pascal";

/**
 * The style of a name of two or more words: "Page Name", "page_name", "page-name" or
 * "PageName". A name of one word has no style, since it fits every one of them.
 */
export function styleOf(name: string): NamingStyle | null {
  const text = name.trim();
  if (/\s/.test(text)) return "spaces";
  if (text.includes("_")) return "snake";
  if (text.includes("-")) return "kebab";
  // A capital letter after a small letter or a digit starts a new word, as in "PageName" and "pageName".
  return /[a-z0-9][A-Z]/.test(text) ? "pascal" : null;
}

/** The separator of each style. Words joined by capitals have none. */
export const SEPARATOR_OF: Readonly<Record<NamingStyle, string | null>> = { spaces: " ", snake: "_", kebab: "-", pascal: null };

/** The same made-up name in each style, to show on the card. A real component name is never shown there. */
export const EXAMPLE_OF: Readonly<Record<NamingStyle, string>> = {
  spaces: "Page Name",
  snake: "page_name",
  kebab: "page-name",
  pascal: "PageName",
};

export type VersionEnding = "v2" | "final" | "new" | "old";

/** In this order wherever endings are listed. */
export const VERSION_ENDINGS: readonly VersionEnding[] = ["v2", "final", "new", "old"];

/**
 * The version word a name ends in, if any: "v2" (for v and any number), "final", "new" or "old".
 * The word must be the last of two or more words, so "Renewal" and "New visitors" have none.
 */
export function versionEnding(name: string): VersionEnding | null {
  const words = name
    .split(/[\s_-]+|(?<=[a-z0-9])(?=[A-Z])/)
    .map((word) => word.replaceAll(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").toLowerCase())
    .filter((word) => word !== "");
  const last = words.at(-1);
  if (words.length < 2 || last === undefined) return null;
  if (/^v\d+$/.test(last)) return "v2";
  return last === "final" || last === "new" || last === "old" ? last : null;
}

export interface NamingFacts {
  describedShare: number;
  taggedShare: number;
  stylesInUse: number;
  separatorsInUse: number;
  /** The share of the most used style among the names with a style. */
  topStyleShare: number;
  versionEndings: number;
}

export type NamingLabel = "Librarian" | "Purist" | "Chaotic Neutral" | "Version Collector" | "Minimalist" | "Easygoing";

/** The first label whose rule holds is the one given. The last one always holds. */
const LABELS: ReadonlyArray<readonly [NamingLabel, (facts: NamingFacts) => boolean]> = [
  ["Librarian", (facts) => facts.describedShare >= NAMING_RULES.librarianShare && facts.taggedShare >= NAMING_RULES.librarianShare],
  ["Purist", (facts) => facts.topStyleShare >= NAMING_RULES.puristShare],
  [
    "Chaotic Neutral",
    (facts) => facts.stylesInUse >= NAMING_RULES.chaoticStyles && facts.separatorsInUse >= NAMING_RULES.chaoticSeparators,
  ],
  ["Version Collector", (facts) => facts.versionEndings >= NAMING_RULES.versionCollectorNames],
  ["Minimalist", (facts) => facts.describedShare < NAMING_RULES.minimalistShare],
  ["Easygoing", () => true],
];

export function labelFor(facts: NamingFacts): NamingLabel {
  return LABELS.find(([, holds]) => holds(facts))?.[0] ?? "Easygoing";
}
