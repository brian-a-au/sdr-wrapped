/** The look of the row under each card: the same two lines on every card, on the page and in the player. */
import type { Page } from "@playwright/test";
import { chooseFiles, fixture, fixtureText } from "./helpers/files.ts";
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
const middle = (box: { top: number; bottom: number }) => (box.top + box.bottom) / 2;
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
  // One line of actions, or, with four in a narrow row, two lines of two.
  const lines = [...new Set(row.actions.map((action) => Math.round(action.top)))];
  expect(lines.length === 1 || (lines.length === 2 && row.actions.length === 4), `${name}: the actions share one top, or two by two`).toBe(
    true,
  );
  for (const action of row.actions) {
    expect(Math.abs(width(action) - width(first)), `${name}: the actions are equal in width`).toBeLessThan(1);
    expect(action.top, `${name}: the actions are below line one`).toBeGreaterThanOrEqual(
      Math.max(row.title.bottom, row.hide?.bottom ?? row.title.bottom),
    );
  }
  for (const top of lines) {
    const line = row.actions.filter((action) => Math.round(action.top) === top);
    expect(Math.abs((line[0]?.left ?? 0) - row.bar.left), `${name}: the actions start at the left`).toBeLessThan(1);
    // Two to four fill the line. One alone is as wide as one of three, at the line's start.
    if (row.actions.length > 1)
      expect(Math.abs((line.at(-1)?.right ?? 0) - row.bar.right), `${name}: the actions end at the right`).toBeLessThan(1);
  }
  if (row.actions.length === 1) expect(width(first), `${name}: a lone action does not fill the line`).toBeLessThan(width(row.bar) / 2);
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

