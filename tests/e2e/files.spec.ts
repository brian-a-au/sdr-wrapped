import { readdirSync } from "node:fs";
import { chooseFiles, dropFiles, expected, fixture, fixtureText, rows } from "./helpers/files.ts";
import { expect, test } from "./helpers/test.ts";

const aa = expected.aa;
const cja = expected.cja;

test("a year of files from the file picker is read, whatever the order", async ({ page }) => {
  await page.goto("./");
  const files = readdirSync(fixture("aa")).toSorted().toReversed();
  await chooseFiles(
    page,
    files.map((file) => fixture("aa", file)),
  );

  await expect(page.locator("#chips > *")).toHaveText(["Loaded:", aa.implementation.name, `${aa.snapshots} snapshots, Jan to Dec`]);
  await expect(page.locator("#files-summary")).toHaveText(`Read ${aa.snapshots} of ${aa.snapshots} files.`);
  const list = await rows(page);
  const { january, december } = aa;
  expect(list[0]).toEqual([
    "aa-snapshot-2026-01.json",
    "Read",
    `Report suite snapshot, Jan 28, 2026. ${january.dimensions} dimensions, ${january.metrics} metrics, ${january.segments} segments, ${january.calculatedMetrics} calculated metrics.`,
  ]);
  expect(list.at(-1)).toEqual([
    "aa-snapshot-2026-12.json",
    "Read",
    `Report suite snapshot, Dec 28, 2026. ${december.dimensions} dimensions, ${december.metrics} metrics, ${december.segments} segments, ${december.calculatedMetrics} calculated metrics.`,
  ]);
});

test("dropped files are read, and the kind comes from what is inside, not from the name", async ({ page }) => {
  await page.goto("./");
  const dropZone = page.locator("#drop-zone");
  await dropFiles(page, dropZone, [
    { name: "notes.txt", text: fixtureText("cja", "cja-sdr-2026-03.json") },
    { name: "aa-snapshot.json", text: fixtureText("grader", "grade-2026-01.json") },
  ]);

  await expect(page.locator("#chips > *")).toHaveText(["Loaded:", cja.implementation.name, "1 snapshot, Mar 2026", "1 grade, pack 2.0"]);
  expect((await rows(page)).map(([name, label, detail]) => [name, label, detail?.split(",")[0]])).toEqual([
    ["aa-snapshot.json", "Read", "Grade"],
    ["notes.txt", "Read", "Data view snapshot"],
  ]);
  await expect(dropZone).not.toHaveClass(/is-over/);
});

test("files loaded in two steps are kept together, and a file loaded twice is left out", async ({ page }) => {
  await page.goto("./");
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-01.json")]);
  await expect(page.locator("#chips > *").nth(2)).toHaveText("1 snapshot, Jan 2026");
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-02.json")]);
  await expect(page.locator("#chips > *").nth(2)).toHaveText("2 snapshots, Jan to Feb");

  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-01.json")]);
  await expect(page.locator("#files-summary")).toHaveText("Read 2 of 3 files.");
  expect((await rows(page)).at(-1)).toEqual([
    "cja-sdr-2026-01.json",
    "Left out",
    "This has the same time as cja-sdr-2026-01.json, so it was left out.",
  ]);
});

test("a load that fails while it is shown leaves the files held before it, and the next load works", async ({ page }) => {
  await page.goto("./");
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
  // Nothing was loaded, so the page is as it was: no "What was read" section, and the large heading.
  await expect(page.locator("#loaded")).toBeHidden();
  await expect(page.locator("#page")).not.toHaveClass(/is-loaded/);

  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-02.json")]);
  await expect(page.locator("#status")).toHaveText("Done. 1 of 1 read.");
  await expect(page.locator("#loaded")).toBeVisible();
  await expect(page.locator("#page")).toHaveClass(/is-loaded/);
  await expect(page.locator("#chips > *").nth(2)).toHaveText("1 snapshot, Feb 2026");
});

