/** The player: the cards one at a time, large, in a dialog, with keys and the card's own buttons. */
import { readFile } from "node:fs/promises";
import type { Download, Page, Route } from "@playwright/test";
import { expected } from "./helpers/files.ts";
import { cardsInPageFonts } from "./helpers/fonts.ts";
import { holdPng, releasePng } from "./helpers/hold-png.ts";
import { readZip } from "./helpers/png.ts";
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
  [320, 568],
] as const) {
  for (const shape of ["square", "story"] as const) {
    test(`at ${width} by ${height}, the ${shape} image and the player's controls are inside the window`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await loadSample(page);
      await page.getByLabel("Shape", { exact: true }).selectOption(shape);
      await openPlayer(page);
      const order = await playerOrder(page);
      // The first card, one in the middle with a hide button, and the summary, the last.
      let shown = 0;
      for (const at of [0, order.indexOf("Most complex"), order.length - 1]) {
        for (; shown < at; shown += 1) await page.locator("#player-next").click();
        await expect(shownName(page)).toHaveText(order[at] ?? "");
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
            "#player-auto",
            // On a card with a hide button only.
            ...(document.querySelector("#player-stage [id^='player-hide-']") ? ["#player-stage [id^='player-hide-']"] : []),
            // On the last card only.
            ...(document.querySelector("#player-end:not([hidden])") ? ["#player-replay", "#player-download"] : []),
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
        // Large: it takes most of the window's width or of its height, also on a phone held sideways,
        // where it is beside the controls. In a very small window it takes the room they leave.
        if (width >= 640 || height >= 800) expect(Math.max(drawnWidth / width, drawnHeight / height)).toBeGreaterThan(0.6);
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

/**
 * Stops the page's clock where it is. Installed before the page loads, the clock runs on its own
 * while the page loads, so the page's wait for its fonts ends as it does without it. From here, the
 * page's timers run only when the test moves the clock.
 */
async function stopClock(page: Page): Promise<void> {
  // A second on, since the clock goes on running while the test asks for the time.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1_000);
}

/** The sample, on a clock the test moves. */
async function loadOnClock(page: Page): Promise<void> {
  await page.clock.install();
  await loadSample(page);
  await stopClock(page);
}

function autoSwitch(page: Page) {
  return page.locator("#player-auto");
}

async function turnAutoOn(page: Page): Promise<void> {
  await autoSwitch(page).click();
  await expect(autoSwitch(page)).toHaveAttribute("aria-pressed", "true");
}

/** The name of the CSS animation on the rail's segment for the card shown. */
async function fillAnimation(page: Page): Promise<string> {
  return page.locator("#player-rail > .is-shown").evaluate((segment) => getComputedStyle(segment).animationName);
}

/** Where on the image, as a share of its width and its height, in the window's pixels. */
async function onImage(page: Page, across: number, down = 0.5): Promise<{ x: number; y: number }> {
  const box = await page.locator("#player-stage svg").boundingBox();
  if (!box) throw new Error("No image in the player.");
  return { x: box.x + box.width * across, y: box.y + box.height * down };
}

/**
 * A swipe with the mouse, from one place on the image to another, as a share of its width. It
 * starts halfway down the image and ends at `down`.
 */
async function mouseSwipe(page: Page, from: number, to: number, down = 0.5): Promise<void> {
  const start = await onImage(page, from);
  const end = await onImage(page, to, down);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 6 });
  await page.mouse.up();
}

/**
 * A swipe of a finger, sent as the pointer events of type "touch" that a touch screen gives.
 * Playwright makes a real tap on a touch screen in every browser, but a real swipe only in Chromium.
 */
async function touchSwipe(page: Page, from: number, to: number, down = 0.5): Promise<void> {
  const start = await onImage(page, from);
  const end = await onImage(page, to, down);
  const image = page.locator("#player-stage svg");
  const touch = { pointerId: 11, pointerType: "touch", isPrimary: true, button: 0, bubbles: true };
  await image.dispatchEvent("pointerdown", { ...touch, clientX: start.x, clientY: start.y });
  await image.dispatchEvent("pointermove", { ...touch, clientX: end.x, clientY: end.y });
  await image.dispatchEvent("pointerup", { ...touch, clientX: end.x, clientY: end.y });
}

test.describe("auto-play", () => {
  test("is off when the player opens, and then nothing moves", async ({ page }) => {
    await loadOnClock(page);
    await openPlayer(page);
    await expect(autoSwitch(page)).toHaveAttribute("aria-pressed", "false");
    await expect(autoSwitch(page)).toHaveText("Auto-play");
    // Off, the segment shown is full and does not fill over time.
    expect(await fillAnimation(page)).toBe("none");
    await page.clock.runFor(20_000);
    await expect(page.locator("#player-count")).toHaveText(/^1 of /);
  });

  test("shows each card for six seconds, fills its segment, and stops on the last card with the switch off", async ({ page }) => {
    await loadOnClock(page);
    const order = await playerOrder(page);
    await openPlayer(page);
    const count = page.locator("#player-count");
    await turnAutoOn(page);
    expect(await fillAnimation(page)).toBe("player-fill");
    await page.clock.runFor(5_999);
    await expect(count).toHaveText(`1 of ${order.length}`);
    await page.clock.runFor(1);
    await expect(count).toHaveText(`2 of ${order.length}`);
    await expect(page.locator("#player-status")).toHaveText(`${order[1]}, 2 of ${order.length}.`);
    await page.clock.runFor(6_000);
    await expect(count).toHaveText(`3 of ${order.length}`);
    await expect(autoSwitch(page)).toHaveAttribute("aria-pressed", "true");
    for (let at = 3; at < order.length; at += 1) await page.clock.runFor(6_000);
    await expect(count).toHaveText(`${order.length} of ${order.length}`);
    // The last card has its six seconds too, and then auto-play is over.
    await expect(autoSwitch(page)).toHaveAttribute("aria-pressed", "true");
    await page.clock.runFor(6_000);
    await expect(autoSwitch(page)).toHaveAttribute("aria-pressed", "false");
    expect(await fillAnimation(page)).toBe("none");
    await page.clock.runFor(20_000);
    await expect(count).toHaveText(`${order.length} of ${order.length}`);
  });

  test("starts the fill again for each card", async ({ page }) => {
    await loadOnClock(page);
    await openPlayer(page);
    await turnAutoOn(page);
    // The fill runs on the browser's own time, not the test's clock. The test keeps the first
    // card's fill, and moves it near its end, so a fill that went on would be far along.
    const before = await page.locator("#player-rail > .is-shown").evaluate(async (segment) => {
      const [fill] = segment.getAnimations();
      if (!fill) return null;
      await fill.ready;
      fill.currentTime = 5_500;
      Object.assign(globalThis, { firstFill: fill, firstSegment: segment });
      return fill.startTime;
    });
    expect(before).not.toBeNull();
    await page.clock.runFor(6_000);
    await expect(page.locator("#player-count")).toHaveText(/^2 of /);
    const after = await page.locator("#player-rail > .is-shown").evaluate(async (segment) => {
      const { firstFill, firstSegment } = globalThis as unknown as { firstFill: Animation; firstSegment: Element };
      const fills = segment.getAnimations();
      await Promise.all(fills.map((fill) => fill.ready));
      return {
        names: fills.map((fill) => (fill as CSSAnimation).animationName),
        another: fills.every((fill) => fill !== firstFill),
        newSegment: segment !== firstSegment && !firstSegment.isConnected,
        // A fill started later than the first card's has a later start on the page's timeline.
        later: fills.every((fill) => Number(fill.startTime) > Number(firstFill.startTime)),
      };
    });
    expect(after).toEqual({ names: ["player-fill"], another: true, newSegment: true, later: true });
  });

  for (const how of ["Next", "the right arrow", "a swipe", "a tap"] as const) {
    test(`turns off on a move by hand with ${how}, and no card comes after`, async ({ page }) => {
      await loadOnClock(page);
      await openPlayer(page);
      await turnAutoOn(page);
      await page.clock.runFor(3_000);
      if (how === "Next") await page.locator("#player-next").click();
      else if (how === "the right arrow") await page.keyboard.press("ArrowRight");
      else if (how === "a swipe") await mouseSwipe(page, 0.8, 0.2);
      else {
        const { x, y } = await onImage(page, 0.75);
        await page.mouse.click(x, y);
      }
      await expect(page.locator("#player-count")).toHaveText(/^2 of /);
      await expect(autoSwitch(page)).toHaveAttribute("aria-pressed", "false");
      await page.clock.runFor(20_000);
      await expect(page.locator("#player-count")).toHaveText(/^2 of /);
    });
  }

  test("turns off when a control of the card is pressed, e.g., Alt text", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator.clipboard, "writeText", { value: async () => {} });
    });
    await loadOnClock(page);
    await openPlayer(page);
    await turnAutoOn(page);
    await page
      .locator("#player-stage")
      .getByRole("button", { name: /^Copy alt text for / })
      .click();
    await expect(autoSwitch(page)).toHaveAttribute("aria-pressed", "false");
    await page.clock.runFor(20_000);
    await expect(page.locator("#player-count")).toHaveText(/^1 of /);
  });

  test("turns off when the player closes, and is off when it opens again", async ({ page }) => {
    await loadOnClock(page);
    await openPlayer(page);
    await turnAutoOn(page);
    await page.keyboard.press("Escape");
    await expect(player(page)).toBeHidden();
    await page.clock.runFor(20_000);
    await openPlayer(page);
    await expect(autoSwitch(page)).toHaveAttribute("aria-pressed", "false");
    await page.clock.runFor(20_000);
    await expect(page.locator("#player-count")).toHaveText(/^1 of /);
  });

  test("turns off when the tab is hidden", async ({ page }) => {
    await loadOnClock(page);
    await openPlayer(page);
    await turnAutoOn(page);
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(autoSwitch(page)).toHaveAttribute("aria-pressed", "false");
    await page.clock.runFor(20_000);
    await expect(page.locator("#player-count")).toHaveText(/^1 of /);
  });

  test("a redraw of the cards while it is on starts no second timer", async ({ page }) => {
    const held: Route[] = [];
    await page.route("**/*.woff2", (route) => {
      held.push(route);
    });
    await page.clock.install();
    await page.goto("./", { waitUntil: "domcontentloaded" });
    // The page gives up on its fonts after ten seconds, on the test's clock, and lays the cards out with the stand-in.
    await page.clock.fastForward(10_000);
    await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
    await expect(page.locator("#status")).toHaveText(/^Done\./);
    await stopClock(page);
    await openPlayer(page);
    await turnAutoOn(page);
    await page.clock.runFor(3_000);
    const before = await page.locator("#player-stage svg").elementHandle();
    for (const route of held) await route.continue();
    // The page tries the fonts again every 50 milliseconds on the clock, until they are in use.
    let waited = 0;
    while ((await before?.evaluate((node) => node.isConnected)) && waited < 2_000) {
      await page.clock.runFor(50);
      waited += 50;
    }
    expect(await before?.evaluate((node) => node.isConnected)).toBe(false);
    await expect(page.locator("#player-count")).toHaveText(/^1 of /);
    // The redraw started the six seconds again. The timer from before it is gone, so one card comes, not two.
    await page.clock.runFor(6_000);
    await expect(page.locator("#player-count")).toHaveText(/^2 of /);
    await expect(autoSwitch(page)).toHaveAttribute("aria-pressed", "true");
  });

  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("the segment shown does not fill over time, and auto-play still moves", async ({ page }) => {
      await loadOnClock(page);
      await openPlayer(page);
      await turnAutoOn(page);
      expect(await fillAnimation(page)).toBe("none");
      await page.clock.runFor(6_000);
      await expect(page.locator("#player-count")).toHaveText(/^2 of /);
      expect(await fillAnimation(page)).toBe("none");
    });
  });
});

