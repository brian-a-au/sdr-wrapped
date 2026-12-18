/** The card images: drawn as SVG on the page, and downloaded as PNG files. */
import { readFile } from "node:fs/promises";
import type { Download, Page } from "@playwright/test";
import { expected } from "./helpers/files.ts";
import { isPng, readPng, readZip } from "./helpers/png.ts";
import { expect, test } from "./helpers/test.ts";

const { cja, aa } = expected;
const COLORS = { ink: "#121826", paper: "#F4F1EA", lime: "#C6F24E", coral: "#FF6B4A" };
const CJA_CARDS = [
  "Your year in numbers",
  "Busiest month",
  "Top builders",
  "Vintage award",
  "Most complex",
  "Your naming style",
  "Summary",
];

async function loadSample(page: Page, sample: "CJA" | "AA", cards: number): Promise<void> {
  await page.goto("./");
  await page.getByRole("button", { name: `Try with sample ${sample} SDR data` }).click();
  await expect(page.locator("#card-list article svg")).toHaveCount(cards);
}

async function saved(download: Download): Promise<Buffer> {
  return readFile(await download.path());
}

/** The words drawn on one card's image. */
async function drawn(page: Page, name: string): Promise<string> {
  const lines = await page.getByRole("article", { name, exact: true }).locator("svg text").allTextContents();
  return lines.join(" ");
}

test("each card is drawn as a square image on its own ground", async ({ page }) => {
  await loadSample(page, "CJA", 7);
  await expect(page.locator("#card-list article h3")).toHaveText(CJA_CARDS);
  await expect(page.locator("#cards-note")).toHaveText(`6 cards and a summary for ${cja.year}. Each is a 1080 by 1080 image.`);

  const images = page.locator("#card-list article svg");
  expect(await images.evaluateAll((list) => list.map((svg) => svg.getAttribute("viewBox")))).toEqual(
    Array.from({ length: 7 }, () => "0 0 1080 1080"),
  );
  // The first shape of an image is its ground.
  expect(await images.evaluateAll((list) => list.map((svg) => svg.querySelector("rect")?.getAttribute("fill")))).toEqual([
    COLORS.ink,
    COLORS.paper,
    COLORS.lime,
    COLORS.coral,
    COLORS.ink,
    COLORS.paper,
    COLORS.coral,
  ]);
  // An image is a square on the page too, and as wide as its card.
  for (const box of await images.evaluateAll((list) =>
    list.map((svg) => svg.getBoundingClientRect().toJSON() as { width: number; height: number }),
  )) {
    expect(box.width).toBeGreaterThan(200);
    expect(Math.abs(box.width - box.height)).toBeLessThan(1);
  }
});

test("the images carry the words of the cards", async ({ page }) => {
  await loadSample(page, "CJA", 7);
  const header = `SDR WRAPPED ${cja.year}`;
  for (const text of [
    header,
    cja.implementation.name.toUpperCase(),
    "Your year in numbers",
    String(cja.built.created),
    `+${cja.built.change}`,
    "Made with sdr-wrapped",
  ]) {
    expect(await drawn(page, "Your year in numbers")).toContain(text);
  }
  for (const text of ["Your busiest month was", cja.built.busiestMonth.name, "J F M A M J J A S O N D"])
    expect(await drawn(page, "Busiest month")).toContain(text);
  for (const text of ["Builder 1", "Builder 2", "Builder 3", `${cja.builders[0].created} created`])
    expect(await drawn(page, "Top builders")).toContain(text);
  for (const text of ["SEGMENT", "2019", "Seven years without a single edit."]) expect(await drawn(page, "Vintage award")).toContain(text);
  for (const text of [String(cja.mostComplex.score), "/ 100 complexity", "Rolling window"])
    expect(await drawn(page, "Most complex")).toContain(text);
  for (const text of ["page_name", `${cja.naming.describedPercent}%`, "names end in v2 or final"])
    expect(await drawn(page, "Your naming style")).toContain(text);
  for (const text of [
    `${cja.implementation.name}, ${cja.year}`,
    "CREATED",
    "TOP BUILDER",
    "Builder 1",
    "Sample data.",
    "brian-a-au.github.io/sdr-wrapped",
  ]) {
    expect(await drawn(page, "Summary")).toContain(text);
  }

  // The chart: twelve bars, and only October's is coral.
  const bars = page.getByRole("article", { name: "Busiest month" }).locator("svg path");
  expect(await bars.evaluateAll((list) => list.map((bar) => bar.getAttribute("fill")))).toEqual(
    cja.built.activityByMonth.map((_: number, month: number) => (month === cja.built.busiestMonth.month - 1 ? COLORS.coral : "#C9C3B4")),
  );
});

test("the images are drawn with the page's own fonts", async ({ page }) => {
  await loadSample(page, "CJA", 7);
  expect(
    await page.evaluate(() => ['700 72px "Space Grotesk"', "400 34px Inter", "600 26px Inter"].map((font) => document.fonts.check(font))),
  ).toEqual([true, true, true]);
  const families = await page
    .locator("#card-list article svg text")
    .evaluateAll((list) => [...new Set(list.map((text) => getComputedStyle(text).fontFamily.split(",")[0]?.replaceAll('"', "").trim()))]);
  expect(families.map((family) => family ?? "").toSorted((a, b) => a.localeCompare(b))).toEqual(["Inter", "Space Grotesk", "ui-monospace"]);
});

