/** The player: the cards one at a time, large, in a dialog, with keys and the card's own buttons. */
import { readFile } from "node:fs/promises";
import type { Download, Page, Route } from "@playwright/test";
import { expected } from "./helpers/files.ts";
import { cardsInPageFonts } from "./helpers/fonts.ts";
import { holdPng, releasePng } from "./helpers/hold-png.ts";
import { expect, test } from "./helpers/test.ts";

const { cja } = expected;
// The vintage award's words, as the sample's oldest segment gives them.
const lastChanged = new Date(cja.oldest.lastChanged);
const changedOn = lastChanged.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const vintageAlt = `The vintage award goes to a segment. ${cja.oldest.name}. ${lastChanged.getUTCFullYear()}. Last changed ${changedOn}. Seven years without a single edit.`;

async function loadSample(page: Page, sample: "CJA" | "AA" = "CJA"): Promise<void> {
  await page.goto("./");
  await page.getByRole("button", { name: `Try with sample ${sample} SDR data` }).click();
  await expect(page.locator("#status")).toHaveText(/^Done\./);
}

/** The cards in the page's own list, top to bottom. The summary leads there. */
async function pageNames(page: Page): Promise<string[]> {
  return page.locator("#card-list article h3").allTextContents();
}

/** The order the player shows the cards in: the page's list, with the summary last. */
async function playerOrder(page: Page): Promise<string[]> {
  const names = await pageNames(page);
  return [...names.filter((name) => name !== "Summary"), "Summary"];
}

function player(page: Page) {
  return page.getByRole("dialog", { name: "Your cards, one at a time" });
}

/** The words drawn on an image, one line after another. A long name can take two lines. */
async function drawnText(image: ReturnType<Page["locator"]>): Promise<string> {
  return (await image.locator("text").allTextContents()).join(" ");
}

/** The name of the card the player shows. */
function shownName(page: Page) {
  return page.locator("#player-stage article h3");
}

async function openPlayer(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(player(page)).toBeVisible();
}

/** Moves the player on with "Next" until it shows the card with this name. */
async function goTo(page: Page, name: string): Promise<void> {
  const order = await playerOrder(page);
  const at = order.indexOf(name);
  expect(at).toBeGreaterThanOrEqual(0);
  for (let step = 0; step < at; step += 1) await page.locator("#player-next").click();
  await expect(shownName(page)).toHaveText(name);
  await expect(page.locator("#player-count")).toHaveText(`${at + 1} of ${order.length}`);
}

async function saved(download: Download): Promise<Buffer> {
  return readFile(await download.path());
}

test("Play opens the player on the first card that is not the summary, with a rail of one segment for each card", async ({ page }) => {
  await loadSample(page);
  const names = await pageNames(page);
  // The list is the one cards.spec.ts checks against the sample's planted counts.
  expect(names).toHaveLength(15);
  expect(names[0]).toBe("Summary");
  await expect(player(page)).toBeHidden();

  await openPlayer(page);
  await expect(shownName(page)).toHaveText(names[1] ?? "");
  await expect(page.locator("#player-count")).toHaveText(`1 of ${names.length}`);
  await expect(page.locator("#player-rail > *")).toHaveCount(names.length);
  await expect(page.locator("#player-rail > .is-full")).toHaveCount(1);
  await expect(page.locator("#player-next")).toBeFocused();
  // The card's words are there as text, as on the page.
  await expect(page.locator("#player-stage article p").first()).not.toHaveText("");
  // The page behind does not scroll.
  await expect(page.locator("html")).toHaveClass(/is-playing/);
  const scrolled = await page.evaluate(() => window.scrollY);
  await page.mouse.move(10, 360);
  await page.mouse.wheel(0, 600);
  // Give a scroll the time to happen, if it were to.
  await page.evaluate(() => new Promise(requestAnimationFrame));
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
});

