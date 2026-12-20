/** Copying a card: its image as a PNG, and its words as alt text. */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expected } from "./helpers/files.ts";
import { cardsInPageFonts } from "./helpers/fonts.ts";
import { holdPng, releasePng } from "./helpers/hold-png.ts";
import { expect, test } from "./helpers/test.ts";

const { cja } = expected;
// The vintage award's words, as the sample's oldest segment gives them.
const lastChanged = new Date(cja.oldest.lastChanged);
const changedOn = lastChanged.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const vintageEnd = `${lastChanged.getUTCFullYear()}. Last changed ${changedOn}. Seven years without a single edit.`;

/** What the page handed to the clipboard, as the recorder kept it. */
interface Copied {
  /** Each image, with its first eight bytes and the SHA-256 of all of them. */
  images: { types: string[]; head: number[]; sha256: string }[];
  texts: string[];
  /** How many image writes failed since the PNG they were promised never came. */
  noPng: number;
  /** For each write, true when it began while the click that asked for it was still being handled. */
  inClick: boolean[];
}

/**
 * Puts a recorder in place of the clipboard's write and writeText before the page loads. It keeps
 * what the page hands over. With "refuse", each write fails, as when the person refused the
 * permission. An image write whose promised PNG fails writes nothing and fails, as a browser's does.
 *
 * It also notes whether each write began inside the click, as Safari requires: a flag is set before
 * the page's own click listeners run and cleared after them. A write that waited for the PNG first
 * would begin after the flag is cleared.
 */
async function recordClipboard(page: Page, how: "copy" | "refuse" = "copy"): Promise<void> {
  await page.addInitScript((answer: string) => {
    const fail = answer === "refuse";
    const record: Copied = { images: [], texts: [], noPng: 0, inClick: [] };
    Object.assign(globalThis, { copied: record });
    let clicking = false;
    globalThis.addEventListener("click", () => (clicking = true), { capture: true });
    globalThis.addEventListener("click", () => (clicking = false));
    Object.defineProperty(navigator.clipboard, "write", {
      value: async (items: ClipboardItem[]) => {
        record.inClick.push(clicking);
        if (fail) throw new DOMException("The person refused.", "NotAllowedError");
        for (const item of items) {
          let blob: Blob;
          try {
            blob = await item.getType("image/png");
          } catch {
            record.noPng += 1;
            throw new DOMException("The image never came.", "NotAllowedError");
          }
          const bytes = await blob.arrayBuffer();
          const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
          const sha256 = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
          record.images.push({ types: [...item.types], head: Array.from(new Uint8Array(bytes, 0, 8)), sha256 });
        }
      },
    });
    Object.defineProperty(navigator.clipboard, "writeText", {
      value: async (text: string) => {
        record.inClick.push(clicking);
        if (fail) throw new DOMException("The person refused.", "NotAllowedError");
        record.texts.push(text);
      },
    });
  }, how);
}

async function copied(page: Page): Promise<Copied> {
  return page.evaluate(() => (globalThis as unknown as { copied: Copied }).copied);
}

async function loadSample(page: Page): Promise<void> {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#card-list article svg")).toHaveCount(15);
}

/**
 * How long a copy of an image may take. Headless Chromium makes a canvas's PNG when it is idle,
 * and with nothing drawn it can wait about seven seconds for that.
 */
const MAKING_PNG = { timeout: 15_000 };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

