/**
 * The card images as scenes: what is drawn and where. The checks here use a stand-in for the
 * browser's text measuring. The browser tests check the same things with the real fonts.
 */
import { describe, expect, it } from "vitest";
import { ARCHETYPE_LABELS } from "../../src/cards/archetype-rules.ts";
import { buildCards, type Cards } from "../../src/cards/index.ts";
import { cardWords, type CardWords, summaryWords, type SummaryWords } from "../../src/cards/text.ts";
import { textWidth } from "../../src/render/layout.ts";
import {
  COLORS,
  FONT_METRICS,
  type Item,
  type Measure,
  type Scene,
  type Shape,
  type ShapeItem,
  SIZE,
  STORY_HEIGHT,
  type TextItem,
} from "../../src/render/scene.ts";
import { cardGroups, cardScene } from "../../src/render/scenes.ts";
import type { Block } from "../../src/render/layout.ts";
import { expectedCounts, loadFixtures, modelOf } from "./helpers/fixtures.ts";
import { built, modelOf as modelOfSnapshots, snapshot } from "./helpers/model.ts";
import { measure } from "./helpers/measure.ts";

const { cja, aa } = expectedCounts();
const YEAR = 2026;

function scenesOf(folder: "cja" | "aa", implementation: string, shape: Shape = "square"): Scene[] {
  // The grader files are for the CJA data view.
  const cards = buildCards(modelOf(loadFixtures(...(folder === "cja" ? ["cja", "grader"] : [folder]))), YEAR);
  const summary = summaryWords(cards, { implementationName: implementation, sample: true });
  const all: Array<CardWords | SummaryWords> = [...cardWords(cards), ...(summary ? [summary] : [])];
  return all.map((one) => cardScene(one, { year: YEAR, implementation, shape }, measure));
}

const cjaScenes = scenesOf("cja", cja.implementation.name);
const aaScenes = scenesOf("aa", aa.implementation.name);

/** The scene of one card of the CJA year. */
function cjaScene(key: Scene["key"]): Scene {
  const found = cjaScenes.find((scene) => scene.key === key);
  if (!found) throw new Error(`There is no ${key} scene.`);
  return found;
}

/** The size of the first text of a CJA card that is exactly this text. */
function sizeOn(key: Scene["key"], text: string): number | undefined {
  return texts(cjaScene(key)).find((item) => item.text === text)?.font.size;
}

function texts(scene: Scene): TextItem[] {
  return scene.items.filter((item): item is TextItem => item.kind === "text");
}

function shapes(scene: Scene): ShapeItem[] {
  return scene.items.filter((item): item is ShapeItem => item.kind === "shape");
}

/** The text items of a scene that are one of the names given. */
function namesIn(scene: Scene, rows: readonly string[]): TextItem[] {
  return texts(scene).filter((item) => rows.includes(item.text));
}

/** How far a line of text reaches below the baseline its item is drawn on, at the layout's line height of 1.2. */
function below(item: TextItem): number {
  const { ascent, descent } = FONT_METRICS[item.font.family];
  const line = 1.2 * item.font.size;
  return line - ((line - (ascent + descent) * item.font.size) / 2 + ascent * item.font.size);
}

/** The space between each row's line of name and count and the bar under it, from the places of the items. */
function nameGaps(scene: Scene, rows: readonly string[]): number[] {
  return namesIn(scene, rows).map((name) => {
    const bottom = texts(scene)
      .filter((item) => item.y === name.y)
      .reduce((most, item) => Math.max(most, name.y + below(item)), 0);
    const bar = shapes(scene)
      .filter((shape) => shape.y > name.y && (shape.height === 16 || shape.height === 20))
      .reduce((least, shape) => Math.min(least, shape.y), Number.POSITIVE_INFINITY);
    return bar - bottom;
  });
}

/** The top builders card of a year with one segment created by each of these owners. */
function buildersOf(owners: readonly string[]): Scene {
  const segments = owners.map((owner, index) => built(`s${index}`, { created: "2026-02-03T09:00:00.000Z", owner }));
  const card = cardWords(buildCards(modelOfSnapshots(snapshot("2026-04-30", { segments })), YEAR)).find(
    (one) => one.key === "top-builders",
  );
  if (!card) throw new Error("There is no top builders card.");
  return cardScene(card, { year: YEAR, implementation: "Ours", shape: "square" }, measure);
}

/** The ink discs of a ranked list. */
function discs(scene: Scene): ShapeItem[] {
  return shapes(scene).filter((shape) => shape.width === shape.height && shape.fill === COLORS.ink);
}

