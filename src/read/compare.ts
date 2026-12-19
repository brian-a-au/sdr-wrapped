/**
 * Compares two texts by code unit, for a sort. It gives the same order on every computer, where
 * localeCompare follows the computer's language. The digits of ISO times are plain ASCII, so
 * times sort the same either way.
 */
export function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