for (const pageWidth of [1280, 320]) {
  test(`at ${pageWidth} wide, an over-long card name is cut with three dots, and the hide button stays whole beside it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: pageWidth, height: 900 });
    await loadSample(page);
    const before = await rows(page, "#card-list");
    // The test, not the page, puts a long text in each heading.
    await page.locator("#card-list h3.card-name").evaluateAll((titles) => {
      for (const title of titles) title.textContent = `${title.textContent} ${"and a very long name ".repeat(12)}`;
    });
    const after = await rows(page, "#card-list");
    const cut = await page
      .locator("#card-list h3.card-name")
      .evaluateAll((titles) =>
        titles.map((title) => ({ overflow: title.scrollWidth > title.clientWidth, dots: getComputedStyle(title).textOverflow })),
      );
    const hides = await page
      .locator("#card-list button[id^='hide-']")
      .evaluateAll((buttons) => buttons.map((button) => button.scrollWidth <= button.clientWidth && button.getClientRects().length === 1));
    expect(hides.length).toBeGreaterThan(0);
    for (const whole of hides) expect(whole, "the hide button is whole").toBe(true);
    for (const [index, row] of after.entries()) {
      checkRow(row);
      expect(cut[index], `${row.name}: cut with three dots`).toEqual({ overflow: true, dots: "ellipsis" });
      expect(Math.abs(height(row.bar) - height(before[index]?.bar ?? row.bar)), `${row.name}: the row keeps its height`).toBeLessThan(1);
      if (row.hide) {
        expect(row.title.right, `${row.name}: the name stops before the hide button`).toBeLessThanOrEqual(row.hide.left);
      }
    }
  });
}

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
  test(`at ${pageWidth} wide, "Year" and "Time zone" share a line, and the others each take the panel's width, labels above`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: pageWidth, height: 900 });
    await loadSample(page);
    const inside = await panel(page);
    const placed = await controls(page);
    for (const one of placed) labelAbove(one);
    const [year, zone, ...others] = placed;
    expect(Math.abs((year?.control.top ?? 0) - (zone?.control.top ?? -9)), "Year and Time zone on one line").toBeLessThan(1);
    expect(Math.abs((year?.control.left ?? 0) - inside.left), "Year from the panel's left").toBeLessThan(1);
    expect(Math.abs((zone?.control.right ?? 0) - inside.right), "Time zone to the panel's right").toBeLessThan(1);
    expect(year?.control.right ?? 0).toBeLessThan(zone?.control.left ?? 0);
    for (const one of others) {
      expect(Math.abs(one.control.left - inside.left), `${one.id}: from the panel's left`).toBeLessThan(1);
      expect(Math.abs(one.control.right - inside.right), `${one.id}: to the panel's right`).toBeLessThan(1);
      expect(one.control.top, `${one.id}: on a line of its own`).toBeGreaterThan(year?.control.bottom ?? 0);
    }
    // Nothing is cut: every label is as wide as its words.
    const labels = await page
      .locator(".controls .control > :first-child")
      .evaluateAll((elements) => elements.map((element) => element.scrollWidth <= element.clientWidth + 1));
    for (const whole of labels) expect(whole).toBe(true);
  });

  test(`at ${pageWidth} wide, "Play" and "Download all as PNG" share a line, and the second fills the rest`, async ({ page }) => {
    await page.setViewportSize({ width: pageWidth, height: 900 });
    await loadSample(page);
    const play = await page.locator("#play").boundingBox();
    const all = await page.locator("#download-all").boundingBox();
    const head = await page.locator(".cards-head").boundingBox();
    expect(Math.abs((play?.y ?? 0) - (all?.y ?? -9))).toBeLessThan(1);
    expect(Math.abs((play?.x ?? 0) - (head?.x ?? -9))).toBeLessThan(1);
    expect(Math.abs((all?.x ?? 0) + (all?.width ?? 0) - (head?.x ?? 0) - (head?.width ?? 0))).toBeLessThan(1);
    expect(all?.width ?? 0).toBeGreaterThan(play?.width ?? 0);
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
  const line = () => page.locator("#drop-zone").evaluate((element) => getComputedStyle(element).borderTopColor);
  const before = await page.locator("#drop-zone").boundingBox();
  const lineBefore = await line();
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  const after = await page.locator("#drop-zone").boundingBox();
  expect(after?.height ?? 0).toBeLessThan((before?.height ?? 0) * 0.85);
  // The dashed line keeps its color, so it keeps 3 to 1 against the zone's own ground.
  expect(await line()).toBe(lineBefore);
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

/** The centers across of the drop zone's parts, and whether its words are shown. */
async function dropZone(page: Page) {
  return page.locator("#drop-zone").evaluate((zone) => {
    const parts = [zone, ":scope > svg", ".drop-title", ".drop-text", "#choose-files", ".sample"].map((part) =>
      typeof part === "string" ? zone.querySelector(part) : part,
    );
    const [middleOf, icon, title, text, choose, sample] = parts.map((element) => {
      const box = element?.getBoundingClientRect();
      return box && box.width > 0 ? box.left + box.width / 2 : null;
    });
    const titleStyle = getComputedStyle(parts[2] ?? zone);
    return {
      zone: middleOf,
      icon,
      title,
      text,
      choose,
      sample,
      sampleBelow: (parts[5]?.getBoundingClientRect().top ?? 0) >= (parts[4]?.getBoundingClientRect().bottom ?? 0),
      titleFont: titleStyle.fontFamily,
      titleSize: Number.parseFloat(titleStyle.fontSize),
      chooseGround: getComputedStyle(parts[4] ?? zone).backgroundColor,
    };
  });
}

const INK = "rgb(20, 24, 38)";

for (const pageWidth of [1280, 390]) {
  test(`at ${pageWidth} wide, the drop zone is centered, full before a load and compact after it`, async ({ page }) => {
    await page.setViewportSize({ width: pageWidth, height: 900 });
    await page.goto("./");
    const full = await dropZone(page);
    for (const part of [full.icon, full.title, full.text, full.choose, full.sample])
      expect(Math.abs((part ?? 0) - (full.zone ?? -9))).toBeLessThan(1.5);
    expect(full.sampleBelow, "the sample line is under Choose files").toBe(true);
    expect(full.titleFont).toContain("Space Grotesk");
    expect(full.titleSize).toBeGreaterThanOrEqual(24);
    expect(full.chooseGround, "Choose files is solid").toBe(INK);

    await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
    await expect(page.locator("#status")).toHaveText(/^Done\./);
    await page.mouse.move(0, 0);
    const compact = await dropZone(page);
    expect(compact.text, "no paragraph after a load").toBeNull();
    expect(compact.icon, "no icon after a load").toBeNull();
    for (const part of [compact.title, compact.choose, compact.sample])
      expect(Math.abs((part ?? 0) - (compact.zone ?? -9))).toBeLessThan(1.5);
    expect(compact.sampleBelow).toBe(true);
    expect(compact.chooseGround, "Choose files is an outline button after a load").toBe("rgba(0, 0, 0, 0)");

    await page.getByRole("button", { name: "Start over" }).click();
    await expect(page.locator("#loaded")).toBeHidden();
    await page.mouse.move(0, 0);
    expect(await dropZone(page)).toEqual(full);
  });
}

test("a badge is a bordered pill with a dot, and a row not read and the message box share a soft coral ground", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("./");
  await chooseFiles(page, [
    { name: "cja-sdr-2026-01.json", text: fixtureText("cja", "cja-sdr-2026-01.json") },
    { name: "notes.json", text: '{"hello": "world"}' },
  ]);
  await expect(page.locator("#files-summary")).toHaveText("Read 1 of 2 files.");
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-01.json")]);
  await expect(page.locator("#files-summary")).toHaveText("Read 1 of 3 files.");
  const looks = await page.locator("#files .file").evaluateAll((items) =>
    items.map((item) => {
      const label = item.querySelector(".file-label");
      const badge = label ? getComputedStyle(label) : null;
      const dot = label ? getComputedStyle(label, "::before") : null;
      const row = getComputedStyle(item);
      const detail = item.querySelector(".file-detail");
      return {
        label: label?.textContent ?? "",
        border: badge?.borderTopWidth,
        pill: Number.parseFloat(badge?.borderTopLeftRadius ?? "0") >= (label?.getBoundingClientRect().height ?? 99) / 2 - 1,
        dot: dot?.backgroundColor,
        dotSize: dot?.width,
        ground: row.backgroundColor,
        edge: `${row.borderLeftWidth} ${row.borderLeftColor}`,
        detail: detail ? `${getComputedStyle(detail).color} ${getComputedStyle(detail).fontWeight}` : "",
      };
    }),
  );
  const note = "rgb(89, 92, 99) 400";
  expect(looks).toEqual([
    {
      label: "Read",
      border: "1px",
      pill: true,
      dot: "rgb(111, 154, 18)",
      dotSize: "6px",
      ground: "rgba(0, 0, 0, 0)",
      edge: expect.stringMatching(/^0px /),
      detail: note,
    },
    {
      label: "Left out",
      border: "1px",
      pill: true,
      dot: "rgb(109, 113, 112)",
      dotSize: "6px",
      ground: "rgba(0, 0, 0, 0)",
      edge: expect.stringMatching(/^0px /),
      detail: note,
    },
    {
      label: "Not read",
      border: "1px",
      pill: true,
      dot: "rgb(229, 83, 47)",
      dotSize: "6px",
      ground: "rgb(255, 227, 220)",
      edge: "3px rgb(179, 52, 26)",
      detail: note,
    },
  ]);

  // The message box that stops a mixed set has the same ground and left edge.
  await page.getByRole("button", { name: "Start over" }).click();
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-01.json"), fixture("aa", "aa-snapshot-2026-01.json")]);
  await expect(page.locator("#problem")).toBeVisible();
  const box = await page.locator("#problem").evaluate((element) => {
    const style = getComputedStyle(element);
    return { ground: style.backgroundColor, edge: `${style.borderLeftWidth} ${style.borderLeftColor}` };
  });
  expect(box).toEqual({ ground: "rgb(255, 227, 220)", edge: "3px rgb(179, 52, 26)" });
});

for (const pageWidth of [1280, 390]) {
  test(`at ${pageWidth} wide, "What was read" and its list share one left edge and one right edge`, async ({ page }) => {
    await page.setViewportSize({ width: pageWidth, height: 900 });
    await page.goto("./");
    await chooseFiles(page, [
      { name: "cja-sdr-2026-01.json", text: fixtureText("cja", "cja-sdr-2026-01.json") },
      { name: "notes.json", text: '{"hello": "world"}' },
    ]);
    await chooseFiles(page, [fixture("cja", "cja-sdr-2026-01.json")]);
    await expect(page.locator("#files-summary")).toHaveText("Read 1 of 3 files.");
    expect(await page.locator("#files-toggle").evaluate((element) => getComputedStyle(element).fontFamily)).toContain("Space Grotesk");
    const edges = await page.locator(".ledger").evaluate((ledger) => {
      // The box of each element's own words, without its padding or an icon.
      const selectors = [
        "#files-toggle",
        "#files-summary",
        "#start-over",
        ...[...ledger.querySelectorAll(".file-name")].map((_, index) => `.file:nth-child(${index + 1}) .file-name`),
      ];
      const [title, count, over, ...names] = selectors.map((selector) => {
        const text = [...(ledger.querySelector(selector)?.childNodes ?? [])].find(
          (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
        );
        const range = document.createRange();
        if (text) range.selectNodeContents(text);
        const box = range.getBoundingClientRect();
        return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
      });
      return {
        title: title ?? { left: -1, right: -1, top: -1, bottom: -1 },
        count: count ?? { left: -1, right: -1, top: -1, bottom: -1 },
        over: over ?? { left: -1, right: -1, top: -1, bottom: -1 },
        names: names.map((name) => name.left),
        badges: [...ledger.querySelectorAll(".file-label")].map((badge) => badge.getBoundingClientRect().right),
        badgeLefts: [...ledger.querySelectorAll(".file-label")].map((badge) => badge.getBoundingClientRect().left),
      };
    });
    const left = edges.title.left;
    expect(Math.abs(edges.count.left - left), "the count").toBeLessThan(1);
    for (const name of edges.names) expect(Math.abs(name - left), "a file's name").toBeLessThan(1);
    const [right = 0] = edges.badges;
    // On a wide window the badges end at one right edge. On a phone each is under its name, at the names' left edge.
    if (pageWidth > 640) for (const badge of edges.badges) expect(Math.abs(badge - right), "a badge").toBeLessThan(1);
    else for (const badge of edges.badgeLefts) expect(Math.abs(badge - left), "a badge under its name").toBeLessThan(1);
    if (pageWidth > 640) expect(Math.abs(edges.over.right - right), '"Start over" ends where the badges do').toBeLessThan(1);
    // "Start over" is on the title's line.
    expect(Math.abs(middle(edges.over) - middle(edges.title)), '"Start over" on the title\'s line').toBeLessThan(2);
  });
}

/** The ground, the text color and the outline of a button, as shown now. */
async function looksOf(page: Page, selector: string) {
  return page.locator(selector).evaluate((element) => {
    const style = getComputedStyle(element);
    return { ground: style.backgroundColor, text: style.color, outline: `${style.outlineStyle} ${style.outlineWidth}` };
  });
}

for (const where of ["page", "player"] as const) {
  test(`on the ${where}, a pressed hide button is plain to see, and hover and focus stay distinct in both states`, async ({
    page,
    browserName,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await loadSample(page);
    if (where === "player") {
      await page.getByRole("button", { name: "Play", exact: true }).click();
      for (let step = 0; step < 15 && !(await page.locator("#player-stage button[id^='player-hide-']").count()); step += 1)
        await page.locator("#player-next").click();
    }
    const selector = where === "page" ? "#hide-vintage" : "#player-stage button[id^='player-hide-']";
    const hide = page.locator(selector);
    await page.mouse.move(0, 0);
    const plain = await looksOf(page, selector);
    await hide.hover();
    const plainHover = await looksOf(page, selector);
    await hide.click();
    await expect(page.locator(selector)).toHaveAttribute("aria-pressed", "true");
    // At once, with the pointer still on the button. A browser may wait for the pointer to move to see the new button under it.
    const box = await page.locator(selector).boundingBox();
    await page.mouse.move((box?.x ?? 0) + (box?.width ?? 0) / 2 + 1, (box?.y ?? 0) + (box?.height ?? 0) / 2);
    const clicked = await looksOf(page, selector);
    await page.mouse.move(0, 0);
    await page.locator(selector).blur();
    const pressed = await looksOf(page, selector);
    await page.locator(selector).hover();
    const pressedHover = await looksOf(page, selector);
    await page.mouse.move(0, 0);
    // A focus by the keyboard, so every browser shows its ring. WebKit on a Mac moves to buttons with Alt and Tab.
    const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
    await page.locator(selector).focus();
    await page.keyboard.press(`Shift+${tab}`);
    await page.keyboard.press(tab);
    await expect(page.locator(selector)).toBeFocused();
    const pressedFocus = await looksOf(page, selector);

    expect(pressed.ground, "pressed is the ink ground").toBe(INK);
    expect(pressed.text).toBe("rgb(255, 255, 255)");
    expect(pressed.ground).not.toBe(plain.ground);
    expect(plainHover.ground, "hover differs from rest, not pressed").not.toBe(plain.ground);
    expect(pressedHover.ground, "hover differs from rest, pressed").not.toBe(pressed.ground);
    expect(pressedFocus.outline, "a focus ring when pressed").toBe("solid 3px");
    // Four looks a person can tell apart, and a click shows a plain change under the pointer.
    expect(plainHover.ground, "hover, not pressed, differs from pressed").not.toBe(pressed.ground);
    expect(new Set([plain.ground, plainHover.ground, pressed.ground, pressedHover.ground]).size).toBe(4);
    expect(clicked.ground).toBe(pressedHover.ground);
    expect(contrastOf(clicked.ground, plainHover.ground), "the click is plain to see").toBeGreaterThanOrEqual(3);
    for (const look of [plainHover, pressed, pressedHover]) expect(contrastOf(look.text, look.ground)).toBeGreaterThanOrEqual(4.5);
  });
}

/** The contrast of two colors given as "rgb(r, g, b)". */
function contrastOf(a: string, b: string): number {
  const [light, dark] = [a, b]
    .map((color) => {
      const [red = 0, green = 0, blue = 0] = (color.match(/\d+/g) ?? []).map((part) => {
        const value = Number(part) / 255;
        return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    })
    .toSorted((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

for (const pageWidth of [1280, 1024, 768]) {
  test(`at ${pageWidth} wide with AA files, the controls leave no hole where "People" was`, async ({ page }) => {
    await page.setViewportSize({ width: pageWidth, height: 900 });
    await page.goto("./");
    await page.getByRole("button", { name: "Try with sample AA SDR data" }).click();
    await expect(page.locator("#status")).toHaveText(/^Done\./);
    const inside = await panel(page);
    const placed = (await controls(page)).filter((one) => one.id !== "names-switch");
    const last = placed.at(-1);
    expect(last?.id).toBe("card-name");
    expect(Math.abs((last?.control.right ?? 0) - inside.right), "the last control ends at the panel's inner right").toBeLessThan(1);
  });
}

test('after a load, "Choose files" looks and behaves as the other outline buttons', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await loadSample(page);
  await page.mouse.move(0, 0);
  const [rest, playRest] = [await looksOf(page, "#choose-files"), await looksOf(page, "#play")];
  await page.locator("#play").hover();
  const playHover = await looksOf(page, "#play");
  await page.locator("#choose-files").hover();
  const hover = await looksOf(page, "#choose-files");
  expect(rest).toEqual(playRest);
  expect(hover).toEqual(playHover);
});

test('at 1280 wide, the drop zone\'s words keep "sdr-grader" on one line', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("./");
  const lines = await page.locator(".drop-text").evaluate((element) => {
    const text = element.firstChild;
    const at = text?.textContent?.indexOf("sdr-grader") ?? -1;
    if (!text || at < 0) return -1;
    const range = document.createRange();
    range.setStart(text, at);
    range.setEnd(text, at + "sdr-grader".length);
    return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
  });
  expect(lines).toBe(1);
});

test("under dragged files, the drop zone is not lighter than at rest", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("./");
  const zone = page.locator("#drop-zone");
  const ground = () => zone.evaluate((element) => getComputedStyle(element).backgroundColor);
  const rest = await ground();
  const transfer = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(["{}"], "a.json", { type: "application/json" }));
    return data;
  });
  await zone.dispatchEvent("dragenter", { dataTransfer: transfer });
  await expect(zone).toHaveClass(/is-over/);
  const over = await ground();
  // A darker ground has a higher contrast against white.
  expect(contrastOf(over, "rgb(255, 255, 255)")).toBeGreaterThan(contrastOf(rest, "rgb(255, 255, 255)"));
  await expect(zone).toHaveCSS("border-top-style", "solid");
});

for (const where of ["page", "player"] as const) {
  test(`on the ${where}, Tab goes from a card's hide button to "Copy", "Alt text", "Share" and "PNG"`, async ({ page, browserName }) => {
    // The share sheet is made available, as the share tests do.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
      Object.defineProperty(navigator, "share", { value: async () => {}, configurable: true });
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await loadSample(page);
    const prefix = where === "page" ? "" : "player-";
    if (where === "player") {
      await page.getByRole("button", { name: "Play", exact: true }).click();
      for (let step = 0; step < 15 && !(await page.locator("#player-hide-vintage").count()); step += 1)
        await page.keyboard.press("ArrowRight");
    }
    const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
    await page.locator(`#${prefix}hide-vintage`).focus();
    const ids: string[] = [];
    for (let step = 0; step < 4; step += 1) {
      await page.keyboard.press(tab);
      ids.push(await page.evaluate(() => document.activeElement?.id ?? ""));
    }
    const shown = await page
      .locator(`#${prefix}hide-vintage`)
      .locator("xpath=..")
      .locator("button")
      .evaluateAll((buttons) => buttons.map((button) => button.id));
    // "Copy" only where the browser can put an image on the clipboard.
    const expected = ["copy", "alt", "share", "png"].map((key) => `${prefix}${key}-vintage`).filter((id) => shown.includes(id));
    expect(expected.length).toBeGreaterThanOrEqual(3);
    expect(ids.slice(0, expected.length)).toEqual(expected);
    // On screen too, the buttons follow the document: left to right, then top to bottom.
    const places = await page
      .locator(`#${prefix}hide-vintage`)
      .locator("xpath=..")
      .locator(".card-buttons button")
      .evaluateAll((buttons) =>
        buttons.map((button) => [button.getBoundingClientRect().top, button.getBoundingClientRect().left] as const),
      );
    for (const [index, [top, left]] of places.entries()) {
      const [beforeTop, beforeLeft] = places[index - 1] ?? [top, left - 1];
      expect(
        top > beforeTop + 1 || (Math.abs(top - beforeTop) < 1 && left > beforeLeft),
        `button ${index + 1} comes after the one before`,
      ).toBe(true);
    }
  });
}

test("at 844 by 390, the player's action buttons start at one place and keep one width, with a hide button or without", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await loadSample(page);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  const seen: Array<{ hide: boolean; left: number; width: number }> = [];
  for (let step = 0; step < 15; step += 1) {
    const [row] = await rows(page, "#player-stage");
    if (row?.actions[0]) seen.push({ hide: Boolean(row.hide), left: row.actions[0].left, width: width(row.actions[0]) });
    if (step < 14) await page.keyboard.press("ArrowRight");
  }
  expect(seen.some((one) => one.hide)).toBe(true);
  expect(seen.some((one) => !one.hide)).toBe(true);
  const [first] = seen;
  for (const one of seen) {
    expect(Math.abs(one.left - (first?.left ?? 0)), "the actions start at one place").toBeLessThan(1);
    expect(Math.abs(one.width - (first?.width ?? 0)), "the actions keep one width").toBeLessThan(1);
  }
});

test("with no clipboard and no share, a lone PNG button is as wide as one of three, at the line's start", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "clipboard", { get: () => undefined, configurable: true });
    Object.defineProperty(Navigator.prototype, "share", { get: () => undefined, configurable: true });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await loadSample(page);
  const found = await rows(page, "#card-list");
  for (const row of found) {
    expect(row.actions.length, row.name).toBe(1);
    checkRow(row);
    const gap = 6;
    expect(Math.abs(width(row.actions[0] ?? row.bar) - (width(row.bar) - 2 * gap) / 3), `${row.name}: one of three`).toBeLessThan(1);
  }
});

