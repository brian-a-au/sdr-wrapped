/**
 * What a key does in the player. These are plain functions with no DOM, so unit tests can check
 * every key and every end of the list.
 */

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
