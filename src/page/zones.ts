/**
 * The zones the person can choose for the cards. These are plain functions with no DOM, so unit
 * tests can check them. The select starts on "UTC", so a card names the computer's zone only when
 * the person chooses it. The page reads the computer's zone once, only to put it second in the
 * list. No card reads it.
 */

/** Names the browser can give its own zone when the computer is set to UTC. */
const UTC_NAMES = /^(?:Etc\/)?(?:UTC|UCT|GMT[+-]?0?|Universal|Zulu|Greenwich)$/;

/**
 * "UTC" first, then the computer's zone, one choice away, then the zones the browser lists, in its
 * order, with no repeat. Chromium leaves "UTC" out of its list, and a browser can name its own
 * zone by a name the list does not hold, e.g., "Asia/Calcutta" for "Asia/Kolkata". A browser with
 * no list gives null, and the list is "UTC" and the computer's zone.
 */
export function zoneList(supported: readonly string[] | null, home: string): string[] {
  return [...new Set(["UTC", home, ...(supported ?? [])])];
}

/**
 * The computer's zone as the browser names it, or "UTC" when the name is missing, empty, a name
 * of UTC, or one the browser does not take. The name comes back from a formatter made with it, so
 * the cards are only ever given a zone the browser knows.
 */
export function homeZone(resolved: string | undefined): string {
  if (!resolved) return "UTC";
  try {
    const zone = new Intl.DateTimeFormat("en-US", { timeZone: resolved }).resolvedOptions().timeZone;
    return UTC_NAMES.test(zone) ? "UTC" : zone;
  } catch {
    // Intl throws a RangeError for a zone it does not know.
    return "UTC";
  }
}
