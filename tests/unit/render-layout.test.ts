import { describe, expect, it } from "vitest";
import { column, fit, flow, letters, row, spread, text, textWidth, wrap } from "../../src/render/layout.ts";
import type { Font, TextItem } from "../../src/render/scene.ts";
import { measure } from "./helpers/measure.ts";

// With the stand-in measure, one character of this font is 6 wide.
const font: Font = { family: "body", size: 10, weight: 400 };
const style = { font, fill: "#000000" };

function texts(items: unknown[]): TextItem[] {
  return items.filter((item): item is TextItem => (item as TextItem).kind === "text");
}

describe("wrap", () => {
  it("breaks between words, and keeps a line that fits", () => {
    expect(wrap(measure, "one two three", font, 1000)).toEqual(["one two three"]);
    expect(wrap(measure, "one two three", font, 45)).toEqual(["one two", "three"]);
    expect(wrap(measure, "  one   two ", font, 20)).toEqual(["one", "two"]);
  });

  it("keeps a mark that stands alone with the word after it, so no line ends in it", () => {
    // "Web site -" fits in 60 (10 letters), but the dash goes down with "EMEA".
    expect(wrap(measure, "Web site - EMEA", font, 60)).toEqual(["Web site", "- EMEA"]);
    expect(wrap(measure, "Web site | EMEA", font, 60)).toEqual(["Web site", "| EMEA"]);
    expect(wrap(measure, "Web site \u2014 EMEA", font, 60)).toEqual(["Web site", "\u2014 EMEA"]);
    // A dash inside a word, or at the very end, stays where it is.
    expect(wrap(measure, "Web-site EMEA", font, 60)).toEqual(["Web-site", "EMEA"]);
    expect(wrap(measure, "Web site -", font, 60)).toEqual(["Web site -"]);
    // When the mark and the next word are wider than a line together, they are apart.
    expect(wrap(measure, "a - abcdefghij", font, 60)).toEqual(["a -", "abcdefghij"]);
  });

  it("cuts a word that is wider than the line, with a hyphen on each broken piece", () => {
    expect(wrap(measure, "abcdefghij kl", font, 24)).toEqual(["abc-", "def-", "ghij", "kl"]);
    // When a line can hold only one letter, no hyphen is added so wrapping still finishes.
    expect(wrap(measure, "abc", font, 6)).toEqual(["a", "b", "c"]);
  });

  it("cuts a very long word without measuring it over and over", () => {
    let calls = 0;
    const counting: typeof measure = (content, face) => {
      calls += 1;
      return measure(content, face);
    };
    const lines = wrap(counting, "x".repeat(300), font, 60);
    expect(lines).toHaveLength(34);
    expect(lines.slice(0, -1).every((line) => line.length === 10 && line.endsWith("-"))).toBe(true);
    expect(lines.at(-1)).toBe("xxx");
    expect(calls).toBeLessThan(700);
  });

  it("gives no line for no text", () => {
    expect(wrap(measure, "   ", font, 100)).toEqual([]);
  });

  it("counts the space between letters", () => {
    // Three letters are 18 wide, and 22 with two gaps of 2.
    expect(textWidth(measure, "abc", font, 2)).toBe(22);
    expect(wrap(measure, "abc def", font, 20, 2)).toEqual(["a-", "bc", "d-", "ef"]);
  });
});

describe("text", () => {
  it("stacks its lines, and ends a cut text with three dots that still fit", () => {
    const block = text(measure, "one two three four five", { ...style, maxWidth: 45, maxLines: 2, lineHeight: 2 });
    const lines = texts(block.draw(100, 200));
    expect(lines.map((line) => line.text)).toEqual(["one two", "three…"]);
    expect(block.height).toBe(40);
    expect(lines.map((line) => line.x)).toEqual([100, 100]);
    expect((lines[1]?.y ?? 0) - (lines[0]?.y ?? 0)).toBe(20);
    for (const line of lines) expect(textWidth(measure, line.text, font)).toBeLessThanOrEqual(45);
  });

  it("keeps the tail of a cut text, e.g., the year after a long name", () => {
    const whole = text(measure, "one two", { ...style, maxWidth: 100, maxLines: 1, tail: ", 2026" });
    expect(texts(whole.draw(0, 0)).map((line) => line.text)).toEqual(["one two, 2026"]);
    const cut = text(measure, "one two three four five six", { ...style, maxWidth: 80, maxLines: 2, tail: ", 2026" });
    const lines = texts(cut.draw(0, 0)).map((line) => line.text);
    expect(lines).toHaveLength(2);
    expect(lines[1]?.endsWith("…, 2026")).toBe(true);
    for (const line of lines) expect(textWidth(measure, line, font)).toBeLessThanOrEqual(80);
  });

  it("pulls letters from a long word on the next line instead of cutting right after a short word", () => {
    // Each letter is 6 wide, so 96 holds 16 letters.
    const broken = text(measure, "Short Supercalifragilistic", { ...style, maxWidth: 96, maxLines: 1 });
    expect(texts(broken.draw(0, 0)).map((line) => line.text)).toEqual(["Short Supercali…"]);
    // A long word that fits on a line of its own still fills the line after a short word.
    const longNext = text(measure, "Short Verylongword", { ...style, maxWidth: 96, maxLines: 1 });
    expect(texts(longNext.draw(0, 0)).map((line) => line.text)).toEqual(["Short Verylongw…"]);
    // A break hyphen from wrap is replaced by the ellipsis, never kept beside it.
    const single = text(measure, "abcdefghijklmnopqrstuvwxyz", { ...style, maxWidth: 48, maxLines: 1 });
    expect(texts(single.draw(0, 0)).map((line) => line.text)).toEqual(["abcdefg…"]);
    // With a tail, pulling never duplicates the tail.
    const tailed = text(measure, "Short Supercalifragilistic", { ...style, maxWidth: 120, maxLines: 1, tail: ", 2026" });
    expect(texts(tailed.draw(0, 0)).map((line) => line.text)).toEqual(["Short Superca…, 2026"]);
  });

  it("puts the first baseline below the top by the font's ascent", () => {
    const block = text(measure, "one", { ...style, maxWidth: 100, lineHeight: 1 });
    expect(block.baseline).toBeGreaterThan(7);
    expect(block.baseline).toBeLessThan(10);
    expect(texts(block.draw(0, 50))[0]?.y).toBeCloseTo(50 + block.baseline, 1);
  });
});