test("Next visits every card in the page's order, with the summary last, and the rail fills as it goes", async ({ page }) => {
  await loadSample(page);
  const order = await playerOrder(page);
  await openPlayer(page);
  const previous = page.locator("#player-previous");
  const next = page.locator("#player-next");
  await expect(previous).toBeDisabled();
  const seen: string[] = [];
  for (const [index, name] of order.entries()) {
    await expect(page.locator("#player-count")).toHaveText(`${index + 1} of ${order.length}`);
    await expect(page.locator("#player-rail > .is-full")).toHaveCount(index + 1);
    await expect(shownName(page)).toHaveText(name);
    seen.push((await shownName(page).textContent()) ?? "");
    if (index < order.length - 1) await next.click();
  }
  expect(seen).toEqual(order);
  expect(seen.at(-1)).toBe("Summary");
  await expect(next).toBeDisabled();
  await expect(previous).toBeEnabled();
  await previous.click();
  await expect(shownName(page)).toHaveText(order.at(-2) ?? "");
});

test("the arrows and Space move, and Space on a button presses it and does not move", async ({ page }) => {
  await loadSample(page);
  const order = await playerOrder(page);
  await openPlayer(page);
  const count = page.locator("#player-count");
  await page.keyboard.press("ArrowRight");
  await expect(count).toHaveText(`2 of ${order.length}`);
  await page.keyboard.press("ArrowLeft");
  await expect(count).toHaveText(`1 of ${order.length}`);
  // The left arrow on the first card stays there.
  await page.keyboard.press("ArrowLeft");
  await expect(count).toHaveText(`1 of ${order.length}`);

  // With the focus on no button, Space moves.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press(" ");
  await expect(count).toHaveText(`2 of ${order.length}`);
  await expect(shownName(page)).toHaveText(order[1] ?? "");

  // On "PNG", Space saves the card's PNG and the player stays on the card.
  const png = page.locator("#player-stage").getByRole("button", { name: `Download ${order[1]} as PNG` });
  await png.focus();
  const [download] = await Promise.all([page.waitForEvent("download"), page.keyboard.press(" ")]);
  expect(download.suggestedFilename()).toBe(`sdr-wrapped-${cja.year}-2-busiest-month.png`);
  await expect(count).toHaveText(`2 of ${order.length}`);
  await expect(png).toBeFocused();
  // An arrow on "PNG" moves, and the focus goes from the card that left to "Next".
  await page.keyboard.press("ArrowRight");
  await expect(count).toHaveText(`3 of ${order.length}`);
  await expect(page.locator("#player-next")).toBeFocused();
});

for (const how of ["Escape", "Close", "a click on the ground"] as const) {
  test(`${how} closes the player, puts the focus on Play and empties the stage`, async ({ page }) => {
    await loadSample(page);
    await openPlayer(page);
    await page.locator("#player-next").click();
    await expect(page.locator("#player-stage article")).toHaveCount(1);
    // A click inside the frame, beside the buttons, does not close.
    await page.locator("#player-count").click();
    await expect(player(page)).toBeVisible();

    if (how === "Escape") await page.keyboard.press("Escape");
    else if (how === "Close") await page.getByRole("button", { name: "Close", exact: true }).click();
    else await page.mouse.click(10, 360);

    await expect(player(page)).toBeHidden();
    await expect(page.locator("#play")).toBeFocused();
    await expect(page.locator("#player-stage")).toBeEmpty();
    await expect(page.locator("html")).not.toHaveClass(/is-playing/);
    // It opens again on the first card.
    await openPlayer(page);
    await expect(page.locator("#player-count")).toHaveText(/^1 of /);
  });
}

test("while the player is open, no id is in the document twice, on any card", async ({ page }) => {
  await loadSample(page);
  const order = await playerOrder(page);
  await openPlayer(page);
  const seen: string[] = [];
  for (const [at, name] of order.entries()) {
    await expect(shownName(page)).toHaveText(name);
    const ids = await page.evaluate(() => [...document.querySelectorAll("[id]")].map((node) => node.id));
    expect(
      ids.filter((id, index) => ids.indexOf(id) !== index),
      name,
    ).toEqual([]);
    seen.push(...ids);
    if (at < order.length - 1) await page.locator("#player-next").click();
  }
  expect(seen).toContain("player-hide-vintage");
  expect(seen).toContain("hide-vintage");
  expect(seen).toContain("player-png-summary");
});

