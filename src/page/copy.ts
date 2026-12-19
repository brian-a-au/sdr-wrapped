/**
 * Copies a card to the clipboard, its image as a PNG or its words as alt text, and hands its PNG
 * to the system's share sheet. Nothing is ever read from the clipboard. A button says how it went
 * for about two seconds, e.g., "Copied" or "Not shared", and one live region says it once for a
 * screen reader.
 */

/** How long a button says how it went, in milliseconds. */
const SHOWN_FOR = 2000;
/** How long the live region stays empty before it says the result, so the same result twice is said twice. */
const QUIET_FOR = 100;

/** The ids of the buttons that say how it went now, each with the timer that puts its label back. */
const timers = new Map<string, ReturnType<typeof setTimeout>>();
/** The timer that will fill the live region, if one is waiting. */
let filling: ReturnType<typeof setTimeout> | undefined;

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

/** A made-up PNG, the signature alone. The browser is asked about it, never about a card's image. */
const MADE_UP_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** True when the browser can hand a PNG file to the system's share sheet. A browser that throws on the question cannot. */
export function canSharePng(): boolean {
  const { canShare } = navigator as { canShare?: (data: ShareData) => boolean };
  if (typeof canShare !== "function" || typeof navigator.share !== "function") return false;
  try {
    return canShare.call(navigator, { files: [new File([new Uint8Array(MADE_UP_PNG)], "card.png", { type: "image/png" })] });
  } catch {
    return false;
  }
}

/**
 * Hands a PNG to the system's share sheet, as a file with this name and nothing else: no text, no
 * title and no address. The person writes their own words there. The page itself sends nothing.
 * When `isShown` says the image is no longer the one on the page once the PNG is made, e.g., a
 * name was hidden meanwhile, nothing is handed over.
 *
 * A browser allows a share only for a few seconds after the click. The PNG is made after the
 * first click that needs it, and no browser says how long that takes. In the browser tests,
 * headless Chromium was seen to wait about seven seconds before it made one, longer than the
 * click allows. When that happens, the share is refused and the button reads "Not shared". The
 * PNG is kept for the cards shown, so the next click shares at once.
 */
export async function sharePng(name: string, png: Promise<Uint8Array<ArrayBuffer>>, isShown: () => boolean): Promise<void> {
  const bytes = await png;
  if (!isShown()) return;
  await navigator.share({ files: [new File([bytes], name, { type: "image/png" })] });
}

/**
 * True when a share ended in no failure, and nothing is shown: the person closed the share sheet,
 * or a second click came while the first sheet was still open.
 */
export function isNoFailure(error: unknown): boolean {
  return error instanceof DOMException && (error.name === "AbortError" || error.name === "InvalidStateError");
}

function liveRegion(): HTMLElement | null {
  return document.getElementById("card-status");
}

/** Shows on the button, and says once, how it went, e.g., "Copied". Then the button has its label again. */
export function showDone(button: HTMLElement, label: string, said: string): void {
  const { id } = button;
  clearTimeout(timers.get(id));
  button.textContent = said;
  const region = liveRegion();
  clearTimeout(filling);
  if (region) {
    // Emptied first and filled a moment later, so a second "Copied" in a row is said again.
    region.textContent = "";
    filling = setTimeout(() => {
      region.textContent = said;
    }, QUIET_FOR);
  }
  timers.set(
    id,
    setTimeout(() => {
      timers.delete(id);
      button.textContent = label;
      if (timers.size > 0) return;
      // The last result is over. A fill that is still waiting, e.g., in a hidden tab, never comes.
      clearTimeout(filling);
      if (region) region.textContent = "";
    }, SHOWN_FOR),
  );
}

/** Stops every timer and quiets the live region. The cards are about to be drawn again. */
export function stopCopied(): void {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  clearTimeout(filling);
  const region = liveRegion();
  if (region) region.textContent = "";
}
