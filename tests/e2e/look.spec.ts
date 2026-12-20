/** The look of the row under each card: the same two lines on every card, on the page and in the player. */
import type { Page } from "@playwright/test";
import { expect, test } from "./helpers/test.ts";

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Row {
  name: string;
  featured: boolean;
  image: Box;
  bar: Box;
  title: Box;
  /** The line height of the card's name, so one line can be told from two. */
  titleLine: number;
  hide: Box | null;
  actions: Box[];
}

async function loadSample(page: Page): Promise<void> {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#status")).toHaveText(/^Done\./);
}

/** Where each part of each card's row is, in the page's list or in the player's stage. */
async function rows(page: Page, list: string): Promise<Row[]> {
  return page.locator(`${list} article`).evaluateAll((articles) =>
    articles.map((article) => {
      const title = article.querySelector("h3");
      const buttons = [...article.querySelectorAll("button")];
      const hide = buttons.find((button) => button.id.includes("hide-")) ?? null;
      const parts = [article.querySelector("svg"), title?.parentElement ?? null, title, hide];
      const [image, bar, titleBox, hideBox, ...actions] = [...parts, ...buttons.filter((button) => button !== hide)].map((element) => {
        const { left, top, right, bottom } = element?.getBoundingClientRect() ?? { left: -1, top: -1, right: -1, bottom: -1 };
        return { left, top, right, bottom };
      });
      const none = { left: -1, top: -1, right: -1, bottom: -1 };
      return {
        name: title?.textContent ?? "",
        featured: article.classList.contains("card-featured"),
        image: image ?? none,
        bar: bar ?? none,
        title: titleBox ?? none,
        titleLine: Number.parseFloat(title ? getComputedStyle(title).lineHeight : "0") || 0,
        hide: hide ? (hideBox ?? none) : null,
        actions,
      };
    }),
  );
}

const height = (box: Box) => box.bottom - box.top;
const width = (box: Box) => box.right - box.left;

/** Line one holds the name and the hide button on one line. Line two holds the action buttons, equal, filling the line. */
function checkRow(row: Row): void {
  const { name } = row;
  // The name is one line, cut with three dots when it is long.
  expect(height(row.title), `${name}: the name is one line`).toBeLessThan(row.titleLine * 1.5);
  if (row.hide) {
    expect(row.hide.top, `${name}: the hide button is on line one`).toBeLessThan(row.title.bottom);
    expect(row.hide.bottom, `${name}: the hide button is on line one`).toBeGreaterThan(row.title.top);
    expect(Math.abs(row.hide.right - row.bar.right), `${name}: the hide button is on the right`).toBeLessThan(1);
  }
  expect(row.actions.length, `${name}: at least "PNG"`).toBeGreaterThanOrEqual(1);
  const [first] = row.actions;
  const last = row.actions.at(-1);
  if (!first || !last) return;
  for (const action of row.actions) {
    expect(Math.abs(action.top - first.top), `${name}: the actions share one top`).toBeLessThan(1);
    expect(Math.abs(width(action) - width(first)), `${name}: the actions are equal in width`).toBeLessThan(1);
    expect(action.top, `${name}: the actions are below line one`).toBeGreaterThanOrEqual(
      Math.max(row.title.bottom, row.hide?.bottom ?? row.title.bottom),
    );
  }
  // They fill the line.
  expect(Math.abs(first.left - row.bar.left), `${name}: the actions start at the left`).toBeLessThan(1);
  expect(Math.abs(last.right - row.bar.right), `${name}: the actions end at the right`).toBeLessThan(1);
}

for (const pageWidth of [1280, 390]) {
  test(`at ${pageWidth} wide, every card's row is the same two lines and the same height`, async ({ page }) => {
    await page.setViewportSize({ width: pageWidth, height: 900 });
    await loadSample(page);
    const found = await rows(page, "#card-list");
    expect(found.length).toBe(15);
    // The sample has cards with a hide button and cards without.
    expect(found.filter((row) => row.hide).length).toBeGreaterThan(0);
    expect(found.filter((row) => !row.hide).length).toBeGreaterThan(0);
    const [summary] = found;
    for (const row of found) {
      checkRow(row);
      expect(Math.abs(height(row.bar) - height(summary?.bar ?? row.bar)), `${row.name}: the row's height`).toBeLessThan(1);
    }
  });
}

