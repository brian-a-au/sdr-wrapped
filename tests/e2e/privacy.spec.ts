/**
 * What the person chooses before sharing: the year, the name on the cards, builders by name,
 * and the name of a component on a card. Names are off until the person turns them on, and
 * nothing they choose is stored.
 */
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { chooseFiles, expected, fixture, fixtureText } from "./helpers/files.ts";
import { expect, test } from "./helpers/test.ts";

const { cja, aa } = expected;
// Only the top five are ever shown, by name or as "Builder 1" to "Builder 5".
const BUILDERS: string[] = cja.builders.slice(0, 5).map((builder: { name: string }) => builder.name);
const NOT_SHOWN: string[] = cja.builders.slice(5).map((builder: { name: string }) => builder.name);

async function loadSample(page: Page, sample: "CJA" | "AA", cards: number): Promise<void> {
  await page.goto("./");
  await page.getByRole("button", { name: `Try with sample ${sample} SDR data` }).click();
  await expect(page.locator("#card-list article svg")).toHaveCount(cards);
}

/** The words drawn on one card's image. */
async function drawn(page: Page, name: string): Promise<string> {
  const lines = await page.getByRole("article", { name, exact: true }).locator("svg text").allTextContents();
  return lines.join(" ");
}

/** The words drawn on every image. */
async function everyImage(page: Page): Promise<string> {
  return (await page.locator("#card-list article svg text").allTextContents()).join(" ");
}

async function png(page: Page, card: string): Promise<Buffer> {
  return (await pngFile(page, card)).bytes;
}

/** A card's PNG, and the name the download gives it. */
async function pngFile(page: Page, card: string): Promise<{ bytes: Buffer; name: string }> {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: `Download ${card} as PNG` }).click(),
  ]);
  return { bytes: await readFile(await download.path()), name: download.suggestedFilename() };
}

test("builders are shown by name only after the person turns names on, and the image changes with the switch", async ({ page }) => {
  await loadSample(page, "CJA", 15);
  const names = page.locator("#names-switch");
  await expect(names).toBeVisible();
  await expect(names).toHaveAttribute("aria-pressed", "false");
  await expect(names).toHaveText("Show names");
  for (const builder of cja.builders) await expect(page.locator("body")).not.toContainText(builder.name);
  const hiddenPicture = await png(page, "Top builders");

  await names.click();
  await expect(names).toHaveAttribute("aria-pressed", "true");
  await expect(names).toHaveText("Show names");
  const builders = await drawn(page, "Top builders");
  for (const name of BUILDERS) expect(builders).toContain(name);
  expect(builders).not.toContain("Builder 1");
  expect(builders).not.toContain("Names hidden.");
  expect(await drawn(page, "Summary")).toContain(BUILDERS[0]);
  // The words for a screen reader, which the alt text is made from, say the same as the image.
  const lines = await page.getByRole("article", { name: "Top builders" }).locator("p").allTextContents();
  expect(lines.slice(1, 6)).toEqual(
    cja.builders
      .slice(0, 5)
      .map((builder: { name: string; created: number }, index: number) => `${index + 1}. ${builder.name}, ${builder.created} created`),
  );
  // Only the top five are ever shown, and the download is the image on the page.
  const everyLine = (await page.locator("#card-list article p").allTextContents()).join(" ");
  for (const name of NOT_SHOWN) {
    expect(await everyImage(page)).not.toContain(name);
    expect(everyLine).not.toContain(name);
  }
  const named = await pngFile(page, "Top builders");
  expect(named.bytes.equals(hiddenPicture)).toBe(false);
  for (const name of [...BUILDERS, ...NOT_SHOWN]) {
    expect(named.name).not.toContain(name);
    expect(named.name).not.toContain(name.split(" ")[0]);
  }

  await names.click();
  await expect(names).toHaveText("Show names");
  for (const builder of cja.builders) await expect(page.locator("body")).not.toContainText(builder.name);
  expect((await png(page, "Top builders")).equals(hiddenPicture)).toBe(true);
});