test("Copy hands the clipboard the card's PNG, the same file the PNG button saves", async ({ page }) => {
  await recordClipboard(page);
  await loadSample(page);
  // No late redraw with the page's fonts may drop the kept PNG between the steps below.
  await cardsInPageFonts(page);
  const card = page.getByRole("article", { name: "Busiest month", exact: true });
  const copy = card.getByRole("button", { name: "Copy Busiest month as an image" });
  await expect(copy).toHaveText("Copy");
  await expect(copy).toHaveAttribute("id", "copy-busiest-month");

  // From the keyboard, so the focus is on the button in every browser. Safari does not focus a button on a click.
  await copy.focus();
  await page.keyboard.press("Enter");
  await expect(copy).toHaveText("Copied", MAKING_PNG);
  await expect(copy).toBeFocused();
  await expect(page.locator("#card-status")).toHaveText("Copied");
  await expect.poll(async () => (await copied(page)).images.length).toBe(1);
  const [image] = (await copied(page)).images;
  expect(image?.types).toEqual(["image/png"]);
  expect(image?.head).toEqual(PNG_SIGNATURE);
  // The write began inside the click, with a promise of the PNG, as Safari requires.
  expect((await copied(page)).inClick).toEqual([true]);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    card.getByRole("button", { name: "Download Busiest month as PNG" }).click(),
  ]);
  expect(image?.sha256).toBe(
    createHash("sha256")
      .update(await readFile(await download.path()))
      .digest("hex"),
  );

  // After about two seconds the button reads its label again, and the live region is quiet.
  await expect(copy).toHaveText("Copy");
  await expect(page.locator("#card-status")).toHaveText("");
});