describe("fit", () => {
  const sizes = [30, 20, 10];

  it("takes the largest size at which the text fits whole", () => {
    // "abc def" in two lines of three letters: 54 wide at 30, 36 at 20, 18 at 10.
    expect(texts(fit(measure, "abc def", { ...style, maxWidth: 60, maxLines: 2, sizes }).draw(0, 0))[0]?.font.size).toBe(30);
    expect(texts(fit(measure, "abc def", { ...style, maxWidth: 40, maxLines: 2, sizes }).draw(0, 0))[0]?.font.size).toBe(20);
    expect(texts(fit(measure, "abc def", { ...style, maxWidth: 40, maxLines: 1, sizes }).draw(0, 0))[0]?.font.size).toBe(10);
  });

  it("cuts the text at the smallest size when it fits at none", () => {
    const lines = texts(fit(measure, "abcdefghijklmnopqrstuvwxyz", { ...style, maxWidth: 40, maxLines: 2, sizes }).draw(0, 0));
    expect(lines.map((line) => line.font.size)).toEqual([10, 10]);
    expect(lines.at(-1)?.text.endsWith("…")).toBe(true);
    for (const line of lines) expect(textWidth(measure, line.text, line.font)).toBeLessThanOrEqual(40);
  });
});

describe("column, row, spread and flow", () => {
  const small = text(measure, "ab", { ...style, maxWidth: 100, lineHeight: 1 });
  const big = text(measure, "cd", { font: { ...font, size: 40 }, fill: "#000000", maxWidth: 200, lineHeight: 1 });

  it("a column stacks its blocks with a gap", () => {
    const block = column([small, big], 5);
    expect(block.height).toBe(10 + 5 + 40);
    expect(block.width).toBe(48);
    const [first, second] = texts(block.draw(0, 0));
    expect((second?.y ?? 0) - big.baseline).toBeCloseTo(15, 1);
    expect(first?.y).toBeCloseTo(small.baseline, 1);
  });

  it("a row sets its blocks on one baseline", () => {
    const block = row([big, small], 4);
    const [first, second] = texts(block.draw(10, 0));
    expect(first?.y).toBe(second?.y);
    expect(second?.x).toBe(10 + 48 + 4);
    expect(block.width).toBe(48 + 4 + 12);
  });

  it("spread puts the first block at the top and the last at the bottom", () => {
    const block = spread([small, small, small], 100);
    expect(block.height).toBe(100);
    expect(texts(block.draw(0, 0)).map((line) => Math.round(line.y - small.baseline))).toEqual([0, 45, 90]);
  });

  it("flow wraps blocks onto rows, and leaves out what does not fit in its rows", () => {
    const chips = ["aa", "bb", "cc", "dd", "ee"].map((word) => text(measure, word, { ...style, maxWidth: 100, lineHeight: 1 }));
    // Each chip is 12 wide. Two fit in 30 with a gap of 4.
    const block = flow(chips, 30, 4, 6, 2);
    expect(texts(block.draw(0, 0)).map((line) => [line.text, line.x, Math.round(line.y - small.baseline)])).toEqual([
      ["aa", 0, 0],
      ["bb", 16, 0],
      ["cc", 0, 16],
      ["dd", 16, 16],
    ]);
    expect(block.height).toBe(26);
  });
});

describe("letters", () => {
  it("gives the letters of plain text one by one, and keeps a letter of more than one character whole", () => {
    expect(letters("")).toEqual([]);
    expect(letters("A - b~")).toEqual(["A", " ", "-", " ", "b", "~"]);
    expect(letters("Cafe\u0301 \u{1F469}\u200D\u{1F4BB}")).toEqual(["C", "a", "f", "e\u0301", " ", "\u{1F469}\u200D\u{1F4BB}"]);
    // A line break of two characters is one letter, so a control character never takes the short way.
    expect(letters("a\r\nb")).toEqual(["a", "\r\n", "b"]);
  });
});
