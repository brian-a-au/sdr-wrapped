/** The time zone the cards cut days, months and years in. Every count comes from fixtures/expected.json. */
import { readFile } from "node:fs/promises";
import type { Download, Page } from "@playwright/test";
import { chooseFiles, expected } from "./helpers/files.ts";
import { holdPng, releasePng } from "./helpers/hold-png.ts";
import { readZip } from "./helpers/png.ts";
import { expect, test } from "./helpers/test.ts";

const { cja, aa } = expected;
/** The zone the script planted the sample's days in, where they move from their UTC days. */
const ZONED: string = cja.zoned.zone;
const SAMPLES = [
  { button: "AA", counts: aa, cards: 10, families: "Segments" },
  { button: "CJA", counts: cja, cards: 15, families: "Segments and calculated metrics" },
] as const;

async function loadSample(page: Page, sample: "AA" | "CJA", cards: number): Promise<void> {
  await page.getByRole("button", { name: `Try with sample ${sample} SDR data` }).click();
  await expect(page.locator("#card-list article svg")).toHaveCount(cards);
}

function zoneSelect(page: Page) {
  return page.getByLabel("Time zone", { exact: true });
}

/** A day of expected.json, e.g., "2026-10-15", as the card names it, e.g., "October 15". */
function dayName(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
}

/** The lines of the busiest day card, as a screen reader gets them. */
async function busiestDay(page: Page): Promise<string[]> {
  return page.getByRole("article", { name: "Busiest day", exact: true }).locator("p").allTextContents();
}

function busiestDayLines(
  day: { day: string; weekday: string; count: number },
  favorite: { weekday: string; count: number },
  families: string,
  zone: string,
): string[] {
  return [
    "Your busiest day was",
    dayName(day.day),
    `A ${day.weekday}, with ${day.count} creates and edits.`,
    "Your favorite weekday",
    `${favorite.weekday}s: ${favorite.count} creates and edits`,
    `${families}, by created and modified dates. Days in ${zone}.`,
  ];
}

async function saved(download: Download): Promise<Buffer> {
  return readFile(await download.path());
}

test.describe("on a computer in the planted zone", () => {
  test.use({ timezoneId: ZONED });

  test("the select starts on the computer's zone, and the busiest day is cut there, then in UTC", async ({ page }) => {
    await page.goto("./");
    for (const { button, counts, cards, families } of SAMPLES) {
      await loadSample(page, button, cards);
      const select = zoneSelect(page);
      await expect(select).toHaveValue(ZONED);
      expect(await busiestDay(page)).toEqual(busiestDayLines(counts.zoned.busiestDay, counts.zoned.favoriteWeekday, families, ZONED));

      await select.focus();
      await select.selectOption("UTC");
      const utcDay = { day: counts.busiestDay.date, weekday: counts.busiestDay.weekday, count: counts.busiestDay.count };
      await expect.poll(() => busiestDay(page)).toEqual(busiestDayLines(utcDay, counts.favoriteWeekday, families, "UTC"));
      await expect(select).toBeFocused();
      await expect(select).toHaveValue("UTC");
    }
  });

  test("after a change of zone, the PNG, the alt text and the archive are those of the cards shown", async ({ page }) => {
    // A recorder in place of the clipboard's writeText. The page never reads the clipboard.
    await page.addInitScript(() => {
      const texts: string[] = [];
      Object.assign(globalThis, { copiedTexts: texts });
      Object.defineProperty(navigator.clipboard, "writeText", { value: async (text: string) => void texts.push(text) });
    });
    await page.goto("./");
    await loadSample(page, "CJA", 15);
    const card = page.getByRole("article", { name: "Busiest day", exact: true });
    const download = async () => {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        card.getByRole("button", { name: "Download Busiest day as PNG" }).click(),
      ]);
      return saved(file);
    };
    const zoned = await download();

    await zoneSelect(page).selectOption("UTC");
    await expect(card.locator("p").nth(1)).toHaveText(cja.busiestDay.name);
    const utc = await download();
    expect(utc.equals(zoned)).toBe(false);

    await card.getByRole("button", { name: "Copy alt text for Busiest day" }).click();
    await expect
      .poll(() => page.evaluate(() => (globalThis as unknown as { copiedTexts: string[] }).copiedTexts))
      .toEqual([
        `Your busiest day was ${cja.busiestDay.name}. A ${cja.busiestDay.weekday}, with ${cja.busiestDay.count} creates and edits. ` +
          `Your favorite weekday. ${cja.favoriteWeekday.weekday}s: ${cja.favoriteWeekday.count} creates and edits.`,
      ]);

    const [archive] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download all as PNG" }).click()]);
    const files = readZip(await saved(archive));
    expect(files.get(`sdr-wrapped-${cja.year}-3-busiest-day.png`)?.equals(utc)).toBe(true);
  });

  test("Start over forgets the zone, and the sample starts on the computer's zone again", async ({ page }) => {
    await page.goto("./");
    await loadSample(page, "CJA", 15);
    await zoneSelect(page).selectOption("UTC");
    await expect(zoneSelect(page)).toHaveValue("UTC");
    await page.getByRole("button", { name: "Start over" }).click();
    await expect(page.locator("#cards")).toBeHidden();
    await loadSample(page, "CJA", 15);
    await expect(zoneSelect(page)).toHaveValue(ZONED);
    expect((await busiestDay(page))[1]).toBe(dayName(cja.zoned.busiestDay.day));
  });

  test("a browser with no list of zones offers UTC and the computer's zone, and the cards draw", async ({ page }) => {
    await page.addInitScript(() => {
      Reflect.deleteProperty(Intl, "supportedValuesOf");
    });
    await page.goto("./");
    await loadSample(page, "CJA", 15);
    await expect(zoneSelect(page).locator("option")).toHaveText(["UTC", ZONED]);
    await expect(zoneSelect(page)).toHaveValue(ZONED);
    expect((await busiestDay(page)).at(-1)).toMatch(new RegExp(` Days in ${ZONED}\\.$`));
  });
});