test("with Story chosen, Copy hands the clipboard the story PNG that the PNG button saves", async ({ page }) => {
  await recordClipboard(page);
  await loadSample(page);
  await page.getByLabel("Shape", { exact: true }).selectOption("story");
  // No late redraw with the page's fonts may drop the kept PNG between the steps below.
  await cardsInPageFonts(page);
  const card = page.getByRole("article", { name: "Busiest day", exact: true });
  await expect(card.locator("svg")).toHaveAttribute("viewBox", "0 0 1080 1920");
  const copy = card.getByRole("button", { name: "Copy Busiest day as an image" });
  await copy.click();
  await expect(copy).toHaveText("Copied", MAKING_PNG);
  await expect.poll(async () => (await copied(page)).images.length).toBe(1);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    card.getByRole("button", { name: "Download Busiest day as PNG" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`sdr-wrapped-${cja.year}-3-busiest-day-story.png`);
  expect((await copied(page)).images[0]?.sha256).toBe(
    createHash("sha256")
      .update(await readFile(await download.path()))
      .digest("hex"),
  );
});

test("Alt text hands the clipboard the card's words, and hides the name when the card does", async ({ page }) => {
  await recordClipboard(page);
  await loadSample(page);
  const card = page.getByRole("article", { name: "Vintage award", exact: true });
  const alt = card.getByRole("button", { name: "Copy alt text for Vintage award" });
  await expect(alt).toHaveText("Alt text");
  await expect(alt).toHaveAttribute("id", "alt-vintage");

  await alt.focus();
  await page.keyboard.press("Enter");
  await expect(alt).toHaveText("Copied");
  await expect(alt).toBeFocused();
  expect((await copied(page)).texts).toEqual([`The vintage award goes to a segment. ${cja.oldest.name}. ${vintageEnd}`]);
  expect((await copied(page)).inClick).toEqual([true]);
  await expect(alt).toHaveText("Alt text");

  await card.getByRole("button", { name: "Hide name", pressed: false }).click();
  const again = card.getByRole("button", { name: "Copy alt text for Vintage award" });
  await again.click();
  await expect(again).toHaveText("Copied");
  const texts = (await copied(page)).texts;
  expect(texts).toHaveLength(2);
  expect(texts[1]).toBe(`The vintage award goes to a segment. ${vintageEnd}`);
  expect(texts[1]).not.toContain(cja.oldest.name);
});

test("the summary's and the most complex card's alt text read as sentences", async ({ page }) => {
  await recordClipboard(page);
  await loadSample(page);
  await page.getByRole("button", { name: "Copy alt text for Summary" }).click();
  await expect
    .poll(async () => (await copied(page)).texts)
    .toEqual([
      `${cja.implementation.name}, ${cja.year}. Created: ${cja.built.created}, segments and calc metrics. ` +
        `Busiest month: ${cja.built.busiestMonth.name}, ${cja.built.busiestMonth.count} creates and edits. ` +
        `Top builder: Builder 1, ${cja.builders[0]?.created} created. ` +
        `Naming style: Chaotic Neutral, ${cja.naming.describedPercent}% described. ` +
        `Grew by: +${cja.fields.december - cja.fields.january}, dimensions and metrics. ` +
        `Glow-up: ${cja.grades.first.grade} to ${cja.grades.last.grade}, ${cja.grades.first.overallPercent}% to ${cja.grades.last.overallPercent}%.`,
    ]);
  const alt = page.getByRole("button", { name: "Copy alt text for Most complex" });
  await alt.click();
  await expect(alt).toHaveText("Copied");
  expect((await copied(page)).texts[1]).toBe(
    `Your most complex build this year. ${cja.mostComplex.name}. Calculated metric. ${cja.mostComplex.score} of 100 complexity. ` +
      "Segment filter. If. Division. Rolling window. 6 metrics.",
  );
});

test("the busiest day's alt text says what its grid shows", async ({ page }) => {
  await recordClipboard(page);
  await loadSample(page);
  const alt = page.getByRole("button", { name: "Copy alt text for Busiest day" });
  await alt.click();
  await expect(alt).toHaveText("Copied");
  const end = new Date(cja.snapshotTimes.at(-1)).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  expect((await copied(page)).texts[0]).toContain(
    `Each square is a day of ${cja.year}. A brighter square had more creates and edits. The files end on ${end}.`,
  );
});

test("a refused copy reads Not copied, and nothing else happens", async ({ page }) => {
  await recordClipboard(page, "refuse");
  await loadSample(page);
  const card = page.getByRole("article", { name: "Top builders", exact: true });
  for (const [name, label] of [
    ["Copy Top builders as an image", "Copy"],
    ["Copy alt text for Top builders", "Alt text"],
  ] as const) {
    const button = card.getByRole("button", { name });
    await button.click();
    await expect(button).toHaveText("Not copied");
    await expect(page.locator("#card-status")).toHaveText("Not copied");
    await expect(page.locator("#problem")).toBeHidden();
    await expect(button).toHaveText(label);
  }
});

test("a choice that draws the cards again ends the Copied state at once", async ({ page }) => {
  // The page's timers run on a clock the test moves. The clock stands still while the cards are
  // drawn again, so the old timer cannot empty the live region: only the redraw can.
  await page.clock.install();
  await recordClipboard(page);
  await loadSample(page);
  const copy = page.getByRole("button", { name: "Copy Approved as an image" });
  await copy.click();
  await expect(copy).toHaveText("Copied", MAKING_PNG);
  // Past the live region's short wait, and well inside the two seconds a result is shown.
  await page.clock.runFor(500);
  await expect(page.locator("#card-status")).toHaveText("Copied");
  await page.getByLabel("Name on the cards").fill("Orbit Lab");
  expect(await page.locator("#card-status").textContent()).toBe("");
  expect(await page.getByRole("button", { name: "Copy Approved as an image" }).textContent()).toBe("Copy");
  // Nothing comes back when the old timers would have run.
  await page.clock.runFor(3000);
  expect(await page.locator("#card-status").textContent()).toBe("");
});

test("a change of shape ends the Copied state at once, and the focus stays on the select", async ({ page }) => {
  // The page's timers run on a clock the test moves, as in the test above.
  await page.clock.install();
  await recordClipboard(page);
  await loadSample(page);
  const copy = page.getByRole("button", { name: "Copy Approved as an image" });
  await copy.click();
  await expect(copy).toHaveText("Copied", MAKING_PNG);
  await page.clock.runFor(500);
  await expect(page.locator("#card-status")).toHaveText("Copied");
  const shape = page.getByLabel("Shape", { exact: true });
  await shape.focus();
  await shape.selectOption("story");
  expect(await page.locator("#card-status").textContent()).toBe("");
  expect(await page.getByRole("button", { name: "Copy Approved as an image" }).textContent()).toBe("Copy");
  await expect(shape).toBeFocused();
  await page.clock.runFor(3000);
  expect(await page.locator("#card-status").textContent()).toBe("");
});

test("a copy whose PNG comes after the cards were drawn again copies nothing and shows nothing", async ({ page }) => {
  // The page's timers run on a clock the test moves, so the test can look past the live region's
  // short wait and inside the button's two seconds without waiting on a fixed time.
  await page.clock.install();
  await holdPng(page);
  await recordClipboard(page);
  await loadSample(page);
  const card = page.getByRole("article", { name: "Vintage award", exact: true });
  const first = card.getByRole("button", { name: "Copy Vintage award as an image" });
  const old = await first.elementHandle();
  await first.click();
  // The write began inside the click, with a promise of the PNG, and the PNG is held back.
  await expect.poll(async () => (await copied(page)).inClick).toEqual([true]);
  // The held PNG shows the name. The image on the page now hides it.
  await card.getByRole("button", { name: "Hide name", pressed: false }).click();
  await expect(card.getByRole("button", { name: "Hide name", pressed: true })).toBeVisible();
  await releasePng(page);
  // The promise of the PNG failed, so the write failed, and nothing went on the clipboard.
  await expect.poll(async () => (await copied(page)).noPng, MAKING_PNG).toBe(1);
  expect((await copied(page)).images).toEqual([]);
  // Past the live region's wait, and well inside the two seconds a result is shown.
  await page.clock.runFor(500);
  expect(await old?.textContent()).toBe("Copy");
  expect(await card.getByRole("button", { name: "Copy Vintage award as an image" }).textContent()).toBe("Copy");
  expect(await page.locator("#card-status").textContent()).toBe("");
});

test("without a clipboard, neither button is in the page", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "clipboard", { get: () => undefined, configurable: true });
  });
  await loadSample(page);
  await expect(page.getByRole("button", { name: /as PNG$/ })).toHaveCount(16);
  await expect(page.getByRole("button", { name: /as an image$/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Copy alt text/ })).toHaveCount(0);
});