/** Every label a card's action button can show: its own word, and how a copy or a share went. */
const LABELS = ["Copied", "Not copied", "Not shared"] as const;

/** Makes the clipboard and the share sheet answer as the test needs, so every button is there and every label can be forced. */
async function stubAnswers(page: Page, works: boolean, share: boolean): Promise<void> {
  await page.addInitScript(
    ([ok, withShare]) => {
      const answer = async () => {
        if (!ok) throw new DOMException("Refused by the test.", "NotAllowedError");
      };
      Object.defineProperty(Navigator.prototype, "clipboard", { get: () => ({ write: answer, writeText: answer }), configurable: true });
      Object.defineProperty(globalThis, "ClipboardItem", {
        value: Object.assign(function ClipboardItem() {}, { supports: () => true }),
        configurable: true,
      });
      Object.defineProperty(navigator, "canShare", { value: withShare ? () => true : undefined, configurable: true });
      Object.defineProperty(navigator, "share", { value: withShare ? answer : undefined, configurable: true });
    },
    [works, share] as const,
  );
}

interface RowNow {
  bar: number;
  widths: number[];
  heights: number[];
  whole: boolean[];
  labels: string[];
}

async function rowNow(page: Page, hide: string): Promise<RowNow> {
  return page
    .locator(hide)
    .locator("xpath=..")
    .evaluate((bar) => {
      const buttons = [...bar.querySelectorAll(".card-buttons button")];
      return {
        bar: bar.getBoundingClientRect().height,
        widths: buttons.map((button) => button.getBoundingClientRect().width),
        heights: buttons.map((button) => button.getBoundingClientRect().height),
        whole: buttons.map((button) => button.scrollWidth <= button.clientWidth),
        labels: buttons.map((button) => button.textContent ?? ""),
      };
    });
}

