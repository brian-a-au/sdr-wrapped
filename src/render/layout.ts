/**
 * Small helpers to lay out a scene: lines of text that wrap, and blocks stacked in columns and
 * rows. SVG does not wrap text, and a canvas does not either, so the wrapping is done here.
 *
 * A block knows its size, and draws its items once it is told where it goes.
 */
import { capsule, type Font, FONT_METRICS, type Item, type Measure, type Radii, round, roundedRect } from "./scene.ts";

export interface Block {
  width: number;
  height: number;
  /** From the top of the block down to the baseline of its first line of text. */
  baseline: number;
  draw(x: number, y: number): Item[];
}

const ELLIPSIS = "…";
const SEGMENTER = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Printable ASCII, where every character is one letter, so the slow segmenter is not needed. */
const PLAIN = /^[ -~]*$/;

/** The letters of a text as a reader sees them: an emoji or a letter with an accent is one. */
export function letters(content: string): string[] {
  if (PLAIN.test(content)) return content.split("");
  return Array.from(SEGMENTER.segment(content), (part) => part.segment);
}

/** The width of a text, with the extra space between its letters. */
export function textWidth(measure: Measure, content: string, font: Font, spacing = 0): number {
  return measure(content, font) + (spacing === 0 ? 0 : spacing * Math.max(0, letters(content).length - 1));
}

/** Breaks a text into lines no wider than maxWidth. A word wider than a line is cut into pieces. */
export function wrap(measure: Measure, content: string, font: Font, maxWidth: number, spacing = 0): string[] {
  const fits = (candidate: string) => textWidth(measure, candidate, font, spacing) <= maxWidth;
  const lines: string[] = [];
  let line = "";
  for (const word of wordsOf(content, fits)) {
    const joined = line === "" ? word : `${line} ${word}`;
    if (fits(joined)) {
      line = joined;
      continue;
    }
    if (line !== "") lines.push(line);
    // A word wider than the line is cut into pieces, each ending in a hyphen when it fits.
    // The most letters that fit are found by halving.
    let rest = letters(word);
    while (rest.length > 1 && !fits(rest.join(""))) {
      const mark = fits(`${rest[0]}-`) ? "-" : "";
      let fitting = 1;
      let tooMany = rest.length;
      while (tooMany - fitting > 1) {
        const middle = Math.floor((fitting + tooMany) / 2);
        if (fits(`${rest.slice(0, middle).join("")}${mark}`)) fitting = middle;
        else tooMany = middle;
      }
      lines.push(`${rest.slice(0, fitting).join("")}${mark}`);
      rest = rest.slice(fitting);
    }
    line = rest.join("");
  }
  if (line !== "") lines.push(line);
  return lines;
}

/** A mark that stands between two words, e.g., the dash in "Web - EMEA". */
const BETWEEN = /^[-\u2013\u2014|\u00b7\u2022/:]$/u;

/**
 * The words of a text, with a mark that stands alone kept with the word after it, so a line
 * never ends in " -". They stay apart when the two together are wider than a line.
 */
function wordsOf(content: string, fits: (candidate: string) => boolean): string[] {
  const parts = content.split(/\s+/).filter((part) => part !== "");
  const kept: string[] = [];
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index] ?? "";
    const next = parts[index + 1];
    if (next !== undefined && BETWEEN.test(part) && fits(`${part} ${next}`)) {
      kept.push(`${part} ${next}`);
      index += 1;
    } else kept.push(part);
  }
  return kept;
}

/**
 * Keeps the first lines, and ends the last one kept with three dots when lines were left out.
 * When room remains on the last kept line, letters from the next line are pulled in so a short
 * word before a long one does not become "Short…". A tail, e.g., ", 2026", is put back after
 * the dots, so cutting a name never loses the year.
 */