test("a load that fails after files from more than one implementation leaves their message", async ({ page }) => {
  await page.goto("./");
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-01.json"), fixture("aa", "aa-snapshot-2026-01.json")]);
  const message = `These files are from more than one implementation: ${cja.implementation.id}, ${aa.implementation.id}. Load the files of one report suite or one data view at a time.`;
  await expect(page.getByRole("alert")).toHaveText(message);
  // The test, not the page, makes the browser fail once while the page shows the next file.
  await page.evaluate(() => {
    Object.defineProperty(HTMLElement.prototype, "replaceChildren", {
      configurable: true,
      value() {
        Reflect.deleteProperty(HTMLElement.prototype, "replaceChildren");
        throw new Error("A failure made by the test.");
      },
    });
  });
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-02.json")]);
  await expect(page.locator("#status")).toHaveText("Something went wrong while reading. Try again, or reload the page.");
  await expect(page.getByRole("alert")).toHaveText(message);
  await expect(page.locator("#loaded")).toBeVisible();
  await expect(page.locator("#page")).toHaveClass(/is-loaded/);
  await expect(page.locator("#files .file")).toHaveCount(2);
});

test("after a load that fails, a change of the zone or the year draws the files held, never the failed ones", async ({ page }) => {
  await page.goto("./");
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-01.json")]);
  await expect(page.locator("#chips > *").nth(2)).toHaveText("1 snapshot, Jan 2026");
  const cards = await page.locator("#card-list article").count();
  // The test, not the page, makes the browser fail once while the page shows the next file.
  await page.evaluate(() => {
    Object.defineProperty(HTMLElement.prototype, "replaceChildren", {
      configurable: true,
      value() {
        Reflect.deleteProperty(HTMLElement.prototype, "replaceChildren");
        throw new Error("A failure made by the test.");
      },
    });
  });
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-02.json")]);
  await expect(page.locator("#status")).toHaveText("Something went wrong while reading. Try again, or reload the page.");
  // The cards, and so "Download all", are those of the files held.
  await expect(page.locator("#card-list article")).toHaveCount(cards);

  await page.getByLabel("Time zone", { exact: true }).selectOption("America/Los_Angeles");
  await expect(page.locator("#chips > *").nth(2)).toHaveText("1 snapshot, Jan 2026");
  await expect(page.locator("#card-list article")).toHaveCount(cards);
  await page.getByLabel("Year", { exact: true }).selectOption(String(cja.year));
  await expect(page.locator("#chips > *").nth(2)).toHaveText("1 snapshot, Jan 2026");
  await expect(page.locator("#card-list article")).toHaveCount(cards);

  // The same file loads now, and its cards are more than those of the file held: the checks above could tell them apart.
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-02.json")]);
  await expect(page.locator("#chips > *").nth(2)).toHaveText("2 snapshots, Jan to Feb");
  expect(await page.locator("#card-list article").count()).toBeGreaterThan(cards);
});

test("after a load of another implementation that fails while its cards are drawn, the name typed stays on the field and the cards", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample AA SDR data" }).click();
  await expect(page.locator("#card-list article svg")).toHaveCount(10);
  const field = page.getByLabel("Name on the cards");
  await field.fill("Orbit Lab");
  const summary = page.getByRole("article", { name: "Summary", exact: true }).locator("svg text");
  await expect.poll(async () => (await summary.allTextContents()).join(" ")).toContain("Orbit Lab, ");
  // The test, not the page, makes the browser fail once, as the cards of the next load are put on the page.
  // Every other call goes through. The stand-in removes itself when it throws.
  await page.evaluate(() => {
    Object.defineProperty(HTMLElement.prototype, "replaceChildren", {
      configurable: true,
      value(this: HTMLElement, ...nodes: Array<Node | string>) {
        if (this.id !== "card-list") return Element.prototype.replaceChildren.apply(this, nodes);
        Reflect.deleteProperty(HTMLElement.prototype, "replaceChildren");
        throw new Error("A failure made by the test.");
      },
    });
  });
  // Files of the person's own from another implementation take the sample's place.
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-01.json")]);
  await expect(page.locator("#status")).toHaveText("Something went wrong while reading. Try again, or reload the page.");

  await expect(field).toHaveValue("Orbit Lab");
  await expect.poll(async () => (await summary.allTextContents()).join(" ")).toContain("Orbit Lab, ");
  expect((await summary.allTextContents()).join(" ")).not.toContain(cja.implementation.name);
  // A redraw keeps it too.
  await page.getByLabel("Time zone", { exact: true }).selectOption("America/Los_Angeles");
  await expect(field).toHaveValue("Orbit Lab");
  await expect.poll(async () => (await summary.allTextContents()).join(" ")).toContain("Orbit Lab, ");
});