const CASES = [
  // Where the row is narrowest: a phone, the three-column grid just past 900, and a laptop.
  { where: "page", width: 320, height: 900, works: false, share: true },
  { where: "page", width: 390, height: 900, works: false, share: true },
  { where: "page", width: 768, height: 900, works: false, share: true },
  { where: "page", width: 901, height: 900, works: false, share: true },
  { where: "page", width: 901, height: 900, works: false, share: false },
  { where: "page", width: 1024, height: 900, works: false, share: true },
  { where: "page", width: 1024, height: 900, works: true, share: true },
  { where: "page", width: 1180, height: 900, works: false, share: true },
  { where: "page", width: 1280, height: 900, works: false, share: true },
  { where: "player", width: 320, height: 568, works: false, share: true },
  { where: "player", width: 568, height: 320, works: false, share: true },
  { where: "player", width: 844, height: 390, works: false, share: true },
  { where: "player", width: 1280, height: 800, works: false, share: true },
] as const;

for (const { where, width: pageWidth, height: pageHeight, works, share } of CASES) {
  test(`on the ${where} at ${pageWidth} by ${pageHeight}, ${works ? "a copy that works" : "a copy or share that fails"}${share ? "" : " with no share"}: no label wraps or is cut, and the row keeps its size`, async ({
    page,
  }) => {
    await stubAnswers(page, works, share);
    await page.setViewportSize({ width: pageWidth, height: pageHeight });
    await loadSample(page);
    const prefix = where === "page" ? "" : "player-";
    if (where === "player") {
      await page.getByRole("button", { name: "Play", exact: true }).click();
      for (let step = 0; step < 15 && !(await page.locator("#player-hide-vintage").count()); step += 1)
        await page.keyboard.press("ArrowRight");
    }
    const hide = `#${prefix}hide-vintage`;
    const before = await rowNow(page, hide);
    expect(before.labels.length).toBe(share ? 4 : 3);
    for (const whole of before.whole) expect(whole).toBe(true);
    // A share that works says nothing on its button, so only a failed share is forced.
    for (const key of share && !works ? ["copy", "alt", "share"] : ["copy", "alt"]) {
      const button = page.locator(`#${prefix}${key}-vintage`);
      await button.click();
      const said = key === "share" ? "Not shared" : works ? "Copied" : "Not copied";
      expect(LABELS).toContain(said);
      await expect(button).toHaveText(said, { timeout: 10_000 });
      const now = await rowNow(page, hide);
      expect(Math.abs(now.bar - before.bar), `${said}: the row keeps its height`).toBeLessThan(0.5);
      for (const [index, size] of now.widths.entries()) {
        expect(Math.abs(size - (before.widths[index] ?? 0)), `${said}: a button keeps its width`).toBeLessThan(0.5);
        expect(Math.abs((now.heights[index] ?? 0) - 32), `${said}: a button is one line, 32 high`).toBeLessThan(0.5);
        expect(now.whole[index], `${said}: "${now.labels[index]}" is not cut`).toBe(true);
      }
    }
    if (where === "page") {
      // Every card of the grid still has the same row, the wider summary aside.
      const heights = await page
        .locator("#card-list article:not(.card-featured) .card-bar")
        .evaluateAll((bars) => bars.map((bar) => bar.getBoundingClientRect().height));
      for (const one of heights) expect(Math.abs(one - (heights[0] ?? 0))).toBeLessThan(0.5);
    }
  });
}

