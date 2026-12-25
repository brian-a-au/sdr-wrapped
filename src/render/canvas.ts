/**
 * Draws a scene on a canvas and gives the PNG. It also measures text for the layout, with the
 * same fonts the canvas draws with.
 *
 * The canvas draws the scene's own list of shapes and lines. It loads no image, so the PNG
 * needs no "blob:" or "data:" source in the page's Content Security Policy.
 */
import { letters } from "./layout.ts";
import { type Font, FONT_FAMILIES, fontCss, type Measure, type Scene } from "./scene.ts";

/** One font of each kind and weight that the cards use. The size does not matter for loading. */
const FONTS: readonly Font[] = [
  { family: "heading", size: 72, weight: 500 },
  { family: "body", size: 34, weight: 400 },
  { family: "body", size: 26, weight: 600 },
];

/** A text whose width differs between the page's fonts and the browser's stand-ins. */
const SAMPLE = "SDR WRAPPED 2026 Wavy Tower 148";
/** How long to wait between two tries, and for how long in all, in milliseconds. */
const RETRY = 50;
const MOST_WAIT = 10_000;

function pause(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, RETRY));
}

/**
 * True when a canvas measures the font with its own file. It measures the page's font against
 * monospace, never against the stand-in the page names, since a computer's own font can be Inter.
 */
function inUse(pen: CanvasRenderingContext2D, font: Font): boolean {
  const own = FONT_FAMILIES[font.family].split(",")[0] ?? "";
  const size = `${font.weight} ${font.size}px`;
  pen.font = `${size} ${own}, monospace`;
  const width = pen.measureText(SAMPLE).width;
  pen.font = `${size} monospace`;
  return width !== pen.measureText(SAMPLE).width;
}

/** True when a font file of the page could not be loaded, so waiting longer will not help. */
function failed(): boolean {
  return [...document.fonts].some((face) => face.status === "error");
}

/** Asks for every font the cards use. */
function loadAll(): Promise<FontFace[][]> {
  return Promise.all(FONTS.map((font) => document.fonts.load(fontCss(font))));
}

/**
 * Tries until every font is found and a canvas measures with it, until a font file fails, or until
 * the time is up. A font request can stall, so each try waits no longer than the time that is left.
 */
async function tryFonts(pen: CanvasRenderingContext2D, until: number): Promise<"ready" | "failed" | "late"> {
  while (performance.now() < until) {
    const found = await within(loadAll(), until - performance.now());
    if (found === undefined) return "late";
    if (found.every((faces) => faces.length > 0) && FONTS.every((font) => inUse(pen, font))) return "ready";
    if (failed()) return "failed";
    await pause();
  }
  return "late";
}

/**
 * Loads the page's own font files, so that text is measured and drawn with them and not with a stand-in.
 *
 * Two things can make the browser answer too soon. Before the style sheet that names the fonts is in
 * use, `document.fonts.load` finds no font and resolves at once. And WebKit can go on measuring a canvas
 * with the stand-in for a moment after a font has loaded. So this tries again until every font is found
 * and a canvas measures with it. It stops when a font file fails, and after ten seconds it gives up. The
 * cards then use the stand-in. If the fonts come after that and are in use, it calls `onLate` once, so
 * the page can lay the cards out again.
 */
export async function loadFonts(onLate: () => void): Promise<void> {
  const pen = context(document.createElement("canvas"));
  if ((await tryFonts(pen, performance.now() + MOST_WAIT)) === "late") void whenLate(pen, onLate);
}

/**
 * Waits for the fonts with no time limit, then until a canvas measures with them. A font that never
 * comes leaves this waiting, with no timer running. A font file that fails ends it, with no call.
 */
async function whenLate(pen: CanvasRenderingContext2D, onLate: () => void): Promise<void> {
  try {
    await loadAll();
    if ((await tryFonts(pen, performance.now() + MOST_WAIT)) !== "ready") return;
  } catch {
    // A font file failed, so the cards keep the stand-in.
    return;
  }
  // Called in a microtask, so an error in the redraw is thrown as a page error and is not lost.
  queueMicrotask(onLate);
}

