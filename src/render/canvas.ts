/**
 * Draws a scene on a canvas and gives the PNG. It also measures text for the layout, with the
 * same fonts the canvas draws with.
 *
 * The canvas draws the scene's own list of shapes and lines. It loads no image, so the PNG
 * needs no "blob:" or "data:" source in the page's Content Security Policy.
 */
import { letters } from "./layout.ts";
import { type Font, fontCss, type Measure, type Scene, SIZE } from "./scene.ts";

/** One font of each kind and weight that the cards use. The size does not matter for loading. */
const FONTS: readonly Font[] = [
  { family: "heading", size: 72, weight: 500 },
  { family: "heading", size: 72, weight: 700 },
  { family: "body", size: 34, weight: 400 },
  { family: "body", size: 26, weight: 600 },
];

/** Loads the page's own font files, so that text is measured and drawn with them and not with a stand-in. */
export async function loadFonts(): Promise<void> {
  await Promise.all(FONTS.map((font) => document.fonts.load(fontCss(font))));
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const found = canvas.getContext("2d");
  if (!found) throw new Error("This browser cannot draw on a canvas.");
  return found;
}

/** Measures text with a canvas. Call loadFonts first. */
export function canvasMeasure(): Measure {
  const pen = context(document.createElement("canvas"));
  return (text, font) => {
    pen.font = fontCss(font);
    return pen.measureText(text).width;
  };
}

function draw(pen: CanvasRenderingContext2D, scene: Scene): void {
  pen.fillStyle = scene.background;
  pen.fillRect(0, 0, SIZE, SIZE);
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
    if (item.spacing === 0) {
      pen.fillText(item.text, item.x, item.y);
      continue;
    }
    if (typeof pen.letterSpacing === "string") {
      // The browser spaces the letters, as it does for the SVG, so joined and right-to-left scripts stay whole.
      pen.letterSpacing = `${item.spacing}px`;
      pen.fillText(item.text, item.x, item.y);
      pen.letterSpacing = "0px";
      continue;
    }
    // An older browser cannot space letters on a canvas, so the text is drawn letter by letter.
    let x = item.x;
    for (const letter of letters(item.text)) {
      pen.fillText(letter, x, item.y);
      x += pen.measureText(letter).width + item.spacing;
    }
  }
}

/** The scene as the bytes of a PNG file. */
export async function sceneToPng(scene: Scene): Promise<Uint8Array> {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  draw(context(canvas), scene);
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/png");
  });
  if (!blob) throw new Error("The browser did not make the image.");
  return new Uint8Array(await blob.arrayBuffer());
}