for (const pointer of ["the mouse", "a touch screen"] as const) {
  test.describe(`with ${pointer}`, () => {
    test.use({ hasTouch: pointer === "a touch screen" });

    test("a swipe to the left goes on, to the right goes back, and does nothing past an end", async ({ page }) => {
      await loadSample(page);
      const order = await playerOrder(page);
      await openPlayer(page);
      const count = page.locator("#player-count");
      const swipe = pointer === "the mouse" ? mouseSwipe : touchSwipe;
      // On the first card, a swipe to the right changes nothing.
      await swipe(page, 0.3, 0.8);
      await expect(count).toHaveText(`1 of ${order.length}`);
      await swipe(page, 0.8, 0.3);
      await expect(count).toHaveText(`2 of ${order.length}`);
      await expect(shownName(page)).toHaveText(order[1] ?? "");
      await swipe(page, 0.3, 0.8);
      await expect(count).toHaveText(`1 of ${order.length}`);
      // Down, with a little to the left, is no swipe.
      await swipe(page, 0.6, 0.5, 0.95);
      await expect(count).toHaveText(`1 of ${order.length}`);
      await goTo(page, "Summary");
      // On the last card, a swipe to the left changes nothing.
      await swipe(page, 0.8, 0.3);
      await expect(count).toHaveText(`${order.length} of ${order.length}`);
    });

    test("a tap on the right half goes on and on the left half goes back, one card for one tap", async ({ page }) => {
      await loadSample(page);
      const order = await playerOrder(page);
      await openPlayer(page);
      const count = page.locator("#player-count");
      const tap = async (across: number) => {
        const { x, y } = await onImage(page, across);
        if (pointer === "the mouse") await page.mouse.click(x, y);
        else await page.touchscreen.tap(x, y);
      };
      await tap(0.25);
      await expect(count).toHaveText(`1 of ${order.length}`);
      await tap(0.75);
      await expect(count).toHaveText(`2 of ${order.length}`);
      await tap(0.75);
      await expect(count).toHaveText(`3 of ${order.length}`);
      await tap(0.25);
      await expect(count).toHaveText(`2 of ${order.length}`);
      await expect(player(page)).toBeVisible();
      // Nothing was selected on the way.
      expect(await page.evaluate(() => String(getSelection()))).toBe("");
    });
  });
}