function clampLines(
  measure: Measure,
  lines: string[],
  style: { maxLines: number; font: Font; maxWidth: number; spacing: number; tail: string },
): string[] {
  const kept = lines.slice(0, style.maxLines);
  const next = lines[style.maxLines];
  const end = `${ELLIPSIS}${style.tail}`;
  const fits = (candidate: string) => textWidth(measure, candidate, style.font, style.spacing) <= style.maxWidth;
  let last = letters(kept.pop() ?? "");
  if (
    next !== undefined &&
    fits(`${last.join("")}${end}`) &&
    (next.endsWith("-") || textWidth(measure, last.join(""), style.font, style.spacing) < style.maxWidth / 2)
  ) {
    const prefix = last.length === 0 ? [] : [...last, " "];
    const extra = letters(next.endsWith("-") ? next.slice(0, -1) : next);
    let added = 0;
    while (added < extra.length && fits(`${[...prefix, ...extra.slice(0, added + 1)].join("").trimEnd()}${end}`)) added += 1;
    if (added > 0) last = [...prefix, ...extra.slice(0, added)];
  }
  while (last.length > 0 && !fits(`${last.join("").trimEnd()}${end}`)) last = last.slice(0, -1);
  if (last.at(-1) === "-" && next !== undefined) last = last.slice(0, -1);
  return [...kept, `${last.join("").trimEnd()}${end}`];
}

export interface TextStyle {
  font: Font;
  fill: string;
  maxWidth: number;
  /** As a multiple of the font size. */
  lineHeight?: number;
  maxLines?: number;
  /** Extra space between letters, as a share of the font size. */
  spacing?: number;
  /** Text that follows the content and stays when the content is cut, e.g., ", 2026". */
  tail?: string;
}

const LINE_HEIGHT = 1.2;

/** Lines of text, wrapped to the style's width and cut to its lines. */
export function text(measure: Measure, content: string, style: TextStyle): Block {
  const { font, fill, maxWidth } = style;
  const spacing = (style.spacing ?? 0) * font.size;
  const tail = style.tail ?? "";
  const maxLines = style.maxLines ?? Number.POSITIVE_INFINITY;
  const full = wrap(measure, `${content}${tail}`, font, maxWidth, spacing);
  const lines =
    full.length <= maxLines
      ? full
      : clampLines(measure, tail === "" ? full : wrap(measure, content, font, maxWidth, spacing), {
          maxLines,
          font,
          maxWidth,
          spacing,
          tail,
        });
  const lineHeight = (style.lineHeight ?? LINE_HEIGHT) * font.size;
  // The font's own height is centered in the line, as a browser does it.
  const { ascent, descent } = FONT_METRICS[font.family];
  const baseline = (lineHeight - (ascent + descent) * font.size) / 2 + ascent * font.size;
  return {
    width: Math.max(0, ...lines.map((line) => textWidth(measure, line, font, spacing))),
    height: lines.length * lineHeight,
    baseline,
    draw: (x, y) =>
      lines.map((line, index) => ({
        kind: "text",
        text: line,
        x: round(x),
        y: round(y + baseline + index * lineHeight),
        font,
        fill,
        spacing,
        width: round(textWidth(measure, line, font, spacing)),
      })),
  };
}

/**
 * Text at the largest of the sizes at which it fits whole: in its lines, with no word cut.
 * When it fits at none, it is cut at the smallest size.
 */
export interface FitStyle extends Omit<TextStyle, "font"> {
  font: Omit<Font, "size">;
  /** The sizes to try, largest first. */
  sizes: readonly number[];
  /** The most room the lines may take, top to bottom. */
  maxHeight?: number;
}

export function fit(measure: Measure, content: string, style: FitStyle): Block {
  const spacing = style.spacing ?? 0;
  const full = `${content}${style.tail ?? ""}`;
  const words = full.split(/\s+/).filter((part) => part !== "");
  for (const size of style.sizes) {
    const font = { ...style.font, size };
    const whole = words.every((word) => textWidth(measure, word, font, spacing * size) <= style.maxWidth);
    const lines = wrap(measure, full, font, style.maxWidth, spacing * size).length;
    const low = lines * (style.lineHeight ?? LINE_HEIGHT) * size <= (style.maxHeight ?? Number.POSITIVE_INFINITY);
    if (whole && low && lines <= (style.maxLines ?? Number.POSITIVE_INFINITY)) return text(measure, content, { ...style, font });
  }
  return text(measure, content, { ...style, font: { ...style.font, size: style.sizes.at(-1) ?? 0 } });
}

