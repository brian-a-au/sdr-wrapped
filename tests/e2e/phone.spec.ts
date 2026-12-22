/**
 * The page on a phone and on a tablet, by touch. Only the projects of playwright.config.ts that
 * copy such a device run this file: an iPhone and an Android phone, upright and on their side, and
 * an iPad. The other files run on a desktop, some of them at the width of a phone.
 */
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expected } from "./helpers/files.ts";
import { layoutProblems } from "./helpers/layout.ts";
import { readPng, readZip } from "./helpers/png.ts";
import { expect, test } from "./helpers/test.ts";

const { cja } = expected;
/** The cards of the CJA sample, with the summary. */
const CARDS = 15;

async function loadSample(page: Page): Promise<void> {
  await page.goto("./");
  await page.locator("#try-sample-cja").tap();
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  await expect(page.locator("#card-list article")).toHaveCount(CARDS);
}

/** How far the page is wider than the window. A phone would let it move from side to side. */
function tooWide(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

/** What of the open player is outside the window, by its name. */
function outsideWindow(page: Page): Promise<string[]> {
  return page.locator("dialog[open]").evaluate((dialog) => {
    const shown = [...dialog.querySelectorAll("button, #player-stage svg")].filter((part) => part.getClientRects().length > 0);
    return shown
      .filter((part) => {
        const box = part.getBoundingClientRect();
        return box.left < -0.5 || box.top < -0.5 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5;
      })
      .map((part) => part.textContent.trim().slice(0, 40));
  });
}

/** Taps the image of the player, at a share of its width from the left. */
async function tapImage(page: Page, across: number): Promise<void> {
  const box = await page.locator("#player-stage svg").boundingBox();
  if (!box) throw new Error("The player shows no image.");
  await page.touchscreen.tap(box.x + box.width * across, box.y + box.height / 2);
}

test("the page is as wide as the window, before a load and after it, in both shapes", async ({ page }) => {
  await page.goto("./");
  expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
  expect(await tooWide(page)).toBe(0);
  await loadSample(page);
  for (const shape of ["story", "square"]) {
    await page.locator("#shape-select").selectOption(shape);
    expect(await tooWide(page), shape).toBe(0);
    expect(await layoutProblems(page), shape).toEqual([]);
  }
});

test("a field's text is 16 pixels or more, so Safari on an iPhone does not zoom in on it", async ({ page }) => {
  await loadSample(page);
  const sizes = await page
    .locator(".field")
    .evaluateAll((fields) => fields.map((field) => Number.parseFloat(getComputedStyle(field).fontSize)));
  expect(sizes).toHaveLength(4);
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
});

test("the player fits the window, also when the device is turned while it is open", async ({ page }) => {
  await loadSample(page);
  await page.locator("#play").tap();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await tapImage(page, 0.75);
  await expect(page.locator("#player-count")).toHaveText(`2 of ${CARDS}`);
  expect(await outsideWindow(page)).toEqual([]);

  const size = page.viewportSize();
  if (!size) throw new Error("The device has no window size.");
  await page.setViewportSize({ width: size.height, height: size.width });
  await expect(page.locator("#player-count")).toHaveText(`2 of ${CARDS}`);
  await expect.poll(() => outsideWindow(page)).toEqual([]);
  await tapImage(page, 0.25);
  await expect(page.locator("#player-count")).toHaveText(`1 of ${CARDS}`);
  await page.locator("dialog[open]").getByRole("button", { name: "Close" }).tap();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("the card in the player is large: it takes most of the shorter side of the window", async ({ page }) => {
  await loadSample(page);
  await page.locator("#play").tap();
  const size = page.viewportSize();
  const box = await page.locator("#player-stage svg").boundingBox();
  if (!size || !box) throw new Error("There is no window size or no image.");
  expect(box.width).toBeCloseTo(box.height, 0);
  expect(box.width / Math.min(size.width, size.height)).toBeGreaterThan(0.75);
  // The last card has two more buttons, and they are inside the window too.
  for (let at = 1; at < CARDS; at += 1) await tapImage(page, 0.75);
  await expect(page.locator("#player-count")).toHaveText(`${CARDS} of ${CARDS}`);
  await expect(page.locator("#player-download")).toBeVisible();
  expect(await outsideWindow(page)).toEqual([]);
});

test("a story fits the player too", async ({ page }) => {
  await loadSample(page);
  await page.locator("#shape-select").selectOption("story");
  await page.locator("#play").tap();
  await expect(page.locator("#player-count")).toHaveText(`1 of ${CARDS}`);
  expect(await outsideWindow(page)).toEqual([]);
});

test("a tap on PNG saves the card, and a tap on Download all as PNG saves them all", async ({ page }) => {
  await loadSample(page);
  const [one] = await Promise.all([page.waitForEvent("download"), page.locator("#png-summary").tap()]);
  expect(one.suggestedFilename()).toBe(`sdr-wrapped-${cja.year}-summary.png`);
  const picture = readPng(await readFile(await one.path()));
  expect([picture.width, picture.height]).toEqual([1080, 1080]);

  const [all] = await Promise.all([page.waitForEvent("download"), page.locator("#download-all").tap()]);
  expect(all.suggestedFilename()).toBe(`sdr-wrapped-${cja.year}.zip`);
  expect([...readZip(await readFile(await all.path())).keys()]).toHaveLength(CARDS);
});

test("every button is 32 pixels high or more, and none lies over another", async ({ page }) => {
  await loadSample(page);
  const problems = await page.locator(".button").evaluateAll((buttons) => {
    const boxes = buttons
      .filter((button) => button.getClientRects().length > 0)
      .map((button) => ({ name: button.id || button.textContent.trim(), box: button.getBoundingClientRect() }));
    const small = boxes.filter(({ box }) => box.height < 32).map(({ name }) => `${name} is small`);
    const over = boxes.flatMap(({ name, box }, index) =>
      boxes
        .slice(index + 1)
        .filter(({ box: other }) => box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom)
        .map((other) => `${name} lies over ${other.name}`),
    );
    return [...small, ...over];
  });
  expect(problems).toEqual([]);
});