test("an AA year has no names switch, since its owners are numbers", async ({ page }) => {
  await loadSample(page, "AA", 10);
  await expect(page.locator("#names-switch")).toBeHidden();
  for (const builder of aa.builders) await expect(page.locator("body")).not.toContainText(builder.ownerId);
  // The other choices are there.
  await expect(page.getByLabel("Name on the cards")).toHaveValue(aa.implementation.name);
  await expect(page.getByRole("button", { name: "Hide name" })).toHaveCount(2);
});

test("each card that shows a component's name has a switch that hides it", async ({ page }) => {
  await loadSample(page, "CJA", 15);
  await expect(page.getByRole("button", { name: "Hide name" })).toHaveCount(4);
  const shown = {
    "Vintage award": cja.oldest.name,
    "Most complex": cja.mostComplex.name,
    "Most shared": cja.shared.top.name,
    "The family grew": cja.fields.newest[0],
  };

  for (const [card, name] of Object.entries(shown)) {
    const article = page.getByRole("article", { name: card, exact: true });
    expect(await drawn(page, card)).toContain(String(name).split(" ")[0]);
    await expect(article.locator(".visually-hidden")).toContainText(name);

    await article.getByRole("button", { name: "Hide name", pressed: false }).click();
    // The words stay the same, and only the state says the switch is on.
    const hidden = article.getByRole("button", { name: "Hide name", pressed: true });
    await expect(hidden).toHaveAttribute("aria-pressed", "true");
    // The cards were drawn again, and the keyboard is still on the switch.
    await expect(hidden).toBeFocused();
    await expect(article.locator(".visually-hidden")).not.toContainText(name);
    expect(await drawn(page, card)).not.toContain(String(name).split(" ")[0]);
  }
  // Every switch is on: no component name is left on the page.
  await expect(page.getByRole("button", { name: "Hide name", pressed: false })).toHaveCount(0);
  for (const name of [cja.oldest.name, cja.mostComplex.name, cja.shared.top.name, ...cja.fields.newest])
    await expect(page.locator("#cards")).not.toContainText(name);
  expect(await drawn(page, "The family grew")).toContain("added during the year");
  expect(await drawn(page, "The family grew")).not.toContain("newest");
  expect(await drawn(page, "Vintage award")).toContain("SEGMENT");

  // One switch back off shows that card's name again, and no other.
  await page.getByRole("article", { name: "Vintage award" }).getByRole("button", { name: "Hide name", pressed: true }).click();
  await expect(page.getByRole("article", { name: "Vintage award" }).locator(".visually-hidden")).toContainText(cja.oldest.name);
  await expect(page.locator("#cards")).not.toContainText(cja.mostComplex.name);
});

test("the name on the cards can be changed, and an empty field gives the name from the files", async ({ page }) => {
  await loadSample(page, "CJA", 15);
  const field = page.getByLabel("Name on the cards");
  await expect(field).toHaveValue(cja.implementation.name);
  await expect(field).toHaveAttribute("maxlength", "60");

  await field.fill("Our CJA");
  await expect(page.locator("#card-list article svg")).toHaveCount(15);
  const headers = await page
    .locator("#card-list article svg")
    .evaluateAll((images) => images.map((image) => image.querySelectorAll("text")[1]?.textContent));
  expect(headers.slice(1)).toEqual(Array.from({ length: 14 }, () => "OUR CJA"));
  expect((await drawn(page, "Summary")).replaceAll(/\s+/g, " ")).toContain(`Our CJA, ${cja.year}`);
  expect(await everyImage(page)).not.toContain(cja.implementation.name);
  expect((await everyImage(page)).toUpperCase()).not.toContain(cja.implementation.name.toUpperCase());

  await field.fill("   ");
  expect(await drawn(page, "Your year in numbers")).toContain(cja.implementation.name.toUpperCase());

  // What the person types is shown as text, never run.
  await field.fill(`<img src=x onerror="document.title='run'">`);
  expect(await drawn(page, "Summary")).toContain("<img");
  await expect(page.locator("#loaded").locator("img, script")).toHaveCount(0);
  await expect(page).toHaveTitle("sdr-wrapped");
});

