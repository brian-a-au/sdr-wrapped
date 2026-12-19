/** Copying a card: its image as a PNG, and its words as alt text. */
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expected } from "./helpers/files.ts";
import { expect, test } from "./helpers/test.ts";

const { cja } = expected;
// The vintage award's words, as the sample's oldest segment gives them.
const lastChanged = new Date(cja.oldest.lastChanged);
const changedOn = lastChanged.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const vintageEnd = `${lastChanged.getUTCFullYear()}. Last changed ${changedOn}. Seven years without a single edit.`;

/** What the page handed to the clipboard, as the recorder kept it. */
interface Copied {
  images: { types: string[]; head: number[]; length: number }[];
  texts: string[];
}

/**
 * Puts a recorder in place of the clipboard's write and writeText before the page loads. It keeps
 * what the page hands over. With `refuse`, each write fails, as when the person refused the permission.
 */
async function recordClipboard(page: Page, refuse = false): Promise<void> {
  await page.addInitScript((fail: boolean) => {
    const record: Copied = { images: [], texts: [] };
    Object.assign(globalThis, { copied: record });
    Object.defineProperty(navigator.clipboard, "write", {
      value: async (items: ClipboardItem[]) => {
        if (fail) throw new DOMException("The person refused.", "NotAllowedError");
        for (const item of items) {
          const blob = await item.getType("image/png");
          const bytes = new Uint8Array(await blob.arrayBuffer());
          record.images.push({ types: [...item.types], head: Array.from(bytes.subarray(0, 8)), length: bytes.length });
        }
      },
    });
    Object.defineProperty(navigator.clipboard, "writeText", {
      value: async (text: string) => {
        if (fail) throw new DOMException("The person refused.", "NotAllowedError");
        record.texts.push(text);
      },
    });
  }, refuse);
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

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    card.getByRole("button", { name: "Download Busiest month as PNG" }).click(),
  ]);
  expect(image?.length).toBe((await readFile(await download.path())).length);

  // After about two seconds the button reads its label again, and the live region is quiet.
  await expect(copy).toHaveText("Copy");
  await expect(page.locator("#card-status")).toHaveText("");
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
  await expect(alt).toHaveText("Alt text");

  await card.getByRole("button", { name: "Hide name", pressed: false }).click();
  await card.getByRole("button", { name: "Copy alt text for Vintage award" }).click();
  const texts = (await copied(page)).texts;
  expect(texts).toHaveLength(2);
  expect(texts[1]).toBe(`The vintage award goes to a segment. ${vintageEnd}`);
  expect(texts[1]).not.toContain(cja.oldest.name);
});

test("the summary's alt text reads as sentences", async ({ page }) => {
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
});

test("a refused copy reads Not copied, and nothing else happens", async ({ page }) => {
  await recordClipboard(page, true);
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
  await recordClipboard(page);
  await loadSample(page);
  const copy = page.getByRole("button", { name: "Copy Approved as an image" });
  await copy.click();
  await expect(copy).toHaveText("Copied", MAKING_PNG);
  await page.getByLabel("Name on the cards").fill("Orbit Lab");
  await expect(page.getByRole("button", { name: "Copy Approved as an image" })).toHaveText("Copy");
  await expect(page.locator("#card-status")).toHaveText("");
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
      `${cja.approved.approved} segments and calculated metrics approved. ${cja.approved.approved} of ${cja.approved.saying} approved.`,
    );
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
