import { chooseFiles, expected, fixture, rows } from "./helpers/files.ts";
import { expect, test } from "./helpers/test.ts";

const cja = expected.cja;

function snapshotDetail(day: string, sizes: Record<string, number>): string {
  return `Data view snapshot, ${day}. ${sizes.dimensions} dimensions, ${sizes.metrics} metrics, ${sizes.segments} segments, ${sizes.calculatedMetrics} calculated metrics, ${cja.derivedFields} derived fields.`;
}

test("the sample data loads the made-up CJA year and lists what was read", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample data" }).click();

  await expect(page.locator("#chips > *")).toHaveText([
    "Loaded:",
    cja.implementation.name,
    `${cja.snapshots} snapshots, Jan to Dec`,
    `${cja.grades.files} grades, pack ${cja.grades.rubric.version}`,
  ]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Your ${cja.year} implementation, wrapped.`);
  await expect(page.getByRole("heading", { name: "What was read" })).toBeVisible();

  const total = cja.snapshots + cja.grades.files;
  await expect(page.locator("#files-summary")).toHaveText(`Read ${total} of ${total} files.`);
  await expect(page.locator("#status")).toHaveText(`Done. ${total} of ${total} read.`);
  await expect(page.locator("#problem")).toBeHidden();

  const list = await rows(page);
  expect(list).toHaveLength(total);
  expect(list.every(([, label]) => label === "Read")).toBe(true);
  const first = cja.grades.first;
  const last = cja.grades.last;
  // In order of time. A grade has the time of its snapshot, and the files load in order of name, so the snapshot comes first.
  expect(list[0]).toEqual(["cja-sdr-2026-01.json", "Read", snapshotDetail("Jan 28, 2026", cja.january)]);
  expect(list[1]).toEqual([
    "grade-2026-01.json",
    "Read",
    `Grade, Jan 28, 2026. ${first.grade}, ${first.overallPercent}%, pack ${cja.grades.rubric.version}.`,
  ]);
  expect(list.at(-2)).toEqual(["cja-sdr-2026-12.json", "Read", snapshotDetail("Dec 28, 2026", cja.december)]);
  expect(list.at(-1)).toEqual([
    "grade-2026-12.json",
    "Read",
    `Grade, Dec 28, 2026. ${last.grade}, ${last.overallPercent}%, pack ${cja.grades.rubric.version}.`,
  ]);
  expect(list.filter(([name]) => name?.startsWith("cja-sdr-")).map(([name]) => name)).toEqual(
    Array.from({ length: 12 }, (_, month) => `cja-sdr-2026-${String(month + 1).padStart(2, "0")}.json`),
  );
});

test("the page shows no cards yet, and no ID of the implementation", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample data" }).click();
  await expect(page.locator("#files .file")).toHaveCount(cja.snapshots + cja.grades.files);
  await expect(page.locator("article")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(cja.implementation.id);
});

test("the sample data takes the place of files that were loaded before", async ({ page }) => {
  await page.goto("./");
  await chooseFiles(page, [fixture("aa", "aa-snapshot-2026-01.json")]);
  await expect(page.locator("#chips > *")).toHaveText(["Loaded:", expected.aa.implementation.name, "1 snapshot, Jan 2026"]);

  await page.getByRole("button", { name: "Try with sample data" }).click();
  await expect(page.locator("#chips > *").nth(1)).toHaveText(cja.implementation.name);
  await expect(page.locator("#problem")).toBeHidden();
  await expect(page.locator("#files .file")).toHaveCount(cja.snapshots + cja.grades.files);
});

test("Start over clears what was read", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample data" }).click();
  await expect(page.locator("#loaded")).toBeVisible();
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.locator("#loaded")).toBeHidden();
  await expect(page.locator("#files .file")).toHaveCount(0);
  await expect(page.locator("#status")).toHaveText("");
});