/**
 * The height of the image in the player in a short window, with four buttons, as measured before
 * the card's buttons became a flex row. It is the same in the three browsers. The last card's is
 * smaller, since "Replay" and "Download all as PNG" take a line of their own.
 */
const SHORT_WINDOWS = [
  { pageWidth: 568, pageHeight: 320, floor: { card: 98, last: 44 } },
  { pageWidth: 844, pageHeight: 390, floor: { card: 162, last: 162 } },
] as const;

for (const { pageWidth, pageHeight, floor } of SHORT_WINDOWS) {
  for (const shape of ["square", "story"] as const) {
    test(`in the player at ${pageWidth} by ${pageHeight}, ${shape}, four buttons stay on one line and the image keeps its room`, async ({
      page,
    }) => {
      await stubAnswers(page, false, true);
      await page.setViewportSize({ width: pageWidth, height: pageHeight });
      await loadSample(page);
      await page.getByLabel("Shape", { exact: true }).selectOption(shape);
      await page.getByRole("button", { name: "Play", exact: true }).click();
      const seen: string[] = [];
      // A card with a hide button, one without, and the last card.
      for (let step = 0; step < 16; step += 1) {
        const key = ((await page.locator('#player-stage [id^="player-png-"]').getAttribute("id")) ?? "").slice("player-png-".length);
        const last = (await page.locator("#player-next").getAttribute("aria-disabled")) === "true";
        if (key === "vintage" || key === "busiest-month" || last) {
          seen.push(key);
          // The longest labels, forced: "Not copied" and "Not shared".
          for (const action of ["copy", "share"]) await page.locator(`#player-${action}-${key}`).click();
          await expect(page.locator(`#player-share-${key}`)).toHaveText("Not shared", { timeout: 10_000 });
          await expect(page.locator(`#player-copy-${key}`)).toHaveText("Not copied", { timeout: 10_000 });
          const row = await page.locator("#player-stage article").evaluate((card) => {
            const buttons = [...card.querySelectorAll(".card-buttons button")];
            return {
              count: buttons.length,
              tops: new Set(buttons.map((button) => Math.round(button.getBoundingClientRect().top))).size,
              bar: card.querySelector(".card-bar")?.getBoundingClientRect().height ?? 0,
              whole: buttons.every((button) => button.scrollWidth <= button.clientWidth),
              image: card.querySelector(".card-image")?.getBoundingClientRect().height ?? 0,
            };
          });
          expect(row.count, key).toBe(4);
          expect(row.tops, `${key}: the buttons are on one line`).toBe(1);
          expect(Math.abs(row.bar - 32), `${key}: the row is 32 high`).toBeLessThan(0.5);
          expect(row.whole, `${key}: no label is cut`).toBe(true);
          expect(row.image, `${key}: the image is as tall as before`).toBeGreaterThanOrEqual((last ? floor.last : floor.card) - 1);
        }
        if (last) break;
        await page.keyboard.press("ArrowRight");
      }
      expect(seen).toEqual(expect.arrayContaining(["busiest-month", "vintage", "summary"]));
    });
  }
}

