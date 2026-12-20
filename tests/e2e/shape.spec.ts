/** The shape of the images: a square, or a story for a phone, 1080 by 1920. */
import { readFile } from "node:fs/promises";
import type { Download, Page } from "@playwright/test";
import { expected } from "./helpers/files.ts";
import { cardsInPageFonts } from "./helpers/fonts.ts";
import { holdPng, MAKING_PNG, pngsRead, releasePng } from "./helpers/hold-png.ts";
import { layoutProblems } from "./helpers/layout.ts";
import { isPng, readPng, readZip } from "./helpers/png.ts";
import { expect, test } from "./helpers/test.ts";

const { cja, aa } = expected;
const INK = "#141826";
const CORAL = "#FF6B4A";

async function loadSample(page: Page, sample: "CJA" | "AA", cards: number): Promise<void> {
  await page.getByRole("button", { name: `Try with sample ${sample} SDR data` }).click();
  await expect(page.locator("#card-list article svg")).toHaveCount(cards);
}

function shapeSelect(page: Page) {
  return page.getByLabel("Shape", { exact: true });
}

async function saved(download: Download): Promise<Buffer> {
  return readFile(await download.path());
}

/** The viewBox of every image on the page. */
async function viewBoxes(page: Page): Promise<(string | null)[]> {
  return page.locator("#card-list article svg").evaluateAll((list) => list.map((svg) => svg.getAttribute("viewBox")));
}

async function downloadCard(page: Page, name: string): Promise<Download> {
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: `Download ${name} as PNG` }).click()]);
  return file;
}

test("the select starts on the square, and Story draws every card 1080 by 1920, named and saved as a story", async ({ page }) => {
  await page.goto("./");
  await loadSample(page, "CJA", 15);
  const select = shapeSelect(page);
  await expect(select).toHaveValue("square");
  await expect(select.locator("option")).toHaveText(["Square, 1080 × 1080", "Story, 1080 × 1920"]);

  // The person is on the select as they choose, and stays on it while the cards are drawn again.
  await select.focus();
  await select.selectOption("story");
  await expect(select).toBeFocused();
  await expect.poll(() => viewBoxes(page)).toEqual(Array.from({ length: 15 }, () => "0 0 1080 1920"));
  await expect(page.locator("#cards-note")).toHaveText(`14 cards and a summary for ${cja.year}. Each is a 1080 by 1920 image.`);
  // On the page, a story is as tall as it is drawn, and as wide as its card.
  for (const box of await page
    .locator("#card-list article svg")
    .evaluateAll((list) => list.map((svg) => svg.getBoundingClientRect().toJSON() as { width: number; height: number }))) {
    expect(Math.abs(box.height - (box.width * 1920) / 1080)).toBeLessThan(1);
  }

  const busiest = await downloadCard(page, "Busiest day");
  expect(busiest.suggestedFilename()).toBe(`sdr-wrapped-${cja.year}-3-busiest-day-story.png`);
  const picture = readPng(await saved(busiest));
  expect([picture.width, picture.height]).toEqual([1080, 1920]);
  // The ground is the card's own color all the way to each corner, above the card and below it.
  for (const [x, y] of [
    [4, 4],
    [1075, 4],
    [540, 300],
    [540, 1620],
    [4, 1915],
    [1075, 1915],
  ] as const) {
    expect(picture.at(x, y)).toBe(INK);
  }

  const [archive] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download all as PNG" }).click()]);
  const files = readZip(await saved(archive));
  expect(files.size).toBe(15);
  expect([...files.keys()].every((name) => name.endsWith("-story.png"))).toBe(true);
  expect(files.get(`sdr-wrapped-${cja.year}-summary-story.png`)).toBeDefined();
  for (const [name, bytes] of files) {
    expect(isPng(bytes), name).toBe(true);
    const story = readPng(bytes);
    expect([story.width, story.height], name).toEqual([1080, 1920]);
  }
  expect(readPng(files.get(`sdr-wrapped-${cja.year}-summary-story.png`) ?? Buffer.alloc(0)).at(4, 1915)).toBe(CORAL);

  // Back on the square, the names and the sizes are those of before.
  await select.selectOption("square");
  await expect.poll(() => viewBoxes(page)).toEqual(Array.from({ length: 15 }, () => "0 0 1080 1080"));
  await expect(page.locator("#cards-note")).toHaveText(`14 cards and a summary for ${cja.year}. Each is a 1080 by 1080 image.`);
  const square = await downloadCard(page, "Busiest day");
  expect(square.suggestedFilename()).toBe(`sdr-wrapped-${cja.year}-3-busiest-day.png`);
  const squared = readPng(await saved(square));
  expect([squared.width, squared.height]).toEqual([1080, 1080]);
});

test("a download before and after a change of shape gives two different files", async ({ page }) => {
  await page.goto("./");
  await loadSample(page, "CJA", 15);
  // No late redraw with the page's fonts may drop the kept PNG between the steps below.
  await cardsInPageFonts(page);
  const first = await saved(await downloadCard(page, "Vintage award"));
  expect((await saved(await downloadCard(page, "Vintage award"))).equals(first)).toBe(true);
  await shapeSelect(page).selectOption("story");
  const story = await downloadCard(page, "Vintage award");
  expect(story.suggestedFilename()).toBe(`sdr-wrapped-${cja.year}-5-vintage-story.png`);
  const bytes = await saved(story);
  expect(bytes.equals(first)).toBe(false);
  expect(readPng(bytes).height).toBe(1920);
});