test.describe("with the real clipboard", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Only Chromium lets a test grant the clipboard permissions.");
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("the alt text that was copied can be read back", async ({ page }) => {
    await loadSample(page);
    const alt = page.getByRole("button", { name: "Copy alt text for Approved" });
    await alt.click();
    await expect(alt).toHaveText("Copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      `${cja.approved.approved} segments and calculated metrics approved. ${cja.approved.byFamily.segment} segments. ` +
        `${cja.approved.byFamily.calculatedMetric} calculated metrics. ` +
        `${cja.approved.changedThisYear} of them were created or edited this year.`,
    );
  });

  test("with names on, the copied alt text of top builders holds the first five names and never the sixth", async ({ page }) => {
    await loadSample(page);
    await page.locator("#names-switch").click();
    await expect(page.locator("#names-switch")).toHaveAttribute("aria-pressed", "true");
    const alt = page.getByRole("button", { name: "Copy alt text for Top builders" });
    await alt.click();
    await expect(alt).toHaveText("Copied");
    const text = await page.evaluate(() => navigator.clipboard.readText());
    for (const builder of cja.builders.slice(0, 5) as Array<{ name: string }>) expect(text).toContain(builder.name);
    for (const builder of cja.builders.slice(5) as Array<{ name: string }>) expect(text).not.toContain(builder.name);
  });

  test("the image that was copied can be read back as a PNG", async ({ page }) => {
    await loadSample(page);
    const copy = page.getByRole("button", { name: "Copy Approved as an image" });
    await copy.click();
    await expect(copy).toHaveText("Copied", MAKING_PNG);
    const items = await page.evaluate(async () => {
      const found = [];
      for (const item of await navigator.clipboard.read()) {
        const bytes = new Uint8Array(await (await item.getType("image/png")).arrayBuffer());
        found.push({ types: item.types, head: Array.from(bytes.subarray(0, 8)) });
      }
      return found;
    });
    expect(items).toEqual([{ types: ["image/png"], head: PNG_SIGNATURE }]);
  });
});
