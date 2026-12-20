/**
 * The lock: a hash of the scene of every card that 0.6.0 leaves alone, and of the summary, on both
 * samples. A change to one of these scenes, by even a pixel, fails here.
 *
 * The lock file is written only by this command, and only when a step of the plan says so:
 * SCENE_LOCK_WRITE=1 npx vitest run tests/unit/scene-lock.test.ts -u
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildCards } from "../../src/cards/index.ts";
import { CARDS_WITH_NAMES, cardWords, type CardWords, summaryWords, type SummaryWords, type TextOptions } from "../../src/cards/text.ts";
import type { Measure, Shape } from "../../src/render/scene.ts";
import { cardScene } from "../../src/render/scenes.ts";
import { expectedCounts, loadFixtures, modelOf } from "./helpers/fixtures.ts";
import { measure as even } from "./helpers/measure.ts";

const YEAR = 2026;
const WRITING = process.env.SCENE_LOCK_WRITE === "1";
const lockPath = path.join(import.meta.dirname, "scene-lock.json");
const MISSING =
  "tests/unit/scene-lock.json is missing. It is written only by SCENE_LOCK_WRITE=1 npx vitest run tests/unit/scene-lock.test.ts -u";

/** The cards that 0.6.0 changes. They are not locked. */
const LOCKED_OUT: readonly string[] = ["top-builders", "top-tags", "favorite-function", "approved", "archetype"];

/** 8 combinations × 2 measures × (10 CJA + 7 AA). */
const LOCK_ENTRIES = 272;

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

const { cja, aa } = expectedCounts();
const SAMPLES = [
  { name: "cja", folders: ["cja", "grader"], implementation: cja.implementation.name as string },
  { name: "aa", folders: ["aa"], implementation: aa.implementation.name as string },
];
const ZONES = ["UTC", "Asia/Tokyo"];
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
    for (const zone of ZONES) {
      const cards = buildCards(model, YEAR, zone);
      for (const [optionName, options] of OPTION_SETS) {
        const summary = summaryWords(cards, { ...options, implementationName: sample.implementation, sample: true });
        const words: Array<CardWords | SummaryWords> = [...cardWords(cards, options), ...(summary ? [summary] : [])];
        for (const shape of SHAPES) {
          for (const [measureName, measure] of MEASURES) {
            for (const one of words) {
              if (LOCKED_OUT.includes(one.key)) continue;
              const scene = cardScene(one, { year: YEAR, implementation: sample.implementation, shape }, measure);
              all[`${sample.name} ${zone} ${optionName} ${shape} ${measureName} ${scene.key}`] = createHash("sha256")
                .update(JSON.stringify(scene))
                .digest("hex");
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

  it.skipIf(WRITING)("draws the nine cards that 0.6.0 leaves alone, and the summary, as before", () => {
    const text = lockText();
    expect(existsSync(lockPath), MISSING).toBe(true);
    expect(text).toBe(readFileSync(lockPath, "utf8"));
  });

  it.runIf(WRITING)("writes the lock", async () => {
    await expect(lockText()).toMatchFileSnapshot("./scene-lock.json");
  });
});