for (const [sample, cards] of [
  ["CJA", 7],
  ["AA", 6],
] as const) {
  test(`with the real fonts, every text of the ${sample} images stays inside its image and clear of the others`, async ({ page }) => {
    await loadSample(page, sample, cards);
    const problems = await page.locator("#card-list article svg").evaluateAll((images) => {
      const found: string[] = [];
      for (const image of images) {
        const boxes = [...image.querySelectorAll("text")].map((text) => {
          // From where the text starts to where its last letter ends, as this browser sets it.
          const left = Number(text.getAttribute("x"));
          const size = Number(text.getAttribute("font-size"));
          const y = Number(text.getAttribute("y"));
          // Top to bottom, the ink of the letters is a little inside the line box.
          return { text: text.textContent, left, right: left + text.getComputedTextLength(), top: y - size * 0.7, bottom: y + size * 0.1 };
        });
        for (const [index, box] of boxes.entries()) {
          if (box.left < 79 || box.right > 1001 || box.top < 79 || box.bottom > 1001)
            found.push(`"${box.text}" leaves the image: ${JSON.stringify(box)}`);
          for (const other of boxes.slice(index + 1)) {
            if (box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom)
              found.push(`"${box.text}" and "${other.text}" overlap`);
          }
        }
      }
      return found;
    });
    expect(problems).toEqual([]);
  });
}

test("a card downloads as a PNG of 1080 by 1080 with the card's colors", async ({ page }) => {
  await loadSample(page, "CJA", 7);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download Your year in numbers as PNG" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`sdr-wrapped-${cja.year}-1-year-in-numbers.png`);

  const picture = readPng(await saved(download));
  expect([picture.width, picture.height]).toEqual([1080, 1080]);
  for (const [x, y] of [
    [4, 4],
    [1075, 4],
    [4, 1075],
    [1075, 1075],
  ] as const) {
    expect(picture.at(x, y)).toBe(COLORS.ink);
  }
  // The ground, the big lime numbers and the off-white words are all there.
  expect(picture.count(COLORS.ink)).toBeGreaterThan(800_000);
  expect(picture.count(COLORS.lime)).toBeGreaterThan(15_000);
  expect(picture.count(COLORS.paper)).toBeGreaterThan(5000);
});

test("the busiest month downloads with its coral bar, and the summary with its tiles", async ({ page }) => {
  await loadSample(page, "CJA", 7);
  const [busiest] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download Busiest month as PNG" }).click(),
  ]);
  expect(busiest.suggestedFilename()).toBe(`sdr-wrapped-${cja.year}-2-busiest-month.png`);
  const chart = readPng(await saved(busiest));
  expect(chart.at(4, 4)).toBe(COLORS.paper);
  // October's bar is 230 high and about 62 wide.
  expect(chart.count(COLORS.coral)).toBeGreaterThan(12_000);
  expect(chart.count(COLORS.coral)).toBeLessThan(16_000);

  const [summary] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download Summary as PNG" }).click(),
  ]);
  expect(summary.suggestedFilename()).toBe(`sdr-wrapped-${cja.year}-summary.png`);
  const tiles = readPng(await saved(summary));
  expect(tiles.at(4, 4)).toBe(COLORS.coral);
  for (const color of [COLORS.ink, COLORS.paper, COLORS.lime]) expect(tiles.count(color)).toBeGreaterThan(80_000);
});

test("Download all as PNG gives one archive with every image", async ({ page }) => {
  await loadSample(page, "AA", 6);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download all as PNG" }).click()]);
  expect(download.suggestedFilename()).toBe(`sdr-wrapped-${aa.year}.zip`);

  const files = readZip(await saved(download));
  expect([...files.keys()]).toEqual([
    `sdr-wrapped-${aa.year}-1-year-in-numbers.png`,
    `sdr-wrapped-${aa.year}-2-busiest-month.png`,
    `sdr-wrapped-${aa.year}-3-top-builders.png`,
    `sdr-wrapped-${aa.year}-4-vintage.png`,
    `sdr-wrapped-${aa.year}-5-naming-style.png`,
    `sdr-wrapped-${aa.year}-summary.png`,
  ]);
  for (const [name, bytes] of files) {
    expect(isPng(bytes), name).toBe(true);
    const picture = readPng(bytes);
    expect([picture.width, picture.height], name).toEqual([1080, 1080]);
  }
  await expect(page.locator("#status")).toHaveText("Done. 6 images saved in one file.");
});

test("no file name and no image holds an ID or an owner", async ({ page }) => {
  await loadSample(page, "AA", 6);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download all as PNG" }).click()]);
  expect(download.suggestedFilename()).not.toContain(aa.implementation.id);
  const words = (await page.locator("#card-list article svg text").allTextContents()).join(" ");
  expect(words).not.toContain(aa.implementation.id);
  for (const builder of aa.builders) expect(words).not.toContain(builder.ownerId);
});

test("there is nothing to download before cards are shown, or after Start over", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("button", { name: "Download all as PNG" })).toBeHidden();
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.getByRole("button", { name: "Download all as PNG" })).toBeVisible();
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByRole("button", { name: "Download all as PNG" })).toBeHidden();
  await expect(page.locator("svg text")).toHaveCount(0);
});
