import type { Page } from "@playwright/test";
import { chooseFiles, dropFiles, fixture } from "./helpers/files.ts";
import { expect, test } from "./helpers/test.ts";

/** Lets the browser lay the page out and scroll, if it were to, before a test reads where the page is. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

async function scrollY(page: Page): Promise<number> {
  await settle(page);
  return page.evaluate(() => Math.round(window.scrollY));
}

async function toFoot(page: Page): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await settle(page);
  expect(await scrollY(page)).toBeGreaterThan(0);
}

/**
 * The page stayed where it was. WebKit moves the page a little when the cards are drawn again
 * under the focus, as it did before a load was taken to the top, so there it is only not at the top.
 */
async function expectStayed(page: Page, browserName: string, before: number): Promise<void> {
  const now = await scrollY(page);
  if (browserName === "webkit") expect(now).toBeGreaterThan(0);
  else expect(now).toBe(before);
  await expect(page.getByRole("heading", { level: 1 })).not.toBeFocused();
}

/** The page after a load that is shown: at its top, with the focus on its heading. */
async function expectAtTop(page: Page): Promise<void> {
  expect(await scrollY(page)).toBe(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(page.locator("#status")).toBeInViewport();
}

for (const [width, height] of [
  [1280, 800],
  [390, 844],
] as const) {
  for (const sample of ["AA", "CJA"] as const) {
    for (const how of ["click", "Enter"] as const) {
      test(`at ${width} by ${height}, after the ${sample} sample by ${how}, the page is at its top with the focus on its heading`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height });
        await page.goto("./");
        const button = page.getByRole("button", { name: `Try with sample ${sample} SDR data` });
        if (how === "click") await button.click();
        else {
          await button.focus();
          await page.keyboard.press("Enter");
        }
        await expect(page.locator("#status")).toHaveText(/^Done\./);
        await expectAtTop(page);
      });
    }
  }
}

test("files chosen on top of the sample, from the page's foot, end at the top with the focus on the heading", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  await toFoot(page);
  const before = (await page.locator("#status").textContent()) ?? "";
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-01.json")]);
  // One more file is read or left out, so the line changes.
  await expect(page.locator("#status")).not.toHaveText(before);
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  await expectAtTop(page);
});

test("after a mixed set, the page is at its top and the message that stops it is in view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  await chooseFiles(page, [fixture("aa", "aa-snapshot-2026-01.json")]);
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  await toFoot(page);
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-01.json")]);
  await expect(page.locator("#status")).toHaveText("These files cannot be used together.");
  expect(await scrollY(page)).toBe(0);
  await expect(page.getByRole("alert")).toBeInViewport();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("a load with nothing found, or one that goes wrong, leaves the scroll and the focus as they were", async ({ page, browserName }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  await toFoot(page);
  const choose = page.getByRole("button", { name: "Choose files" });
  await choose.focus();
  const before = await scrollY(page);

  await dropFiles(page, page.locator("#drop-zone"), []);
  await expect(page.locator("#status")).toHaveText("No files were found in what you dropped.");
  await expectStayed(page, browserName, before);
  await expect(choose).toBeFocused();

  // The test, not the page, makes the browser fail once while the page shows the files.
  await page.evaluate(() => {
    Object.defineProperty(HTMLElement.prototype, "replaceChildren", {
      configurable: true,
      value() {
        Reflect.deleteProperty(HTMLElement.prototype, "replaceChildren");
        throw new Error("A failure made by the test.");
      },
    });
  });
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-01.json")]);
  await expect(page.locator("#status")).toHaveText("Something went wrong while reading. Try again, or reload the page.");
  await expectStayed(page, browserName, before);
  await expect(choose).toBeFocused();
});

test("a Tab from the heading goes to the year, and the heading is no Tab stop", async ({ page, browserName }) => {
  // WebKit on a Mac moves to buttons and links with Alt and Tab.
  const key = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await page.keyboard.press(key);
  await expect(page.locator("#year-select")).toBeFocused();

  // From the header's last link, the next Tab passes over the heading.
  await page.getByRole("link", { name: "GitHub" }).focus();
  await page.keyboard.press(key);
  await expect(page.locator("#year-select")).toBeFocused();
});

test("with the page scrolled down, a change of year, a hide button, and the player opened and shut leave it where it was", async ({
  page,
  browserName,
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#status")).toHaveText(/^Done\./);

  const year = page.locator("#year-select");
  await page.evaluate(() => window.scrollTo(0, 120));
  const atYear = await scrollY(page);
  expect(atYear).toBe(120);
  const other = await year.locator("option").evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  expect(other.length).toBeGreaterThan(1);
  const current = await year.inputValue();
  await year.focus();
  await year.selectOption(other.find((value) => value !== current) ?? current);
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  await expectStayed(page, browserName, atYear);
  await year.selectOption(current);

  const hide = page.getByRole("article", { name: "Most complex" }).getByRole("button", { name: "Hide name" });
  await hide.scrollIntoViewIfNeeded();
  const atHide = await scrollY(page);
  expect(atHide).toBeGreaterThan(0);
  await hide.click();
  await expect(hide).toHaveAttribute("aria-pressed", "true");
  await expectStayed(page, browserName, atHide);

  const play = page.getByRole("button", { name: "Play" });
  await play.scrollIntoViewIfNeeded();
  const atPlay = await scrollY(page);
  expect(atPlay).toBeGreaterThan(0);
  await play.click();
  await expect(page.locator("#player")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.locator("#player")).toBeHidden();
  await expect(play).toBeFocused();
  await expectStayed(page, browserName, atPlay);
});

test("the heading shows a focus ring after a load by key, and none after a load by click", async ({ page }) => {
  const heading = page.getByRole("heading", { level: 1 });
  const ring = () =>
    heading.evaluate((node) => ({ visible: node.matches(":focus-visible"), outline: getComputedStyle(node).outlineStyle }));
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  await expect(heading).toBeFocused();
  expect(await ring()).toEqual({ visible: false, outline: "none" });

  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  await expect(heading).toBeFocused();
  const shown = await ring();
  expect(shown.visible).toBe(true);
  expect(shown.outline).not.toBe("none");
});
