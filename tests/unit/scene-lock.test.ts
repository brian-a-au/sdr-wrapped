/**
 * The lock: a hash of the scene of every card and of the summary, on both samples and on the
 * small set of the shapes that real files showed, in every year the page offers for them. A change to one of these scenes, by even a pixel, fails here.
 *
 * The lock holds scenes, so it does not see what only svg.ts, canvas.ts, a font file or the alt text
 * carries.
 *
 * The lock file is written again only on purpose, when a change means to move a card's scene, by
 * this command: SCENE_LOCK_WRITE=1 npx vitest run tests/unit/scene-lock.test.ts -u
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildCards } from "../../src/cards/index.ts";
import { CARDS_WITH_NAMES, cardWords, type CardWords, summaryWords, type SummaryWords, type TextOptions } from "../../src/cards/text.ts";
import type { Measure, Shape } from "../../src/render/scene.ts";
import { yearsToTry } from "../../src/page/describe.ts";
import { cardScene } from "../../src/render/scenes.ts";
import { expectedCounts, loadFixtures, modelOf } from "./helpers/fixtures.ts";
import { measure as even } from "./helpers/measure.ts";

const WRITING = process.env.SCENE_LOCK_WRITE === "1";
const lockPath = path.join(import.meta.dirname, "scene-lock.json");
const MISSING =
  "tests/unit/scene-lock.json is missing. It is written only by SCENE_LOCK_WRITE=1 npx vitest run tests/unit/scene-lock.test.ts -u";
const MOVED =
  "A card's scene moved. If the change means to move it, write the lock again with SCENE_LOCK_WRITE=1 npx vitest run tests/unit/scene-lock.test.ts -u, and name the cards that moved in the commit message. If it does not, find what moved it.";

/**
 * 8 combinations × 2 measures, so 16 for each card of a sample and year. The summary counts twice,
 * as the sample and as a person's own files (summary-own):
 * CJA 2026, 16: 256. CJA 2025, 14: 224. AA 2026, 11: 176. AA 2025, 10: 160.
 * The shapes of real files 2026, 13: 208. 2025, 6: 96.
 */
const LOCK_ENTRIES = 1120;

const NARROW = new Set(["i", "l", ".", ",", ":", ";", "'", "|", " "]);
const WIDE = new Set(["m", "w", "M", "W", "@"]);

/** A measure whose widths differ by letter, so a change that shows only with uneven widths still moves a hash. */
const varied: Measure = (text, font) => {
  let width = 0;
  for (const letter of text) {
    let share = 0.5;
    if (NARROW.has(letter)) share = 0.3;
    else if (WIDE.has(letter)) share = 0.9;
    else if (/[A-Z]/.test(letter)) share = 0.7;
    else if (/[0-9]/.test(letter)) share = 0.55;
    width += font.size * share;
  }
  return width;
};

const { cja, aa, shapes } = expectedCounts();
/** The years the page offers for each sample, newest first. A test checks them against the page's own list. */
const SAMPLES = [
  { name: "cja", folders: ["cja", "grader"], implementation: cja.implementation.name as string, years: [2026, 2025] },
  { name: "aa", folders: ["aa"], implementation: aa.implementation.name as string, years: [2026, 2025] },
  { name: "shapes", folders: ["shapes"], implementation: shapes.implementation.name as string, years: [2026, 2025] },
];
const ZONES = ["UTC", "Asia/Tokyo"];
/** "names": people's names on, and every component name and tag hidden. */
const OPTION_SETS: ReadonlyArray<[string, TextOptions]> = [
  ["default", {}],
  ["names", { showNames: true, hideNames: new Set(CARDS_WITH_NAMES) }],
];
const SHAPES: readonly Shape[] = ["square", "story"];
const MEASURES: ReadonlyArray<[string, Measure]> = [
  ["even", even],
  ["varied", varied],
];

function hashes(): Record<string, string> {
  const all: Record<string, string> = {};
  for (const sample of SAMPLES) {
    const model = modelOf(loadFixtures(...sample.folders));
    for (const year of sample.years) {
      for (const zone of ZONES) {
        const cards = buildCards(model, year, zone);
        for (const [optionName, options] of OPTION_SETS) {
          // The summary is drawn twice: as the sample, whose footnote is "Sample data.", and as a
          // person's own files, whose footnote says where its tiles are from. No other card reads sample.
          const summary = summaryWords(cards, { ...options, implementationName: sample.implementation, sample: true });
          const own = summaryWords(cards, { ...options, implementationName: sample.implementation, sample: false });
          const words: Array<[string, CardWords | SummaryWords]> = [
            ...cardWords(cards, options).map((one): [string, CardWords] => [one.key, one]),
            ...(summary ? [["summary", summary] as [string, SummaryWords]] : []),
            ...(own ? [["summary-own", own] as [string, SummaryWords]] : []),
          ];
          for (const shape of SHAPES) {
            for (const [measureName, measure] of MEASURES) {
              for (const [name, one] of words) {
                const scene = cardScene(one, { year, implementation: sample.implementation, shape }, measure);
                all[`${sample.name} ${year} ${zone} ${optionName} ${shape} ${measureName} ${name}`] = createHash("sha256")
                  .update(JSON.stringify(scene))
                  .digest("hex");
              }
            }
          }
        }
      }
    }
  }
  return all;
}

/** The lock file's text, from the scenes as the code draws them now. */
function lockText(): string {
  const found = hashes();
  expect(Object.keys(found)).toHaveLength(LOCK_ENTRIES);
  return `${JSON.stringify(found, null, 2)}\n`;
}

// Outside the write command, the file is only read. toMatchFileSnapshot would write a missing file
// when CI is not set, and overwrite a changed one under -u, so only the write command calls it.
describe("the scene lock", () => {
  it.skipIf(WRITING)("has its lock file, with every entry", () => {
    expect(existsSync(lockPath), MISSING).toBe(true);
    expect(Object.keys(JSON.parse(readFileSync(lockPath, "utf8")) as object)).toHaveLength(LOCK_ENTRIES);
  });

  it("locks every year the page offers for each sample, in each zone", () => {
    for (const sample of SAMPLES) {
      const model = modelOf(loadFixtures(...sample.folders));
      for (const zone of ZONES) {
        // As chooseYear in src/page/cards-view.ts fills the "Year" select.
        const offered = yearsToTry(model, zone).filter((year) => cardWords(buildCards(model, year, zone)).length > 0);
        expect(offered, `${sample.name} in ${zone}`).toEqual(sample.years);
      }
    }
  });

  it.skipIf(WRITING)("draws every card and the summary as the lock holds them", () => {
    const text = lockText();
    expect(existsSync(lockPath), MISSING).toBe(true);
    expect(text, MOVED).toBe(readFileSync(lockPath, "utf8"));
  });

  it.runIf(WRITING)("writes the lock", async () => {
    await expect(lockText()).toMatchFileSnapshot("./scene-lock.json");
  });
});