test("a real swipe of a finger moves, in Chromium, where Playwright can make one", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium takes a touch that moves from Playwright.");
  await loadSample(page);
  await openPlayer(page);
  const start = await onImage(page, 0.8);
  const end = await onImage(page, 0.2);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: start.x, y: start.y }] });
  for (let step = 1; step <= 6; step += 1)
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: start.x + ((end.x - start.x) * step) / 6, y: start.y }],
    });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(page.locator("#player-count")).toHaveText(/^2 of /);
});

test.describe("the last card", () => {
  test("has Replay and Download all as PNG, and no other card has them", async ({ page }) => {
    await loadSample(page);
    const order = await playerOrder(page);
    await openPlayer(page);
    const end = page.locator("#player-end");
    for (let at = 0; at < order.length - 1; at += 1) {
      await expect(end).toBeHidden();
      await page.locator("#player-next").click();
    }
    await expect(page.locator("#player-count")).toHaveText(`${order.length} of ${order.length}`);
    await expect(end).toBeVisible();
    await expect(end.getByRole("button")).toHaveText(["Replay", "Download all as PNG"]);
  });

  test("Replay goes to the first card with auto-play off and the focus on Next", async ({ page }) => {
    await loadOnClock(page);
    const order = await playerOrder(page);
    await openPlayer(page);
    await goTo(page, "Summary");
    await turnAutoOn(page);
    const replay = page.locator("#player-replay");
    await replay.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#player-count")).toHaveText(`1 of ${order.length}`);
    await expect(shownName(page)).toHaveText(order[0] ?? "");
    await expect(autoSwitch(page)).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#player-end")).toBeHidden();
    await expect(page.locator("#player-next")).toBeFocused();
    await page.clock.runFor(20_000);
    await expect(page.locator("#player-count")).toHaveText(`1 of ${order.length}`);
  });

  test("Download all as PNG closes the player and saves the archive the page's button saves", async ({ page }) => {
    await loadSample(page);
    const order = await playerOrder(page);
    await openPlayer(page);
    await goTo(page, "Summary");
    const [fromPlayer] = await Promise.all([page.waitForEvent("download"), page.locator("#player-download").click()]);
    await expect(player(page)).toBeHidden();
    await expect(page.locator("#status")).toHaveText(`Done. ${order.length} images saved in one file.`);
    await expect(page.locator("#play")).toBeFocused();
    const [fromPage] = await Promise.all([page.waitForEvent("download"), page.locator("#download-all").click()]);
    expect(fromPlayer.suggestedFilename()).toBe(`sdr-wrapped-${cja.year}.zip`);
    expect(fromPlayer.suggestedFilename()).toBe(fromPage.suggestedFilename());
    const names = [...readZip(await saved(fromPlayer)).keys()];
    expect(names).toHaveLength(order.length);
    expect(names).toEqual([...readZip(await saved(fromPage)).keys()]);
  });
});

