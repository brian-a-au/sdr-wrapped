/**
 * The zones the person can choose for the cards, and the one the select starts on. These are
 * plain functions with no DOM, so unit tests can check them. Only the page reads the computer's
 * zone, once, to choose where the select starts. No card reads it.
 */

/**
 * "UTC" first, then the zones the browser lists, in its order, with no repeat. Chromium leaves
 * "UTC" out of its list, and a browser can name its own zone by a name the list does not hold,
 * e.g., "Asia/Calcutta" for "Asia/Kolkata". The computer's zone is then put in its place by name.
 * A browser with no list gives null, and the list is "UTC" and the computer's zone.
 */
export function zoneList(supported: readonly string[] | null, home: string): string[] {
  const zones = [...new Set(["UTC", ...(supported ?? [])])];
  if (!zones.includes(home)) {
    const after = zones.findIndex((zone, index) => index > 0 && zone > home);
    zones.splice(after === -1 ? zones.length : after, 0, home);
  }
  return zones;
}

/**
 * The computer's zone as the browser names it, or "UTC" when the name is missing, empty, or one
 * the browser does not take. The name comes back from a formatter made with it, so the cards are
 * only ever given a zone the browser knows.
 */
export function homeZone(resolved: string | undefined): string {
  if (!resolved) return "UTC";
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: resolved }).resolvedOptions().timeZone;
  } catch {
    // Intl throws a RangeError for a zone it does not know.
    return "UTC";
  }
}