test("cards that share a grid row line up, with a hide button or without", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await loadSample(page);
  const found = (await rows(page, "#card-list")).filter((row) => !row.featured);
  // The grid rows below the summary, each by the top of its images.
  const byTop = new Map<number, Row[]>();
  for (const row of found) {
    const top = Math.round(row.image.top);
    byTop.set(top, [...(byTop.get(top) ?? []), row]);
  }
  const tops = [...byTop.keys()].toSorted((a, b) => a - b);
  // A row with a hide button beside one without.
  const mixed = [...byTop.values()].filter((shared) => shared.some((row) => row.hide) && shared.some((row) => !row.hide));
  expect(mixed.length).toBeGreaterThan(0);
  for (const shared of byTop.values()) {
    const [one] = shared;
    for (const row of shared) {
      expect(Math.abs(row.image.top - (one?.image.top ?? 0)), `${row.name}: the image's top`).toBeLessThan(1);
      expect(Math.abs(row.bar.bottom - (one?.bar.bottom ?? 0)), `${row.name}: the row's foot`).toBeLessThan(1);
    }
  }
  // The images below go down by the same step, whichever cards the grid row above holds.
  const steps = tops.slice(1).map((top, index) => top - (tops[index] ?? 0));
  for (const step of steps) expect(Math.abs(step - (steps[0] ?? 0))).toBeLessThanOrEqual(1);
});

test("a name of 80 characters on the cards breaks no row", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await loadSample(page);
  const name = "A very long name for an implementation, made to test the row under every card ok";
  expect(name).toHaveLength(80);
  await page.getByLabel("Name on the cards").fill(name);
  // The summary draws the name, cut to fit.
  const typed = (await page.getByLabel("Name on the cards").inputValue()).trim();
  await expect(page.getByRole("article", { name: "Summary", exact: true }).locator("svg")).toContainText(typed.slice(0, 20));
  const found = await rows(page, "#card-list");
  const [summary] = found;
  for (const row of found) {
    checkRow(row);
    expect(Math.abs(height(row.bar) - height(summary?.bar ?? row.bar)), `${row.name}: the row's height`).toBeLessThan(1);
  }
});

for (const [pageWidth, pageHeight] of [
  [1280, 800],
  [390, 844],
] as const) {
  test(`at ${pageWidth} by ${pageHeight}, the player's row is the page's row`, async ({ page }) => {
    await page.setViewportSize({ width: pageWidth, height: pageHeight });
    await loadSample(page);
    const onPage = await rows(page, "#card-list");
    await page.getByRole("button", { name: "Play", exact: true }).click();
    // Through every card to the summary, the last.
    for (let at = 0; at < onPage.length; at += 1) {
      const [row] = await rows(page, "#player-stage");
      expect(row).toBeDefined();
      if (!row) return;
      checkRow(row);
      const same = onPage.find((one) => one.name === row.name);
      expect(Boolean(row.hide)).toBe(Boolean(same?.hide));
      expect(row.actions.length).toBe(same?.actions.length);
      if (at < onPage.length - 1) await page.locator("#player-next").click();
    }
  });
}

/** The five controls, each by its control's id and its label's words. "People" is the label of the names switch. */
const CONTROLS = [
  ["year-select", "Year"],
  ["zone-select", "Time zone"],
  ["shape-select", "Shape"],
  ["card-name", "Name on the cards"],
  ["names-switch", "People"],
] as const;

interface Placed {
  id: string;
  label: Box | null;
  control: Box;
}

/** Where each control and its label are. A label is the one tied to the control by "for", or the "People" text above the switch. */
async function controls(page: Page): Promise<Placed[]> {
  return page.evaluate(
    (list) =>
      list.map(([id, words]) => {
        const label =
          document.querySelector(`label[for="${id}"]`) ??
          [...document.querySelectorAll(".controls *")].find(
            (element) => element.childElementCount === 0 && element.textContent.trim() === words,
          ) ??
          null;
        const [labelBox, controlBox] = [label, document.getElementById(id)].map((element) => {
          if (!element) return null;
          const { left, top, right, bottom } = element.getBoundingClientRect();
          return { left, top, right, bottom };
        });
        return { id, label: labelBox ?? null, control: controlBox ?? { left: -1, top: -1, right: -1, bottom: -1 } };
      }),
    CONTROLS,
  );
}

/** The panel's content box: inside its padding. */
async function panel(page: Page): Promise<Box> {
  return page.locator(".controls").evaluate((element) => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const inset = (side: string) =>
      Number.parseFloat(style.getPropertyValue(`padding-${side}`)) + Number.parseFloat(style.getPropertyValue(`border-${side}-width`));
    return { left: left + inset("left"), top: top + inset("top"), right: right - inset("right"), bottom: bottom - inset("bottom") };
  });
}

function labelAbove({ id, label, control }: Placed): void {
  expect(label, `${id}: has a label`).not.toBeNull();
  if (!label) return;
  expect(label.bottom, `${id}: the label is above the control`).toBeLessThanOrEqual(control.top + 1);
  expect(Math.abs(label.left - control.left), `${id}: the label starts where the control starts`).toBeLessThan(1);
  expect(control.top - label.bottom, `${id}: the label is close to its control`).toBeLessThan(16);
}