test("every button is one of two sizes, and the named ones are the size they should be", async ({ page }) => {
  await stubAnswers(page, true, true);
  await page.setViewportSize({ width: 1280, height: 900 });
  const sizes = (scope: string) =>
    page.locator(`${scope} button.button:visible`).evaluateAll((buttons) =>
      buttons.map((button) => {
        const style = getComputedStyle(button);
        return {
          name: button.id || button.textContent?.trim() || "",
          kind: button.classList.contains("button-link") ? "link" : button.classList.contains("button-small") ? "small" : "regular",
          size: `${Math.round(button.getBoundingClientRect().height * 2) / 2} ${style.borderTopLeftRadius} ${style.fontSize} ${style.fontWeight}`,
        };
      }),
    );
  const SIZE = { regular: "44 8px 15px 500", small: "32 6px 13px 500", link: "44 8px 13px 500" };
  const check = (found: Array<{ name: string; kind: string; size: string }>) => {
    expect(found.length).toBeGreaterThan(0);
    for (const one of found) expect(one.size, `${one.name} (${one.kind})`).toBe(SIZE[one.kind as keyof typeof SIZE]);
  };
  await page.goto("./");
  const start = await sizes("body");
  check(start);
  const kind = (found: typeof start, name: string) => found.find((one) => one.name === name)?.kind;
  expect([kind(start, "choose-files"), kind(start, "try-sample-aa"), kind(start, "try-sample-cja")]).toEqual(["regular", "small", "small"]);
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#status")).toHaveText(/^Done\./);
  const loaded = await sizes("body");
  check(loaded);
  expect([
    kind(loaded, "play"),
    kind(loaded, "download-all"),
    kind(loaded, "hide-vintage"),
    kind(loaded, "png-vintage"),
    kind(loaded, "start-over"),
  ]).toEqual(["regular", "regular", "small", "small", "link"]);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  const first = await sizes("#player");
  check(first);
  expect([kind(first, "player-close"), kind(first, "player-previous"), kind(first, "player-next")]).toEqual([
    "small",
    "regular",
    "regular",
  ]);
  for (let step = 0; step < 14; step += 1) await page.keyboard.press("ArrowRight");
  const last = await sizes("#player");
  check(last);
  expect([kind(last, "player-replay"), kind(last, "player-download")]).toEqual(["regular", "regular"]);
});