test("a PNG made after a change of shape is not saved", async ({ page }) => {
  await holdPng(page);
  await page.goto("./");
  await loadSample(page, "CJA", 15);
  // No late redraw with the page's fonts may drop the kept PNG between the steps below.
  await cardsInPageFonts(page);
  const downloads: Download[] = [];
  page.on("download", (file) => downloads.push(file));
  const png = page.getByRole("button", { name: "Download Vintage award as PNG" });
  await png.click();
  // The held PNG is a square. The image on the page now is a story.
  await shapeSelect(page).selectOption("story");
  await expect.poll(() => viewBoxes(page)).toContain("0 0 1080 1920");
  await releasePng(page);
  // Once the page has the PNG's bytes, it decides before the test can look.
  await expect.poll(async () => pngsRead(page)).toBe(1);
  await png.click();
  await expect.poll(() => downloads.length, MAKING_PNG).toBeGreaterThanOrEqual(1);
  const [only] = downloads;
  expect(downloads.map((file) => file.suggestedFilename())).toEqual([`sdr-wrapped-${cja.year}-5-vintage-story.png`]);
  if (only) expect(readPng(await saved(only)).height).toBe(1920);
});

test("the select is off while Download all runs, and on again after", async ({ page }) => {
  await holdPng(page);
  await page.goto("./");
  await loadSample(page, "AA", 10);
  const select = shapeSelect(page);
  const arrived = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download all as PNG" }).click();
  await expect(select).toBeDisabled();
  await releasePng(page);
  await arrived;
  await expect(select).toBeEnabled();
});

test("another implementation forgets the shape", async ({ page }) => {
  // The AA sample is another implementation, so the choices start again when it is loaded.
  expect(aa.implementation.id).not.toBe(cja.implementation.id);
  await page.goto("./");
  await loadSample(page, "CJA", 15);
  await shapeSelect(page).selectOption("story");
  await expect.poll(() => viewBoxes(page)).toContain("0 0 1080 1920");
  await loadSample(page, "AA", 10);
  await expect(shapeSelect(page)).toHaveValue("square");
  await expect.poll(() => viewBoxes(page)).toEqual(Array.from({ length: 10 }, () => "0 0 1080 1080"));
});

test("Start over forgets the shape, even when the same sample is loaded again", async ({ page }) => {
  await page.goto("./");
  await loadSample(page, "CJA", 15);
  await shapeSelect(page).selectOption("story");
  await expect.poll(() => viewBoxes(page)).toContain("0 0 1080 1920");
  await page.getByRole("button", { name: "Start over" }).click();
  // The same implementation as before, so only Start over can have put the shape back.
  await loadSample(page, "CJA", 15);
  await expect(shapeSelect(page)).toHaveValue("square");
  await expect.poll(() => viewBoxes(page)).toEqual(Array.from({ length: 15 }, () => "0 0 1080 1080"));
});

test("with Story chosen, a change of year and a change of time zone keep the story", async ({ page }) => {
  await page.goto("./");
  await loadSample(page, "CJA", 15);
  const select = shapeSelect(page);
  await select.selectOption("story");
  const allStories = async () => (await viewBoxes(page)).every((box) => box === "0 0 1080 1920");
  await expect.poll(allStories).toBe(true);

  await page.getByLabel("Year", { exact: true }).selectOption(String(cja.year - 1));
  await expect(page.locator("#cards-note")).toContainText(`for ${cja.year - 1}.`);
  await expect(select).toHaveValue("story");
  expect(await viewBoxes(page)).not.toHaveLength(0);
  expect(await allStories()).toBe(true);

  await page.getByLabel("Time zone", { exact: true }).selectOption(cja.zoned.zone as string);
  await expect(page.getByLabel("Time zone", { exact: true })).toHaveValue(cja.zoned.zone as string);
  await expect(select).toHaveValue("story");
  expect(await viewBoxes(page)).not.toHaveLength(0);
  expect(await allStories()).toBe(true);
});

test("with the real fonts, every text of a story stays inside its margin and clear of the others", async ({ page }) => {
  await page.goto("./");
  await loadSample(page, "CJA", 15);
  await shapeSelect(page).selectOption("story");
  await expect.poll(() => viewBoxes(page)).toContain("0 0 1080 1920");
  await cardsInPageFonts(page);
  expect(await layoutProblems(page)).toEqual([]);
});

test("at 360 pixels wide with Story chosen, no card is wider than the page", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("./");
  await loadSample(page, "CJA", 15);
  await shapeSelect(page).selectOption("story");
  await expect.poll(() => viewBoxes(page)).toContain("0 0 1080 1920");
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  for (const box of await page
    .locator("#card-list article")
    .evaluateAll((list) => list.map((card) => card.getBoundingClientRect().toJSON() as { left: number; right: number }))) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(width);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
