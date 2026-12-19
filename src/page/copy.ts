/**
 * Copies a card to the clipboard: its image as a PNG, or its words as alt text. Nothing is ever
 * read from the clipboard. A button says "Copied" or "Not copied" for about two seconds, and one
 * live region says it once for a screen reader.
 */

/** How long a button says "Copied" or "Not copied", in milliseconds. */
const SHOWN_FOR = 2000;

/** The buttons that say "Copied" or "Not copied" now, each with the timer that puts its label back. */
const timers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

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

/** Shows on a button, and says once, whether the copy worked. Then the button has its label again. */
export function showCopied(button: HTMLElement, label: string, done: boolean): void {
  // The cards were drawn again while the copy ran. This button is gone, and its card has a new one.
  if (!button.isConnected) return;
  const said = done ? "Copied" : "Not copied";
  clearTimeout(timers.get(button));
  button.textContent = said;
  const region = liveRegion();
  if (region) region.textContent = said;
  timers.set(
    button,
    setTimeout(() => {
      timers.delete(button);
      button.textContent = label;
      if (timers.size === 0 && region) region.textContent = "";
    }, SHOWN_FOR),
  );
}

/** Stops every timer and quiets the live region. The cards are about to be drawn again. */
export function stopCopied(): void {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  const region = liveRegion();
  if (region) region.textContent = "";
}