export interface ShapeStyle {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  radii?: Radii;
}

/** A rectangle, with round corners when the style has radii. A stroke is drawn inside its edge. */
export function shape(width: number, height: number, style: ShapeStyle): Block {
  const inset = (style.stroke === undefined ? 0 : (style.strokeWidth ?? 0)) / 2;
  return {
    width,
    height,
    baseline: height,
    draw: (x, y) => [
      {
        kind: "shape",
        d: roundedRect(x + inset, y + inset, width - 2 * inset, height - 2 * inset, style.radii ?? 0),
        x: round(x),
        y: round(y),
        width: round(width),
        height: round(height),
        fill: style.fill ?? null,
        stroke: style.stroke ?? null,
        strokeWidth: style.stroke === undefined ? 0 : (style.strokeWidth ?? 0),
      },
    ],
  };
}

/** The mockup's arrow, in a box of 110 by 60: a line with a head, drawn with a round pen of 7. */
const ARROW = {
  width: 110,
  height: 60,
  pen: 7,
  lines: [
    [6, 30, 98, 30],
    [74, 8, 98, 30],
    [74, 52, 98, 30],
  ],
} as const;

/** A round seal with a check mark in it, both as filled shapes. */
export function seal(size: number, ground: string, mark: string): Block {
  const at = (x: number, y: number, fromX: number, fromY: number, toX: number, toY: number) =>
    capsule(x + fromX * size, y + fromY * size, x + toX * size, y + toY * size, 0.09 * size);
  const disc = shape(size, size, { fill: ground, radii: size / 2 });
  return {
    ...disc,
    draw: (x, y) => [
      ...disc.draw(x, y),
      {
        kind: "shape",
        d: `${at(x, y, 0.29, 0.52, 0.44, 0.67)} ${at(x, y, 0.44, 0.67, 0.72, 0.36)}`,
        x: round(x + 0.245 * size),
        y: round(y + 0.315 * size),
        width: round(0.52 * size),
        height: round(0.4 * size),
        fill: mark,
        stroke: null,
        strokeWidth: 0,
      },
    ],
  };
}

/** An arrow that points right, as wide as given and in the mockup's proportions. */
export function arrow(width: number, fill: string): Block {
  const scale = width / ARROW.width;
  const height = ARROW.height * scale;
  return {
    width,
    height,
    baseline: height,
    draw: (x, y) => [
      {
        kind: "shape",
        d: ARROW.lines
          .map(([fromX, fromY, toX, toY]) =>
            capsule(x + fromX * scale, y + fromY * scale, x + toX * scale, y + toY * scale, ARROW.pen * scale),
          )
          .join(" "),
        x: round(x),
        y: round(y),
        width: round(width),
        height: round(height),
        fill,
        stroke: null,
        strokeWidth: 0,
      },
    ],
  };
}

const NOTHING: Block = { width: 0, height: 0, baseline: 0, draw: () => [] };

type Align = "start" | "center" | "end";

function offset(align: Align, room: number): number {
  if (align === "center") return room / 2;
  return align === "end" ? room : 0;
}

/** Blocks one under the other. */
export function column(blocks: readonly Block[], gap = 0, align: Align = "start"): Block {
  const width = Math.max(0, ...blocks.map((block) => block.width));
  return {
    width,
    height: blocks.reduce((total, block) => total + block.height, 0) + gap * Math.max(0, blocks.length - 1),
    baseline: blocks[0]?.baseline ?? 0,
    draw: (x, y) => {
      let top = y;
      return blocks.flatMap((block) => {
        const items = block.draw(x + offset(align, width - block.width), top);
        top += block.height + gap;
        return items;
      });
    },
  };
}