test.describe("on a computer in Los Angeles", () => {
  test.use({ timezoneId: "America/Los_Angeles" });

  /** A made-up data view whose snapshot and only changes are at 03:00 on January 1 in UTC, the evening of December 31 in Los Angeles. */
  const AT = "2026-01-01T03:00:00.000Z";
  const segment = (id: string) => ({ segment_id: id, segment_name: `Made-up segment ${id}`, created: AT, modified: AT });
  const madeUp = {
    name: "made-up.json",
    text: JSON.stringify({
      metadata: { "Generated Date & timestamp and timezone": AT, "Data View ID": "dv_made_up", "Data View Name": "Made-up data view" },
      metrics: [{ id: "metrics/made_up_orders", name: "Orders" }],
      dimensions: [{ id: "variables/made_up_page", name: "Page" }],
      segments: { segments: [segment("s_made_up_1"), segment("s_made_up_2")] },
    }),
  };

  test("a change on New Year's Eve in the zone is a change of that year, and the file list says its day there", async ({ page }) => {
    await page.goto("./");
    await chooseFiles(page, [madeUp]);
    const year = page.getByLabel("Year", { exact: true });
    await expect(zoneSelect(page)).toHaveValue("America/Los_Angeles");
    await expect(year).toHaveValue("2025");
    await expect(year.locator("option")).not.toContainText(["2026"]);
    await expect(page.locator("#year")).toHaveText("2025");
    await expect(page.locator("#card-list article").first()).toBeVisible();
    await expect(page.locator("#chips")).toContainText("1 snapshot, Dec 2025");
    await expect(page.locator("#files .file-detail")).toHaveText(/^Data view snapshot, Dec 31, 2025\./);

    await zoneSelect(page).selectOption("UTC");
    await expect(year).toHaveValue("2026");
    await expect(page.locator("#year")).toHaveText("2026");
    await expect(page.locator("#chips")).toContainText("1 snapshot, Jan 2026");
    await expect(page.locator("#files .file-detail")).toHaveText(/^Data view snapshot, Jan 1, 2026\./);
  });
});

test("the select is off while Download all runs, and on again after", async ({ page }) => {
  await holdPng(page);
  await page.goto("./");
  await loadSample(page, "AA", 10);
  const select = zoneSelect(page);
  await expect(select).toHaveValue("UTC");
  const arrived = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download all as PNG" }).click();
  await expect(select).toBeDisabled();
  await releasePng(page);
  await arrived;
  await expect(select).toBeEnabled();
});
