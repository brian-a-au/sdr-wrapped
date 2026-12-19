/** Checks of the card images as the browser sets them, with the real fonts. */
import type { Page } from "@playwright/test";

/** Every text of the images on the page that leaves its card's margin or overlaps another, as this browser sets it. */
export async function layoutProblems(page: Page): Promise<string[]> {
  return page.locator("#card-list article svg").evaluateAll((images) => {
    const found: string[] = [];
    for (const image of images) {
      // The summary has a margin of 80, and the cards one of 88. A pixel is allowed for rounding.
      const edge = image.closest("article")?.querySelector("h3")?.textContent === "Summary" ? 79 : 87;
      // A story holds the square card in its middle: 420 down on a ground 1920 high.
      const top = (Number(image.getAttribute("viewBox")?.split(" ")[3] ?? 1080) - 1080) / 2;
      const boxes = [...image.querySelectorAll("text")].map((text) => {
        // From where the text starts to where its last letter ends, as this browser sets it.
        const left = Number(text.getAttribute("x"));
        const size = Number(text.getAttribute("font-size"));
        const y = Number(text.getAttribute("y"));
        // Where the browser drew the end of the last letter, after it fitted the line to its textLength.
        const count = text.getNumberOfChars();
        // That end includes the space after the last letter, which is not ink.
        const after = Number(text.getAttribute("letter-spacing") ?? 0);
        const right = count === 0 ? left : text.getEndPositionOfChar(count - 1).x - after;
        // Top to bottom, the ink of the letters is a little inside the line box.
        return { text: text.textContent, left, right, top: y - size * 0.7, bottom: y + size * 0.1 };
      });
      for (const [index, box] of boxes.entries()) {
        if (box.left < edge || box.right > 1080 - edge || box.top < top + edge || box.bottom > top + 1080 - edge)
          found.push(`"${box.text}" leaves its margin: ${JSON.stringify(box)}`);
        for (const other of boxes.slice(index + 1)) {
          if (box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom)
            found.push(`"${box.text}" and "${other.text}" overlap`);
        }
      }
    }
    return found;
  });
}
