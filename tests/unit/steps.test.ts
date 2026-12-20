import { describe, expect, it } from "vitest";
import { move, stepForKey } from "../../src/page/steps.ts";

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