test("the dialog is named by its own heading, a level above the cards' headings", async ({ page }) => {
  await loadSample(page);
  await openPlayer(page);
  const heading = player(page).getByRole("heading", { level: 2, name: "Your cards, one at a time" });
  await expect(heading).toHaveCount(1);
  const id = await heading.getAttribute("id");
  await expect(page.locator("#player")).toHaveAttribute("aria-labelledby", id ?? "");
  await expect(page.locator("#player")).not.toHaveAttribute("aria-label");
  await expect(player(page).getByRole("heading", { level: 3 })).toHaveCount(1);
});

test("the first card is said once the dialog is open, so a screen reader reads it", async ({ page }) => {
  await loadSample(page);
  // Notes whether the dialog was open at the moment each text was put in the status.
  await page.evaluate(() => {
    const said: Array<{ text: string; open: boolean }> = [];
    Object.assign(globalThis, { said });
    const status = document.getElementById("player-status");
    const dialog = document.getElementById("player");
    const text = Object.getOwnPropertyDescriptor(Node.prototype, "textContent");
    if (!(status && dialog instanceof HTMLDialogElement && text)) throw new Error("No player.");
    Object.defineProperty(status, "textContent", {
      get: () => text.get?.call(status),
      set: (value: string) => {
        if (value) said.push({ text: value, open: dialog.open });
        text.set?.call(status, value);
      },
    });
  });
  const order = await playerOrder(page);
  await openPlayer(page);
  await expect(page.locator("#player-status")).toHaveText(`${order[0]}, 1 of ${order.length}.`);
  const said = await page.evaluate(() => (globalThis as unknown as { said: Array<{ text: string; open: boolean }> }).said);
  expect(said).toEqual([{ text: `${order[0]}, 1 of ${order.length}.`, open: true }]);
});

for (const [button, from, key] of [
  ["Next", "the card before the last", "Enter"],
  ["Previous", "the second card", "Enter"],
] as const) {
  test(`with the focus on ${button} at ${from}, a held ${key} stops at the end and the focus stays on ${button}`, async ({ page }) => {
    await loadSample(page);
    const order = await playerOrder(page);
    await openPlayer(page);
    const count = page.locator("#player-count");
    const target = page.locator(button === "Next" ? "#player-next" : "#player-previous");
    if (button === "Next") await goTo(page, order.at(-2) ?? "");
    else await goTo(page, order[1] ?? "");
    await target.focus();
    for (let press = 0; press < 5; press += 1) await page.keyboard.press(key);
    await expect(count).toHaveText(button === "Next" ? `${order.length} of ${order.length}` : `1 of ${order.length}`);
    await expect(target).toBeFocused();
    await expect(target).toBeDisabled();
    await expect(target).toHaveAttribute("aria-disabled", "true");
    // A click on it does nothing there either. Playwright waits for a button that is off to turn on, so it is told not to.
    await target.click({ force: true });
    await expect(count).toHaveText(button === "Next" ? `${order.length} of ${order.length}` : `1 of ${order.length}`);
  });
}

