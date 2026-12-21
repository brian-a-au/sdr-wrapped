/**
 * Python's json module writes a missing number as NaN, which JSON does not allow. Older versions
 * of cja_auto_sdr write files with them. Here each one becomes null, which the readers take as empty.
 */

export const NOT_A_NUMBER_NOTE = "NaN values, which JSON does not allow, were read as empty.";

const NOT_A_NUMBER = /-?(?:NaN|Infinity)/g;

/** The place of the quote that ends the text that starts at `start`, or -1 when nothing ends it. */
function endOfText(json: string, start: number): number {
  let end = json.indexOf('"', start + 1);
  while (end !== -1) {
    // A quote after an odd number of backslashes is part of the text.
    let slashes = 0;
    while (json[end - 1 - slashes] === "\\") slashes += 1;
    if (slashes % 2 === 0) return end;
    end = json.indexOf('"', end + 1);
  }
  return -1;
}

/**
 * The JSON with each NaN, Infinity and -Infinity as null, or null when it has none. A text that
 * holds such a word, e.g., a component's name, stays as it is. It walks the file once.
 */
export function nanAsNull(json: string): string | null {
  const parts: string[] = [];
  let kept = 0;
  let at = 0;
  while (at < json.length) {
    const quote = json.indexOf('"', at);
    const end = quote === -1 ? json.length : quote;
    const between = json.slice(at, end);
    const fixed = between.replace(NOT_A_NUMBER, "null");
    if (fixed !== between) {
      parts.push(json.slice(kept, at), fixed);
      kept = end;
    }
    if (quote === -1) break;
    const close = endOfText(json, quote);
    if (close === -1) return null;
    at = close + 1;
  }
  return parts.length === 0 ? null : [...parts, json.slice(kept)].join("");
}
