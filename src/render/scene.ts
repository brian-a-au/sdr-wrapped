/**
 * A card image as a scene: a ground color and a list of shapes and lines of text, each at its
 * place. The page draws a scene twice: as SVG to show it, and on a canvas to make the PNG.
 * Both draw the same list, so the image that is downloaded is the image that was shown.
 */

/** Every card is a square of this many pixels, which LinkedIn and Slack both show well. */
export const SIZE = 1080;

/**
 * The shape of an image: the square, or a story for a phone, 1080 by 1920. A story is the same
 * card, laid out by the same code, in the middle of a taller ground in the card's own color.
 */
export type Shape = "square" | "story";
export const STORY_HEIGHT = 1920;

/** The colors of the design: navy ink, off-white paper, lime and coral. */
export const COLORS = {
  ink: "#141826",
  paper: "#F3F0E8",
  lime: "#C8F169",
  coral: "#FF6B4A",
  /** Small text on ink. */
  onInk: "#C9C3B4",
  /** Small text on paper. */
  onPaper: "#4A5060",
  /** Body text on paper. */
  softOnPaper: "#3A4256",
  /** Small text on lime. */
  onLime: "#2E3648",
  /** Small text on coral. */
  onCoral: "#2A1A16",
  /** A thin line, or an empty track, on ink. */
  ruleOnInk: "#2E3648",
  /** The border of a chip on ink. */
  chipOnInk: "#4A5468",
  /** A bar of the chart that is not the busiest month. */
  bar: "#C9C3B4",
  /** A plain chip on paper. */
  chip: "#E6E1D4",
  /** A bar on ink that is not the one that leads. */
  barOnInk: "#E4E0D6",
  /** An empty track on lime: ink at 15%. */
  trackOnLime: "rgba(20,24,38,0.15)",
  /** A filled chip on ink. */
  chipFillOnInk: "#2A2F42",
  /**
   * The days of the busiest day's grid, levels 1 to 4, from the ink toward the lime and the lime
   * itself. Each is lighter than the one before, with a contrast of 3 to 1 or more on the ink. A
   * day with no change is `ruleOnInk`.
   */
  grid1: "#5C6F41",
  grid2: "#809A4E",
  grid3: "#A4C65C",
  grid4: "#C8F169",
} as const;

export type FontFamily = "heading" | "body" | "mono";

export interface Font {
  family: FontFamily;
  /** In pixels of the image. */
  size: number;
  weight: 400 | 500 | 600 | 700;
}

/**
 * The fonts as CSS writes them. Space Grotesk and Inter are the page's own files. The
 * monospace font is the one the computer has, since the page ships none and fetches none.
 */
export const FONT_FAMILIES: Readonly<Record<FontFamily, string>> = {
  heading: '"Space Grotesk", sans-serif',
  body: "Inter, system-ui, sans-serif",
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace',
};

/** How far each font reaches above and below the baseline, as a share of its size. */
export const FONT_METRICS: Readonly<Record<FontFamily, { ascent: number; descent: number }>> = {
  heading: { ascent: 0.984, descent: 0.292 },
  body: { ascent: 0.969, descent: 0.242 },
  mono: { ascent: 0.93, descent: 0.236 },
};

/** A font in the short form that a canvas and `document.fonts` take. */
export function fontCss(font: Font): string {
  return `${font.weight} ${font.size}px ${FONT_FAMILIES[font.family]}`;
}

/** One line of text. `x` is its left end and `y` its baseline. */
export interface TextItem {
  kind: "text";
  text: string;
  x: number;
  y: number;
  font: Font;
  fill: string;
  /** Extra space between letters, in pixels. */
  spacing: number;
  /**
   * The width the layout measured, from the start of the first letter to the end of the last,
   * without the space after it. The SVG is drawn at this width, so no browser sets it wider.
   */
  width: number;
}

/** A filled or outlined shape, as an SVG path, with the box it fills. */
export interface ShapeItem {
  kind: "shape";
  d: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
}

export type Item = TextItem | ShapeItem;

export interface Scene {
  /** Which card this is, e.g., "busiest-month". */
  key: string;
  /** The size of the image: 1080 by 1080, or 1080 by 1920 for a story. */
  width: number;
  height: number;
  background: string;
  /** In the order they are drawn: a later item is on top. */
  items: Item[];
}

/** The width of a text in a font, without extra space between letters. The browser measures; tests use a stand-in. */
export type Measure = (text: string, font: Font) => number;

/** Rounds to a hundredth of a pixel, so a scene has no long tails of digits. */
export function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** The corner radii of a rectangle: one for all, or top left, top right, bottom right, bottom left. */
export type Radii = number | readonly [number, number, number, number];

/** A rectangle with round corners as an SVG path. No corner is rounder than the rectangle allows. */
export function roundedRect(x: number, y: number, width: number, height: number, radii: Radii = 0): string {
  const most = Math.min(width, height) / 2;
  const fitted = (radius: number) => round(Math.max(0, Math.min(radius, most)));
  const [topLeft, topRight, bottomRight, bottomLeft] = typeof radii === "number" ? [radii, radii, radii, radii] : radii;
  const [left, top, right, bottom] = [round(x), round(y), round(x + width), round(y + height)];
  const corner = (radius: number, toX: number, toY: number) =>
    radius === 0 ? "" : ` A${radius} ${radius} 0 0 1 ${round(toX)} ${round(toY)}`;
  return (
    `M${round(left + fitted(topLeft))} ${top} L${round(right - fitted(topRight))} ${top}${corner(fitted(topRight), right, top + fitted(topRight))}` +
    ` L${right} ${round(bottom - fitted(bottomRight))}${corner(fitted(bottomRight), right - fitted(bottomRight), bottom)}` +
    ` L${round(left + fitted(bottomLeft))} ${bottom}${corner(fitted(bottomLeft), left, bottom - fitted(bottomLeft))}` +
    ` L${left} ${round(top + fitted(topLeft))}${corner(fitted(topLeft), left + fitted(topLeft), top)} Z`
  );
}

/** A line with round ends, as a filled SVG path: the shape a stroke of this thickness would leave. */
export function capsule(fromX: number, fromY: number, toX: number, toY: number, thickness: number): string {
  const length = Math.hypot(toX - fromX, toY - fromY) || 1;
  const radius = round(thickness / 2);
  // A step of half the thickness, at a right angle to the line.
  const sideX = (-(toY - fromY) / length) * (thickness / 2);
  const sideY = ((toX - fromX) / length) * (thickness / 2);
  const point = (x: number, y: number) => `${round(x)} ${round(y)}`;
  return (
    `M${point(fromX + sideX, fromY + sideY)} L${point(toX + sideX, toY + sideY)}` +
    ` A${radius} ${radius} 0 0 0 ${point(toX - sideX, toY - sideY)}` +
    ` L${point(fromX - sideX, fromY - sideY)} A${radius} ${radius} 0 0 0 ${point(fromX + sideX, fromY + sideY)} Z`
  );
}
