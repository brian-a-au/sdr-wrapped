/**
 * What a key or a pointer does in the player, and how long auto-play shows a card. These are plain
 * functions with no DOM, so unit tests can check every key, every gesture and every end of the list.
 */

/** How long auto-play shows each card, in milliseconds. The fill of the rail's segment lasts as long. */
export const AUTO_MS = 6000;

/** How far sideways a swipe goes, at the least, in pixels. */
const SWIPE = 40;
/** A tap moves less than this each way, in pixels. */
const TAP = 10;

/** One card on, or one card back. */
export type Step = "next" | "previous";

/**
 * The step a key asks for, or null for a key the player leaves alone. Space moves only when the
 * focus is not on a button: on a button, Space presses that button, and the card stays.
 */
export function stepForKey(key: string, onButton: boolean): Step | null {
  if (key === "ArrowRight") return "next";
  if (key === "ArrowLeft") return "previous";
  if (key === " " && !onButton) return "next";
  return null;
}

/** The card one on or one back, never before the first or past the last. The list does not wrap. */
export function move(index: number, total: number, step: Step): number {
  const to = step === "next" ? index + 1 : index - 1;
  return Math.max(0, Math.min(total - 1, to));
}

/**
 * The step a pointer asks for, from where it went down to where it came up on the image, or null.
 * `dx` and `dy` are how far it moved, and `x` is where it went down, from the image's left edge.
 * A swipe goes 40 pixels or more sideways, and more sideways than up or down: to the left is the
 * next card, to the right the one before. A tap moves less than 10 pixels each way: on the left half
 * of the image it is the card before, else the next. Anything else, e.g., a scroll, is nothing.
 */
export function stepForPointer(dx: number, dy: number, x: number, width: number): Step | null {
  if (Math.abs(dx) >= SWIPE && Math.abs(dx) > Math.abs(dy)) return dx < 0 ? "next" : "previous";
  if (isTap(dx, dy)) return x < width / 2 ? "previous" : "next";
  return null;
}

/** True when a pointer moved less than 10 pixels each way from down to up: a tap, not a swipe. */
export function isTap(dx: number, dy: number): boolean {
  return Math.abs(dx) < TAP && Math.abs(dy) < TAP;
}