test("the hide switch in the player hides the name in both cards, and the focus stays on it", async ({ page }) => {
  await loadSample(page);
  await openPlayer(page);
  await goTo(page, "Vintage award");
  const hide = page.locator("#player-hide-vintage");
  await expect(hide).toHaveText("Hide name");
  await expect(hide).toHaveAttribute("aria-pressed", "false");
  expect(await drawnText(page.locator("#player-stage svg"))).toContain(cja.oldest.name);

  // From the keyboard, so the focus is on the button in every browser. Safari does not focus a button on a click.
  await hide.focus();
  await page.keyboard.press("Enter");
  await expect(hide).toHaveAttribute("aria-pressed", "true");
  await expect(hide).toBeFocused();
  expect(await drawnText(page.locator("#player-stage svg"))).not.toContain(cja.oldest.name);
  await expect(page.locator("#player-stage")).not.toContainText(cja.oldest.name);
  await expect(shownName(page)).toHaveText("Vintage award");
  const onPage = page.locator("#card-list article", { has: page.locator("h3", { hasText: "Vintage award" }) });
  expect(await drawnText(onPage.locator("svg"))).not.toContain(cja.oldest.name);
  await expect(onPage).not.toContainText(cja.oldest.name);

  await page.keyboard.press("Escape");
  await expect(page.locator("#hide-vintage")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#play")).toBeFocused();
});

test("PNG in the player saves the file that PNG on the page saves, with the same name and bytes", async ({ page }) => {
  await loadSample(page);
  // No late redraw with the page's fonts may drop the kept PNG between the steps below.
  await cardsInPageFonts(page);
  await openPlayer(page);
  await goTo(page, "Busiest day");
  const [inPlayer] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#player-stage").getByRole("button", { name: "Download Busiest day as PNG" }).click(),
  ]);
  await page.keyboard.press("Escape");
  const [onPage] = await Promise.all([page.waitForEvent("download"), page.locator("#png-busiest-day").click()]);
  expect(inPlayer.suggestedFilename()).toBe(`sdr-wrapped-${cja.year}-3-busiest-day.png`);
  expect(onPage.suggestedFilename()).toBe(inPlayer.suggestedFilename());
  expect((await saved(inPlayer)).equals(await saved(onPage))).toBe(true);
});

test("Alt text in the player copies the words that Alt text on the page copies, and says so in the dialog", async ({ page }) => {
  // The page writes to a recorder in place of the clipboard.
  await page.addInitScript(() => {
    const texts: string[] = [];
    Object.assign(globalThis, { copiedTexts: texts });
    Object.defineProperty(navigator.clipboard, "writeText", { value: async (text: string) => void texts.push(text) });
  });
  await loadSample(page);
  await openPlayer(page);
  await goTo(page, "Vintage award");
  const alt = page.locator("#player-alt-vintage");
  await alt.focus();
  await page.keyboard.press("Enter");
  await expect(alt).toHaveText("Copied");
  await expect(page.locator("#player-status")).toHaveText("Copied");
  await page.keyboard.press("Escape");
  await page.locator("#alt-vintage").click();
  await expect(page.locator("#alt-vintage")).toHaveText("Copied");
  const texts = await page.evaluate(() => (globalThis as unknown as { copiedTexts: string[] }).copiedTexts);
  expect(texts).toEqual([vintageAlt, vintageAlt]);
});

test("each move says the card's name and count in the player's status", async ({ page }) => {
  await loadSample(page);
  const order = await playerOrder(page);
  await openPlayer(page);
  const status = page.locator("#player-status");
  await expect(status).toHaveAttribute("role", "status");
  await expect(status).toHaveText(`${order[0]}, 1 of ${order.length}.`);
  await page.keyboard.press("ArrowRight");
  await expect(status).toHaveText(`${order[1]}, 2 of ${order.length}.`);
  await page.locator("#player-previous").click();
  await expect(status).toHaveText(`${order[0]}, 1 of ${order.length}.`);
});