test("a name field the person has not touched follows the files", async ({ page }) => {
  await page.goto("./");
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-11.json")]);
  await expect(page.getByLabel("Name on the cards")).toHaveValue(cja.implementation.name);

  // The December snapshot of the same data view, after somebody gave the data view a new name.
  const renamed = JSON.parse(fixtureText("cja", "cja-sdr-2026-12.json")) as { metadata: Record<string, string> };
  renamed.metadata["Data View Name"] = "Sample data view, renamed";
  await chooseFiles(page, [{ name: "december.json", text: JSON.stringify(renamed) }]);
  await expect(page.locator("#files .file")).toHaveCount(2);
  await expect(page.getByLabel("Name on the cards")).toHaveValue("Sample data view, renamed");
  expect(await drawn(page, "Your year in numbers")).toContain("SAMPLE DATA VIEW, RENAMED");
});

test("when the newest year has no cards, the page starts on the newest year that has them", async ({ page }) => {
  // The December sample, and a copy taken in the next January with every list empty, so that year has no card.
  const december = fixtureText("cja", "cja-sdr-2026-12.json");
  const empty = JSON.parse(december) as Record<string, unknown> & { metadata: Record<string, string> };
  empty.metadata["Generated Date & timestamp and timezone"] = `${cja.year + 1}-01-05 06:00:00 PST`;
  for (const key of ["metrics", "dimensions"]) empty[key] = [];
  for (const key of ["segments", "calculated_metrics", "derived_fields"]) delete empty[key];
  await page.goto("./");
  await chooseFiles(page, [
    { name: "december.json", text: december },
    { name: "empty.json", text: JSON.stringify(empty) },
  ]);
  await expect(page.locator("#files .file")).toHaveCount(2);
  await expect(page.getByLabel("Year", { exact: true })).toHaveValue(String(cja.year));
  await expect(page.locator("#cards")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Your ${cja.year} implementation`);
});

test("the year can be changed to another year the files know about", async ({ page }) => {
  await loadSample(page, "CJA", 15);
  const year = page.getByLabel("Year", { exact: true });
  await expect(year).toHaveValue(String(cja.year));
  expect(await year.locator("option").allTextContents()).toEqual([String(cja.year), String(cja.year - 1)]);

  await year.selectOption(String(cja.year - 1));
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Your ${cja.year - 1} implementation`);
  await expect(page.locator("#cards-note")).toContainText(`for ${cja.year - 1}.`);
  const names = await page.locator("#card-list article h3").allTextContents();
  // No snapshot was taken that year, so the cards that compare files are not there.
  expect(names).not.toContain("The family grew");
  expect(names).not.toContain("Glow-up");
  expect(names).toContain("Your year in numbers");
  expect(await drawn(page, "Your year in numbers")).toContain(`SDR WRAPPED ${cja.year - 1}`);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download Summary as PNG" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`sdr-wrapped-${cja.year - 1}-summary.png`);

  await year.selectOption(String(cja.year));
  await expect(page.locator("#card-list article")).toHaveCount(15);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Your ${cja.year} implementation`);
});

test("what the person chose stays while they add files, and is gone with another implementation or Start over", async ({ page }) => {
  await loadSample(page, "CJA", 15);
  await page.locator("#names-switch").click();
  await page.getByLabel("Name on the cards").fill("Our CJA");
  await page.getByRole("article", { name: "Vintage award" }).getByRole("button", { name: "Hide name" }).click();

  // One more snapshot of the same data view, taken two days later.
  const more = JSON.parse(fixtureText("cja", "cja-sdr-2026-12.json")) as { metadata: Record<string, string> };
  more.metadata["Generated Date & timestamp and timezone"] = "2026-12-30 06:00:00 PST";
  await chooseFiles(page, [{ name: "mine.json", text: JSON.stringify(more) }]);
  await expect(page.locator("#files .file")).toHaveCount(cja.snapshots + cja.grades.files + 1);
  await expect(page.locator("#names-switch")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Name on the cards")).toHaveValue("Our CJA");
  expect(await drawn(page, "Top builders")).toContain(BUILDERS[0]);
  await expect(page.getByRole("button", { name: "Hide name", pressed: true })).toHaveCount(1);

  // A year the person picked stays too, when a file is added.
  await page.getByLabel("Year", { exact: true }).selectOption(String(cja.year - 1));
  await chooseFiles(page, [{ name: "notes.txt", text: "not a snapshot" }]);
  await expect(page.locator("#files .file")).toHaveCount(cja.snapshots + cja.grades.files + 2);
  await expect(page.getByLabel("Year", { exact: true })).toHaveValue(String(cja.year - 1));
  expect(await drawn(page, "Your year in numbers")).toContain(`SDR WRAPPED ${cja.year - 1}`);
  // The heading keeps the picked year too.
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Your ${cja.year - 1} implementation`);

  // Start over forgets every choice: names are off again.
  await page.getByRole("button", { name: "Start over" }).click();
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#card-list article")).toHaveCount(15);
  await expect(page.locator("#names-switch")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByLabel("Name on the cards")).toHaveValue(cja.implementation.name);
  await expect(page.getByRole("button", { name: "Hide name", pressed: true })).toHaveCount(0);
  for (const builder of cja.builders) await expect(page.locator("body")).not.toContainText(builder.name);

  // So does another implementation, loaded straight over this one.
  await page.locator("#names-switch").click();
  await page.getByLabel("Name on the cards").fill("Our CJA");
  await page.getByLabel("Year", { exact: true }).selectOption(String(cja.year - 1));
  await page.getByRole("article", { name: "Vintage award" }).getByRole("button", { name: "Hide name" }).click();
  await page.getByRole("button", { name: "Try with sample AA SDR data" }).click();
  await expect(page.locator("#card-list article")).toHaveCount(10);
  await expect(page.getByLabel("Name on the cards")).toHaveValue(aa.implementation.name);
  await expect(page.getByLabel("Year", { exact: true })).toHaveValue(String(aa.year));
  await expect(page.getByRole("button", { name: "Hide name", pressed: true })).toHaveCount(0);
  expect(await everyImage(page)).not.toContain("OUR CJA");
  // Back on the first one, names are off again.
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#card-list article")).toHaveCount(15);
  await expect(page.locator("#names-switch")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Hide name", pressed: true })).toHaveCount(0);
  for (const builder of cja.builders) await expect(page.locator("body")).not.toContainText(builder.name);
});

