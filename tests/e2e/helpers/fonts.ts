/**
 * Waits until the cards on the page are drawn with the page's own fonts, so no late redraw can
 * follow. When the fonts come after the page's ten seconds of waiting, the page first draws the
 * cards with a stand-in font, then draws them again once the fonts are in, and that redraw drops
 * every PNG the page kept. A test that needs a kept PNG to last between two steps waits here first.
 */
import type { Page } from "@playwright/test";

/** The faces the cards use, as `document.fonts.check` takes them. */
const FACES = ['500 72px "Space Grotesk"', "400 34px Inter", "600 26px Inter"];

export async function cardsInPageFonts(page: Page): Promise<void> {
  await page.waitForFunction((faces) => {
    if (!faces.every((face) => document.fonts.check(face))) return false;
    const pen = document.createElement("canvas").getContext("2d");
    const texts = [...document.querySelectorAll("#card-list svg text")];
    if (!pen || texts.length === 0) return false;
    // Each line holds the width the layout measured. With the page's own fonts, a canvas measures the same width now.
    return texts.every((text) => {
      const length = text.getAttribute("textLength");
      if (length === null || text.hasAttribute("letter-spacing")) return true;
      pen.font = `${text.getAttribute("font-weight")} ${text.getAttribute("font-size")}px ${text.getAttribute("font-family")}`;
      return Math.abs(pen.measureText(text.textContent ?? "").width - Number(length)) < 0.02;
    });
  }, FACES);
}
