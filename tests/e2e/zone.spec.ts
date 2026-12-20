/** The time zone the cards cut days, months and years in. Every count comes from fixtures/expected.json. */
import { readFile } from "node:fs/promises";
import type { Download, Page } from "@playwright/test";
import { chooseFiles, expected, fixture, fixtureText } from "./helpers/files.ts";
import { cardsInPageFonts } from "./helpers/fonts.ts";
import { holdPng, releasePng } from "./helpers/hold-png.ts";
import { layoutProblems } from "./helpers/layout.ts";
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

/** The grid's line: the files end on the day of the last snapshot in the zone, from the time planted for it. */
function gridLine(snapshotTimes: readonly string[], zone: string): string {
  const end = new Date(snapshotTimes.at(-1) ?? "").toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: zone });
  return `Each square is a day of ${cja.year}. A brighter square had more creates and edits. The files end on ${end}.`;
}

function busiestDayLines(
  day: { day: string; weekday: string; count: number },
  favorite: { weekday: string; count: number },
  families: string,
  zone: string,
  snapshotTimes: readonly string[],
): string[] {
  return [
    "Your busiest day was",
    dayName(day.day),
    `A ${day.weekday}, with ${day.count} creates and edits.`,
    gridLine(snapshotTimes, zone),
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

  test("the select starts on UTC with the computer's zone second, and the busiest day is cut in UTC, then there", async ({ page }) => {
    await page.goto("./");
    for (const { button, counts, cards, families } of SAMPLES) {
      await loadSample(page, button, cards);
      const select = zoneSelect(page);
      await expect(select).toHaveValue("UTC");
      expect(await select.locator("option").evaluateAll((options) => options.slice(0, 2).map((option) => option.textContent))).toEqual([
        "UTC",
        ZONED,
      ]);
      const utcDay = { day: counts.busiestDay.date, weekday: counts.busiestDay.weekday, count: counts.busiestDay.count };
      expect(await busiestDay(page)).toEqual(busiestDayLines(utcDay, counts.favoriteWeekday, families, "UTC", counts.snapshotTimes));

      await select.focus();
      await select.selectOption(ZONED);
      await expect
        .poll(() => busiestDay(page))
        .toEqual(busiestDayLines(counts.zoned.busiestDay, counts.zoned.favoriteWeekday, families, ZONED, counts.snapshotTimes));
      await expect(select).toBeFocused();
      await expect(select).toHaveValue(ZONED);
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
    // No late redraw with the page's fonts may drop the kept PNG between the steps below.
    await cardsInPageFonts(page);
    const card = page.getByRole("article", { name: "Busiest day", exact: true });
    const download = async () => {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        card.getByRole("button", { name: "Download Busiest day as PNG" }).click(),
      ]);
      return saved(file);
    };
    const utc = await download();

    await zoneSelect(page).selectOption(ZONED);
    const { zoned } = cja;
    await expect(card.locator("p").nth(1)).toHaveText(dayName(zoned.busiestDay.day));
    const inZone = await download();
    expect(inZone.equals(utc)).toBe(false);

    await card.getByRole("button", { name: "Copy alt text for Busiest day" }).click();
    await expect
      .poll(() => page.evaluate(() => (globalThis as unknown as { copiedTexts: string[] }).copiedTexts))
      .toEqual([
        `Your busiest day was ${dayName(zoned.busiestDay.day)}. A ${zoned.busiestDay.weekday}, with ${zoned.busiestDay.count} creates and edits. ` +
          `${gridLine(cja.snapshotTimes, ZONED)} ` +
          `Your favorite weekday. ${zoned.favoriteWeekday.weekday}s: ${zoned.favoriteWeekday.count} creates and edits.`,
      ]);

    const [archive] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download all as PNG" }).click()]);
    const files = readZip(await saved(archive));
    expect(files.get(`sdr-wrapped-${cja.year}-3-busiest-day.png`)?.equals(inZone)).toBe(true);
  });

  test("Start over forgets the zone, and the sample starts on UTC again", async ({ page }) => {
    await page.goto("./");
    await loadSample(page, "CJA", 15);
    await zoneSelect(page).selectOption(ZONED);
    await expect(zoneSelect(page)).toHaveValue(ZONED);
    await page.getByRole("button", { name: "Start over" }).click();
    await expect(page.locator("#cards")).toBeHidden();
    await loadSample(page, "CJA", 15);
    await expect(zoneSelect(page)).toHaveValue("UTC");
    expect((await busiestDay(page))[1]).toBe(cja.busiestDay.name);
  });

  test("a browser with no list of zones offers UTC and the computer's zone, and the cards draw", async ({ page }) => {
    await page.addInitScript(() => {
      Reflect.deleteProperty(Intl, "supportedValuesOf");
    });
    await page.goto("./");
    await loadSample(page, "CJA", 15);
    await expect(zoneSelect(page).locator("option")).toHaveText(["UTC", ZONED]);
    await expect(zoneSelect(page)).toHaveValue("UTC");
    await zoneSelect(page).selectOption(ZONED);
    await expect.poll(async () => (await busiestDay(page)).at(-1)).toMatch(new RegExp(` Days in ${ZONED}\\.$`));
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
    await expect(zoneSelect(page)).toHaveValue("UTC");
    await expect(year).toHaveValue("2026");
    await expect(page.locator("#year")).toHaveText("2026");
    await expect(page.locator("#chips")).toContainText("1 snapshot, Jan 2026");
    await expect(page.locator("#files .file-detail")).toHaveText(/^Data view snapshot, Jan 1, 2026\./);

    await zoneSelect(page).selectOption("America/Los_Angeles");
    await expect(year).toHaveValue("2025");
    await expect(year.locator("option")).not.toContainText(["2026"]);
    await expect(page.locator("#year")).toHaveText("2025");
    await expect(page.locator("#card-list article").first()).toBeVisible();
    await expect(page.locator("#chips")).toContainText("1 snapshot, Dec 2025");
    await expect(page.locator("#files .file-detail")).toHaveText(/^Data view snapshot, Dec 31, 2025\./);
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

/** A made-up data view of one snapshot taken at 20:00 UTC on March 31, which is April 1 east of UTC. */
function lateInMarch(id: string): { name: string; text: string } {
  return {
    name: `${id}.json`,
    text: JSON.stringify({
      metadata: {
        "Generated Date & timestamp and timezone": "2026-03-31T20:00:00Z",
        "Data View ID": id,
        "Data View Name": "Made-up data view",
      },
      metrics: [{ id: "metrics/made_up_orders", name: "Orders" }],
      dimensions: [{ id: "variables/made_up_page", name: "Page" }],
    }),
  };
}

test.describe("a mixed set on a computer east of UTC", () => {
  test.use({ timezoneId: ZONED });

  test("writes the days of its file list in UTC, where the select starts", async ({ page }) => {
    await page.goto("./");
    await chooseFiles(page, [lateInMarch("dv_made_up_one"), lateInMarch("dv_made_up_two")]);
    await expect(page.locator("#problem")).toBeVisible();
    await expect(page.locator("#files .file-detail")).toHaveText([
      /^Data view snapshot, Mar 31, 2026\./,
      /^Data view snapshot, Mar 31, 2026\./,
    ]);
  });
});

test("with the real fonts, the busiest day names the longest zone whole, with days as written, inside its margin", async ({ page }) => {
  // The longest zones a browser lists have 30 characters, e.g., "America/Argentina/Rio_Gallegos". Any of them will do: the point is the width.
  const LONGEST = 30;
  // Two segments and two calculated metrics made on one day, each at a time the file gives no zone for.
  const AT = "2026-09-14 03:00:00";
  const segment = (id: string) => ({ segment_id: id, segment_name: `Made-up segment ${id}`, created: AT, modified: AT });
  const metric = (id: string) => ({ metric_id: id, metric_name: `Made-up metric ${id}`, created: AT, modified: AT });
  const madeUp = {
    name: "made-up.json",
    text: JSON.stringify({
      metadata: {
        "Generated Date & timestamp and timezone": "2026-09-30 12:00:00",
        "Data View ID": "dv_made_up",
        "Data View Name": "Made-up data view",
      },
      metrics: [{ id: "metrics/made_up_orders", name: "Orders" }],
      dimensions: [{ id: "variables/made_up_page", name: "Page" }],
      segments: { segments: [segment("s_made_up_1"), segment("s_made_up_2")] },
      calculated_metrics: { metrics: [metric("cm_made_up_1"), metric("cm_made_up_2")] },
    }),
  };
  await page.goto("./");
  await chooseFiles(page, [madeUp]);
  const options = await zoneSelect(page).locator("option").allTextContents();
  const ZONE = options.find((zone) => zone.length >= LONGEST) ?? "";
  expect(ZONE, `a zone of ${LONGEST} characters or more in the select`).not.toBe("");
  await zoneSelect(page).selectOption(ZONE);
  await cardsInPageFonts(page);
  const card = page.getByRole("article", { name: "Busiest day", exact: true });
  const sentence = `Days in ${ZONE} or as written.`;
  await expect(card.locator("p").last()).toHaveText(`Segments and calculated metrics, by created and modified dates. ${sentence}`);
  // The footnote's lines as the page draws them, joined, end with the whole sentence, just before the credit.
  const drawn = (await card.locator("svg text").allTextContents()).join(" ");
  expect(drawn).toContain(`${sentence} Made with sdr-wrapped`);
  expect(await layoutProblems(page)).toEqual([]);
});

test("a CJA file with the AA sample's ID is another implementation, so the zone and the shape start again", async ({ page }) => {
  await page.goto("./");
  await loadSample(page, "AA", 10);
  await zoneSelect(page).selectOption(ZONED);
  await page.getByLabel("Shape", { exact: true }).selectOption("story");
  // A made-up data view that has the AA sample's report suite ID as its own.
  const text = fixtureText("cja", "cja-sdr-2026-01.json").replaceAll(cja.implementation.id, aa.implementation.id);
  await chooseFiles(page, [{ name: "same-id.json", text }]);
  await expect(page.locator("#chips > *").nth(1)).toHaveText(cja.implementation.name);
  await expect(zoneSelect(page)).toHaveValue("UTC");
  await expect(page.getByLabel("Shape", { exact: true })).toHaveValue("square");
});

test("more files of the same implementation keep the zone and the shape chosen, and the cards drawn in them", async ({ page }) => {
  await page.goto("./");
  const months = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11"].map((month) =>
    fixture("cja", `cja-sdr-2026-${month}.json`),
  );
  await chooseFiles(page, months);
  await expect(page.locator("#chips > *").nth(2)).toHaveText("11 snapshots, Jan to Nov");
  await zoneSelect(page).selectOption(ZONED);
  await page.getByLabel("Shape", { exact: true }).selectOption("story");
  const footnote = page.getByRole("article", { name: "Busiest day", exact: true }).locator("p").last();
  await expect(footnote).toContainText(`Days in ${ZONED}.`);

  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-12.json")]);
  await expect(page.locator("#chips > *").nth(2)).toHaveText("12 snapshots, Jan to Dec");
  await expect(zoneSelect(page)).toHaveValue(ZONED);
  await expect(page.getByLabel("Shape", { exact: true })).toHaveValue("story");
  await expect(footnote).toContainText(`Days in ${ZONED}.`);
  const boxes = await page.locator("#card-list article svg").evaluateAll((list) => list.map((svg) => svg.getAttribute("viewBox")));
  expect(boxes).not.toHaveLength(0);
  expect(new Set(boxes)).toEqual(new Set(["0 0 1080 1920"]));
});
