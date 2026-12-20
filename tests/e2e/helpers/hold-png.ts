/**
 * Holds back every PNG the page makes from a canvas until the test lets it go, so a test can
 * draw the cards again while a copy or a share waits for its PNG, without relying on timing.
 */
import type { Page } from "@playwright/test";

interface Held {
  release: () => void;
  /** How many held PNGs the page has read into bytes. */
  read: number;
}

/** Makes each canvas's toBlob wait, before the page loads, until `releasePng` is called. */
export async function holdPng(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let release: (() => void) | undefined;
    const released = new Promise<void>((resolve) => (release = resolve));
    const held: Held = { release: () => release?.(), read: 0 };
    Object.assign(globalThis, { held });
    const toBlob = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "toBlob")?.value as (
      this: HTMLCanvasElement,
      ...args: Parameters<HTMLCanvasElement["toBlob"]>
    ) => void;
    HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback, ...rest: unknown[]) {
      toBlob.call(
        this,
        (blob) => {
          void released.then(() => {
            if (blob) {
              // Counted once the page has the bytes. What the page does with them next runs before
              // the test can read the count, since the test reads it in a task of its own.
              const read = blob.arrayBuffer.bind(blob);
              blob.arrayBuffer = () =>
                read().then((bytes) => {
                  held.read += 1;
                  return bytes;
                });
            }
            callback(blob);
          });
        },
        ...(rest as [string?, number?]),
      );
    };
  });
}

/**
 * How long a PNG may take to arrive once nothing holds it. Headless Chromium makes a canvas's PNG
 * when it is idle, and on a busy computer it can wait about seven seconds for that.
 */
export const MAKING_PNG = { timeout: 15_000 };

/** Lets every held PNG go. */
export async function releasePng(page: Page): Promise<void> {
  await page.evaluate(() => (globalThis as unknown as { held: Held }).held.release());
}

/** How many held PNGs the page has read into bytes since they were let go. */
export async function pngsRead(page: Page): Promise<number> {
  return page.evaluate(() => (globalThis as unknown as { held: Held }).held.read);
}