function words(scene: Scene): string {
  return texts(scene)
    .map((item) => item.text)
    .join(" ");
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The ink of a line of text, a little smaller than its line box. */
function boxOf(item: TextItem, by: Measure = measure): Box {
  return {
    left: item.x,
    right: item.x + textWidth(by, item.text, item.font, item.spacing),
    top: item.y - item.font.size * 0.7,
    bottom: item.y + item.font.size * 0.1,
  };
}

function overlap(a: Box, b: Box): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

function luminance(hex: string): number {
  const channel = (index: number) => {
    const value = Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].toSorted((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

/** The color under a text: the last solid shape drawn before it that holds its start, else the ground. */
function groundOf(scene: Scene, item: TextItem): string {
  const before = scene.items.slice(0, scene.items.indexOf(item));
  const y = item.y - item.font.size * 0.3;
  const under = before.findLast(
    (shape): shape is ShapeItem =>
      shape.kind === "shape" &&
      shape.fill?.startsWith("#") === true &&
      shape.x <= item.x &&
      item.x <= shape.x + shape.width &&
      shape.y <= y &&
      y <= shape.y + shape.height,
  );
  return under?.fill ?? scene.background;
}

/** The gap that spread gives between the groups of a card: the room the groups leave in the 904 between the pads, shared. */
function leastGap(groups: readonly Block[]): number {
  return (904 - groups.reduce((total, group) => total + group.height, 0)) / (groups.length - 1);
}

/** The five chips of the archetype card, with this label lit, as the words give them. */
function chipsOf(label: string) {
  return ARCHETYPE_LABELS.map((chip) => ({ label: chip, lit: chip === label }));
}

/** The archetype's chips on a scene: the five labels as body text at 22, and their pills, which have a border. */
function chipsIn(scene: Scene): { texts: TextItem[]; pills: ShapeItem[] } {
  return {
    texts: texts(scene).filter((item) => item.font.size === 22 && (ARCHETYPE_LABELS as readonly string[]).includes(item.text)),
    pills: shapes(scene).filter((item) => item.stroke !== null && item.strokeWidth === 2),
  };
}

/** A measure whose letters are wider than the test's, so a test can see that a layout still holds. */
const wide: Measure = (text, font) => Array.from(text).length * font.size * 0.75;

/** A measure whose letters are narrower than the test's, nearer the real heading font, for a name the test's measure cannot fit. */
const narrow: Measure = (text, font) => Array.from(text).length * font.size * 0.5;

/** The heading texts of a scene that hold one of these parts, with their sizes. */
function headingsWith(scene: Scene, parts: readonly string[]): Array<[string, number]> {
  return texts(scene)
    .filter((item) => item.font.family === "heading" && parts.some((part) => item.text.includes(part)))
    .map((item) => [item.text, item.font.size]);
}

/** How far down a story holds the card: (1920 - 1080) / 2. */
const STORY_TOP = 420;

/** Everything a scene must hold to, whatever is on it. In a story, the card lies between 420 and 1500 from the top. */
function checkScene(scene: Scene, shape: Shape = "square", by: Measure = measure): void {
  expect([scene.width, scene.height]).toEqual([SIZE, shape === "story" ? STORY_HEIGHT : SIZE]);
  const top = shape === "story" ? STORY_TOP : 0;
  // The summary has a padding of 80, and the cards one of 88.
  const edge = scene.key === "summary" ? 79 : 87;
  for (const item of texts(scene)) {
    const box = boxOf(item, by);
    expect(item.text.trim(), "no empty text").not.toBe("");
    expect(box.left, `left of "${item.text}"`).toBeGreaterThanOrEqual(edge);
    expect(box.right, `right of "${item.text}"`).toBeLessThanOrEqual(SIZE - edge);
    expect(box.top, `top of "${item.text}"`).toBeGreaterThanOrEqual(top + edge);
    expect(box.bottom, `bottom of "${item.text}"`).toBeLessThanOrEqual(top + SIZE - edge);
    expect(item.font.size, `size of "${item.text}"`).toBeGreaterThanOrEqual(20);
    expect(contrast(item.fill, groundOf(scene, item)), `contrast of "${item.text}"`).toBeGreaterThanOrEqual(4.5);
  }
  for (const item of shapes(scene)) {
    expect(item.x).toBeGreaterThanOrEqual(edge);
    expect(item.x + item.width).toBeLessThanOrEqual(SIZE - edge);
    expect(item.y).toBeGreaterThanOrEqual(top + edge);
    expect(item.y + item.height).toBeLessThanOrEqual(top + SIZE - edge);
    expect(item.d).not.toContain("NaN");
  }
  const boxes = texts(scene).map((item) => [item.text, boxOf(item, by)] as const);
  for (const [index, [text, box]] of boxes.entries()) {
    for (const [otherText, other] of boxes.slice(index + 1)) {
      expect(overlap(box, other), `"${text}" and "${otherText}" overlap`).toBe(false);
    }
  }
}

/**
 * The letters and numbers of a path, with the y of each point moved down: of each M and L point,
 * and of the end of each arc, its seventh number. A letter may be followed by more than one point or arc.
 */
function pathParts(d: string, down = 0): Array<string | number> {
  const parts: Array<string | number> = [];
  let command = "";
  let index = 0;
  for (const token of d.match(/[A-Z]|-?[\d.]+/g) ?? []) {
    if (/[A-Z]/.test(token)) {
      [command, index] = [token, 0];
      parts.push(token);
      continue;
    }
    const isY = command === "A" ? index % 7 === 6 : index % 2 === 1;
    parts.push(Number(token) + (isY ? down : 0));
    index += 1;
  }
  return parts;
}

/** A number at most a hundredth from `expected`. The scene rounds each place to a hundredth after the move. */
function withinHundredth(expected: number) {
  return {
    asymmetricMatch: (actual: unknown) => typeof actual === "number" && Math.abs(actual - expected) <= 0.01 + 1e-9,
    toString: () => `a number within 0.01 of ${expected}`,
  };
}

/** A place 420 lower, a hundredth off at most. */
const lower = (y: number) => withinHundredth(y + STORY_TOP);
/** The parts of a square's path, with each y 420 lower, a hundredth off at most, and the same letters. */
const lowerPath = (d: string) => pathParts(d, STORY_TOP).map((part) => (typeof part === "number" ? withinHundredth(part) : part));

/** A shape's path as its letters and numbers, so two paths can be compared a hundredth apart. Text is as it is. */
function comparable(item: Item): Item | (Omit<ShapeItem, "d"> & { d: Array<string | number> }) {
  return item.kind === "text" ? item : { ...item, d: pathParts(item.d) };
}

/** Checks that each item of the story is the square's item moved down by 420, and in no other way. */
function expectMoved(square: Scene, story: Scene): void {
  expect(story.key).toBe(square.key);
  expect(story.background).toBe(square.background);
  expect(story.items.map(comparable)).toEqual(
    square.items.map((item) =>
      item.kind === "text" ? { ...item, y: lower(item.y) } : { ...item, y: lower(item.y), d: lowerPath(item.d) },
    ),
  );
}

describe("the story shape", () => {
  for (const [folder, name] of [
    ["cja", cja.implementation.name],
    ["aa", aa.implementation.name],
  ] as const) {
    it(`draws every scene of the ${folder.toUpperCase()} year 420 pixels lower on a ground of 1080 by 1920`, () => {
      const squares = scenesOf(folder, name);
      const stories = scenesOf(folder, name, "story");
      expect(stories.map((scene) => scene.key)).toEqual(squares.map((scene) => scene.key));
      for (const [index, story] of stories.entries()) {
        checkScene(story, "story");
        expectMoved(squares[index]!, story);
      }
    });
  }

  it("draws a square scene on a ground of 1080 by 1080", () => {
    for (const scene of [...cjaScenes, ...aaScenes]) expect([scene.width, scene.height]).toEqual([SIZE, SIZE]);
  });
});

describe("the scenes of the CJA year", () => {
  it("are the fourteen cards and the summary, each on its own ground", () => {
    expect(cjaScenes.map((scene) => [scene.key, scene.background])).toEqual([
      ["year-in-numbers", COLORS.ink],
      ["busiest-month", COLORS.paper],
      ["busiest-day", COLORS.ink],
      ["top-builders", COLORS.lime],
      ["vintage", COLORS.coral],
      ["most-complex", COLORS.ink],
      ["naming-style", COLORS.paper],
      ["favorite-function", COLORS.ink],
      ["top-tags", COLORS.paper],
      ["most-shared", COLORS.coral],
      ["approved", COLORS.ink],
      ["family-grew", COLORS.lime],
      ["glow-up", COLORS.ink],
      ["archetype", COLORS.paper],
      ["summary", COLORS.coral],
    ]);
  });

  it("keep every text inside the image, apart from the others, and easy to read", () => {
    for (const scene of cjaScenes) checkScene(scene);
  });

  it("carry the year, the name of the implementation and where the image came from", () => {
    for (const scene of cjaScenes.slice(0, 14)) {
      expect(words(scene)).toContain(`SDR WRAPPED ${YEAR}`);
      expect(words(scene)).toContain(cja.implementation.name.toUpperCase());
      expect(words(scene)).toContain("Made with sdr-wrapped");
    }
    expect(words(cjaScene("summary")).replaceAll(/\s+/g, " ")).toContain(`${cja.implementation.name}, ${YEAR}`);
    expect(words(cjaScene("summary"))).toContain("Made with sdr-wrapped · brian-a-au.github.io/sdr-wrapped");
  });

  it("draw the words of each card", () => {
    const [numbers, busiest, day, builders, vintage, complex, naming, favorite, tags, shared, approved, family, glow, archetype, summary] =
      cjaScenes.map(words);
    for (const text of [
      "Your year in numbers",
      String(cja.built.created),
      String(cja.built.edited),
      `+${cja.built.change}`,
      "edits to the ones you already had",
    ]) {
      expect(numbers).toContain(text);
    }
    for (const text of ["Your busiest month was", cja.built.busiestMonth.name, "Something was launching.", "J F M A M J J A S O N D"])
      expect(busiest).toContain(text);
    for (const text of [
      "Your busiest day was",
      cja.busiestDay.name,
      `A ${cja.busiestDay.weekday}, with ${cja.busiestDay.count} creates and edits.`,
      "Your favorite weekday",
      `${cja.favoriteWeekday.weekday}s`,
      `${cja.favoriteWeekday.count} creates and edits`,
      "Days in UTC.",
    ]) {
      expect(day).toContain(text);
    }
    for (const text of [
      "Top builders",
      `${cja.topBuilders.owners} people created ${cja.topBuilders.created} segments and calculated metrics this year.`,
      "Builder 1",
      "Builder 5",
      `${cja.builders[4].created} created`,
      "Names hidden.",
    ])
      expect(builders).toContain(text);
    for (const text of ["The vintage award goes to", "SEGMENT", cja.oldest.name, "2019"]) expect(vintage).toContain(text);
    for (const text of [
      cja.mostComplex.name,
      "CALCULATED METRIC",
      String(cja.mostComplex.score),
      "/ 100 complexity",
      "Rolling window",
      "6 metrics",
    ]) {
      expect(complex).toContain(text);
    }
    for (const text of ["Your naming style is", "Chaotic", "page_name", "PageName", `${cja.naming.describedPercent}%`, "have a tag"])
      expect(naming).toContain(text);
    const [, second, third, fourth, fifth] = cja.functions.top;
    for (const text of [
      "Your favorite function is",
      "Division",
      `In ${cja.functions.favorite.byFamily.calculatedMetric} calculated metrics. One of ${cja.functions.inUse} functions in use.`,
      "Segment filter",
      `${second.components} components`,
      "If",
      `${third.components} components`,
      "Multiplication",
      `${fourth.components} components`,
      "Addition",
      `${fifth.components} components`,
    ]) {
      expect(favorite).toContain(text);
    }
    for (const text of [
      "Top tags",
      `${cja.tags.tagged} components carry ${cja.tags.different} different tags.`,
      ...cja.tags.top.map((tag: { name: string }) => tag.name),
    ])
      expect(tags).toContain(text);
    for (const text of [
      "Your most shared build",
      "SEGMENT",
      cja.shared.top.name,
      `Shared with ${cja.shared.top.count} people or groups.`,
      String(cja.shared.shared),
      "segments and calculated metrics shared with others",
    ]) {
      expect(shared).toContain(text);
    }
    for (const text of [
      String(cja.approved.approved),
      "segments and calculated metrics approved",
      String(cja.approved.byFamily.segment),
      "segments",
      String(cja.approved.byFamily.calculatedMetric),
      "calculated metrics",
      `${cja.approved.changedThisYear} of them were created or edited this year.`,
    ]) {
      expect(approved).toContain(text);
    }
    expect(approved).not.toContain(`${cja.approved.approved} of ${cja.approved.saying}`);
    for (const text of [
      "The family grew",
      String(cja.fields.january),
      "in January",
      String(cja.fields.december),
      `+${cja.fields.added}`,
      `\u2212${cja.fields.removed}`,
      "removed during the year",
      `Compared by component ID across ${cja.snapshots} snapshots.`,
    ]) {
      expect(family).toContain(text);
    }
    for (const text of [
      "The glow-up",
      cja.grades.first.grade,
      cja.grades.last.grade,
      `${cja.grades.first.overallPercent}% in January`,
      "Governance",
      "+27",
      "findings stopped firing.",
      "A review aid, not a certificate.",
    ]) {
      expect(glow).toContain(text);
    }
    for (const text of [
      "Your archetype is",
      "The architect",
      "Your data view is built for hard questions.",
      String(cja.archetype.functionsInUse),
      "different functions in use",
      String(cja.archetype.highestComplexityScore),
      "highest complexity score in the data view, of 100",
    ]) {
      expect(archetype).toContain(text);
    }
    for (const text of ["CREATED", "BUSIEST MONTH", "TOP BUILDER", "NAMING STYLE", "GREW BY", "GLOW-UP", "Sample data."])
      expect(summary).toContain(text);
  });

  it("draw one bar for each month, as tall as its count, with the busiest in coral", () => {
    const bars = shapes(cjaScene("busiest-month")).filter((shape) => shape.fill === COLORS.coral || shape.fill === COLORS.bar);
    expect(bars).toHaveLength(12);
    const counts: number[] = cja.built.activityByMonth;
    const most = Math.max(...counts);
    expect(bars.map((bar) => bar.height)).toEqual(counts.map((count) => Math.round((count / most) * 230)));
    expect(bars.map((bar) => bar.fill === COLORS.coral)).toEqual(counts.map((count) => count === most));
    // The bars stand on one line.
    expect(new Set(bars.map((bar) => bar.y + bar.height)).size).toBe(1);
  });

  it("draw each builder's bar as a share of the first", () => {
    const fills = shapes(cjaScene("top-builders")).filter((shape) => shape.fill === COLORS.ink && shape.height === 16);
    const five = cja.builders.slice(0, 5) as Array<{ created: number }>;
    expect(fills).toHaveLength(5);
    for (const [index, builder] of five.entries()) {
      expect(fills[index]!.width / fills[0]!.width).toBeCloseTo(builder.created / five[0]!.created, 2);
    }
  });

  it("show no ID and no owner", () => {
    const all = cjaScenes.map(words).join(" ");
    expect(all).not.toContain(cja.implementation.id);
    for (const builder of cja.builders) expect(all).not.toContain(builder.name);
    for (const id of [...cja.grades.findingsStopped, ...cja.grades.findingsKept]) expect(all).not.toContain(id);
  });

  it("draw each function's bar as a share of the first", () => {
    // The first function is the big line, with a bar as wide as the card under it. The next four are rows with thinner bars.
    const lime = shapes(cjaScene("favorite-function")).filter((shape) => shape.fill === COLORS.lime);
    const [favorite, ...rows] = lime;
    expect([favorite?.width, favorite?.height]).toEqual([904, 20]);
    const top = cja.functions.top as Array<{ components: number }>;
    expect(rows.map((bar) => bar.height)).toEqual([16, 16, 16, 16]);
    for (const [index, bar] of rows.entries()) {
      expect(bar.width / 904).toBeCloseTo(top[index + 1]!.components / top[0]!.components, 2);
    }
  });

  it("draws the sample's favorite on one line at 120 under the test's measure of text, so 40 pixels or more stay between the groups", () => {
    const scene = cjaScene("favorite-function");
    const lime = texts(scene).filter((item) => item.fill === COLORS.lime);
    expect(lime.map((item) => [item.text, item.font.size])).toEqual([["Division", 120]]);
    const favorite = cardWords(buildCards(modelOf(loadFixtures("cja", "grader")), YEAR)).find((one) => one.key === "favorite-function");
    if (!favorite) throw new Error("There is no favorite function card.");
    const groups = cardGroups(measure, favorite, { year: YEAR, implementation: cja.implementation.name, shape: "square" });
    expect(groups).not.toBeNull();
    expect(leastGap(groups!)).toBeGreaterThanOrEqual(40);
  });

  it("draw each tag's bar as a share of the first", () => {
    // Each tag has a rank on a disc before it.
    const bars = shapes(cjaScene("top-tags")).filter((shape) => shape.fill === COLORS.ink && shape.height === 16);
    const top = cja.tags.top as Array<{ components: number }>;
    expect(bars).toHaveLength(5);
    expect(bars[0]!.width).toBe(904 - 72 - 28);
    for (const [index, tag] of top.entries()) {
      expect(bars[index]!.width / bars[0]!.width).toBeCloseTo(tag.components / top[0]!.components, 2);
    }
  });

  it("lay out exactly four rows at the smaller sizes, on top builders and on the favorite function's next rows", () => {
    const four = buildersOf(["Owner A", "Owner B", "Owner C", "Owner D"]);
    expect(namesIn(four, ["Builder 1", "Builder 2", "Builder 3", "Builder 4"]).map((item) => item.font.size)).toEqual([44, 44, 44, 44]);
    expect(discs(four).map((disc) => disc.width)).toEqual([72, 72, 72, 72]);
    // The favorite function hands its next four functions to the same list, with no discs.
    const favorite = cjaScene("favorite-function");
    expect(namesIn(favorite, ["Segment filter", "If", "Multiplication", "Addition"]).map((item) => item.font.size)).toEqual([
      44, 44, 44, 44,
    ]);
  });

  it("keep 8 pixels between a row's name and its bar with four or five rows, and 10 with one to three", () => {
    const five = ["Builder 1", "Builder 2", "Builder 3", "Builder 4", "Builder 5"];
    for (const gap of nameGaps(cjaScene("top-builders"), five)) expect(gap).toBeCloseTo(8, 1);
    for (const gap of nameGaps(buildersOf(["Owner A", "Owner B", "Owner C", "Owner D"]), five)) expect(gap).toBeCloseTo(8, 1);
    for (const gap of nameGaps(buildersOf(["Owner A", "Owner B", "Owner C"]), five)) expect(gap).toBeCloseTo(10, 1);
    expect(nameGaps(buildersOf(["Owner A", "Owner B", "Owner C"]), five)).toHaveLength(3);
    expect(nameGaps(cjaScene("top-builders"), five)).toHaveLength(5);
  });

  it("lay out four or five rows smaller than three, with the same sizes on both cards", () => {
    for (const [key, rows] of [
      ["top-builders", ["Builder 1", "Builder 2", "Builder 3", "Builder 4", "Builder 5"]],
      ["top-tags", cja.tags.top.map((tag: { name: string }) => tag.name)],
    ] as const) {
      const scene = cjaScene(key);
      expect(namesIn(scene, rows).map((item) => item.font.size)).toEqual([44, 44, 44, 44, 44]);
      expect(discs(scene).map((disc) => disc.width)).toEqual([72, 72, 72, 72, 72]);
    }
    const segments = ["Owner A", "Owner B", "Owner C"].map((owner, index) =>
      built(`s${index}`, { created: "2026-02-03T09:00:00.000Z", owner }),
    );
    const three = cardWords(buildCards(modelOfSnapshots(snapshot("2026-04-30", { segments })), YEAR)).find(
      (one) => one.key === "top-builders",
    );
    if (!three) throw new Error("There is no top builders card.");
    const scene = cardScene(three, { year: YEAR, implementation: "Ours", shape: "square" }, measure);
    expect(namesIn(scene, ["Builder 1", "Builder 2", "Builder 3"]).map((item) => item.font.size)).toEqual([48, 48, 48]);
    expect(discs(scene).map((disc) => disc.width)).toEqual([84, 84, 84]);
  });

  it("keeps 40 pixels or more between the groups of top builders and top tags on both samples", () => {
    for (const [folder, name] of [
      ["cja", cja.implementation.name],
      ["aa", aa.implementation.name],
    ] as const) {
      const cards = buildCards(modelOf(loadFixtures(...(folder === "cja" ? ["cja", "grader"] : [folder]))), YEAR);
      for (const one of cardWords(cards).filter((card) => card.key === "top-builders" || card.key === "top-tags")) {
        const groups = cardGroups(measure, one, { year: YEAR, implementation: name, shape: "square" });
        expect(groups, one.key).not.toBeNull();
        expect(leastGap(groups!), `${folder} ${one.key}`).toBeGreaterThanOrEqual(40);
      }
    }
  });

  it("draws the approved count of each family side by side, and no bar", () => {
    const scene = cjaScene("approved");
    expect(shapes(scene).filter((shape) => shape.fill === COLORS.lime && shape.height === 20)).toEqual([]);
    const [segments, metrics] = [cja.approved.byFamily.segment, cja.approved.byFamily.calculatedMetric].map((count) => {
      const found = texts(scene).filter((item) => item.text === String(count));
      expect(found, String(count)).toHaveLength(1);
      return found[0]!;
    });
    expect(segments!.y).toBe(metrics!.y);
    expect(segments!.x).toBeLessThan(metrics!.x);
    expect(segments!.font.size).toBe(metrics!.font.size);
  });

  it("keeps 40 pixels or more between the groups of approved on the sample", () => {
    const one = cardWords(buildCards(modelOf(loadFixtures("cja", "grader")), YEAR)).find((card) => card.key === "approved");
    if (!one) throw new Error("There is no approved card.");
    const groups = cardGroups(measure, one, { year: YEAR, implementation: cja.implementation.name, shape: "square" });
    expect(groups).not.toBeNull();
    // The header, the count, the two families, the line of the year and the footer.
    expect(groups).toHaveLength(5);
    expect(leastGap(groups!)).toBeGreaterThanOrEqual(40);
  });

  it("draws the five labels as chips with the year's one lit, for every label", () => {
    const sample = buildCards(modelOf(loadFixtures("cja", "grader")), YEAR);
    const archetypes: Array<NonNullable<Cards["archetype"]>> = [
      {
        label: "The architect",
        functionsInUse: 14,
        highestScore: 97,
        counted: ["segment", "calculatedMetric", "derivedField"],
        fromLaterSnapshot: false,
      },
      {
        label: "The collaborator",
        owners: 1_234_567,
        created: 1_234_567,
        counted: ["segment", "calculatedMetric"],
        fromLaterSnapshot: false,
      },
      {
        label: "The builder",
        created: 148,
        edited: 60,
        activeMonths: 12,
        counted: ["segment", "calculatedMetric"],
        fromLaterSnapshot: false,
      },
      {
        label: "The refiner",
        created: 148,
        edited: 412,
        activeMonths: 12,
        counted: ["segment", "calculatedMetric"],
        fromLaterSnapshot: false,
      },
      { label: "The keeper", components: 1_234_567, snapshots: 12, platform: "aa" },
    ];
    for (const archetype of archetypes) {
      const one = cardWords({ ...sample, archetype }).find((card) => card.key === "archetype");
      if (!one) throw new Error("There is no archetype card.");
      for (const shape of ["square", "story"] as const) {
        for (const [name, scale] of [
          ["the test's", measure],
          ["a wider", wide],
          // So wide the chips take four rows: none is left out.
          ["a far wider", (text: string, font: { size: number }) => Array.from(text).length * font.size * 1.5],
        ] as const) {
          const scene = cardScene(one, { year: YEAR, implementation: "Ours", shape }, scale);
          const what = `${archetype.label}, ${shape}, ${name} measure`;
          const { texts: chips, pills } = chipsIn(scene);
          expect(
            chips.map((chip) => chip.text),
            what,
          ).toEqual(ARCHETYPE_LABELS);
          expect(pills, what).toHaveLength(5);
          expect(new Set(pills.map((pill) => pill.height)), what).toEqual(new Set([50.4]));
          const lit = chips.filter((chip) => chip.fill === COLORS.lime);
          expect(
            lit.map((chip) => [chip.text, chip.font.weight]),
            what,
          ).toEqual([[archetype.label, 600]]);
          expect(chips.filter((chip) => chip.fill === COLORS.onPaper && chip.font.weight === 400)).toHaveLength(4);
          // The lit pill is ink with an ink border, and the four quiet ones chip with a bar border.
          expect(
            pills.map((pill) => [pill.fill, pill.stroke]),
            what,
          ).toEqual(ARCHETYPE_LABELS.map((label) => (label === archetype.label ? [COLORS.ink, COLORS.ink] : [COLORS.chip, COLORS.bar])));
          for (const chip of chips)
            expect(groundOf(scene, chip), `${what}: ${chip.text}`).toBe(chip.fill === COLORS.lime ? COLORS.ink : COLORS.chip);
          if (name !== "a far wider") checkScene(scene, shape, scale);
        }
      }
    }
    expect(contrast(COLORS.lime, COLORS.ink)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(COLORS.onPaper, COLORS.chip)).toBeGreaterThanOrEqual(4.5);
  });

  it("sets one or two numbers larger than the naming style's", () => {
    const archetype = [String(cja.archetype.functionsInUse), String(cja.archetype.highestComplexityScore)];
    expect(archetype.map((big) => sizeOn("archetype", big))).toEqual([120, 120]);
    const naming = cardWords(buildCards(modelOf(loadFixtures("cja", "grader")), YEAR)).find((one) => one.key === "naming-style");
    if (naming?.key !== "naming-style") throw new Error("There is no naming style card.");
    for (const stat of naming.stats) expect(sizeOn("naming-style", stat.big)).toBeLessThan(120);
  });

  it("draws every number in a stat row at the same font size when one is much wider than its neighbour", () => {
    const uneven: CardWords = {
      key: "approved",
      name: "Approved",
      big: "1,234,568",
      label: "segments and calculated metrics approved",
      split: [
        { big: "1,234,567", label: "segments" },
        { big: "1", label: "calculated metric" },
      ],
      thisYear: "1 of them was created or edited this year.",
      footnote: "Segments and calculated metrics, by approval, from cja_auto_sdr.",
    };
    const scene = cardScene(uneven, { year: YEAR, implementation: "Ours", shape: "square" }, measure);
    checkScene(scene);
    const left = texts(scene).find((item) => item.text === "1,234,567");
    const right = texts(scene).find((item) => item.text === "1");
    expect(left?.font.size).toBeDefined();
    expect(right?.font.size).toBe(left?.font.size);
    expect(left?.font.size).toBeLessThan(96);
  });

  it("keeps 40 pixels or more between the groups of the archetype on both samples", () => {
    for (const [folder, name] of [
      ["cja", cja.implementation.name],
      ["aa", aa.implementation.name],
    ] as const) {
      const cards = buildCards(modelOf(loadFixtures(...(folder === "cja" ? ["cja", "grader"] : [folder]))), YEAR);
      const one = cardWords(cards).find((card) => card.key === "archetype");
      if (!one) throw new Error(`There is no ${folder} archetype card.`);
      const groups = cardGroups(measure, one, { year: YEAR, implementation: name, shape: "square" });
      expect(groups).not.toBeNull();
      // The header, the label with its sentence, the chips, the numbers and the footer.
      expect(groups).toHaveLength(5);
      expect(leastGap(groups!), folder).toBeGreaterThanOrEqual(40);
    }
  });

  it("draws the archetype's label at 104 on one line for CJA and at 128 on two lines for AA, under the test's measure", () => {
    expect(headingsWith(cjaScene("archetype"), ["architect"])).toEqual([["The architect", 104]]);
    const aaArchetype = aaScenes.find((scene) => scene.key === "archetype");
    if (!aaArchetype) throw new Error("There is no AA archetype scene.");
    expect(headingsWith(aaArchetype, ["The", "collaborator"])).toEqual([
      ["The", 128],
      ["collaborator", 128],
    ]);
  });

  it("draw the most shared component in its box, as the vintage card does, and leave the box with its family when the name is hidden", () => {
    const cards = buildCards(modelOf(loadFixtures("cja")), YEAR);
    const hidden = cardWords(cards, { hideNames: new Set(["most-shared"]) }).find((one) => one.key === "most-shared");
    if (!hidden) throw new Error("There is no most shared card.");
    const scene = cardScene(hidden, { year: YEAR, implementation: "Ours", shape: "square" }, measure);
    checkScene(scene);
    expect(words(scene)).not.toContain(cja.shared.top.name);
    expect(words(scene)).toContain("SEGMENT");
    for (const one of [scene, cjaScene("most-shared")]) {
      expect(shapes(one).filter((shape) => shape.fill === COLORS.paper && shape.stroke === COLORS.ink)).toHaveLength(1);
    }
  });

  it("draw an arrow between the two counts, and between the two grades", () => {
    for (const [scene, fill] of [
      [cjaScene("family-grew"), COLORS.ink],
      [cjaScene("glow-up"), COLORS.lime],
    ] as const) {
      const arrows = shapes(scene).filter((shape) => shape.d.split("M").length - 1 === 3);
      expect(arrows).toHaveLength(1);
      expect(arrows[0]).toMatchObject({ fill, stroke: null });
      // It sits between the two big texts on its row.
      const big = texts(scene).filter((item) => item.font.size >= 150);
      expect(big).toHaveLength(2);
      expect(arrows[0]!.x).toBeGreaterThan(boxOf(big[0]!).right);
      expect(arrows[0]!.x + arrows[0]!.width).toBeLessThan(big[1]!.x);
    }
  });

  it("draw each category's bar as long as its later score, with a mark at the earlier one", () => {
    const glow = shapes(cjaScene("glow-up"));
    const tracks = glow.filter((shape) => shape.fill === COLORS.ruleOnInk && shape.height === 18);
    const bars = glow.filter((shape) => (shape.fill === COLORS.lime || shape.fill === COLORS.barOnInk) && shape.height === 18);
    const marks = glow.filter((shape) => shape.fill === COLORS.paper && shape.width === 4);
    const categories: Array<{ name: string; percent: number }> = cja.grades.last.categories;
    const before: Array<{ name: string; percent: number }> = cja.grades.first.categories;
    expect(tracks).toHaveLength(categories.length);
    expect(bars).toHaveLength(categories.length);
    expect(marks).toHaveLength(categories.length);
    const width = tracks[0]!.width;
    bars.forEach((bar, index) => {
      expect(bar.width / width).toBeCloseTo((categories[index]?.percent ?? 0) / 100, 2);
      expect(categories[index]?.name).toBe(before[index]?.name);
      // The mark is 4 wide and stays inside the track.
      expect((marks[index]!.x - tracks[index]!.x) / (width - 4)).toBeCloseTo((before[index]?.percent ?? 0) / 100, 3);
    });
    // Only the category that rose most is in lime.
    expect(bars.map((bar) => bar.fill === COLORS.lime)).toEqual([true, false, false, false]);
  });
});

describe("the scenes of the AA year", () => {
  it("are nine cards and the summary, and hold to the same rules", () => {
    expect(aaScenes.map((scene) => scene.key)).toEqual([
      "year-in-numbers",
      "busiest-month",
      "busiest-day",
      "top-builders",
      "vintage",
      "naming-style",
      "top-tags",
      "family-grew",
      "archetype",
      "summary",
    ]);
    for (const scene of aaScenes) checkScene(scene);
    const all = aaScenes.map(words).join(" ");
    expect(all).not.toContain(aa.implementation.id);
    for (const builder of aa.builders) expect(all).not.toContain(builder.ownerId);
  });
});

function yearScene(rows: Array<{ big: string; label: string }>): Scene {
  return cardScene(
    { key: "year-in-numbers", name: "Your year in numbers", title: "Your year in numbers", rows, footnote: "Segments, 12 snapshots." },
    { year: YEAR, implementation: "Sample", shape: "square" },
    measure,
  );
}

/** The size of the largest lime number on a scene. */
function biggest(scene: Scene): number {
  return Math.max(
    ...texts(scene)
      .filter((item) => item.fill === COLORS.lime)
      .map((item) => item.font.size),
  );
}

describe("the year in numbers", () => {
  it("gives fewer numbers more room, so one number fills the card", () => {
    const row = { big: "148", label: "segments created or edited" };
    const [single, pair, three] = [yearScene([row]), yearScene([row, row]), yearScene([row, row, row])];
    for (const scene of [single, pair, three]) checkScene(scene);
    expect(biggest(single)).toBeGreaterThan(biggest(pair));
    expect(biggest(pair)).toBeGreaterThan(biggest(three));
    expect(biggest(single)).toBeGreaterThanOrEqual(250);
  });
});

/** A time as the file writes it, with no zone, on a day of the year. */
function asWritten(day: string): string {
  return `${day}T03:00:00.000`;
}

/** Two segments and two calculated metrics changed on one day, each at a time as written. */
function busiestDayAsWritten(createdKnown: boolean) {
  const change = createdKnown ? { created: asWritten("2026-09-14") } : { modified: asWritten("2026-09-14") };
  const family = (prefix: string) => [built(`${prefix}1`, change), built(`${prefix}2`, change)];
  return modelOfSnapshots(snapshot("2026-09-30", { segments: family("s"), calculatedMetrics: family("c") }));
}

/** The sample's two grades by sdr-grader's sample pack, on two days of September, each at a time as written. */
function glowUpAsWritten() {
  const sample = modelOf(loadFixtures("cja", "grader"));
  const days = ["2026-09-13", "2026-09-28"];
  return { ...sample, grades: sample.grades.map((grade, index) => ({ ...grade, generatedAt: asWritten(days[index] ?? "2026-09-28") })) };
}

describe("the longest footnotes that name a zone", () => {
  const cases = [
    { key: "busiest-day", model: busiestDayAsWritten(true) },
    { key: "busiest-day", model: busiestDayAsWritten(false) },
    { key: "glow-up", model: glowUpAsWritten() },
  ];

  it("are drawn whole, to the end of the sentence, in the longest zones", () => {
    for (const zone of ["America/Los_Angeles", "America/Argentina/Buenos_Aires"]) {
      for (const { key, model } of cases) {
        const card = cardWords(buildCards(model, YEAR, zone)).find((one) => one.key === key);
        if (!card) throw new Error(`There is no ${key} card in ${zone}.`);
        expect(card.footnote, key).toMatch(new RegExp(` Days in ${zone.replaceAll("/", "\\/")} or as written\\.$`));
        const scene = cardScene(card, { year: YEAR, implementation: "Ours", shape: "square" }, measure);
        checkScene(scene);
        // The footnote is drawn last before the credit. Joined, its lines give the whole footnote, cut nowhere.
        expect(`${words(scene)} `, `${key} in ${zone}`).toContain(` ${card.footnote} Made with sdr-wrapped`);
      }
    }
  });
});

/** The weekday of January 1, Monday as 0, and the days, of three years: a plain one, a leap year, and a leap year that starts on a Sunday and so needs 54 weeks. */
const YEARS = { 2026: [3, 365], 2028: [5, 366], 2040: [6, 366] } as const;

/** A grid of every level in turn, with the days from `known` on blank. */
function gridOf(year: keyof typeof YEARS, known: number = YEARS[year][1]) {
  const [firstWeekday, length] = YEARS[year];
  return {
    grid: { firstWeekday, levels: Array.from({ length }, (_, index) => (index < known ? index % 5 : null)) },
    gridLabel: `Each square is a day of ${year}. A brighter square had more creates and edits.`,
  };
}

/** The padding of a card. */
const PAD = 88;

/** The colors of the grid's days, level 0 first. */
const DAY_COLORS = [COLORS.ruleOnInk, COLORS.grid1, COLORS.grid2, COLORS.grid3, COLORS.grid4];

/** The squares of the busiest day's grid. The rule on the same card is as wide as the card. */
function cells(scene: Scene): ShapeItem[] {
  return shapes(scene).filter((shape) => DAY_COLORS.some((color) => color === shape.fill) && shape.width === shape.height);
}

/** Checks the grid of a busiest day scene: inside the margins, apart from every text, a square for each day with a level, in its color. */
function checkGrid(scene: Scene, levels: ReadonlyArray<number | null>): void {
  const drawn = cells(scene);
  expect(drawn).toHaveLength(levels.filter((level) => level !== null).length);
  expect(drawn.map((cell) => cell.fill)).toEqual(levels.flatMap((level) => (level === null ? [] : [DAY_COLORS[level]])));
  for (const cell of drawn) {
    expect(cell.x).toBeGreaterThanOrEqual(PAD);
    expect(cell.x + cell.width).toBeLessThanOrEqual(SIZE - PAD);
    expect(cell.y).toBeGreaterThanOrEqual(PAD);
    expect(cell.y + cell.height).toBeLessThanOrEqual(SIZE - PAD);
    const box = { left: cell.x, right: cell.x + cell.width, top: cell.y, bottom: cell.y + cell.height };
    for (const item of texts(scene)) expect(overlap(box, boxOf(item)), `a square and "${item.text}" overlap`).toBe(false);
  }
}

describe("the year day by day on the busiest day card", () => {
  it("draws a square for each day the files know, in its level's color, on the CJA year", () => {
    const scene = cjaScene("busiest-day");
    const known = (Date.parse(cja.snapshotTimes.at(-1).slice(0, 10)) - Date.parse(`${YEAR}-01-01`)) / 86_400_000 + 1;
    expect(cells(scene)).toHaveLength(known);
    // Weeks are columns, Monday at the top: January 1, 2026 is a Thursday, the fourth row.
    const [first, second, , sunday, monday] = cells(scene);
    expect(second!.x).toBe(first!.x);
    expect(second!.y - first!.y).toBe(16);
    // The grid's top is the row of the Mondays. January 1 is three rows under it, and Sunday, January 4, at the bottom.
    const top = Math.min(...cells(scene).map((cell) => cell.y));
    expect(first!.y).toBe(top + 3 * 16);
    expect(sunday!.y).toBe(top + 6 * 16);
    // Monday, January 5, starts the next column, at the top.
    expect(monday!.y).toBe(top);
    expect(monday!.x).toBe(first!.x + 16);
    expect(cells(scene).every((cell) => cell.width === 14)).toBe(true);
  });

  it("colors the four levels lighter one by one, each with a contrast of 3 to 1 or more on the ink", () => {
    const levels = [COLORS.grid1, COLORS.grid2, COLORS.grid3, COLORS.grid4];
    for (const color of levels) {
      expect(color).toMatch(/^#[0-9A-F]{6}$/);
      expect(contrast(color, COLORS.ink), color).toBeGreaterThanOrEqual(3);
    }
    for (const [index, color] of levels.entries()) {
      expect(luminance(color)).toBeGreaterThan(luminance(levels[index - 1] ?? COLORS.ruleOnInk));
    }
  });
});

/** Rows of top builders with these names and the longest counts. */
function builderRows(names: readonly string[]) {
  return names.map((builder, index) => ({ rank: String(index + 1), builder, count: "1,234,567 created", share: 1 / (index + 1) }));
}

/** The next functions after the favorite, with these names and the longest counts. */
function functionRows(names: readonly string[]) {
  return names.map((name, index) => ({ rank: String(index + 2), name, count: "1,234,567 components", share: 1 / (index + 2) }));
}

/** A text with no spaces, to compare a cut line with the name it was cut from. */
function bare(text: string): string {
  return text.replaceAll(/\s+/g, "");
}

/**
 * The lines of the favorite function: every lime text on the card. They must be the lines of the
 * one favorite, at one size, one under the other, so a second lime text that is not part of it
 * fails. A favorite too long for its lines is cut with three dots.
 */
function expectFavorite(scene: Scene, favorite: string): TextItem[] {
  const lime = texts(scene).filter((item) => item.fill === COLORS.lime);
  const size = lime[0]?.font.size ?? 0;
  expect(lime.length).toBeGreaterThanOrEqual(1);
  expect(lime.length).toBeLessThanOrEqual(2);
  for (const [index, line] of lime.entries()) {
    expect(line.font.size).toBe(size);
    expect(line.y - lime[0]!.y).toBeCloseTo(index * 0.95 * size, 1);
  }
  const joined = lime.reduce(
    (whole, line) => (whole === "" ? line.text : whole.endsWith("-") ? `${whole.slice(0, -1)}${line.text}` : `${whole} ${line.text}`),
    "",
  );
  expect(joined === favorite || (joined.endsWith("…") && bare(favorite).startsWith(bare(joined.slice(0, -1))))).toBe(true);
  return lime;
}

/** The lines of the detail under the favorite function: the body text from 26 to 34 at the regular weight. */
function detailLines(scene: Scene): TextItem[] {
  return texts(scene).filter(
    (item) => item.font.family === "body" && item.font.weight === 400 && item.font.size >= 26 && item.font.size <= 34,
  );
}

/** "1 row" or "2 rows". */
function counted(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** What a test of a fuller card is called: true of the card, and its own. */
function called(one: CardWords): string {
  if (one.key === "approved") {
    // The split is empty when one family has an approved one.
    const families = counted(Math.max(1, one.split.length), "family", "families");
    const line = one.thisYear === "" ? "no line of the year" : `a line of the year of ${one.thisYear.length} characters`;
    return `approved (${one.big}) with ${families} and ${line}`;
  }
  if (one.key === "archetype")
    return `archetype (${one.label}) with ${counted(one.stats.length, "number", "numbers")} of ${counted(one.stats[0]?.big.length ?? 0, "character", "characters")}`;
  const favorite = one.key === "favorite-function" ? ` (${one.favorite.slice(0, 12).trim()})` : "";
  return `${one.key}${favorite} with ${counted("rows" in one ? one.rows.length : 0, "row", "rows")}`;
}

/** Rows of top tags with these names and the longest counts. */
function tagRows(names: readonly string[]) {
  return names.map((name, index) => ({ rank: String(index + 1), name, count: "1,234,567 components", share: 1 / (index + 1) }));
}

describe("scenes with words that are hard to fit", () => {
  const long = "Supercalifragilistic".repeat(15);
  const sentence = "A very long name of a component that somebody wrote with care and many words, and then some more words to be sure. "
    .repeat(3)
    .trim();
  const footnote = "Segments and calculated metrics, by created and modified dates.";
  // A longest zone a browser lists has 30 characters, e.g., "America/Argentina/Rio_Gallegos". This made-up one is longer on purpose.
  const days = " Days in America/Argentina/ComodRivadavia.";
  const daysOrAsWritten = " Days in America/Argentina/ComodRivadavia or as written.";
  const oldest = `Oldest segment or calculated metric nobody changed this year.${days}`;
  const hard: Array<CardWords | SummaryWords> = [
    {
      key: "year-in-numbers",
      name: "Your year in numbers",
      title: "Your year in numbers",
      rows: [
        { big: "1,234,567", label: "segments and calculated metrics created" },
        { big: "2,345,678", label: "edits to the ones you already had" },
        { big: "+3,456,789", label: "more segments and calculated metrics than in September" },
      ],
      footnote: "Created and edited count segments only. From a later snapshot.",
    },
    {
      key: "year-in-numbers",
      name: "Your year in numbers",
      title: "Your year in numbers",
      // Short numbers at full size, each with a label of three lines: the tallest rows.
      rows: [
        { big: "7", label: "segments and calculated metrics created by the people of this team in all" },
        { big: "8", label: "edits to the ones you already had before this year began, all of them" },
        { big: "+9", label: "more segments and calculated metrics than there were back in September" },
      ],
      footnote: "Created and edited count segments only. From a later snapshot.",
    },
    {
      key: "busiest-month",
      name: "Busiest month",
      lead: "Your busiest month was",
      month: "September",
      detail: "1,234,567 creates and edits. Something was launching.",
      chartLabel: "",
      bars: Array.from({ length: 12 }, (_, month) => ({
        letter: "JFMAMJJASOND".charAt(month),
        short: "",
        value: month === 8 ? 1_234_567 : month * 99_999,
        top: month === 8,
      })),
      footnote,
    },
    {
      key: "top-builders",
      name: "Top builders",
      title: "Top builders",
      lead: "The people who made the most this year.",
      rows: [long, sentence, "A"].map((builder, index) => ({
        rank: String(index + 1),
        builder,
        count: "1,234,567 created",
        share: 1 / (index + 1),
      })),
      footnote,
    },
    {
      key: "vintage",
      name: "Vintage award",
      lead: "The vintage award goes to",
      kind: "CALCULATED METRIC",
      component: long,
      year: "2009",
      detail: "Created September 30, 2009, and not changed since. Seventeen years without a single edit.",
      footnote: oldest,
    },
    {
      key: "vintage",
      name: "Vintage award",
      lead: "The vintage award goes to",
      kind: "SEGMENT",
      component: sentence,
      year: "2009",
      detail: "Last changed May 1, 2009.",
      footnote: oldest,
    },
    {
      key: "vintage",
      name: "Vintage award",
      lead: "The vintage award goes to",
      kind: "SEGMENT",
      component: null,
      year: "2009",
      detail: "Last changed May 1, 2009.",
      footnote: oldest,
    },
    {
      key: "most-complex",
      name: "Most complex",
      lead: "Your most complex build this year",
      component: sentence,
      kind: "CALCULATED METRIC",
      score: "100",
      outOf: "/ 100 complexity",
      share: 1,
      chips: [long, "Cumulative average", "Approximate count distinct", "Rolling window", "1,234 metrics"],
      footnote,
    },
    {
      key: "most-complex",
      name: "Most complex",
      lead: "Your most complex build this year",
      component: null,
      kind: "SEGMENT",
      score: "0",
      outOf: "/ 100 complexity",
      share: 0,
      chips: [],
      footnote,
    },
    {
      key: "naming-style",
      name: "Your naming style",
      lead: "Your naming style is",
      label: "Version Collector",
      blurb: "1,234 names end in v2, final, new or old. Every draft gets to stay.",
      examples: [
        { style: "snake", text: "page_name" },
        { style: "spaces", text: "Page Name" },
        { style: "pascal", text: "PageName" },
        { style: "kebab", text: "page-name" },
      ],
      stats: [
        { big: "100%", label: "have a description" },
        { big: "100%", label: "have a tag" },
        { big: "12,345", label: "names end in v2, final, new or old" },
      ],
      footnote: "Room to grow: Librarians describe and tag 80%.",
    },
    {
      key: "naming-style",
      name: "Your naming style",
      lead: "Your naming style is",
      label: "Easygoing",
      blurb: "A little of everything, and nothing to extremes.",
      examples: [],
      stats: [
        { big: "0%", label: "have a description" },
        { big: "0%", label: "have a tag" },
      ],
      footnote,
    },
    {
      key: "family-grew",
      name: "The family grew",
      title: "The family slimmed down",
      lead: "Dimensions and metrics in the report suite, September 13 to September 28.",
      before: { big: "1,234,567", label: "on September 13" },
      after: { big: "1,234,560", label: "on September 28" },
      added: { big: "+1,234,567", label: `added, newest: ${long}, ${sentence}` },
      removed: { big: "\u22121,234,574", label: "removed during the year" },
      footnote: `Compared by component ID across 1,234 snapshots.${days}`,
    },
    {
      key: "glow-up",
      name: "Glow-up",
      title: "The glow-up",
      before: "WWWWWWWW",
      after: "WWWWWWWW",
      detail: "100% on September 13, 100% on September 28.",
      categories: [
        { name: long, before: 0, after: 1, delta: "+100", top: true, line: "" },
        { name: sentence, before: 1, after: 0, delta: "\u2212100", top: false, line: "" },
        { name: "Naming consistency", before: 0.5, after: 0.5, delta: "+0", top: false, line: "" },
        { name: "Schema hygiene", before: 1.4, after: -0.2, delta: "+18", top: false, line: "" },
        { name: "Segment complexity", before: 0.81, after: 0.9, delta: "+9", top: false, line: "" },
      ],
      legend: "White mark: September 13. Bar: September 28. 1,234 findings stopped firing.",
      footnote: `By sdr-grader's rubric, pack 12345678.12345678. A review aid, not a certificate.${days}`,
    },
    {
      key: "favorite-function",
      name: "Favorite function",
      lead: "Your favorite function is",
      favorite: long,
      detail: "In 1,234,567 segments, calculated metrics and derived fields.",
      rows: [
        { rank: "2", name: sentence, count: "1,234,567 components", share: 1 },
        { rank: "3", name: long, count: "1,234,566 components", share: 0 },
      ],
      footnote: "Segments, calculated metrics and derived fields, by the functions they use.",
    },
    {
      key: "favorite-function",
      name: "Favorite function",
      lead: "Your favorite function is",
      favorite: "If",
      detail: "In 1 segment.",
      rows: [],
      footnote: "Segments, by the functions they use.",
    },
    {
      key: "top-tags",
      name: "Top tags",
      title: "Top tags",
      lead: "1,234,567 components have a tag.",
      rows: [long, sentence, "A"].map((name, index) => ({
        rank: String(index + 1),
        name,
        count: "1,234,567 components",
        share: 1 / (index + 1),
      })),
      footnote: "Dimensions, metrics, segments and calculated metrics, by tag. Tags hidden.",
    },
    {
      key: "top-tags",
      name: "Top tags",
      title: "Top tags",
      lead: "1 component has a tag.",
      rows: [{ rank: "1", name: "web", count: "1 component", share: 1 }],
      footnote: "Dimensions, by tag.",
    },
    {
      key: "most-shared",
      name: "Most shared",
      lead: "Your most shared build",
      kind: "CALCULATED METRIC",
      component: long,
      detail: "Shared with 1,234,567 people or groups.",
      stat: { big: "1,234,567", label: "segments and calculated metrics shared with others" },
      footnote: "Segments and calculated metrics, by how many people or groups each is shared with.",
    },
    {
      key: "most-shared",
      name: "Most shared",
      lead: "Your most shared build",
      kind: "SEGMENT",
      component: sentence,
      detail: "Shared with 1 person or group.",
      stat: { big: "1", label: "segment shared with others" },
      footnote: "Segments, by how many people or groups each is shared with.",
    },
    {
      key: "most-shared",
      name: "Most shared",
      lead: "Your most shared build",
      kind: "SEGMENT",
      component: null,
      detail: "Shared with 12 people or groups.",
      stat: { big: "143", label: "segments shared with others" },
      footnote: "Segments, by how many people or groups each is shared with.",
    },
    {
      key: "approved",
      name: "Approved",
      big: "1,234,567",
      label: "segments and calculated metrics approved",
      split: [
        { big: "1,234,567", label: "segments" },
        { big: "1,234,567", label: "calculated metrics" },
      ],
      thisYear: "1,234,567 of them were created or edited this year.",
      footnote: "Segments and calculated metrics, by approval, from cja_auto_sdr.",
    },
    {
      key: "approved",
      name: "Approved",
      big: "1",
      label: "segment approved",
      split: [],
      thisYear: "",
      footnote: "Segments, by approval, from cja_auto_sdr.",
    },
    {
      key: "busiest-day",
      name: "Busiest day",
      lead: "Your busiest day was",
      day: "September 30",
      detail: "A Wednesday, with 1,234,567 segments and calculated metrics created or edited.",
      weekdayLead: "Your favorite weekday",
      weekdays: { big: "Wednesdays", label: "1,234,567 segments and calculated metrics created or edited" },
      ...gridOf(2040),
      footnote: `Segments and calculated metrics, by created and modified dates.${days}`,
    },
    {
      key: "busiest-day",
      name: "Busiest day",
      lead: "Your busiest day was",
      day: "May 1",
      detail: "A Friday, with 2 creates and edits.",
      weekdayLead: "Your favorite weekday",
      weekdays: { big: "Fridays", label: "2 creates and edits" },
      ...gridOf(2028),
      footnote: `Segments, by modified dates. The files give no created dates.${days}`,
    },
    {
      key: "busiest-day",
      name: "Busiest day",
      lead: "Your busiest day was",
      day: "September 30",
      detail: "A Wednesday, with 1,234,567 segments and calculated metrics created or edited.",
      weekdayLead: "Your favorite weekday",
      weekdays: { big: "Wednesdays", label: "1,234,567 segments and calculated metrics created or edited" },
      ...gridOf(2026),
      // The longest footnote of the busiest day: both families, no created dates, and the longer sentence.
      footnote: `Segments and calculated metrics, by modified dates. The files give no created dates.${daysOrAsWritten}`,
    },
    {
      key: "glow-up",
      name: "Glow-up",
      title: "The glow-up",
      before: "WWWWWWWW",
      after: "WWWWWWWW",
      detail: "100% on September 13, 100% on September 28.",
      categories: [{ name: "Naming consistency", before: 0.5, after: 0.9, delta: "+40", top: true, line: "" }],
      legend: "White mark: September 13. Bar: September 28. 1,234 findings stopped firing.",
      // The longest footnote of the glow-up: a pack name of 24 letters and a version of 16, as the words cut them.
      footnote: `By sdr-grader's rubric, pack ${"W".repeat(24)} ${"W".repeat(16)}. A review aid, not a certificate.${daysOrAsWritten}`,
    },
    {
      key: "archetype",
      name: "Your archetype",
      lead: "Your archetype is",
      label: "The collaborator",
      why: "1,234,567 people created segments and calculated metrics this year. Good work is a team effort.",
      chips: chipsOf("The collaborator"),
      oneOf: "One of five archetypes: the architect, the collaborator, the builder, the refiner and the keeper.",
      stats: [
        { big: "1,234,567", label: "people who created segments and calculated metrics" },
        { big: "1,234,567", label: "segments and calculated metrics created" },
      ],
      footnote: "Segments and calculated metrics, by owner. No one is named.",
    },
    {
      key: "archetype",
      name: "Your archetype",
      lead: "Your archetype is",
      label: "The architect",
      why: "1,234 different functions, and a build in the data view that scores 100 of 100. Your data view is built for hard questions.",
      chips: chipsOf("The architect"),
      oneOf: "One of five archetypes: the architect, the collaborator, the builder, the refiner and the keeper.",
      stats: [
        { big: "1,234", label: "different functions in use" },
        { big: "100", label: "highest complexity score in the data view, of 100" },
      ],
      footnote: "Segments, calculated metrics and derived fields in the data view, built in any year, from cja_auto_sdr.",
    },
    {
      key: "archetype",
      name: "Your archetype",
      lead: "Your archetype is",
      label: "The keeper",
      why: "1,234,567 components in the data view, and 1 snapshot this year. You keep a record of the data view.",
      chips: chipsOf("The keeper"),
      oneOf: "One of five archetypes: the architect, the collaborator, the builder, the refiner and the keeper.",
      stats: [
        { big: "1,234,567", label: "components in the data view" },
        { big: "1", label: "snapshot this year" },
      ],
      footnote: "Every component in the data view.",
    },
    {
      // The longest busiest month tile: the files give no created dates.
      key: "summary",
      name: "Summary",
      eyebrow: "SDR WRAPPED",
      title: sentence,
      year: "2026",
      tiles: [
        { label: "CHANGES", big: "1,234,567", small: "created or edited" },
        { label: "BUSIEST MONTH", big: "September", small: "1,234,567 created or edited" },
        { label: "NAMING STYLE", big: "Version Collector", small: "100% described" },
        { label: "GREW BY", big: "+1,234,567", small: "dimensions and metrics" },
        { label: "VINTAGE AWARD", big: "Since 2009", small: "17 years without an edit" },
        { label: "MOST COMPLEX", big: "100 / 100", small: "complexity score" },
      ],
      footnote: "From a later snapshot.",
      credit: "Made with sdr-wrapped · brian-a-au.github.io/sdr-wrapped",
    },
    {
      // The longest detail: the files give no created dates.
      key: "busiest-month",
      name: "Busiest month",
      lead: "Your busiest month was",
      month: "September",
      detail: "1,234,567 segments and calculated metrics created or edited. Something was launching.",
      chartLabel: "Created or edited by month: highest in September at 1,234,567, lowest in February at 0.",
      bars: Array.from({ length: 12 }, (_, month) => ({
        letter: "JFMAMJJASOND".charAt(month),
        short: "",
        value: month === 8 ? 1_234_567 : month * 99_999,
        top: month === 8,
      })),
      footnote: "Segments and calculated metrics, by modified dates. The files give no created dates.",
    },
    {
      key: "summary",
      name: "Summary",
      eyebrow: "SDR WRAPPED",
      title: sentence,
      year: "2026",
      tiles: [
        { label: "CREATED", big: "1,234,567", small: "segments and calc metrics" },
        { label: "BUSIEST MONTH", big: "September", small: "1,234,567 creates and edits" },
        { label: "TOP BUILDER", big: long, small: "1,234,567 created" },
        { label: "NAMING STYLE", big: "Version Collector", small: "100% described" },
        { label: "VINTAGE AWARD", big: "Since 2009", small: "17 years without an edit" },
        { label: "MOST COMPLEX", big: "100 / 100", small: "complexity score" },
      ],
      footnote: "From 1,234 snapshots.",
      credit: "Made with sdr-wrapped · brian-a-au.github.io/sdr-wrapped",
    },
  ];

  // Top builders, favorite function, top tags, approved and the archetype, with the most they can hold. Each is checked on its own below.
  const builders = "1,234,567 people created 1,234,567 segments and calculated metrics this year.";
  const tags = "1,234,567 components carry 1,234,567 different tags.";
  const fuller: CardWords[] = [
    {
      key: "top-builders",
      name: "Top builders",
      title: "Top builders",
      lead: builders,
      rows: builderRows([long, sentence, "A", "Builder 4", "Builder 5"]),
      footnote: "Segments and calculated metrics by owner. Names hidden.",
    },
    {
      key: "top-builders",
      name: "Top builders",
      title: "Top builders",
      lead: builders,
      rows: builderRows([long]),
      footnote: "Segments and calculated metrics by owner. Names hidden.",
    },
    {
      // A year with no snapshot of its own: the longest footnote the card writes.
      key: "top-builders",
      name: "Top builders",
      title: "Top builders",
      lead: builders,
      rows: builderRows([long, sentence, "A", "Builder 4", "Builder 5"]),
      footnote: "Segments and calculated metrics by owner. Names hidden. From a later snapshot.",
    },
    {
      key: "top-tags",
      name: "Top tags",
      title: "Top tags",
      lead: tags,
      rows: tagRows([long, sentence, "A", "Tag 4", "Tag 5"]),
      footnote: "Dimensions, metrics, segments and calculated metrics, by tag.",
    },
    {
      key: "top-tags",
      name: "Top tags",
      title: "Top tags",
      lead: tags,
      rows: tagRows([long]),
      footnote: "Dimensions, metrics, segments and calculated metrics, by tag.",
    },
    {
      key: "favorite-function",
      name: "Favorite function",
      lead: "Your favorite function is",
      favorite: long,
      detail: "In 1,234,567 calculated metrics. One of 1,234,567 functions in use.",
      rows: functionRows([sentence, sentence, sentence, sentence]),
      footnote: "Segments, calculated metrics and derived fields, by the functions they use.",
    },
    {
      // The hardest case: a short favorite, four rows and a detail of two lines. With a footnote of
      // four lines in the story, the favorite is made smaller so the gaps stay.
      key: "favorite-function",
      name: "Favorite function",
      lead: "Your favorite function is",
      favorite: "If",
      detail: "In 1,234,567 segments, 1,234,567 calculated metrics and 1,234,567 derived fields. One of 1,234,567 functions in use.",
      rows: functionRows(["Segment filter", "Multiplication", "Addition", "Subtraction"]),
      footnote: "Segments, calculated metrics and derived fields, by the functions they use.",
    },
    {
      key: "favorite-function",
      name: "Favorite function",
      lead: "Your favorite function is",
      favorite: "If",
      detail: "In 1 segment.",
      rows: [],
      footnote: "Segments, by the functions they use.",
    },
    {
      // A real function's name too long for one line, with room for two lines.
      key: "favorite-function",
      name: "Favorite function",
      lead: "Your favorite function is",
      favorite: "Approximate count distinct",
      detail: "In 96 calculated metrics. One of 14 functions in use.",
      rows: functionRows(["Segment filter", "If"]),
      footnote: "Calculated metrics and derived fields, by the functions they use.",
    },
    {
      // The same name in two families, with four next rows: the detail is set smaller, and in the
      // story with a footnote of four lines the space between the groups goes down, so the name stays whole.
      key: "favorite-function",
      name: "Favorite function",
      lead: "Your favorite function is",
      favorite: "Approximate count distinct",
      detail: "In 120 calculated metrics and 12 derived fields. One of 15 functions in use.",
      rows: functionRows(["Division", "Segment filter", "If", "Multiplication"]),
      footnote: "Calculated metrics and derived fields, by the functions they use.",
    },
    {
      key: "approved",
      name: "Approved",
      big: "1,234,567",
      label: "segments and calculated metrics approved",
      split: [
        { big: "1,234,567", label: "segments" },
        { big: "1,234,567", label: "calculated metrics" },
      ],
      thisYear: "1,234,567 of them were created or edited this year.",
      footnote: "Segments and calculated metrics, by approval, from cja_auto_sdr.",
    },
    {
      // A short headline at the largest size, two families and the line of the year.
      key: "approved",
      name: "Approved",
      big: "2",
      label: "segments and calculated metrics approved",
      split: [
        { big: "1", label: "segment" },
        { big: "1", label: "calculated metric" },
      ],
      thisYear: "1 of them was created or edited this year.",
      footnote: "Segments and calculated metrics, by approval, from cja_auto_sdr.",
    },
    {
      // One approved component, created or edited in the year.
      key: "approved",
      name: "Approved",
      big: "1",
      label: "calculated metric approved",
      split: [],
      thisYear: "It was created or edited this year.",
      footnote: "Calculated metrics, by approval, from cja_auto_sdr.",
    },
    {
      key: "approved",
      name: "Approved",
      big: "1,234,567",
      label: "segments approved",
      split: [],
      thisYear: "1,234,567 of them were created or edited this year.",
      footnote: "Segments, by approval, from cja_auto_sdr.",
    },
    {
      key: "approved",
      name: "Approved",
      big: "1,234,567",
      label: "segments approved",
      split: [],
      thisYear: "",
      footnote: "Segments, by approval, from cja_auto_sdr.",
    },
    {
      // None changed in the year: the line says they held steady, with one family.
      key: "approved",
      name: "Approved",
      big: "1,234,567",
      label: "segments approved",
      split: [],
      thisYear: "All of them held steady this year, with no edits.",
      footnote: "Segments, by approval, from cja_auto_sdr.",
    },
    {
      key: "approved",
      name: "Approved",
      big: "1",
      label: "segment approved",
      split: [],
      thisYear: "It held steady this year, with no edits.",
      footnote: "Segments, by approval, from cja_auto_sdr.",
    },
    {
      // The tightest case of the line: the headline at its largest size, two families, and a line of two lines.
      key: "approved",
      name: "Approved",
      big: "2",
      label: "segments and calculated metrics approved",
      split: [
        { big: "1", label: "segment" },
        { big: "1", label: "calculated metric" },
      ],
      thisYear: "All of them held steady this year, with no edits.",
      footnote: "Segments and calculated metrics, by approval, from cja_auto_sdr.",
    },
    {
      // A hard case: numbers of seven digits, a sentence of four lines and labels of three lines.
      key: "archetype",
      name: "Your archetype",
      lead: "Your archetype is",
      label: "The collaborator",
      why: sentence,
      chips: chipsOf("The collaborator"),
      oneOf: "One of five archetypes: the architect, the collaborator, the builder, the refiner and the keeper.",
      stats: [
        { big: "1,234,567", label: sentence },
        { big: "1,234,567", label: sentence },
      ],
      footnote: "Segments and calculated metrics, by owner. No one is named.",
    },
    {
      // The hardest case: short numbers at their largest size, under labels of three lines.
      key: "archetype",
      name: "Your archetype",
      lead: "Your archetype is",
      label: "The builder",
      why: sentence,
      chips: chipsOf("The builder"),
      oneOf: "One of five archetypes: the architect, the collaborator, the builder, the refiner and the keeper.",
      stats: [
        { big: "1", label: sentence },
        { big: "1", label: sentence },
      ],
      footnote: "Segments and calculated metrics, by created and modified dates.",
    },
    {
      key: "archetype",
      name: "Your archetype",
      lead: "Your archetype is",
      label: "The refiner",
      why: "10 segments created or edited. You spent the year shaping what you have.",
      chips: chipsOf("The refiner"),
      oneOf: "One of five archetypes: the architect, the collaborator, the builder, the refiner and the keeper.",
      stats: [{ big: "10", label: "segments created or edited" }],
      footnote: "Segments, by modified dates. The files give no created dates.",
    },
  ];

  describe("fuller cards", () => {
    for (const one of fuller.filter((card) => card.key === "favorite-function")) {
      it(`draw the favorite as the only lime text, one favorite on one or two lines, on ${called(one)}`, () => {
        if (one.key !== "favorite-function") return;
        for (const implementation of ["Ours", long]) {
          for (const card of [one, { ...one, footnote: sentence }]) {
            for (const shape of ["square", "story"] as const) {
              expectFavorite(cardScene(card, { year: YEAR, implementation, shape }, measure), one.favorite);
            }
          }
        }
      });
    }

    for (const one of fuller) {
      it(`keep every text inside the image on ${called(one)}, in the square and the story`, () => {
        for (const implementation of ["Ours", long, sentence]) {
          checkScene(cardScene(one, { year: YEAR, implementation, shape: "square" }, measure));
          for (const card of [one, { ...one, footnote: sentence }]) {
            const square = cardScene(card, { year: YEAR, implementation, shape: "square" }, measure);
            const story = cardScene(card, { year: YEAR, implementation, shape: "story" }, measure);
            checkScene(story, "story");
            expectMoved(square, story);
          }
        }
      });

      it(`keep 16 pixels or more between the groups of ${called(one)} and a footnote of four lines`, () => {
        const groups = cardGroups(measure, { ...one, footnote: sentence }, { year: YEAR, implementation: long, shape: "story" });
        expect(groups).not.toBeNull();
        expect(leastGap(groups!)).toBeGreaterThanOrEqual(16);
      });
    }
  });

  it("keep 16 pixels or more between the groups of every fuller and hard case, in both shapes, with a footnote of four lines or not", () => {
    // Only these five cards have groups. The other hard cases have none to check.
    const gaps = [...fuller, ...hard].flatMap((one) =>
      [one, { ...one, footnote: sentence }].flatMap((card) =>
        (["square", "story"] as const).flatMap((shape) => {
          const groups = cardGroups(measure, card, { year: YEAR, implementation: long, shape });
          return groups === null ? [] : [{ card: `${one.key} ${shape}`, gap: leastGap(groups) }];
        }),
      ),
    );
    expect(gaps.length).toBe(
      4 * (fuller.length + hard.filter((one) => cardGroups(measure, one, { year: YEAR, implementation: long, shape: "square" })).length),
    );
    for (const { card, gap } of gaps) expect(gap, card).toBeGreaterThanOrEqual(16);
  });

  describe("a favorite function too long for one line", () => {
    // Under the test's measure every letter is 0.6 of the size wide, wider than the real fonts. So
    // with four rows the sample's detail takes two lines here, where the browser draws it on one,
    // and the room left is 130: too little for two lines at 72, which take 136.8.
    const sample = cardWords(buildCards(modelOf(loadFixtures("cja", "grader")), YEAR)).find((one) => one.key === "favorite-function");
    if (sample?.key !== "favorite-function") throw new Error("There is no favorite function card.");
    const approximate = "Approximate count distinct";
    const regression = "Regression: correlation coefficient";
    const most = "In 1,234,567 segments, 1,234,567 calculated metrics and 1,234,567 derived fields. One of 1,234,567 functions in use.";
    const square = { year: YEAR, implementation: cja.implementation.name, shape: "square" } as const;
    const story = { year: YEAR, implementation: long, shape: "story" } as const;
    // The detail of a favorite in two families. Under the test's measure it takes two lines at 34.
    const twoFamilies = "In 120 calculated metrics and 12 derived fields. One of 15 functions in use.";
    const drawn = (card: typeof sample, context: typeof square | typeof story, by: Measure = measure) => {
      const scene = cardScene(card, context, by);
      checkScene(scene, context.shape, by);
      return {
        lines: expectFavorite(scene, card.favorite),
        detail: detailLines(scene).map((line) => line.font.size),
        gap: leastGap(cardGroups(by, card, context)!),
      };
    };

    it("stays on one line whenever a size fits it there, so a short name takes one line", () => {
      for (const favorite of ["Division", "If", "Segment filter"]) {
        const { lines } = drawn({ ...sample, favorite }, square);
        expect(lines).toHaveLength(1);
        expect(lines[0]!.text).toBe(favorite);
      }
    });

    it("stays on one line at a smaller size where two lines at a larger size would have room", () => {
      // "Segment filter" fits one line at 96. With no next rows or two there is room for two lines
      // at 150 or 120, yet one line is preferred at every size before two are tried.
      for (const rows of [0, 2]) {
        const { lines, gap } = drawn({ ...sample, favorite: "Segment filter", rows: sample.rows.slice(0, rows) }, square);
        expect(
          lines.map((line) => [line.text, line.font.size]),
          `${rows} next rows`,
        ).toEqual([["Segment filter", 96]]);
        expect(gap).toBeGreaterThanOrEqual(40);
      }
    });

    it("takes two lines, whole, when one line at 72 does not hold it and the room allows two", () => {
      // Two next rows leave room for two lines at 96. At 120 the name takes three lines.
      const two = drawn({ ...sample, favorite: approximate, rows: sample.rows.slice(0, 2) }, square);
      expect(two.lines.map((line) => [line.text, line.font.size])).toEqual([
        ["Approximate", 96],
        ["count distinct", 96],
      ]);
      expect(two.gap).toBeGreaterThanOrEqual(40);
      // Three next rows leave room for two lines at 72, not at 96.
      const three = drawn({ ...sample, favorite: approximate, rows: sample.rows.slice(0, 3) }, square);
      expect(three.lines.map((line) => line.font.size)).toEqual([72, 72]);
      expect(three.lines.map((line) => line.text).join(" ")).toBe(approximate);
      expect(three.gap).toBeGreaterThanOrEqual(40);
    });

    it("keeps a name of two lines whole with a detail of two lines and four next rows, in the square and the story", () => {
      // Under the test's measure the four rows and a detail of two lines at 34 leave 130 for the
      // favorite: too little for two lines at 72, which take 136.8. The detail at 30 frees 9.6, so
      // the square and the story keep 40 or more between the groups.
      const card = { ...sample, favorite: approximate, detail: twoFamilies };
      for (const context of [square, story]) {
        const { lines, detail, gap } = drawn(card, context);
        expect(lines.map((line) => [line.text, line.font.size])).toEqual([
          ["Approximate count", 72],
          ["distinct", 72],
        ]);
        expect(detail).toEqual([30, 30]);
        expect(gap).toBeGreaterThanOrEqual(40);
      }
      // A footnote of four lines takes 52.8 more. The detail at 26 frees 19.2 against 34, which is
      // not enough, so the space between the groups goes down to 26.5, as far as two lines at 72 need.
      const four = drawn({ ...card, footnote: sentence }, story);
      expect(four.lines.map((line) => line.text)).toEqual(["Approximate count", "distinct"]);
      expect(four.detail).toEqual([26, 26]);
      expect(four.gap).toBeCloseTo(26.5, 1);
    });

    it('keeps "Regression: correlation coefficient" whole on two lines where two lines at 72 hold it', () => {
      // The test's measure needs three lines at 72 for this name, so it is measured here with
      // letters of 0.5 of the size, nearer the real heading font. The browser tests the real fonts.
      const card = { ...sample, favorite: regression, detail: twoFamilies };
      for (const one of [card, { ...card, footnote: sentence }]) {
        for (const context of [square, story]) {
          const { lines, gap } = drawn(one, context, narrow);
          expect(lines.map((line) => [line.text, line.font.size])).toEqual([
            ["Regression: correlation", 72],
            ["coefficient", 72],
          ]);
          expect(gap).toBeGreaterThanOrEqual(16);
        }
      }
    });

    it("sets the detail at 34 when the favorite needs no help, and smaller only when it does", () => {
      // A short name, and a long one with three next rows, have room as they are.
      expect(drawn({ ...sample, favorite: "If", detail: twoFamilies }, square).detail).toEqual([34, 34]);
      const three = drawn({ ...sample, favorite: approximate, detail: twoFamilies, rows: sample.rows.slice(0, 3) }, square);
      expect(three.detail).toEqual([34, 34]);
      expect(three.gap).toBeGreaterThanOrEqual(40);
      // A name that two lines at 72 cannot hold is cut, yet the detail gives way for it as for a name
      // of two lines, since two lines show more of it than one.
      const cut = drawn({ ...sample, favorite: regression, detail: twoFamilies }, square);
      expect(cut.detail).toEqual([30, 30]);
      expect(cut.lines.map((line) => line.font.size)).toEqual([72, 72]);
      expect(cut.lines[1]!.text.endsWith("…")).toBe(true);
      expect(cut.gap).toBeGreaterThanOrEqual(40);
    });

    it("is cut on one line at 72 when a smaller detail and gaps of 16 still leave no room for two lines", () => {
      // Made-up words: a lead of two lines, in the story with a footnote of four lines. With the
      // detail at 26 and gaps of 16 the room is 125.2, less than the 136.8 of two lines at 72. So the
      // card is laid out as if no help was tried: the detail at 34, and the name cut at 72.
      const lead = "Your favorite function, by the count of components that use it, is";
      const card = { ...sample, lead, favorite: approximate, detail: twoFamilies, footnote: sentence };
      const { lines, detail, gap } = drawn(card, story);
      expect(lines).toHaveLength(1);
      expect(lines[0]!.font.size).toBe(72);
      expect(lines[0]!.text.endsWith("…")).toBe(true);
      expect(detail).toEqual([34, 34]);
      expect(gap).toBeGreaterThanOrEqual(16);
    });

    it("is cut on two lines at 72 when two lines at 72 do not hold it and the room allows them", () => {
      // The test's measure needs three lines at 72 for this name. With no next rows there is room for two.
      for (const favorite of [regression, long, sentence]) {
        const card = { ...sample, favorite, rows: [] };
        const scene = cardScene(card, square, measure);
        const lines = expectFavorite(scene, favorite);
        expect(lines.map((line) => line.font.size)).toEqual([72, 72]);
        expect(lines[1]!.text.endsWith("…")).toBe(true);
        checkScene(scene);
        expect(leastGap(cardGroups(measure, card, square)!)).toBeGreaterThanOrEqual(40);
      }
      // With the sample's four rows the room allows one line only, so the detail gives way, and the
      // name is still cut after two lines, not one.
      const four = drawn({ ...sample, favorite: regression }, square);
      expect(four.lines.map((line) => line.font.size)).toEqual([72, 72]);
      expect(four.lines[1]!.text.endsWith("…")).toBe(true);
      expect(four.detail).toEqual([30, 30]);
    });

    it("is cut after two lines at 72, not one, with a detail of two lines and four next rows, in the square and the story", () => {
      // The test's measure needs three lines at 72 for the first name. The second is one word wider
      // than the card, which is broken into pieces of a line each. Neither is whole on two lines,
      // yet two lines show more of it than one, so the detail and the gaps give way as for a name of two lines.
      expect(sample.rows).toHaveLength(4);
      for (const favorite of [
        "Approximate count distinct percentage change over time",
        "Approximatecountdistinctpercentagechangeovertime",
      ]) {
        const card = { ...sample, favorite, detail: twoFamilies };
        for (const context of [square, story]) {
          const { lines, detail, gap } = drawn(card, context);
          expect(
            lines.map((line) => line.font.size),
            `${favorite} in the ${context.shape}`,
          ).toEqual([72, 72]);
          expect(lines[1]!.text.endsWith("…")).toBe(true);
          expect(detail).toHaveLength(2);
          for (const size of detail) expect(size).toBeLessThan(34);
          expect(gap).toBeGreaterThanOrEqual(16);
          const scene = cardScene(card, context, measure);
          expect(
            namesIn(
              scene,
              sample.rows.map((row) => row.name),
            ),
          ).toHaveLength(4);
        }
      }
    });

    it("sets the detail at 34, 30 or 26, the largest whose two lines hold it, and cuts it at 26 only when none does", () => {
      const sizes = (detail: string) => {
        const lines = detailLines(cardScene({ ...sample, detail }, square, measure));
        return { sizes: lines.map((line) => line.font.size), cut: lines.some((line) => line.text.endsWith("…")) };
      };
      expect(sizes(sample.detail)).toEqual({ sizes: [34, 34], cut: false });
      expect(sizes("In 123 segments, 456 calculated metrics and 789 derived fields. One of 1,234 functions in use.")).toEqual({
        sizes: [30, 30],
        cut: false,
      });
      expect(sizes("In 12,345 segments, 12,345 calculated metrics and 12,345 derived fields. One of 12,345 functions in use.")).toEqual({
        sizes: [26, 26],
        cut: false,
      });
      // The longest detail there can be does not fit two lines at 26, so it is cut there, inside its width.
      const cut = cardScene({ ...sample, detail: most }, square, measure);
      expect(sizes(most)).toEqual({ sizes: [26, 26], cut: true });
      checkScene(cut);
    });
  });

  it("still keep every text inside the image and apart from the others", () => {
    for (const implementation of ["Ours", long, sentence]) {
      for (const one of hard) checkScene(cardScene(one, { year: YEAR, implementation, shape: "square" }, measure));
    }
  });

  it("hold to the same rules in the story shape, each item 420 pixels lower than in the square", () => {
    for (const implementation of ["Ours", long, sentence]) {
      for (const one of [...hard, ...hard.map((card) => ({ ...card, footnote: sentence }))]) {
        const story = cardScene(one, { year: YEAR, implementation, shape: "story" }, measure);
        checkScene(story, "story");
        expectMoved(cardScene(one, { year: YEAR, implementation, shape: "square" }, measure), story);
      }
    }
  });

  it("keep every text inside the image when the footnote takes all four of its lines", () => {
    // Every card kind whose footnote can name a zone, and the summary, which draws its footnote the same way.
    const kinds = ["busiest-day", "vintage", "family-grew", "glow-up", "summary"];
    const fourLines = hard.filter((one) => kinds.includes(one.key)).map((one) => ({ ...one, footnote: sentence }));
    expect(new Set(fourLines.map((one) => one.key))).toEqual(new Set(kinds));
    for (const one of fourLines) {
      const scene = cardScene(one, { year: YEAR, implementation: long, shape: "square" }, measure);
      checkScene(scene);
      const size = Math.min(...texts(scene).map((item) => item.font.size));
      expect(texts(scene).filter((item) => item.font.size === size && sentence.includes(item.text.replace("…", ""))).length, one.key).toBe(
        4,
      );
    }
  });

  it("fit the year day by day for a plain year, a leap year and a year of 54 weeks, with every hard busiest day", () => {
    const busiest = hard.filter((one): one is CardWords & { key: "busiest-day" } => one.key === "busiest-day");
    for (const year of [2026, 2028, 2040] as const) {
      for (const one of busiest) {
        for (const note of [one.footnote, sentence]) {
          const day = { ...one, footnote: note, ...gridOf(year, year === 2026 ? 278 : undefined) };
          const scene = cardScene(day, { year: YEAR, implementation: long, shape: "square" }, measure);
          checkScene(scene);
          checkGrid(scene, day.grid.levels);
          expect(cells(scene).every((cell) => cell.width === 14)).toBe(true);
        }
      }
    }
  });

  it("fit the year day by day at full size when every text takes all the lines it may", () => {
    const one = hard.find((card): card is CardWords & { key: "busiest-day" } => card.key === "busiest-day");
    if (!one) throw new Error("There is no busiest day among the hard words.");
    // A short day and a short weekday are drawn at their largest sizes. The lead, the detail, the count and the footnote are each cut to their most lines.
    const tall = {
      ...one,
      lead: sentence,
      day: "May 1",
      detail: sentence,
      weekdays: { big: "Mondays", label: sentence },
      footnote: sentence,
      ...gridOf(2040),
    };
    const scene = cardScene(tall, { year: YEAR, implementation: long, shape: "square" }, measure);
    checkScene(scene);
    checkGrid(scene, tall.grid.levels);
    expect(cells(scene).every((cell) => cell.width === 14)).toBe(true);
    expect(texts(scene).filter((item) => item.font.size === 34)).toHaveLength(3);
    expect(texts(scene).filter((item) => item.font.size === 22 && item.fill === COLORS.onInk)).toHaveLength(4);
    // The weekday at its largest size, and its count on all three of its lines.
    expect(
      texts(scene)
        .filter((item) => item.text === "Mondays")
        .map((item) => item.font.size),
    ).toEqual([96]);
    expect(texts(scene).filter((item) => item.font.size === 32)).toHaveLength(3);
  });

  it("cut a long name short with three dots, and never drop it", () => {
    const vintage = words(cardScene(hard[4]!, { year: YEAR, implementation: long, shape: "square" }, measure));
    expect(vintage).toContain("Supercali");
    expect(vintage).toContain("…");
  });

  it("keep the year on the summary when the name is cut", () => {
    for (const title of [long, sentence]) {
      const summary = { ...(hard.at(-1) as SummaryWords), title };
      const drawn = words(cardScene(summary, { year: YEAR, implementation: "Ours", shape: "square" }, measure));
      expect(drawn).toContain("…, 2026");
    }
  });

  it("draw the longest busiest month tile with no created dates whole, with no family named and nothing cut", () => {
    const summary = hard.find((one) => one.key === "summary") as SummaryWords;
    const scene = cardScene({ ...summary, title: "Ours" }, { year: YEAR, implementation: "Ours", shape: "square" }, measure);
    // It may take two lines, as other tiles do, but every word is there and nothing is cut.
    expect(words(scene)).toContain("BUSIEST MONTH September 1,234,567 created or edited NAMING STYLE");
  });

  it("draw the changes tile with no created dates whole, with nothing cut", () => {
    const summary = hard.find((one) => one.key === "summary") as SummaryWords;
    const scene = cardScene({ ...summary, title: "Ours" }, { year: YEAR, implementation: "Ours", shape: "square" }, measure);
    expect(words(scene)).toContain("CHANGES 1,234,567 created or edited BUSIEST MONTH");
    expect(words(scene)).not.toContain("…");
  });

  it("draw the changes tile with calculated metrics alone and no created dates whole, with nothing cut", () => {
    const fixtureCards = buildCards(modelOf(loadFixtures("cja", "grader")), YEAR);
    const yearInNumbers = { created: null, edited: 1_234_567, change: null, snapshots: 2, counted: ["calculatedMetric" as const] };
    const summary = summaryWords({ ...fixtureCards, yearInNumbers }, { implementationName: "Ours", sample: false });
    if (!summary) throw new Error("There is no summary.");
    const scene = cardScene(summary, { year: YEAR, implementation: "Ours", shape: "square" }, measure);
    expect(words(scene)).toContain("CHANGES 1,234,567 created or edited");
    expect(words(scene)).not.toContain("…");
  });

  it("put a short score on one line of its tile, also a score of 100", () => {
    const summary = hard.at(-1) as SummaryWords;
    const scene = cardScene({ ...summary, title: "Ours" }, { year: YEAR, implementation: "Ours", shape: "square" }, measure);
    expect(texts(scene).map((item) => item.text)).toContain("100 / 100");
  });

  it("draw a bar for every month that has a count, however small beside the busiest", () => {
    const bars = Array.from({ length: 12 }, (_, month) => ({
      letter: "JFMAMJJASOND".charAt(month),
      short: "",
      value: [5000, 0][month - 3] ?? 1,
      top: month === 3,
    }));
    const scene = cardScene(
      { ...(hard[2] as CardWords & { key: "busiest-month" }), bars },
      { year: YEAR, implementation: "Ours", shape: "square" },
      measure,
    );
    const drawn = shapes(scene).filter((shape) => shape.fill === COLORS.coral || shape.fill === COLORS.bar);
    expect(drawn).toHaveLength(11);
    expect(Math.min(...drawn.map((bar) => bar.height))).toBeGreaterThanOrEqual(4);
    checkScene(scene);
  });

  it("lay out the glow-up with any number of categories, and with no legend", () => {
    const glow = hard.find((one) => one.key === "glow-up");
    if (glow?.key !== "glow-up") throw new Error("There is no glow-up among the hard words.");
    for (let count = 0; count <= 5; count += 1) {
      for (const legend of [glow.legend, ""]) {
        const scene = cardScene(
          { ...glow, categories: glow.categories.slice(0, count), legend },
          { year: YEAR, implementation: "Ours", shape: "square" },
          measure,
        );
        checkScene(scene);
        expect(shapes(scene).filter((shape) => shape.fill === COLORS.ruleOnInk && shape.height === 18)).toHaveLength(count);
      }
    }
  });

  it("lay out the summary with any number of tiles", () => {
    const summary = hard.at(-1) as SummaryWords;
    for (let count = 1; count <= 6; count += 1) {
      const scene = cardScene(
        { ...summary, title: "Ours", tiles: summary.tiles.slice(0, count) },
        { year: YEAR, implementation: "Ours", shape: "square" },
        measure,
      );
      checkScene(scene);
      expect(shapes(scene).filter((shape) => shape.height > 100)).toHaveLength(count);
    }
  });

  it("draw no bar for a month with nothing, and a full track for a full score", () => {
    const busiest = cardScene(hard[2]!, { year: YEAR, implementation: "Ours", shape: "square" }, measure);
    expect(shapes(busiest).filter((shape) => shape.fill === COLORS.coral || shape.fill === COLORS.bar)).toHaveLength(11);
    const complex = shapes(cardScene(hard[7]!, { year: YEAR, implementation: "Ours", shape: "square" }, measure)).filter(
      (shape) => shape.fill === COLORS.coral,
    );
    expect(complex.map((shape) => shape.width)).toEqual([904]);
    const none = shapes(cardScene(hard[8]!, { year: YEAR, implementation: "Ours", shape: "square" }, measure)).filter(
      (shape) => shape.fill === COLORS.coral,
    );
    expect(none).toEqual([]);
  });
});

/** A top tags card with a long first name. */
const rankedScene = (name: string) =>
  cardScene(
    {
      key: "top-tags",
      name: "Top tags",
      title: "Top tags",
      lead: "12 components have a tag.",
      rows: [
        { rank: "1", name, count: "12 components", share: 1 },
        { rank: "2", name: "web", count: "3 components", share: 0.25 },
      ],
      footnote: "Dimensions, by tag.",
    },
    { year: YEAR, implementation: "Ours", shape: "square" },
    measure,
  );

/** An approved card of segments, with the count of each family when it is given. */
const approvedScene = (big: string, split: Array<{ big: string; label: string }> = []) =>
  cardScene(
    { key: "approved", name: "Approved", big, label: "segments approved", split, thisYear: "", footnote: "Segments, by approval." },
    { year: YEAR, implementation: "Ours", shape: "square" },
    measure,
  );
const sealsOf = (scene: Scene) => shapes(scene).filter((item) => item.fill === COLORS.lime);

describe("the seal of the approved card", () => {
  it("is beside a count that leaves it room, and never on one with a count for each family", () => {
    for (const big of ["1", "12", "999"]) {
      const scene = approvedScene(big);
      const [seal] = sealsOf(scene);
      const number = texts(scene).find((item) => item.text === big);
      if (!seal || !number) throw new Error(`No seal or no number for ${big}.`);
      expect(seal.x + seal.width).toBe(SIZE - 88);
      expect(number.x + number.width + 48).toBeLessThanOrEqual(seal.x);
    }
    expect(sealsOf(approvedScene("1,234,567"))).toEqual([]);
    const two = [
      { big: "1", label: "segment" },
      { big: "1", label: "calculated metric" },
    ];
    expect(sealsOf(approvedScene("2", two))).toEqual([]);
  });
});

describe("a long name in a ranked list", () => {
  it("is set smaller before it is cut, and keeps its row where it was", () => {
    const sizes = new Set<number>();
    const cutAt = new Set<number>();
    const webAt = texts(rankedScene("a")).find((item) => item.text === "web")?.y;
    for (let length = 10; length <= 60; length += 1) {
      const name = "t".repeat(length);
      const items = texts(rankedScene(name));
      const shown = items.find((item) => item.text.startsWith("t"));
      if (!shown) throw new Error(`No name of ${length} letters.`);
      // A name is cut only at the smallest size.
      (shown.text === name ? sizes : cutAt).add(shown.font.size);
      // The second row does not move when the first name is smaller.
      expect(items.find((item) => item.text === "web")?.y, String(length)).toBe(webAt);
    }
    expect([...sizes].toSorted((a, b) => b - a)).toEqual([48, 42, 36]);
    expect([...cutAt]).toEqual([36]);
  });
});