test("at 1280 wide, the five controls share one line in one panel, each with its label above it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await loadSample(page);
  const placed = await controls(page);
  const inside = await panel(page);
  const [first] = placed;
  for (const one of placed) {
    labelAbove(one);
    expect(Math.abs(one.control.top - (first?.control.top ?? 0)), `${one.id}: on the line of the others`).toBeLessThan(1);
    expect(Math.abs((one.label?.top ?? 0) - (first?.label?.top ?? 0)), `${one.id}: its label on the line of the others`).toBeLessThan(1);
    expect(one.control.left, `${one.id}: inside the panel`).toBeGreaterThanOrEqual(inside.left - 1);
    expect(one.control.right, `${one.id}: inside the panel`).toBeLessThanOrEqual(inside.right + 1);
  }
  // The note about the zone is in the panel too, under the controls.
  const note = await page.locator("#zone-note").boundingBox();
  expect(note?.y ?? 0).toBeGreaterThan(first?.control.bottom ?? 0);
  expect((note?.y ?? 0) + (note?.height ?? 0)).toBeLessThanOrEqual(inside.bottom + 1);
});

for (const pageWidth of [390, 320]) {
  test(`at ${pageWidth} wide, every control is the full width of the panel, with its label above it`, async ({ page }) => {
    await page.setViewportSize({ width: pageWidth, height: 900 });
    await loadSample(page);
    const inside = await panel(page);
    for (const one of await controls(page)) {
      labelAbove(one);
      expect(Math.abs(one.control.left - inside.left), `${one.id}: from the panel's left`).toBeLessThan(1);
      expect(Math.abs(one.control.right - inside.right), `${one.id}: to the panel's right`).toBeLessThan(1);
    }
  });
}

test("with the AA sample, the names switch and its label are both hidden, and come back with CJA files", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample AA SDR data" }).click();
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  await expect(page.locator("#names-switch")).toBeHidden();
  await expect(page.locator(".controls").getByText("People", { exact: true })).toBeHidden();
  // The other four still share one line, each with its label above it.
  const placed = (await controls(page)).filter((one) => one.id !== "names-switch");
  for (const one of placed) {
    labelAbove(one);
    expect(Math.abs(one.control.top - (placed[0]?.control.top ?? 0))).toBeLessThan(1);
  }
  await page.getByRole("button", { name: "Start over" }).click();
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  await expect(page.locator(".controls").getByText("People", { exact: true })).toBeVisible();
  // The switch keeps its own name.
  await expect(page.locator("#names-switch")).toHaveAccessibleName("Show names");
});

test("every note has the one size and the one color", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await loadSample(page);
  await page.getByRole("button", { name: "What was read" }).click();
  const notes = ["#status", "#zone-note", "#cards-note", "#post-links > span", "#files-summary", ".file-detail", "#how"];
  const styles = await page.evaluate(
    (selectors) =>
      selectors.map((selector) => {
        const element = document.querySelector(selector);
        const style = element ? getComputedStyle(element) : null;
        return { selector, size: style?.fontSize ?? "", color: style?.color ?? "", style: style?.fontStyle ?? "" };
      }),
    notes,
  );
  const [first] = styles;
  expect(first?.size).not.toBe("");
  for (const one of styles) expect({ ...one, selector: first?.selector }, one.selector).toEqual(first);
});

test("the drop zone is smaller after a load, and as large as before after Start over", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("./");
  const before = await page.locator("#drop-zone").boundingBox();
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  const after = await page.locator("#drop-zone").boundingBox();
  expect(after?.height ?? 0).toBeLessThan((before?.height ?? 0) * 0.85);
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.locator("#loaded")).toBeHidden();
  const again = await page.locator("#drop-zone").boundingBox();
  expect(Math.abs((again?.height ?? 0) - (before?.height ?? 0))).toBeLessThan(1);
  expect(Math.abs((again?.width ?? 0) - (before?.width ?? 0))).toBeLessThan(1);
});

test("the Tab key goes through the controls in the order of 0.4.0", async ({ page, browserName }) => {
  // WebKit on a Mac moves to buttons with Alt and Tab.
  const key = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await page.setViewportSize({ width: 1280, height: 900 });
  await loadSample(page);
  const walk = async (from: string, steps: number) => {
    await page.locator(from).focus();
    const ids: string[] = [];
    for (let step = 0; step < steps; step += 1) {
      await page.keyboard.press(key);
      ids.push(await page.evaluate(() => document.activeElement?.id ?? ""));
    }
    return ids;
  };
  expect(await walk("#year-select", 6)).toEqual(["zone-select", "shape-select", "card-name", "names-switch", "play", "download-all"]);
  // The last card's last button, then what was read and the drop zone.
  const last = await page.locator("#card-list article").last().locator("button").last().getAttribute("id");
  expect(await walk(`#${last ?? ""}`, 5)).toEqual(["files-toggle", "start-over", "choose-files", "try-sample-aa", "try-sample-cja"]);
});
