/**
 * The PNG holds each line of text to the width the layout measured, as the SVG does with
 * textLength. A font that comes after the layout was measured cannot then draw a line wider.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { buildCards } from "../../src/cards/index.ts";
import { cardWords, type CardWords, summaryWords, type SummaryWords } from "../../src/cards/text.ts";
import { canvasMeasure, drawScene, MAX_WIDTH_SLACK } from "../../src/render/canvas.ts";
import type { Scene, TextItem } from "../../src/render/scene.ts";
import { cardScene } from "../../src/render/scenes.ts";
import { expectedCounts, loadFixtures, modelOf } from "./helpers/fixtures.ts";
import { measure } from "./helpers/measure.ts";

const { cja, aa } = expectedCounts();
const YEAR = 2026;

function scenesOf(folder: "cja" | "aa", implementation: string): Scene[] {
  const cards = buildCards(modelOf(loadFixtures(...(folder === "cja" ? ["cja", "grader"] : [folder]))), YEAR);
  const summary = summaryWords(cards, { implementationName: implementation, sample: true });
  const all: Array<CardWords | SummaryWords> = [...cardWords(cards), ...(summary ? [summary] : [])];
  return all.map((one) => cardScene(one, { year: YEAR, implementation, shape: "square" }, measure));
}

const scenes = [...scenesOf("cja", cja.implementation.name), ...scenesOf("aa", aa.implementation.name)];

interface Call {
  text: string;
  x: number;
  maxWidth: number | undefined;
}

/** A pen that records the text it draws, and the rectangles it fills. Its letters are as wide as `wide` says. */
function fakePen(options: { letterSpacing: boolean; wide: (text: string) => number }): {
  pen: CanvasRenderingContext2D;
  calls: Call[];
  rects: number[][];
} {
  const calls: Call[] = [];
  const rects: number[][] = [];
  const pen = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textBaseline: "alphabetic",
    ...(options.letterSpacing ? { letterSpacing: "0px" } : {}),
    fillRect: (...rect: number[]) => {
      rects.push(rect);
    },
    fill: () => {},
    stroke: () => {},
    measureText: (text: string) => ({ width: options.wide(text) }),
    fillText: (text: string, x: number, _y: number, maxWidth?: number) => {
      calls.push({ text, x, maxWidth });
    },
  };
  return { pen: pen as unknown as CanvasRenderingContext2D, calls, rects };
}

function texts(scene: Scene): TextItem[] {
  return scene.items.filter((item): item is TextItem => item.kind === "text");
}

/** The width the SVG holds a line to: what the layout measured, with the space after the last letter. */
function heldWidth(item: TextItem): number {
  return item.width + item.spacing;
}

beforeAll(() => {
  vi.stubGlobal("Path2D", function Path2D() {});
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe("drawScene", () => {
  it("covers every card and the summary of both fixtures, with text in each", () => {
    expect(scenes.length).toBeGreaterThan(10);
    for (const scene of scenes) expect(texts(scene).length).toBeGreaterThan(0);
  });

  it("draws every line with the width the layout measured as its max width", () => {
    for (const scene of scenes) {
      const { pen, calls } = fakePen({ letterSpacing: true, wide: (text) => text.length * 20 });
      drawScene(pen, scene);
      const items = texts(scene);
      expect(calls.map((call) => call.text)).toEqual(items.map((item) => item.text));
      calls.forEach((call, index) => {
        const item = items[index] as TextItem;
        expect(call.maxWidth, item.text).toBe(heldWidth(item) + MAX_WIDTH_SLACK);
      });
    }
  });

  it("fills the ground at the scene's size: a square, or a story", () => {
    for (const [width, height] of [
      [1080, 1080],
      [1080, 1920],
    ] as const) {
      const { pen, rects } = fakePen({ letterSpacing: true, wide: (text) => text.length * 20 });
      drawScene(pen, { key: "test", width, height, background: "#ffffff", items: [] });
      expect(rects).toEqual([[0, 0, width, height]]);
    }
  });

  it("keeps the slack to half the step the layout rounds widths to", () => {
    expect(MAX_WIDTH_SLACK).toBe(0.005);
  });

  it("holds a spaced line drawn letter by letter to the same width, when the font is wider than measured", () => {
    for (const scene of scenes) {
      // A late font: every letter is far wider than the layout measured.
      const { pen, calls } = fakePen({ letterSpacing: false, wide: (text) => text.length * 1000 });
      drawScene(pen, scene);
      let next = 0;
      for (const item of texts(scene)) {
        const count = item.spacing === 0 ? 1 : Array.from(new Intl.Segmenter().segment(item.text)).length;
        const drawn = calls.slice(next, next + count);
        next += count;
        if (item.spacing === 0 || drawn.length === 0) continue;
        const last = drawn.at(-1) as Call;
        // The share the letters were made narrower by, from the last letter's max width.
        const share = (last.maxWidth ?? Number.POSITIVE_INFINITY) / (last.text.length * 1000);
        const right = last.x + (last.maxWidth ?? Number.POSITIVE_INFINITY) + item.spacing * share;
        expect(share, item.text).toBeLessThan(1);
        expect(right - item.x, item.text).toBeLessThanOrEqual(heldWidth(item) + MAX_WIDTH_SLACK + 1e-9);
      }
      expect(next).toBe(calls.length);
    }
  });

  it("draws a spaced line letter by letter as before when it fits", () => {
    const item: TextItem = {
      kind: "text",
      text: "ABC",
      x: 100,
      y: 50,
      font: { family: "body", size: 26, weight: 600 },
      fill: "#000000",
      spacing: 2,
      width: 10 * 3 + 2 * 2,
    };
    const { pen, calls } = fakePen({ letterSpacing: false, wide: (text) => text.length * 10 });
    drawScene(pen, { key: "test", width: 1080, height: 1080, background: "#ffffff", items: [item] });
    expect(calls).toEqual([
      { text: "A", x: 100, maxWidth: 10 },
      { text: "B", x: 112, maxWidth: 10 },
      { text: "C", x: 124, maxWidth: 10 },
    ]);
  });
});

describe("canvasMeasure", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("measures each text once for each font, and a new measure asks the canvas again", () => {
    const asked: string[] = [];
    let factor = 1;
    const pen = {
      font: "",
      measureText(content: string) {
        asked.push(`${this.font} ${content}`);
        return { width: content.length * Number.parseInt(/(\d+)px/.exec(this.font)?.[1] ?? "0", 10) * factor };
      },
    };
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => pen }) });
    const small = { family: "body", size: 10, weight: 400 } as const;
    const large = { family: "body", size: 20, weight: 400 } as const;

    const first = canvasMeasure();
    // The font goes back and forth, so a width kept for one font is never given for the other.
    expect([first("ab", small), first("ab", large), first("abc", small), first("ab", small), first("ab", large)]).toEqual([
      20, 40, 30, 20, 40,
    ]);
    expect(first("", small)).toBe(0);
    expect(asked).toHaveLength(4);

    // The page's own font came in between, and each draw takes a new measure.
    factor = 2;
    expect(canvasMeasure()("ab", small)).toBe(40);
  });
});