/** Notes every click that reaches a button in the page, and every text put on the clipboard, from now on. */
async function notePresses(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const pressed: string[] = [];
    const copied: string[] = [];
    Object.assign(globalThis, { pressed, copied });
    document.addEventListener(
      "click",
      (event) => {
        const button = event.target instanceof Element ? event.target.closest("button") : null;
        if (button) pressed.push(button.id);
      },
      true,
    );
    Object.defineProperty(navigator.clipboard, "writeText", { value: async (text: string) => void copied.push(text) });
    Object.defineProperty(navigator.clipboard, "write", { value: async () => void copied.push("an image") });
  });
}

async function presses(page: Page): Promise<{ pressed: string[]; copied: string[] }> {
  return page.evaluate(() => {
    const { pressed, copied } = globalThis as unknown as { pressed: string[]; copied: string[] };
    return { pressed: [...pressed], copied: [...copied] };
  });
}

test.describe("one gesture on the image is one move, and presses nothing else", () => {
  test.describe("with a touch screen", () => {
    test.use({ hasTouch: true });

    for (const shape of ["square", "story"] as const) {
      test(`at 390 by 844, a tap low on the ${shape} image of the card before the last gives the last card and presses none of its buttons`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await notePresses(page);
        const downloads: string[] = [];
        page.on("download", (download) => downloads.push(download.suggestedFilename()));
        await loadSample(page);
        await page.getByLabel("Shape", { exact: true }).selectOption(shape);
        const order = await playerOrder(page);
        await openPlayer(page);
        await goTo(page, order.at(-2) ?? "");
        const before = await presses(page);
        const box = await page.locator("#player-stage svg").boundingBox();
        if (!box) throw new Error("No image in the player.");
        // On the last card the image moves up, to make room for "Replay" and "Download all as PNG".
        // A tap 4 pixels above its bottom edge lands, after the move, on the last card's buttons.
        await page.touchscreen.tap(box.x + box.width * 0.75, box.y + box.height - 4);
        await expect(page.locator("#player-count")).toHaveText(`${order.length} of ${order.length}`);
        await expect(player(page)).toBeVisible();
        expect(await presses(page)).toEqual(before);
        // Right after it, one press of "Previous" works.
        await page.locator("#player-previous").click();
        await expect(page.locator("#player-count")).toHaveText(`${order.length - 1} of ${order.length}`);
        const after = await presses(page);
        expect(after.pressed).toEqual([...before.pressed, "player-previous"]);
        expect(after.copied).toEqual([]);
        expect(downloads).toEqual([]);
      });
    }
  });

  test("a mouse swipe that ends on a button or on the dark ground moves once, and presses nothing", async ({ page }) => {
    await notePresses(page);
    await loadSample(page);
    const order = await playerOrder(page);
    await openPlayer(page);
    await goTo(page, order[1] ?? "");
    const before = await presses(page);
    // From the image's right edge, low, to the middle of "Previous", below it on the left.
    const start = await onImage(page, 0.9, 0.97);
    const target = await page.locator("#player-previous").boundingBox();
    if (!target) throw new Error("No Previous.");
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(page.locator("#player-count")).toHaveText(`3 of ${order.length}`);
    // From the image to the dark ground on the left of the dialog.
    const from = await onImage(page, 0.8);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(4, from.y, { steps: 8 });
    await page.mouse.up();
    await expect(page.locator("#player-count")).toHaveText(`4 of ${order.length}`);
    await expect(player(page)).toBeVisible();
    expect(await presses(page)).toEqual(before);
    // No text was selected on the way, and "Next" still works at once.
    expect(await page.evaluate(() => String(getSelection()))).toBe("");
    await page.locator("#player-next").click();
    await expect(page.locator("#player-count")).toHaveText(`5 of ${order.length}`);
  });

  test("a press on the image that a key moves past is no tap when it is let go", async ({ page }) => {
    await loadSample(page);
    const order = await playerOrder(page);
    await openPlayer(page);
    const { x, y } = await onImage(page, 0.75);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#player-count")).toHaveText(`2 of ${order.length}`);
    await page.mouse.up();
    await expect(page.locator("#player-count")).toHaveText(`2 of ${order.length}`);
    // The next tap is a tap again.
    await page.mouse.click(x, y);
    await expect(page.locator("#player-count")).toHaveText(`3 of ${order.length}`);
  });

  test("a press on the image that the auto-play timer moves past is no tap when it is let go", async ({ page }) => {
    await loadOnClock(page);
    const order = await playerOrder(page);
    await openPlayer(page);
    await turnAutoOn(page);
    const { x, y } = await onImage(page, 0.75);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.clock.runFor(6_000);
    await expect(page.locator("#player-count")).toHaveText(`2 of ${order.length}`);
    await page.mouse.up();
    await expect(page.locator("#player-count")).toHaveText(`2 of ${order.length}`);
  });

  test("a mouse tap on the image keeps the focus on Next", async ({ page }) => {
    await loadSample(page);
    const order = await playerOrder(page);
    await openPlayer(page);
    await expect(page.locator("#player-next")).toBeFocused();
    const { x, y } = await onImage(page, 0.75);
    await page.mouse.click(x, y);
    await expect(page.locator("#player-count")).toHaveText(`2 of ${order.length}`);
    await expect(page.locator("#player-next")).toBeFocused();
  });

  test("a mouse swipe from the image out onto the dialog selects no text", async ({ page }) => {
    await loadSample(page);
    await openPlayer(page);
    await goTo(page, (await playerOrder(page))[1] ?? "");
    const from = await onImage(page, 0.2, 0.5);
    const count = await page.locator("#player-count").boundingBox();
    if (!count) throw new Error("No count.");
    // From the image up to the count, over the heading that only a screen reader reads.
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(count.x + 2, count.y + count.height / 2, { steps: 10 });
    await page.mouse.up();
    expect(await page.evaluate(() => String(getSelection()))).toBe("");
  });
});

for (const [button, how] of [
  ["Replay", "the left arrow"],
  ["Download all as PNG", "a tap on the left half of the image"],
] as const) {
  test(`at the last card, with the focus on "${button}", ${how} moves back and the focus goes to Next`, async ({ page }) => {
    await loadSample(page);
    const order = await playerOrder(page);
    await openPlayer(page);
    await goTo(page, "Summary");
    const target = page.locator(button === "Replay" ? "#player-replay" : "#player-download");
    await target.focus();
    await expect(target).toBeFocused();
    if (how === "the left arrow") await page.keyboard.press("ArrowLeft");
    else {
      const { x, y } = await onImage(page, 0.25);
      await page.mouse.click(x, y);
    }
    await expect(page.locator("#player-count")).toHaveText(`${order.length - 1} of ${order.length}`);
    await expect(page.locator("#player-end")).toBeHidden();
    await expect(page.locator("#player-next")).toBeFocused();
  });
}
