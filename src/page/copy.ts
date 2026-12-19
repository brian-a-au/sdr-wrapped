/**
 * Copies a card to the clipboard: its image as a PNG, or its words as alt text. Nothing is ever
 * read from the clipboard. A button says "Copied" or "Not copied" for about two seconds, and one
 * live region says it once for a screen reader.
 */

/** How long a button says "Copied" or "Not copied", in milliseconds. */
const SHOWN_FOR = 2000;

/** The ids of the buttons that say "Copied" or "Not copied" now, each with the timer that puts its label back. */
const timers = new Map<string, ReturnType<typeof setTimeout>>();
/** The frame that will fill the live region, if one is waiting. */
let frame = 0;

/** The clipboard, where the browser has one. A page that is not served over HTTPS has none. */
function clipboard(): Clipboard | undefined {
  return (navigator as { clipboard?: Clipboard }).clipboard;
}

/** True when the browser can put a PNG on the clipboard. */
export function canCopyImage(): boolean {
  if (typeof clipboard()?.write !== "function" || !("ClipboardItem" in globalThis)) return false;
  const { supports } = ClipboardItem as { supports?: (type: string) => boolean };
  return supports?.call(ClipboardItem, "image/png") !== false;
}

/** True when the browser can put text on the clipboard. */
export function canCopyText(): boolean {
  return typeof clipboard()?.writeText === "function";
}

/**
 * Puts a PNG on the clipboard. Safari allows the write only inside the click, and the PNG is made
 * after it, so the clipboard gets a promise of the PNG, at once, and waits for it.
 */
export function copyImage(png: Promise<Blob>): Promise<void> {
  // When the write fails first, the PNG can still fail after it. That is not an error in the page.
  png.catch(() => undefined);
  return navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
}

export function copyText(text: string): Promise<void> {
  return navigator.clipboard.writeText(text);
}

function liveRegion(): HTMLElement | null {
  return document.getElementById("card-status");
}

/**
 * Shows on the button with this id, and says once, whether the copy worked. Then the button has its
 * label again. When the cards were drawn again while the copy ran, the new button gets the result.
 */
export function showCopied(id: string, label: string, done: boolean): void {
  const button = document.getElementById(id);
  if (!button) return;
  const said = done ? "Copied" : "Not copied";
  clearTimeout(timers.get(id));
  button.textContent = said;
  const region = liveRegion();
  if (region) {
    // Emptied first and filled on the next frame, so a second "Copied" in a row is said again.
    region.textContent = "";
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      region.textContent = said;
    });
  }
  timers.set(
    id,
    setTimeout(() => {
      timers.delete(id);
      button.textContent = label;
      if (timers.size === 0 && region) region.textContent = "";
    }, SHOWN_FOR),
  );
}

/** Stops every timer and quiets the live region. The cards are about to be drawn again. */
export function stopCopied(): void {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  cancelAnimationFrame(frame);
  const region = liveRegion();
  if (region) region.textContent = "";
}