/** Blocks side by side: on one baseline, or with their tops, middles or bottoms in line. */
export function row(blocks: readonly Block[], gap = 0, align: Align | "baseline" = "baseline"): Block {
  const base = Math.max(0, ...blocks.map((block) => block.baseline));
  const height =
    align === "baseline"
      ? Math.max(0, ...blocks.map((block) => base - block.baseline + block.height))
      : Math.max(0, ...blocks.map((block) => block.height));
  const down = (block: Block) => (align === "baseline" ? base - block.baseline : offset(align, height - block.height));
  const first = blocks[0] ?? NOTHING;
  return {
    width: blocks.reduce((total, block) => total + block.width, 0) + gap * Math.max(0, blocks.length - 1),
    height,
    baseline: down(first) + first.baseline,
    draw: (x, y) => {
      let left = x;
      return blocks.flatMap((block) => {
        const items = block.draw(left, y + down(block));
        left += block.width + gap;
        return items;
      });
    },
  };
}

/** Blocks one under the other in a given height: the first at the top, the last at the bottom, the space shared between. */
export function spread(blocks: readonly Block[], height: number): Block {
  const used = blocks.reduce((total, block) => total + block.height, 0);
  const gap = blocks.length > 1 ? Math.max(0, (height - used) / (blocks.length - 1)) : 0;
  return { ...column(blocks, gap), height };
}

/** A block in a wider or taller box. */
export function within(block: Block, width: number, height: number, across: Align = "start", down: Align = "start"): Block {
  const left = offset(across, width - block.width);
  const top = offset(down, height - block.height);
  return { width, height, baseline: top + block.baseline, draw: (x, y) => block.draw(x + left, y + top) };
}

/** Two blocks at the two ends of a width, on one baseline. */
export function ends(left: Block, right: Block, width: number): Block {
  const base = Math.max(left.baseline, right.baseline);
  return {
    width,
    height: Math.max(base - left.baseline + left.height, base - right.baseline + right.height),
    baseline: base,
    draw: (x, y) => [...left.draw(x, y + base - left.baseline), ...right.draw(x + width - right.width, y + base - right.baseline)],
  };
}

/** Blocks drawn at the same place, the first at the bottom. The size is the first block's. */
export function layers(under: Block, ...over: Block[]): Block {
  return { ...under, baseline: over[0]?.baseline ?? under.baseline, draw: (x, y) => [under, ...over].flatMap((block) => block.draw(x, y)) };
}

export interface BoxStyle extends ShapeStyle {
  padX: number;
  padY: number;
  /** The whole width of the box. Without it, the box is as wide as what it holds. */
  width?: number;
}

/** A block in a box with padding. */
export function boxed(inner: Block, style: BoxStyle): Block {
  const border = style.stroke === undefined ? 0 : (style.strokeWidth ?? 0);
  const padX = style.padX + border;
  const padY = style.padY + border;
  const width = style.width ?? inner.width + 2 * padX;
  const height = inner.height + 2 * padY;
  const box = shape(width, height, style);
  return { width, height, baseline: padY + inner.baseline, draw: (x, y) => [...box.draw(x, y), ...inner.draw(x + padX, y + padY)] };
}

/** Blocks side by side that go on to a new row when one is full. What does not fit in the rows is left out. */
export function flow(blocks: readonly Block[], maxWidth: number, gapX: number, gapY: number, maxRows: number): Block {
  const rows: Block[][] = [[]];
  let used = 0;
  for (const block of blocks) {
    let current = rows.at(-1) ?? [];
    const needed = current.length === 0 ? block.width : used + gapX + block.width;
    if (needed > maxWidth && current.length > 0) {
      if (rows.length === maxRows) break;
      current = [];
      rows.push(current);
      used = block.width;
    } else {
      used = needed;
    }
    current.push(block);
  }
  return column(
    rows.filter((blocksOfRow) => blocksOfRow.length > 0).map((blocksOfRow) => row(blocksOfRow, gapX, "start")),
    gapY,
  );
}
