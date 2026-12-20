import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AUTO_MS, isTap, move, stepForKey, stepForPointer } from "../../src/page/steps.ts";

describe("stepForKey", () => {
  it("goes to the next card on the right arrow, on a button or not", () => {
    expect(stepForKey("ArrowRight", false)).toBe("next");
    expect(stepForKey("ArrowRight", true)).toBe("next");
  });

  it("goes to the card before on the left arrow, on a button or not", () => {
    expect(stepForKey("ArrowLeft", false)).toBe("previous");
    expect(stepForKey("ArrowLeft", true)).toBe("previous");
  });

  it("goes to the next card on Space only when the focus is not on a button, which Space presses", () => {
    expect(stepForKey(" ", false)).toBe("next");
    expect(stepForKey(" ", true)).toBeNull();
  });

  it("does nothing on any other key", () => {
    for (const key of ["Enter", "Escape", "ArrowUp", "ArrowDown", "Tab", "Spacebar", "a", ""]) {
      expect(stepForKey(key, false)).toBeNull();
      expect(stepForKey(key, true)).toBeNull();
    }
  });
});

describe("move", () => {
  it("goes one card on or back in the middle", () => {
    expect(move(3, 12, "next")).toBe(4);
    expect(move(3, 12, "previous")).toBe(2);
  });

  it("stays on the first card going back, and on the last going on, with no wrap", () => {
    expect(move(0, 12, "previous")).toBe(0);
    expect(move(11, 12, "next")).toBe(11);
    expect(move(0, 12, "next")).toBe(1);
    expect(move(11, 12, "previous")).toBe(10);
  });

  it("stays on the one card of a list of one", () => {
    expect(move(0, 1, "next")).toBe(0);
    expect(move(0, 1, "previous")).toBe(0);
  });
});

describe("stepForPointer", () => {
  // An image 400 pixels wide, so its middle is at 200.
  const width = 400;

  it("goes to the next card on a swipe to the left, and to the one before on a swipe to the right", () => {
    expect(stepForPointer(-40, 0, 300, width)).toBe("next");
    expect(stepForPointer(40, 0, 100, width)).toBe("previous");
    expect(stepForPointer(-120, 30, 50, width)).toBe("next");
    expect(stepForPointer(120, -30, 350, width)).toBe("previous");
  });

  it("needs 40 pixels sideways for a swipe", () => {
    expect(stepForPointer(-39, 0, 300, width)).toBeNull();
    expect(stepForPointer(39, 0, 100, width)).toBeNull();
  });

  it("takes a move as far up or down as sideways, or farther, as no swipe", () => {
    expect(stepForPointer(-60, 60, 300, width)).toBeNull();
    expect(stepForPointer(60, -60, 100, width)).toBeNull();
    expect(stepForPointer(-60, 61, 300, width)).toBeNull();
    expect(stepForPointer(0, 200, 300, width)).toBeNull();
  });

  it("takes a move of less than 10 pixels each way as a tap: on the left half the card before, else the next", () => {
    expect(stepForPointer(0, 0, 100, width)).toBe("previous");
    expect(stepForPointer(0, 0, 300, width)).toBe("next");
    expect(stepForPointer(9, -9, 199, width)).toBe("previous");
    expect(stepForPointer(-9, 9, 201, width)).toBe("next");
  });

  it("takes a tap on the middle as a tap on the right half", () => {
    expect(stepForPointer(0, 0, 200, width)).toBe("next");
  });

  it("takes a move of 10 pixels, or between a tap and a swipe, as nothing", () => {
    expect(stepForPointer(10, 0, 100, width)).toBeNull();
    expect(stepForPointer(0, 10, 100, width)).toBeNull();
    expect(stepForPointer(-10, 0, 300, width)).toBeNull();
    expect(stepForPointer(25, 5, 300, width)).toBeNull();
  });
});

describe("isTap", () => {
  it("is a move of less than 10 pixels each way", () => {
    expect(isTap(0, 0)).toBe(true);
    expect(isTap(9, -9)).toBe(true);
    expect(isTap(10, 0)).toBe(false);
    expect(isTap(0, -10)).toBe(false);
    expect(isTap(-60, 0)).toBe(false);
  });
});

describe("AUTO_MS", () => {
  it("is six seconds, and the fill of the rail's segment in styles.css lasts as long", () => {
    expect(AUTO_MS).toBe(6000);
    const css = readFileSync(path.join(import.meta.dirname, "..", "..", "src", "styles.css"), "utf8");
    const lengths = [...css.matchAll(/animation:\s*player-fill\s+(\d+)ms/g)].map((found) => Number(found[1]));
    expect(lengths).toEqual([AUTO_MS]);
  });
});
