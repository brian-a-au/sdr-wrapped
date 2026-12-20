import type { Page } from "@playwright/test";
import { chooseFiles, dropFiles, fixture } from "./helpers/files.ts";
import { cardsInPageFonts } from "./helpers/fonts.ts";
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

/** The page stayed where it was, to the pixel, and the heading did not take the focus. */
async function expectStayed(page: Page, before: number): Promise<void> {
  expect(await scrollY(page)).toBe(before);
  await expect(page.getByRole("heading", { level: 1 })).not.toBeFocused();
}

/** Scrolls so that the middle of the page, or of a control, is in the middle of the window, as far as the page allows. */
async function toMiddle(page: Page, selector?: string): Promise<number> {
  await page.evaluate((target) => {
    const box = target ? document.querySelector(target)?.getBoundingClientRect() : null;
    const middle = box ? window.scrollY + box.top + box.height / 2 : document.documentElement.scrollHeight / 2;
    window.scrollTo(0, Math.round(middle - window.innerHeight / 2));
  }, selector);
  const now = await scrollY(page);
  expect(now).toBeGreaterThan(0);
  return now;
}

/** Changes a control the way a person does, with the focus on it and the page left where it is. */
async function change(page: Page, id: string, value: string, type: "change" | "input"): Promise<void> {
  await page.evaluate(
    ([target, next, kind]) => {
      const control = document.getElementById(target) as HTMLInputElement | HTMLSelectElement;
      control.focus({ preventScroll: true });
      control.value = next;
      control.dispatchEvent(new Event(kind, { bubbles: true }));
    },
    [id, value, type] as const,
  );
}

/** The CJA sample, with the page's own fonts in the cards, so no late redraw comes in the middle of a test. */
async function loadSample(page: Page): Promise<void> {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  await cardsInPageFonts(page);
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

test("after a mixed set, the page is at its top, the message that stops it is in view, and a Tab goes to what was read", async ({
  page,
  browserName,
}) => {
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
  // With no cards, the first control of what was loaded is "What was read". WebKit on a Mac moves to buttons with Alt and Tab.
  await page.keyboard.press(browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab");
  await expect(page.locator("#files-toggle")).toBeFocused();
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
  // The page's own ring, solid and clear of the letters, not the browser's.
  expect(shown.outline).toBe("solid");
});

for (const [width, height] of [
  [1280, 800],
  [390, 844],
] as const) {
  test(`at ${width} by ${height}, a load with nothing found, or one that goes wrong, leaves the scroll and the focus as they were`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await loadSample(page);
    const choose = page.getByRole("button", { name: "Choose files" });
    // "Choose files" in the middle of the window, with the focus, as after a press on it.
    await toMiddle(page, "#choose-files");
    await page.evaluate(() => document.getElementById("choose-files")?.focus({ preventScroll: true }));
    // The status line above can take one more line on a phone, and the browser then scrolls by as
    // much, so "Choose files" stays where it was on the screen. A scroll moves by whole pixels and the line
    // may not be a whole number of pixels high, so the button stays within one pixel.
    const placeOf = async () => {
      await settle(page);
      return choose.evaluate((button) => button.getBoundingClientRect().top);
    };
    const place = await placeOf();

    await dropFiles(page, page.locator("#drop-zone"), []);
    await expect(page.locator("#status")).toHaveText("No files were found in what you dropped.");
    expect(Math.abs((await placeOf()) - place)).toBeLessThan(1);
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
    expect(Math.abs((await placeOf()) - place)).toBeLessThan(1);
    await expect(choose).toBeFocused();
  });

  test(`at ${width} by ${height}, from the middle of the page, a change of year, zone, shape or name, or the names switch, leaves it where it was`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await loadSample(page);
    const valueOther = (id: string) =>
      page.evaluate((target) => {
        const select = document.getElementById(target) as HTMLSelectElement;
        return [...select.options].map((option) => option.value).find((value) => value !== select.value) ?? "";
      }, id);
    for (const id of ["year-select", "zone-select", "shape-select"]) {
      const other = await valueOther(id);
      expect(other, id).not.toBe("");
      const before = await toMiddle(page);
      await change(page, id, other, "change");
      await expect(page.locator(`#${id}`)).toHaveValue(other);
      await expectStayed(page, before);
    }
    const before = await toMiddle(page);
    await change(page, "card-name", "Orbit Lab", "input");
    await expect.poll(() => page.locator("#card-list svg").first().textContent()).toContain("Orbit Lab");
    await expectStayed(page, before);

    // The switch is near the top: it is pressed from the middle of the page, as a script press, so nothing scrolls to it first.
    const names = page.locator("#names-switch");
    const atSwitch = await toMiddle(page);
    await names.evaluate((button: HTMLElement) => {
      button.click();
    });
    await expect(names).toHaveAttribute("aria-pressed", "true");
    await expectStayed(page, atSwitch);
  });

  test(`at ${width} by ${height}, a card's buttons and the player leave the page where it was`, async ({ page }) => {
    await page.addInitScript(() => {
      // A clipboard that takes what it is given, so "Copy" and "Alt text" work in every browser.
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { write: async () => {}, writeText: async () => {} } });
    });
    await page.setViewportSize({ width, height });
    await loadSample(page);

    for (const key of ["most-complex", "family-grew"]) {
      const hide = page.locator(`#hide-${key}`);
      const before = await toMiddle(page, `#hide-${key}`);
      await hide.click();
      await expect(hide).toHaveAttribute("aria-pressed", "true");
      await expectStayed(page, before);
    }

    for (const [id, done] of [
      ["copy-busiest-month", "Copied"],
      ["alt-busiest-month", "Copied"],
    ] as const) {
      const before = await toMiddle(page, `#${id}`);
      await page.locator(`#${id}`).click();
      await expect(page.locator(`#${id}`)).toHaveText(done);
      await expectStayed(page, before);
    }
    const png = page.locator("#png-busiest-month");
    const before = await toMiddle(page, "#png-busiest-month");
    const saved = page.waitForEvent("download");
    await png.click();
    await saved;
    await expectStayed(page, before);

    // "Play" in the middle of the window, as the person sees it when they press it. Closing puts the focus back on it.
    const play = page.locator("#play");
    const playFrom = await toMiddle(page, "#play");
    const press = () => play.click();
    await press();
    await expect(page.locator("#player")).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.locator("#player")).toBeHidden();
    await expect(play).toBeFocused();
    await expectStayed(page, playFrom);
    await press();
    await expect(page.locator("#player")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#player")).toBeHidden();
    await expect(play).toBeFocused();
    await expectStayed(page, playFrom);
  });
}
