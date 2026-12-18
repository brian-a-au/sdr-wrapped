/**
 * Made-up component names in four styles. Every name has two or three words, so its style can
 * be told from its form: "Page Name", "page_name", "PageName" or "page-name".
 */
import type { Random } from "./random.ts";

export type Style = "spaces" | "snake" | "pascal" | "kebab";
export const STYLES: readonly Style[] = ["spaces", "snake", "pascal", "kebab"];

/** An ending that marks a second try at a name. */
export type VersionEnding = "v2" | "final";

// No word here ends in "new" or "old", and none is "v2" or "final", so only the planted names
// have a version ending.
const WORDS = [
  "page",
  "view",
  "visit",
  "visitor",
  "order",
  "cart",
  "checkout",
  "product",
  "revenue",
  "campaign",
  "channel",
  "search",
  "internal",
  "external",
  "mobile",
  "tablet",
  "desktop",
  "video",
  "start",
  "complete",
  "form",
  "submit",
  "error",
  "login",
  "signup",
  "account",
  "member",
  "region",
  "country",
  "store",
  "category",
  "brand",
  "price",
  "discount",
  "coupon",
  "refund",
  "shipping",
  "payment",
  "method",
  "device",
  "browser",
  "referrer",
  "landing",
  "exit",
  "bounce",
  "session",
  "event",
  "click",
  "scroll",
  "share",
  "email",
  "social",
  "paid",
  "organic",
  "direct",
  "partner",
  "content",
  "article",
  "author",
  "section",
  "plan",
  "trial",
  "upgrade",
  "renewal",
  "churn",
  "support",
  "ticket",
  "survey",
  "score",
  "rate",
] as const;

function capital(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function styled(words: readonly string[], style: Style): string {
  switch (style) {
    case "spaces":
      return words.map(capital).join(" ");
    case "snake":
      return words.join("_");
    case "pascal":
      return words.map(capital).join("");
    case "kebab":
      return words.join("-");
  }
}

/** Makes names, each one only once. */
export class NameMaker {
  private readonly used = new Set<string>();
  private readonly random: Random;

  constructor(random: Random) {
    this.random = random;
  }

  /** Keeps a name that was written by hand from being made again. */
  reserve(name: string): void {
    this.used.add(name.toLowerCase().replaceAll(/[^a-z0-9]/g, ""));
  }

  next(style: Style, ending: VersionEnding | null = null): string {
    for (let attempt = 0; attempt < 10_000; attempt += 1) {
      const count = this.random.next() < 0.7 ? 2 : 3;
      const words: string[] = [];
      while (words.length < count) {
        const word = this.random.pick(WORDS);
        if (!words.includes(word)) words.push(word);
      }
      if (ending) words.push(ending);
      const key = words.join("");
      if (this.used.has(key)) continue;
      this.used.add(key);
      return styled(words, style);
    }
    throw new Error("The word list is too small for this many names.");
  }
}

const DESCRIPTIONS = [
  "Used in the weekly report.",
  "Kept by the analytics team.",
  "See the tracking plan for the rule.",
  "Built for the launch dashboard.",
  "Checked each quarter.",
  "Feeds the leadership scorecard.",
] as const;

export function madeUpDescription(random: Random): string {
  return random.pick(DESCRIPTIONS);
}

const TAGS = ["core", "marketing", "kpi", "web", "app", "finance", "product", "legacy", "qa", "exec"] as const;

/** One or two tags. */
export function madeUpTags(random: Random): string[] {
  const first = random.pick(TAGS);
  const second = random.pick(TAGS);
  return random.next() < 0.3 && second !== first ? [first, second] : [first];
}