test.describe("in a forced colors mode, e.g., Windows high contrast", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Only Chromium can emulate forced colors.");

  test("a pressed hide button differs from one not pressed, and each switch shows its track and knob", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.setViewportSize({ width: 1280, height: 900 });
    await loadSample(page);
    await page.mouse.move(0, 0);
    const look = (selector: string) =>
      page.locator(selector).evaluate((element) => {
        // A ground with no color shows the page's ground, so two buttons that look alike compare alike.
        const style = getComputedStyle(element);
        const ground = style.backgroundColor.endsWith(", 0)") ? getComputedStyle(document.body).backgroundColor : style.backgroundColor;
        return `${ground} ${style.color}`;
      });
    const off = await look("#hide-vintage");
    await page.locator("#hide-vintage").click();
    await expect(page.locator("#hide-vintage")).toHaveAttribute("aria-pressed", "true");
    await page.mouse.move(0, 0);
    await page.locator("#hide-vintage").blur();
    expect(await look("#hide-vintage")).not.toBe(off);
    // The names switch: a track with a line, and a knob of its own color, off and on.
    for (const pressed of [false, true]) {
      const parts = await page.locator("#names-switch").evaluate((button) => {
        const track = button.querySelector(".switch-track");
        const knob = button.querySelector(".switch-knob");
        const [trackStyle, knobStyle] = [track, knob].map((part) => (part ? getComputedStyle(part) : null));
        return {
          line: trackStyle?.borderTopStyle ?? "",
          track: trackStyle?.backgroundColor ?? "",
          trackText: trackStyle?.color ?? "",
          knob: knobStyle?.backgroundColor ?? "",
        };
      });
      expect(parts.line, `pressed ${pressed}: the track has a line`).toBe("solid");
      expect(parts.knob, `pressed ${pressed}: the knob differs from the track`).not.toBe(parts.track);
      if (pressed) expect(parts.knob, "pressed: the knob takes the highlight text color").toBe(parts.trackText);
      if (!pressed) await page.locator("#names-switch").click();
    }
  });

  test("the player and the privacy panel keep a line and their marks", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.setViewportSize({ width: 1280, height: 900 });
    await loadSample(page);

    const privacy = await page.locator("#privacy").evaluate((aside) => {
      const style = getComputedStyle(aside);
      const bar = getComputedStyle(aside.querySelector(".privacy-title")!, "::before");
      const dot = getComputedStyle(aside.querySelector("li")!, "::before");
      return {
        line: style.borderTopStyle,
        ground: style.backgroundColor,
        text: style.color,
        bar: bar.backgroundColor,
        dot: dot.backgroundColor,
      };
    });
    expect(privacy.line, "the privacy panel has a line").toBe("solid");
    expect(privacy.bar, "the bar above the heading differs from the ground").not.toBe(privacy.ground);
    expect(privacy.bar, "the bar is the color of the text").toBe(privacy.text);
    expect(privacy.dot, "a bullet differs from the ground").not.toBe(privacy.ground);
    expect(privacy.dot, "a bullet is the color of the text").toBe(privacy.text);

    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.locator("#player-next").click();
    const player = await page.locator("#player").evaluate((dialog) => {
      const style = getComputedStyle(dialog);
      const full = getComputedStyle(dialog.querySelector(".player-segment.is-full")!);
      const empty = getComputedStyle(dialog.querySelector(".player-segment:not(.is-full)")!);
      return {
        line: style.borderTopStyle,
        ground: style.backgroundColor,
        text: style.color,
        fullLine: full.borderTopStyle,
        fullGround: full.backgroundColor,
        emptyLine: empty.borderTopStyle,
        emptyGround: empty.backgroundColor,
      };
    });
    expect(player.line, "the player has a line").toBe("solid");
    expect(player.fullLine, "a full segment has a line").toBe("solid");
    expect(player.emptyLine, "an empty segment has a line").toBe("solid");
    expect(player.fullGround, "a full segment differs from an empty one").not.toBe(player.emptyGround);
    expect(player.fullGround, "a full segment is the color of the text").toBe(player.text);

    await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
    await page.getByRole("button", { name: "Auto-play" }).click();
    const shown = await page.locator(".player-segment.is-shown").evaluate((segment) => ({
      animation: getComputedStyle(segment).animationName,
      ground: getComputedStyle(segment).backgroundColor,
    }));
    expect(shown.animation, "reduced motion: no fill animation").toBe("none");
    expect(shown.ground, "reduced motion: the shown segment is full at once").toBe(player.text);
  });

  test("each badge's dot differs from its pill, for a file read, left out and not read", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("./");
    await chooseFiles(page, [
      { name: "cja-sdr-2026-01.json", text: fixtureText("cja", "cja-sdr-2026-01.json") },
      { name: "notes.json", text: '{"hello": "world"}' },
    ]);
    await expect(page.locator("#files-summary")).toHaveText("Read 1 of 2 files.");
    await chooseFiles(page, [fixture("cja", "cja-sdr-2026-01.json")]);
    await expect(page.locator("#files-summary")).toHaveText("Read 1 of 3 files.");
    const badges = await page.locator("#files .file-label").evaluateAll((labels) =>
      labels.map((label) => {
        // A pill with no ground of its own shows the page's ground.
        const pill = getComputedStyle(label).backgroundColor;
        return {
          label: label.textContent ?? "",
          pill: pill.endsWith(", 0)") ? getComputedStyle(document.body).backgroundColor : pill,
          word: getComputedStyle(label).color,
          dot: getComputedStyle(label, "::before").backgroundColor,
        };
      }),
    );
    expect(badges.map((badge) => badge.label)).toEqual(["Read", "Left out", "Not read"]);
    for (const badge of badges) {
      expect(badge.dot, `${badge.label}: the dot differs from its pill`).not.toBe(badge.pill);
      // A system color only: the dot is the color of the badge's word.
      expect(badge.dot, `${badge.label}: the dot is the color of the word`).toBe(badge.word);
    }
  });
});

