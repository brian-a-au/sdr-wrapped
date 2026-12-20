/** The card images: drawn as SVG on the page, and downloaded as PNG files. */
import { readFile } from "node:fs/promises";
import type { Download, Page, Route } from "@playwright/test";
import { chooseFiles, expected, fixtureText } from "./helpers/files.ts";
import { cardsInPageFonts } from "./helpers/fonts.ts";
import { holdPng, MAKING_PNG, pngsRead, releasePng } from "./helpers/hold-png.ts";
import { layoutProblems } from "./helpers/layout.ts";
import { isPng, readPng, readZip } from "./helpers/png.ts";
import { expect, test } from "./helpers/test.ts";

const { cja, aa } = expected;
const COLORS = { ink: "#141826", paper: "#F3F0E8", lime: "#C8F169", coral: "#FF6B4A" };
// The summary leads the page, larger than the other cards.
const CJA_CARDS = [
  "Summary",
  "Your year in numbers",
  "Busiest month",
  "Busiest day",
  "Top builders",
  "Vintage award",
  "Most complex",
  "Your naming style",
  "Favorite function",
  "Top tags",
  "Most shared",
  "Approved",
  "The family grew",
  "Glow-up",
  "Your archetype",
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
  await loadSample(page, "CJA", 15);
  await expect(page.locator("#card-list article h3")).toHaveText(CJA_CARDS);
  await expect(page.locator("#cards-note")).toHaveText(`14 cards and a summary for ${cja.year}. Each is a 1080 by 1080 image.`);

  const images = page.locator("#card-list article svg");
  expect(await images.evaluateAll((list) => list.map((svg) => svg.getAttribute("viewBox")))).toEqual(
    Array.from({ length: 15 }, () => "0 0 1080 1080"),
  );
  // The first shape of an image is its ground.
  expect(await images.evaluateAll((list) => list.map((svg) => svg.querySelector("rect")?.getAttribute("fill")))).toEqual([
    COLORS.coral,
    COLORS.ink,
    COLORS.paper,
    COLORS.ink,
    COLORS.lime,
    COLORS.coral,
    COLORS.ink,
    COLORS.paper,
    COLORS.ink,
    COLORS.paper,
    COLORS.coral,
    COLORS.ink,
    COLORS.lime,
    COLORS.ink,
    COLORS.paper,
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
  await loadSample(page, "CJA", 15);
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
  for (const text of ["Builder 1", "Builder 2", "Builder 3", "Builder 4", "Builder 5", `${cja.builders[0].created} created`])
    expect(await drawn(page, "Top builders")).toContain(text);
  for (const text of ["SEGMENT", "2019", "Seven years without a single edit."]) expect(await drawn(page, "Vintage award")).toContain(text);
  for (const text of [String(cja.mostComplex.score), "/ 100 complexity", "Rolling window"])
    expect(await drawn(page, "Most complex")).toContain(text);
  for (const text of ["page_name", `${cja.naming.describedPercent}%`, "names end in v2 or final"])
    expect(await drawn(page, "Your naming style")).toContain(text);
  for (const text of ["SEGMENT", cja.shared.top.name, `Shared with ${cja.shared.top.count} people or groups.`, String(cja.shared.shared)])
    expect(await drawn(page, "Most shared")).toContain(text);
  // Whole text items, so a short number is not found inside another text. The label wraps, so it is read across its lines.
  const approved = await page.getByRole("article", { name: "Approved", exact: true }).locator("svg text").allTextContents();
  expect(approved.join(" ")).toContain("segments and calculated metrics approved");
  for (const text of [
    String(cja.approved.approved),
    String(cja.approved.byFamily.segment),
    "segments",
    String(cja.approved.byFamily.calculatedMetric),
    "calculated metrics",
    `${cja.approved.changedThisYear} of them were created or edited this year.`,
  ])
    expect(approved).toContain(text);
  expect(approved.join(" ")).not.toContain(`${cja.approved.approved} of ${cja.approved.saying}`);
  for (const text of [cja.busiestDay.name, `A ${cja.busiestDay.weekday}, with ${cja.busiestDay.count}`, `${cja.favoriteWeekday.weekday}s`])
    expect(await drawn(page, "Busiest day")).toContain(text);
  for (const text of [cja.archetype.label, "different functions in use", String(cja.archetype.highestComplexityScore)])
    expect(await drawn(page, "Your archetype")).toContain(text);
  // The five labels as chips, in a row of whole text items after the label, which may take one line or two.
  const archetype = await page.getByRole("article", { name: "Your archetype", exact: true }).locator("svg text").allTextContents();
  const chips = archetype.lastIndexOf("The architect");
  expect(archetype.slice(chips, chips + 5)).toEqual(["The architect", "The collaborator", "The builder", "The refiner", "The keeper"]);
  for (const text of [
    "The family grew",
    String(cja.fields.january),
    String(cja.fields.december),
    `+${cja.fields.added}`,
    cja.fields.newest[0],
  ])
    expect(await drawn(page, "The family grew")).toContain(text);
  for (const text of [
    "The glow-up",
    cja.grades.first.grade,
    cja.grades.last.grade,
    "Governance",
    "+27",
    "A review aid, not a certificate.",
  ])
    expect(await drawn(page, "Glow-up")).toContain(text);
  for (const text of [
    `${cja.implementation.name}, ${cja.year}`,
    "CREATED",
    "TOP BUILDER",
    "Builder 1",
    "GREW BY",
    `+${cja.fields.december - cja.fields.january}`,
    "GLOW-UP",
    `${cja.grades.first.grade} to ${cja.grades.last.grade}`,
    "Sample data.",
    "brian-a-au.github.io/sdr-wrapped",
  ]) {
    expect(await drawn(page, "Summary")).toContain(text);
  }

  // The chart: twelve bars on an ink floor line, and only October's is coral.
  const bars = page.getByRole("article", { name: "Busiest month" }).locator("svg path");
  const fills = await bars.evaluateAll((list) => list.map((bar) => bar.getAttribute("fill")));
  expect(fills.filter((fill) => fill === COLORS.ink)).toHaveLength(1);
  expect(fills.filter((fill) => fill !== COLORS.ink)).toEqual(
    cja.built.activityByMonth.map((_: number, month: number) => (month === cja.built.busiestMonth.month - 1 ? COLORS.coral : "#C9C3B4")),
  );
});

test("the summary says it is sample data until a file of the person's own is read", async ({ page }) => {
  await loadSample(page, "CJA", 15);
  expect(await drawn(page, "Summary")).toContain("Sample data.");

  // A file the page cannot read changes nothing about where the data came from.
  await chooseFiles(page, [{ name: "notes.txt", text: "not a snapshot" }]);
  await expect(page.locator("#files .file")).toHaveCount(cja.snapshots + cja.grades.files + 1);
  expect(await drawn(page, "Summary")).toContain("Sample data.");

  // One more snapshot of the same data view, taken two days later: now it is not only the sample.
  const own = JSON.parse(fixtureText("cja", "cja-sdr-2026-12.json")) as { metadata: Record<string, string> };
  own.metadata["Generated Date & timestamp and timezone"] = "2026-12-30 06:00:00 PST";
  await chooseFiles(page, [{ name: "mine.json", text: JSON.stringify(own) }]);
  await expect(page.locator("#files .file")).toHaveCount(cja.snapshots + cja.grades.files + 2);
  expect(await drawn(page, "Summary")).toContain(`From ${cja.snapshots + 1} snapshots.`);
  expect(await drawn(page, "Summary")).not.toContain("Sample data.");

  // The sample button brings the mark back.
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#files .file")).toHaveCount(cja.snapshots + cja.grades.files);
  expect(await drawn(page, "Summary")).toContain("Sample data.");
});

/** A failed font download, as each browser words it in the console. */
function blockedFont(error: string): boolean {
  return /woff2|font|Failed to load resource/i.test(error);
}

test("the cards still come when the font files never do, in the browser's own font", async ({ page, outside }) => {
  // The page waits up to ten seconds for its fonts, then lays the cards out with the stand-in.
  test.setTimeout(30_000);
  await page.route("**/*.woff2", (route) => route.abort());
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#card-list article svg")).toHaveCount(15, { timeout: 20_000 });
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  // The failed font downloads were asked for. Take them off the list, so the checks after the test see only what was not.
  outside.errors.splice(0, outside.errors.length, ...outside.errors.filter((error) => !blockedFont(error)));
});

test("the cards still come when the font requests are held and never answered", async ({ page }) => {
  // A request that stalls must not hold the page past its ten seconds of waiting for fonts.
  test.setTimeout(30_000);
  await page.route("**/*.woff2", () => {
    // The request is neither answered nor stopped, so it stays open until the page closes.
  });
  // The load event waits for the held fonts, so the test waits only for the markup.
  await page.goto("./", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#card-list article svg")).toHaveCount(15, { timeout: 20_000 });
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  // A held request fails nothing, so no error is taken off the list.
});

/**
 * True when, measured again now with Inter, the name in the top right corner of each card ends at
 * the margin. A layout measured with another font gives other widths.
 */
async function cornersAtMargin(page: Page): Promise<boolean> {
  const ends = await page.locator("#card-list article svg").evaluateAll((images) => {
    const pen = document.createElement("canvas").getContext("2d");
    if (!pen) return [];
    pen.font = "600 26px Inter";
    // The first image is the summary, which has no such corner.
    return images.slice(1).map((image) => {
      const name = image.querySelectorAll("text")[1];
      const content = name?.textContent ?? "";
      const spacing = Number(name?.getAttribute("letter-spacing")) * (content.length - 1);
      return Number(name?.getAttribute("x")) + pen.measureText(content).width + spacing;
    });
  });
  return ends.length === 14 && ends.every((end) => Math.abs(end - (1080 - 88)) < 0.5);
}

test("the images are drawn with the page's own fonts", async ({ page }) => {
  // The font files come late, so a layout that did not wait for them would be measured with another font.
  await page.route("**/*.woff2", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  // The click comes before the fonts do: the page is not waited for beyond its markup.
  await page.goto("./", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#card-list article svg")).toHaveCount(15);
  await page.evaluate(() => document.fonts.ready);
  // Both font files were fetched and are in use.
  const loaded = await page.evaluate(() => [
    ...new Set([...document.fonts].filter((face) => face.status === "loaded").map((face) => face.family.replaceAll('"', ""))),
  ]);
  expect(loaded.toSorted((a, b) => a.localeCompare(b))).toEqual(["Inter", "Space Grotesk"]);
  // The layout was measured with them: measured again now, the name in the top right corner ends at the margin.
  // A layout that ran before the fonts were ready would have used the width of another font.
  expect(await cornersAtMargin(page)).toBe(true);
  expect(
    await page.evaluate(() => ['500 72px "Space Grotesk"', "400 34px Inter", "600 26px Inter"].map((font) => document.fonts.check(font))),
  ).toEqual([true, true, true]);
  const families = await page
    .locator("#card-list article svg text")
    .evaluateAll((list) => [...new Set(list.map((text) => getComputedStyle(text).fontFamily.split(",")[0]?.replaceAll('"', "").trim()))]);
  expect(families.map((family) => family ?? "").toSorted((a, b) => a.localeCompare(b))).toEqual(["Inter", "Space Grotesk", "ui-monospace"]);
});

test("when the fonts come after the ten seconds, the cards are drawn again with them and keep what was chosen", async ({ page }) => {
  test.setTimeout(40_000);
  const held: Route[] = [];
  await page.route("**/*.woff2", (route) => {
    held.push(route);
  });
  await page.goto("./", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  // The page gives up on its fonts after ten seconds and lays the cards out with the stand-in.
  await expect(page.locator("#card-list article svg")).toHaveCount(15, { timeout: 20_000 });
  await expect(page.locator("#status")).toHaveText(/^Done\./);

  // A choice made before the fonts come, and the focus on a control of a card.
  await page.getByLabel("Name on the cards").fill("Orbit Lab");
  await expect.poll(() => drawn(page, "Summary")).toContain("Orbit Lab, ");
  const button = page.getByRole("button", { name: "Download Most complex as PNG" });
  await button.focus();

  for (const route of held) await route.continue();
  // Wait for the page's own font, so the measurement below is made with it and not a stand-in.
  await page.waitForFunction(() => document.fonts.check("600 26px Inter"));
  // The cards are drawn again, now measured with the page's own fonts.
  await expect.poll(() => cornersAtMargin(page), { timeout: 10_000 }).toBe(true);
  expect(await drawn(page, "Summary")).toContain("Orbit Lab, ");
  await expect(page.getByLabel("Name on the cards")).toHaveValue("Orbit Lab");
  await expect(button).toBeFocused();
});

for (const [sample, cards] of [
  ["CJA", 15],
  ["AA", 10],
] as const) {
  test(`with the real fonts, every text of the ${sample} images stays inside its margin and clear of the others`, async ({ page }) => {
    await loadSample(page, sample, cards);
    expect(await layoutProblems(page)).toEqual([]);
  });
}

for (const [sample, cards] of [
  ["CJA", 15],
  ["AA", 10],
] as const) {
  test(`with the real fonts, the five archetypes of the ${sample} image sit on one row inside the margins`, async ({ page }) => {
    await loadSample(page, sample, cards);
    const image = page.getByRole("article", { name: "Your archetype", exact: true }).locator("svg");
    const { chips, pills } = await image.evaluate((svg) => {
      const texts = [...svg.querySelectorAll("text")];
      // The chips come after the label, which may itself read "The architect".
      const first = texts.map((text) => text.textContent).lastIndexOf("The architect");
      return {
        chips: texts.slice(first, first + 5).map((text) => ({
          text: text.textContent,
          y: Number(text.getAttribute("y")),
          left: Number(text.getAttribute("x")),
          right: text.getNumberOfChars() === 0 ? 0 : text.getEndPositionOfChar(text.getNumberOfChars() - 1).x,
        })),
        // The pills are the only shapes with a border of 2.
        pills: [...svg.querySelectorAll("path[stroke-width='2']")].map((path) => {
          const box = (path as SVGPathElement).getBBox();
          return { y: box.y, left: box.x, right: box.x + box.width };
        }),
      };
    });
    expect(chips.map((chip) => chip.text)).toEqual(["The architect", "The collaborator", "The builder", "The refiner", "The keeper"]);
    expect(new Set(chips.map((chip) => chip.y)).size, "the chips' lines").toBe(1);
    expect(pills).toHaveLength(5);
    expect(new Set(pills.map((pill) => pill.y)).size, "the pills' rows").toBe(1);
    for (const one of [...chips, ...pills]) {
      expect(one.left).toBeGreaterThanOrEqual(88);
      expect(one.right).toBeLessThanOrEqual(1080 - 88);
    }
  });
}

test("a wide-set name full of letter pairs that a font tucks together stays inside the margin", async ({ page }) => {
  await loadSample(page, "CJA", 15);
  // Pairs such as "AV", "AW", "TA" and "YA" are set closer than their letters' widths.
  await page.getByLabel("Name on the cards").fill("Away Travel Avava Wavy Tower");
  await expect(page.locator("#card-list article svg").nth(1)).toContainText("AWAY TRAVEL AVAVA WAVY TOWER");
  expect(await layoutProblems(page)).toEqual([]);
});

test("a card downloads as a PNG of 1080 by 1080 with the card's colors", async ({ page }) => {
  await loadSample(page, "CJA", 15);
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
  await loadSample(page, "CJA", 15);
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

test("a card's PNG is kept for one draw: the same bytes twice, and new bytes after a redraw", async ({ page }) => {
  await loadSample(page, "CJA", CJA_CARDS.length);
  // No late redraw with the page's fonts may drop the kept PNG between the steps below.
  await cardsInPageFonts(page);
  const card = page.getByRole("article", { name: "Vintage award", exact: true });
  const download = async () => {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      card.getByRole("button", { name: "Download Vintage award as PNG" }).click(),
    ]);
    return saved(file);
  };
  const first = await download();
  const again = await download();
  expect(again.equals(first)).toBe(true);
  // Hiding the name draws the cards again, so the kept PNG, which shows the name, is dropped.
  await card.getByRole("button", { name: "Hide name", pressed: false }).click();
  const hidden = await download();
  expect(isPng(hidden)).toBe(true);
  expect(hidden.equals(first)).toBe(false);
});

test("a single PNG that is made after the cards were drawn again is not saved", async ({ page }) => {
  await holdPng(page);
  await loadSample(page, "CJA", CJA_CARDS.length);
  // No late redraw with the page's fonts may drop the kept PNG between the steps below.
  await cardsInPageFonts(page);
  const downloads: Download[] = [];
  page.on("download", (file) => downloads.push(file));
  const card = page.getByRole("article", { name: "Vintage award", exact: true });
  const png = card.getByRole("button", { name: "Download Vintage award as PNG" });
  await png.click();
  // The held PNG shows the name. The image on the page now hides it.
  await card.getByRole("button", { name: "Hide name", pressed: false }).click();
  await expect(card.getByRole("button", { name: "Hide name", pressed: true })).toBeVisible();
  await releasePng(page);
  // Once the page has the PNG's bytes, it decides before the test can look.
  await expect.poll(async () => pngsRead(page)).toBe(1);
  // Two downloads of the image shown now. Had the held one been saved, it would have come first.
  await png.click();
  await expect.poll(() => downloads.length, MAKING_PNG).toBeGreaterThanOrEqual(1);
  await png.click();
  await expect.poll(() => downloads.length, MAKING_PNG).toBeGreaterThanOrEqual(2);
  const [first, second] = await Promise.all(downloads.slice(0, 2).map(saved));
  expect(first?.equals(second ?? Buffer.alloc(0))).toBe(true);
  expect(downloads).toHaveLength(2);
});

test("while Download all runs, the controls of the cards are off, and come back after", async ({ page }) => {
  await holdPng(page);
  await loadSample(page, "CJA", CJA_CARDS.length);
  const card = page.getByRole("article", { name: "Vintage award", exact: true });
  const controls = [
    card.getByRole("button", { name: "Hide name" }),
    card.getByRole("button", { name: "Download Vintage award as PNG" }),
    page.getByLabel("Year", { exact: true }),
    page.getByLabel("Shape", { exact: true }),
    page.getByLabel("Name on the cards"),
    page.locator("#names-switch"),
  ];
  const all = page.getByRole("button", { name: "Download all as PNG" });
  const arrived = page.waitForEvent("download");
  await all.focus();
  await page.keyboard.press("Enter");
  for (const control of controls) await expect(control).toBeDisabled();
  await releasePng(page);
  const download = await arrived;
  expect(download.suggestedFilename()).toBe(`sdr-wrapped-${cja.year}.zip`);
  for (const control of controls) await expect(control).toBeEnabled();
  await expect(all).toBeFocused();
});

test("Download all as PNG gives one archive with every image", async ({ page }) => {
  await loadSample(page, "AA", 10);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download all as PNG" }).click()]);
  expect(download.suggestedFilename()).toBe(`sdr-wrapped-${aa.year}.zip`);

  const files = readZip(await saved(download));
  expect([...files.keys()]).toEqual([
    `sdr-wrapped-${aa.year}-1-year-in-numbers.png`,
    `sdr-wrapped-${aa.year}-2-busiest-month.png`,
    `sdr-wrapped-${aa.year}-3-busiest-day.png`,
    `sdr-wrapped-${aa.year}-4-top-builders.png`,
    `sdr-wrapped-${aa.year}-5-vintage.png`,
    `sdr-wrapped-${aa.year}-6-naming-style.png`,
    `sdr-wrapped-${aa.year}-7-top-tags.png`,
    `sdr-wrapped-${aa.year}-8-family-grew.png`,
    `sdr-wrapped-${aa.year}-9-archetype.png`,
    `sdr-wrapped-${aa.year}-summary.png`,
  ]);
  for (const [name, bytes] of files) {
    expect(isPng(bytes), name).toBe(true);
    const picture = readPng(bytes);
    expect([picture.width, picture.height], name).toEqual([1080, 1080]);
  }
  await expect(page.locator("#status")).toHaveText("Done. 10 images saved in one file.");
});

test("no file name and no image holds an ID or an owner", async ({ page }) => {
  await loadSample(page, "AA", 10);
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

test("the busiest day draws the year day by day, a square for each day the files know, and says so in its words", async ({ page }) => {
  await loadSample(page, "CJA", 15);
  const card = page.getByRole("article", { name: "Busiest day", exact: true });
  // The squares are the small shapes. The rule above the favorite weekday is as wide as the card.
  const squares = await card
    .locator("svg path")
    .evaluateAll((paths) =>
      paths.filter((path) => (path as SVGGraphicsElement).getBBox().width < 20).map((path) => path.getAttribute("fill")),
    );
  const last = new Date(cja.snapshotTimes.at(-1));
  const known = (Date.UTC(cja.year, last.getUTCMonth(), last.getUTCDate()) - Date.UTC(cja.year, 0, 1)) / 86_400_000 + 1;
  expect(squares).toHaveLength(known);
  // Each square is in the color of its level: none, or one of the four.
  for (const fill of new Set(squares)) expect(["#2E3648", "#5C6F41", "#809A4E", "#A4C65C", COLORS.lime]).toContain(fill);
  expect(squares).toContain(COLORS.lime);
  const end = last.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  await expect(card.locator("p")).toContainText([
    `Each square is a day of ${cja.year}. A brighter square had more creates and edits. The files end on ${end}.`,
  ]);
});