test("nothing the person chooses is stored, and a reload forgets it", async ({ page }) => {
  await loadSample(page, "CJA", 15);
  await page.locator("#names-switch").click();
  await page.getByLabel("Name on the cards").fill("Our CJA");
  await page.getByLabel("Year", { exact: true }).selectOption(String(cja.year - 1));
  expect(
    await page.evaluate(async () => ({
      local: localStorage.length,
      session: sessionStorage.length,
      cookie: document.cookie,
      databases: (await indexedDB.databases()).length,
    })),
  ).toEqual({ local: 0, session: 0, cookie: "", databases: 0 });

  await page.reload();
  await expect(page.locator("#cards")).toBeHidden();
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-12.json")]);
  await expect(page.locator("#card-list article")).toHaveCount(13);
  await expect(page.locator("#names-switch")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByLabel("Name on the cards")).toHaveValue(cja.implementation.name);
  await expect(page.getByLabel("Year", { exact: true })).toHaveValue(String(cja.year));
});

test("the controls can be used with the keyboard and fit a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await loadSample(page, "CJA", 15);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.locator("#names-switch").focus();
  await page.keyboard.press("Space");
  await expect(page.locator("#names-switch")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("article", { name: "Most complex" }).getByRole("button", { name: "Hide name" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("article", { name: "Most complex" }).getByRole("button", { name: "Hide name", pressed: true })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