test('"Your cards" and "What was read" are two separate landmarks', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await loadSample(page);
  const cards = page.getByRole("region", { name: "Your cards" });
  const files = page.getByRole("region", { name: "What was read" });
  await expect(cards).toBeVisible();
  await expect(files).toBeVisible();
  await expect(files.locator("#card-list")).toHaveCount(0);
  await expect(cards.locator("#files-toggle")).toHaveCount(0);
});

test.describe("on a touch screen", () => {
  // Firefox has no mobile mode in Playwright.
  test.skip(({ browserName }) => browserName === "firefox", "Playwright's Firefox has no touch screen to look like.");
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("a field's text is 16 pixels, so a phone does not zoom in on it, and it fits its field", async ({ page }) => {
    await page.goto("./");
    await page.locator("#try-sample-cja").click();
    await expect(page.locator("#card-list article")).not.toHaveCount(0);
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    const sizes = await page.locator(".field").evaluateAll((fields) => fields.map((field) => getComputedStyle(field).fontSize));
    expect(sizes).toHaveLength(4);
    expect(new Set(sizes)).toEqual(new Set(["16px"]));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
});

test("no button's text can be selected by a long press", async ({ page }) => {
  await page.goto("./");
  const selectable = await page.locator(".button").evaluateAll(
    (buttons) =>
      buttons.filter((button) => {
        const style = getComputedStyle(button);
        return (style.userSelect || style.webkitUserSelect) !== "none";
      }).length,
  );
  expect(selectable).toBe(0);
});