/** Waits for a promise for at most the given time. It gives undefined when the time is up first. */
async function within<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: number | undefined;
  const timeUp = new Promise<undefined>((resolve) => {
    timer = window.setTimeout(resolve, Math.max(0, ms));
  });
  try {
    return await Promise.race([promise, timeUp]);
  } finally {
    window.clearTimeout(timer);
  }
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const found = canvas.getContext("2d");
  if (!found) throw new Error("This browser cannot draw on a canvas.");
  return found;
}

/**
 * Measures text with a canvas. Call loadFonts first. The layout asks for the same width many times,
 * so each is kept, by font and text. Take a new measure for each draw: a width kept from one draw to
 * the next could be that of a stand-in font.
 */
export function canvasMeasure(): Measure {
  const pen = context(document.createElement("canvas"));
  const byFont = new Map<string, Map<string, number>>();
  return (text, font) => {
    const css = fontCss(font);
    let widths = byFont.get(css);
    if (!widths) {
      widths = new Map();
      byFont.set(css, widths);
    }
    let width = widths.get(text);
    if (width === undefined) {
      pen.font = css;
      width = pen.measureText(text).width;
      widths.set(text, width);
    }
    return width;
  };
}

/**
 * Room added to the width a line is held to. The layout rounds each text width to the nearest
 * hundredth (`round` in scene.ts, used for the width in layout.ts), so the width can be up to half a
 * hundredth less than it measured. This slack keeps a line that fits from being squeezed by that.
 */
export const MAX_WIDTH_SLACK = 0.005;

/**
 * Draws a scene on a canvas. Each line of text is held to the width the layout measured, as the SVG
 * holds it with textLength.
 */
export function drawScene(pen: CanvasRenderingContext2D, scene: Scene): void {
  pen.fillStyle = scene.background;
  pen.fillRect(0, 0, scene.width, scene.height);
  pen.textBaseline = "alphabetic";
  for (const item of scene.items) {
    if (item.kind === "shape") {
      const path = new Path2D(item.d);
      if (item.fill !== null) {
        pen.fillStyle = item.fill;
        // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- This fills a path on a canvas. It is not Array#fill.
        pen.fill(path);
      }
      if (item.stroke !== null) {
        pen.strokeStyle = item.stroke;
        pen.lineWidth = item.strokeWidth;
        pen.stroke(path);
      }
      continue;
    }
    pen.font = fontCss(item.font);
    pen.fillStyle = item.fill;
    // The layout may have been measured with a stand-in font, and the page's own font may have come
    // since. The width the layout measured holds the line, so the PNG is no wider than the SVG shown.
    // The canvas counts the space after the last letter, as the SVG does, so it is added here.
    const maxWidth = item.width + item.spacing + MAX_WIDTH_SLACK;
    if (item.spacing === 0) {
      pen.fillText(item.text, item.x, item.y, maxWidth);
      continue;
    }
    if (typeof pen.letterSpacing === "string") {
      // The browser spaces the letters, as it does for the SVG, so joined and right-to-left scripts stay whole.
      pen.letterSpacing = `${item.spacing}px`;
      pen.fillText(item.text, item.x, item.y, maxWidth);
      pen.letterSpacing = "0px";
      continue;
    }
    // An older browser cannot space letters on a canvas, so the text is drawn letter by letter.
    // When the line is wider than its width, each letter and each step is made narrower by one share.
    const parts = letters(item.text).map((letter) => ({ letter, width: pen.measureText(letter).width }));
    const drawn = parts.reduce((total, part) => total + part.width + item.spacing, 0);
    const share = drawn > maxWidth ? maxWidth / drawn : 1;
    let x = item.x;
    for (const part of parts) {
      pen.fillText(part.letter, x, item.y, part.width * share);
      x += (part.width + item.spacing) * share;
    }
  }
}

/** The scene as the bytes of a PNG file. */
export async function sceneToPng(scene: Scene): Promise<Uint8Array> {
  const canvas = document.createElement("canvas");
  canvas.width = scene.width;
  canvas.height = scene.height;
  drawScene(context(canvas), scene);
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/png");
  });
  if (!blob) throw new Error("The browser did not make the image.");
  return new Uint8Array(await blob.arrayBuffer());
}