for (const [width, height] of [
  [1280, 800],
  [390, 844],
  [844, 390],
] as const) {
  for (const shape of ["square", "story"] as const) {
    test(`at ${width} by ${height}, the ${shape} image and the player's controls are inside the window`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await loadSample(page);
      await page.getByLabel("Shape", { exact: true }).selectOption(shape);
      await openPlayer(page);
      const order = await playerOrder(page);
      // The first card, and the summary, the last.
      for (const at of [0, order.length - 1]) {
        if (at > 0) await goTo(page, order[at] ?? "");
        const image = page.locator("#player-stage svg");
        await expect(image).toHaveAttribute("viewBox", shape === "story" ? "0 0 1080 1920" : "0 0 1080 1080");
        const boxes = await page.evaluate(() =>
          [
            "#player-stage svg",
            "#player-rail",
            "#player-close",
            "#player-previous",
            "#player-next",
            "#player-stage h3",
            "#player-stage .card-buttons",
          ].map((selector) => {
            const box = document.querySelector(selector)?.getBoundingClientRect();
            return { selector, left: box?.left ?? -1, top: box?.top ?? -1, right: box?.right ?? 1e6, bottom: box?.bottom ?? 1e6 };
          }),
        );
        for (const box of boxes) {
          expect(box.left, box.selector).toBeGreaterThanOrEqual(0);
          expect(box.top, box.selector).toBeGreaterThanOrEqual(0);
          expect(box.right, box.selector).toBeLessThanOrEqual(width);
          expect(box.bottom, box.selector).toBeLessThanOrEqual(height);
        }
        const [svg] = boxes;
        // The image is whole, in its own shape, and large.
        const drawnWidth = (svg?.right ?? 0) - (svg?.left ?? 0);
        const drawnHeight = (svg?.bottom ?? 0) - (svg?.top ?? 0);
        expect(Math.abs(drawnHeight - (drawnWidth * (shape === "story" ? 1920 : 1080)) / 1080)).toBeLessThan(1.5);
        // Large: it takes most of the window's width or of its height. A phone held sideways has
        // little height, so there the image takes the room the controls leave, and it must be whole.
        if (height >= 800) expect(Math.max(drawnWidth / width, drawnHeight / height)).toBeGreaterThan(0.6);
      }
    });
  }
}

test("when the fonts come late, the redraw keeps the card the player was on and the focus on its control", async ({ page }) => {
  test.setTimeout(40_000);
  const held: Route[] = [];
  await page.route("**/*.woff2", (route) => {
    held.push(route);
  });
  await page.goto("./", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  // The page gives up on its fonts after ten seconds and lays the cards out with the stand-in.
  await expect(page.locator("#status")).toHaveText(/^Done\./, { timeout: 20_000 });
  const order = await playerOrder(page);
  await openPlayer(page);
  await goTo(page, "Busiest day");
  const png = page.locator("#player-png-busiest-day");
  await png.focus();
  const before = await page.locator("#player-stage svg").elementHandle();

  for (const route of held) await route.continue();
  // The card is drawn again, with the page's own fonts: the old image leaves the stage.
  await expect.poll(() => before?.evaluate((node) => node.isConnected), { timeout: 10_000 }).toBe(false);
  await expect(page.locator("#player-stage article")).toHaveCount(1);
  await expect(shownName(page)).toHaveText("Busiest day");
  await expect(page.locator("#player-count")).toHaveText(`3 of ${order.length}`);
  await expect(png).toBeFocused();
  await expect(player(page)).toBeVisible();
});

test("with the AA sample, the player opens and reaches the summary", async ({ page }) => {
  await loadSample(page, "AA");
  const order = await playerOrder(page);
  await openPlayer(page);
  await expect(page.locator("#player-count")).toHaveText(`1 of ${order.length}`);
  for (let step = 1; step < order.length; step += 1) await page.keyboard.press("ArrowRight");
  await expect(shownName(page)).toHaveText("Summary");
  await expect(page.locator("#player-count")).toHaveText(`${order.length} of ${order.length}`);
  await expect(page.locator("#player-next")).toBeDisabled();
});

test("Play is off while the page is busy, e.g., making the archive, so nothing in the player draws the cards again then", async ({
  page,
}) => {
  await holdPng(page);
  await loadSample(page);
  const play = page.locator("#play");
  await expect(play).toBeEnabled();
  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download all as PNG" }).click();
  await expect(page.locator("#status")).toHaveText("Making the images.");
  await expect(play).toBeDisabled();
  await releasePng(page);
  await saving;
  await expect(play).toBeEnabled();
  await openPlayer(page);
});
