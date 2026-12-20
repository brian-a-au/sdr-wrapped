/**
 * The colors of the page around the cards, from the custom properties in src/styles.css. Every text
 * has a contrast of 4.5 to 1 or more against what is under it, and every border of a control 3 to 1
 * or more.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.join(import.meta.dirname, "..", "..", "src", "styles.css"), "utf8");

/** The value of a custom property in :root, e.g., "#595c63", or a plain color as it is. */
function color(name: string): string {
  if (name.startsWith("#")) return name;
  const value = new RegExp(`--${name}:\\s*(#[0-9a-f]{6});`, "i").exec(css)?.[1];
  if (!value) throw new Error(`--${name} is not a color of six digits in styles.css.`);
  return value;
}

function luminance(hex: string): number {
  const channel = (index: number) => {
    const value = Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(color(a)), luminance(color(b))].toSorted((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

describe("the colors of the page", () => {
  it.each([
    // A note, on the page and in the controls panel.
    ["text-note", "paper"],
    ["text-note", "panel"],
    // A control's label in the panel, and the words of the quieter drop zone after a load.
    ["text-soft", "panel"],
    ["text-soft", "paper"],
    // The "Read" badge, and the chips on their three grounds.
    ["ink", "#ffffff"],
    ["ink", "chip"],
    ["ink", "lime"],
    ["ink", "coral"],
    // The drop zone's words, and a "Left out" badge, on its deeper ground.
    ["text-soft", "chip"],
    ["text-note", "chip"],
    // A file not read, and the message box, on their soft coral ground.
    ["ink", "problem-bg"],
    ["text-note", "problem-bg"],
    // The heading of the dark panel.
    ["on-ink-soft", "ink"],
    // A hide button on, and on under the pointer (off under the pointer is ink on chip, above). A solid button under the pointer.
    ["#ffffff", "ink"],
    ["#ffffff", "text-soft"],
    ["#ffffff", "ink-hover"],
    // The drop zone under dragged files: its title, words and sample line.
    ["ink", "line"],
    ["text-soft", "line"],
    ["text-note", "line"],
  ])("text in %s on %s is 4.5 to 1 or more", (text, ground) => {
    expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    // A field or a switch in the controls panel.
    ["control", "panel"],
    ["control", "paper"],
    // The drop zone's dashed line, before a load and after it, against the page outside it.
    ["line-strong", "paper"],
    // The dot of a badge on its pill: "Read" and "Not read" on white, "Left out" on the chip.
    ["dot-read", "#ffffff"],
    ["dot-bad", "#ffffff"],
    // The "Left out" dot on its pill, and the drop zone's dashed line against its own ground.
    ["line-strong", "chip"],
  ])("a border or a dot in %s on %s is 3 to 1 or more", (line, ground) => {
    expect(contrast(line, ground)).toBeGreaterThanOrEqual(3);
  });
});