test("a file the page cannot use gets a plain message", async ({ page }) => {
  await page.goto("./");
  const fallback = JSON.parse(fixtureText("grader", "grade-2026-01.json")) as Record<string, unknown>;
  fallback.generated_at_source = "fallback";
  const broken = JSON.parse(fixtureText("aa", "aa-snapshot-2026-01.json")) as { components: Record<string, unknown> };
  broken.components.segments = "none";
  await chooseFiles(page, [
    { name: "export.csv", text: "id,name\n1,Orders" },
    { name: "other.json", text: '{"hello": "world"}' },
    { name: "no-time.json", text: JSON.stringify(fallback) },
    { name: "broken.json", text: JSON.stringify(broken) },
    { name: "empty.json", text: "" },
  ]);

  await expect(page.locator("#files-summary")).toHaveText("Read 0 of 5 files.");
  // A file was not read, so the list opens by itself to say why.
  await expect(page.getByRole("button", { name: "What was read" })).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#files")).toBeVisible();
  await expect(page.locator("#chips")).toBeHidden();
  expect(await rows(page)).toEqual([
    ["no-time.json", "Left out", "This grade has no real snapshot time, so it was left out."],
    ["export.csv", "Not read", "This is not a JSON file."],
    [
      "other.json",
      "Not read",
      "This is not a file this page knows. It reads aa_auto_sdr or cja_auto_sdr JSON output or snapshots, and sdr-grader JSON output.",
    ],
    ["broken.json", "Not read", "This looks like an aa_auto_sdr snapshot, but components.segments is not a list."],
    ["empty.json", "Not read", "This file is empty."],
  ]);
});

test("files from more than one implementation stop the page, with the IDs named", async ({ page }) => {
  await page.goto("./");
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-01.json"), fixture("aa", "aa-snapshot-2026-01.json")]);

  await expect(page.getByRole("alert")).toHaveText(
    `These files are from more than one implementation: ${cja.implementation.id}, ${aa.implementation.id}. Load the files of one report suite or one data view at a time.`,
  );
  await expect(page.locator("#chips")).toBeHidden();
  await expect(page.locator("#status")).toHaveText("These files cannot be used together.");
  await expect(page.locator("#files .file")).toHaveCount(2);

  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByRole("alert")).toBeHidden();
  await chooseFiles(page, [fixture("aa", "aa-snapshot-2026-01.json")]);
  await expect(page.locator("#chips > *").nth(1)).toHaveText(aa.implementation.name);
});

test("text from a file is shown as text, never run as HTML", async ({ page }) => {
  await page.goto("./");
  const markup = `<img src=x onerror="document.title='run'"><script>document.title='run'</script>`;
  const hostile = JSON.parse(fixtureText("cja", "cja-sdr-2026-01.json")) as { metadata: Record<string, string> };
  hostile.metadata["Data View Name"] = markup;
  // A file name cannot hold a slash, so the name has the part of the markup with none.
  const name = `${markup.split("<script>")[0]}.json`;
  await chooseFiles(page, [
    { name, text: JSON.stringify(hostile) },
    { name: "<i>bad</i>.json", text: "<svg onload=\"document.title='run'\">" },
  ]);

  await expect(page.locator("#chips > *").nth(1)).toHaveText(markup);
  await expect(page.locator("#files .file-name").first()).toHaveText(name);
  await expect(page.locator("#files .file-name").last()).toHaveText("<i>bad</i>.json");
  await expect(page.locator("#loaded").locator("img, script, i, b")).toHaveCount(0);
  // The only drawings are the card images the page makes itself, and the arrow of the list of files.
  await expect(page.locator("#loaded svg:not(.card-image)")).toHaveCount(1);
  await expect(page.locator("#files-toggle svg")).toHaveCount(1);
  await expect(page).toHaveTitle("sdr-wrapped");
});

test("a file of one day that is far smaller than another says so, and the cards show no growth from it", async ({ page }) => {
  const { uneven } = expected;
  await page.goto("./");
  await chooseFiles(
    page,
    readdirSync(fixture("uneven")).map((file) => fixture("uneven", file)),
  );
  await expect(page.locator("#files .file")).toHaveCount(5);
  await expect(page.locator("#files .file", { hasText: "uneven-sdr-2026-12-part.json" })).toContainText(
    `Another file of this day has ${uneven.whole} dimensions and metrics, and this one ${uneven.inPart}.`,
  );
  await expect(page.locator("#card-list article h3").first()).toBeVisible();
  const names = await page.locator("#card-list article h3").allTextContents();
  expect(names).toContain("Your year in numbers");
  expect(names).not.toContain("The family grew");
  expect(names).not.toContain("Glow-up");
});
