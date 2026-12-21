/** The words of the cards on the page, as a screen reader gets them. Every count comes from fixtures/expected.json. */
import { readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { chooseFiles, expected, fixture, fixtureText } from "./helpers/files.ts";
import { readZip } from "./helpers/png.ts";
import { expect, test } from "./helpers/test.ts";

const { cja, aa } = expected;

/** The lines of one card, top to bottom, with the footnote last. */
async function linesOf(page: Page, name: string): Promise<string[]> {
  const card = page.getByRole("article", { name, exact: true });
  await expect(card).toHaveCount(1);
  return card.locator("p").allTextContents();
}

/** The day of a sample's last snapshot in UTC, e.g., "December 28", from the time planted for it. */
function lastDay(snapshotTimes: readonly string[]): string {
  return new Date(snapshotTimes.at(-1) ?? "").toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
}

async function cardNames(page: Page): Promise<string[]> {
  return page.locator("#card-list article h3").allTextContents();
}

test("the sample data shows the fourteen cards, with the mockup's words, and the archetype last", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();

  await expect(page.getByRole("heading", { level: 2, name: "Your cards" })).toBeVisible();
  await expect(page.locator("#cards-note")).toHaveText(`14 cards and a summary for ${cja.year}. Each is a 1080 by 1080 image.`);
  expect(await cardNames(page)).toEqual([
    "Summary",
    "Your year in numbers",
    "Busiest month",
    "Busiest day",
    "Top builders",
    "Vintage award",
    "Most complex",
    "Your naming style",
    "Favorite function",
    "Top tags",
    "Most shared",
    "Approved",
    "The family grew",
    "Glow-up",
    "Your archetype",
  ]);

  expect(await linesOf(page, "The family grew")).toEqual([
    "The family grew",
    "Dimensions and metrics in the data view, January to December.",
    `${cja.fields.january} in January`,
    `${cja.fields.december} in December`,
    `+${cja.fields.added} added, newest: ${cja.fields.newest.join(", ")}`,
    `\u2212${cja.fields.removed} removed during the year`,
    `Compared by component ID across ${cja.snapshots} snapshots.`,
  ]);

  const { first, last } = cja.grades;
  const glow = await linesOf(page, "Glow-up");
  expect(glow.slice(0, 3)).toEqual([
    "The glow-up",
    `${first.grade} to ${last.grade}`,
    `${first.overallPercent}% in January, ${last.overallPercent}% in December.`,
  ]);
  expect(glow).toContain("Governance: 52% to 79%, +27");
  expect(glow.slice(-2)).toEqual([
    `White mark: January. Bar: December. ${cja.grades.findingsStopped.length} findings stopped firing.`,
    `By sdr-grader's rubric, pack ${cja.grades.rubric.version}. A review aid, not a certificate.`,
  ]);

  expect(await linesOf(page, "Your year in numbers")).toEqual([
    `${cja.built.created} segments and calculated metrics created`,
    `${cja.built.edited} edits to the ones you already had`,
    `+${cja.built.change} more segments and calculated metrics than in January`,
    `Segments and calculated metrics, ${cja.snapshots} snapshots.`,
  ]);

  const { busiestMonth, quietestMonth } = cja.built;
  const busiest = await linesOf(page, "Busiest month");
  expect(busiest.slice(0, 4)).toEqual([
    "Your busiest month was",
    busiestMonth.name,
    `${busiestMonth.count} creates and edits. Something was launching.`,
    `Creates and edits by month: highest in ${busiestMonth.name} at ${busiestMonth.count}, lowest in ${quietestMonth.name} at ${quietestMonth.count}.`,
  ]);
  expect(busiest[4]).toContain(`Oct ${busiestMonth.count}`);
  expect(busiest.at(-1)).toBe("Segments and calculated metrics, by created and modified dates.");

  expect(await linesOf(page, "Top builders")).toEqual([
    `${cja.topBuilders.owners} people created ${cja.topBuilders.created} segments and calculated metrics this year.`,
    ...cja.builders
      .slice(0, 5)
      .map((builder: { created: number }, index: number) => `${index + 1}. Builder ${index + 1}, ${builder.created} created`),
    "Segments and calculated metrics by owner. Names hidden.",
  ]);

  expect(await linesOf(page, "Vintage award")).toEqual([
    "The vintage award goes to",
    "SEGMENT",
    cja.oldest.name,
    "2019",
    "Last changed March 14, 2019. Seven years without a single edit.",
    "Oldest segment or calculated metric nobody changed this year. Days in UTC.",
  ]);

  expect(await linesOf(page, "Most complex")).toEqual([
    "Your most complex build this year",
    cja.mostComplex.name,
    "CALCULATED METRIC",
    `${cja.mostComplex.score} / 100 complexity`,
    "Segment filter",
    "If",
    "Division",
    "Rolling window",
    `${cja.mostComplex.metricReferences} metrics`,
    "Highest score created or edited this year, from cja_auto_sdr.",
  ]);

  expect(await linesOf(page, "Your naming style")).toEqual([
    "Your naming style is",
    cja.naming.label,
    "Four casing styles, three separators, and the confidence to use them all.",
    "page_name, Page Name, PageName, page-name",
    `${cja.naming.describedPercent}% have a description`,
    `${cja.naming.taggedPercent}% have a tag`,
    `${cja.naming.versionEndings} names end in v2 or final`,
    "Room to grow: Librarians describe and tag 80%.",
  ]);

  const [favorite, ...next] = cja.functions.top as Array<{ name: string; components: number }>;
  expect(favorite?.name).toBe(cja.functions.favorite.name);
  expect(favorite?.name).toBe("Division");
  // The card writes a function's name in sentence case, and "Conditional (If)" as "If".
  const shown = ["Segment filter", "If", "Multiplication", "Addition"];
  expect(next).toHaveLength(shown.length);
  expect(await linesOf(page, "Favorite function")).toEqual([
    "Your favorite function is",
    "Division",
    `In ${cja.functions.favorite.byFamily.calculatedMetric} calculated metrics. One of ${cja.functions.inUse} functions in use.`,
    ...next.map((one, index) => `${shown[index]}, ${one.components} components`),
    "Calculated metrics and derived fields, by the functions they use.",
  ]);

  expect(await linesOf(page, "Top tags")).toEqual([
    "Top tags",
    `${cja.tags.tagged} components carry ${cja.tags.different} different tags.`,
    ...cja.tags.top.map(
      (tag: { name: string; components: number }, index: number) => `${index + 1}. ${tag.name}, ${tag.components} components`,
    ),
    "Dimensions, metrics, segments and calculated metrics, by tag.",
  ]);

  expect(await linesOf(page, "Most shared")).toEqual([
    "Your most shared build",
    "SEGMENT",
    cja.shared.top.name,
    `Shared with ${cja.shared.top.count} people or groups.`,
    `${cja.shared.shared} segments and calculated metrics shared with others`,
    "Segments and calculated metrics, by how many people or groups each is shared with.",
  ]);

  expect(await linesOf(page, "Approved")).toEqual([
    `${cja.approved.approved} segments and calculated metrics approved`,
    `${cja.approved.byFamily.segment} segments`,
    `${cja.approved.byFamily.calculatedMetric} calculated metrics`,
    `${cja.approved.changedThisYear} of them were created or edited this year.`,
    "Segments and calculated metrics, by approval, from cja_auto_sdr.",
  ]);

  expect(await linesOf(page, "Busiest day")).toEqual([
    "Your busiest day was",
    cja.busiestDay.name,
    `A ${cja.busiestDay.weekday}, with ${cja.busiestDay.count} creates and edits.`,
    `Each square is a day of ${cja.year}. A brighter square had more creates and edits. The files end on ${lastDay(cja.snapshotTimes)}.`,
    "Your favorite weekday",
    `${cja.favoriteWeekday.weekday}s: ${cja.favoriteWeekday.count} creates and edits`,
    "Segments and calculated metrics, by created and modified dates. Days in UTC.",
  ]);

  const { functionsInUse, highestComplexityScore } = cja.archetype;
  expect(await linesOf(page, "Your archetype")).toEqual([
    "Your archetype is",
    cja.archetype.label,
    `${functionsInUse} different functions, and a build in the data view that scores ${highestComplexityScore} of 100. Your data view is built for hard questions.`,
    "One of five archetypes: the architect, the collaborator, the builder, the refiner and the keeper.",
    `${functionsInUse} different functions in use`,
    `${highestComplexityScore} highest complexity score in the data view, of 100`,
    "Segments, calculated metrics and derived fields in the data view, built in any year, from cja_auto_sdr.",
  ]);
  // The busiest day has no switch, and neither has the archetype.
  for (const name of ["Busiest day", "Your archetype"])
    await expect(page.getByRole("article", { name, exact: true }).getByRole("button", { name: /^Hide/ })).toHaveCount(0);
});

test("the switch on the most shared card hides the name on its image and its words, and keeps the counts", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  const card = page.getByRole("article", { name: "Most shared", exact: true });
  await expect(card).toHaveCount(1);
  const image = async () => (await card.locator("svg text").allTextContents()).join(" ");
  const first = cja.shared.top.name.split(" ")[0];
  expect(await image()).toContain(first);

  await card.getByRole("button", { name: "Hide name", pressed: false }).click();
  const hidden = card.getByRole("button", { name: "Hide name", pressed: true });
  await expect(hidden).toBeFocused();
  await expect(hidden).toHaveAttribute("id", "hide-most-shared");
  expect(await image()).not.toContain(first);
  await expect(card.locator(".visually-hidden")).not.toContainText(cja.shared.top.name);
  for (const text of ["SEGMENT", `Shared with ${cja.shared.top.count} people or groups.`, String(cja.shared.shared)])
    expect(await image()).toContain(text);
  expect(await linesOf(page, "Most shared")).toEqual([
    "Your most shared build",
    "SEGMENT",
    `Shared with ${cja.shared.top.count} people or groups.`,
    `${cja.shared.shared} segments and calculated metrics shared with others`,
    "Segments and calculated metrics, by how many people or groups each is shared with.",
  ]);
  // The other cards keep their names.
  expect(await linesOf(page, "Vintage award")).toContain(cja.oldest.name);

  await hidden.click();
  await expect(card.getByRole("button", { name: "Hide name", pressed: false })).toBeFocused();
  expect(await image()).toContain(first);
});

test("the switch on the top tags card hides the tags on its image and its words, and keeps the counts and the focus", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  const card = page.getByRole("article", { name: "Top tags", exact: true });
  await expect(card).toHaveCount(1);
  const image = async () => (await card.locator("svg text").allTextContents()).join(" ");
  const tags: Array<{ name: string; components: number }> = cja.tags.top;
  expect(tags).toHaveLength(5);
  for (const tag of tags) expect(await image()).toContain(tag.name);

  await card.getByRole("button", { name: "Hide tags", pressed: false }).click();
  const hidden = card.getByRole("button", { name: "Hide tags", pressed: true });
  // The cards were drawn again, and the keyboard is still on the switch.
  await expect(hidden).toBeFocused();
  await expect(hidden).toHaveAttribute("id", "hide-top-tags");
  const words = await image();
  for (const tag of tags) {
    // As a whole word: "app" is one of the tags, and "Made with sdr-wrapped" holds its letters.
    const escaped = tag.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const word = new RegExp(`\\b${escaped}\\b`);
    expect(words).not.toMatch(word);
    await expect(card.locator(".visually-hidden")).not.toContainText(word);
  }
  for (const [index, tag] of tags.entries()) {
    expect(words).toContain(`Tag ${index + 1}`);
    expect(words).toContain(`${tag.components} components`);
  }
  expect((await linesOf(page, "Top tags")).slice(1, 7)).toEqual([
    `${cja.tags.tagged} components carry ${cja.tags.different} different tags.`,
    ...tags.map((tag, index) => `${index + 1}. Tag ${index + 1}, ${tag.components} components`),
  ]);
  // The other cards keep their names.
  expect(await linesOf(page, "Vintage award")).toContain(cja.oldest.name);

  await hidden.click();
  await expect(card.getByRole("button", { name: "Hide tags", pressed: false })).toBeFocused();
  expect(await image()).toContain(tags[0]?.name);
});

test("the cards show no ID and no owner name", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#card-list article")).toHaveCount(15);
  const body = page.locator("body");
  await expect(body).not.toContainText(cja.implementation.id);
  for (const builder of cja.builders) await expect(body).not.toContainText(builder.name);
  for (const id of [...cja.grades.findingsStopped, ...cja.grades.findingsKept, ...cja.grades.findingsStarted])
    await expect(body).not.toContainText(id);
});

test("an AA year shows nine cards, with counts from segments, no owner number, and no favorite function, most shared or approved", async ({
  page,
}) => {
  await page.goto("./");
  await chooseFiles(
    page,
    Array.from({ length: 12 }, (_, month) => fixture("aa", `aa-snapshot-2026-${String(month + 1).padStart(2, "0")}.json`)),
  );

  await expect(page.locator("#cards-note")).toHaveText(`9 cards and a summary for ${aa.year}. Each is a 1080 by 1080 image.`);
  expect(await cardNames(page)).toEqual([
    "Summary",
    "Your year in numbers",
    "Busiest month",
    "Busiest day",
    "Top builders",
    "Vintage award",
    "Your naming style",
    "Top tags",
    "The family grew",
    "Your archetype",
  ]);
  for (const name of ["Favorite function", "Most shared", "Approved"]) await expect(page.getByRole("article", { name })).toHaveCount(0);
  expect((await linesOf(page, "Top tags")).slice(1, 3)).toEqual([
    `${aa.tags.tagged} components carry ${aa.tags.different} different tags.`,
    `1. ${aa.tags.top[0].name}, ${aa.tags.top[0].components} components`,
  ]);
  expect((await linesOf(page, "The family grew")).slice(1, 4)).toEqual([
    "Dimensions and metrics in the report suite, January to December.",
    `${aa.fields.january} in January`,
    `${aa.fields.december} in December`,
  ]);

  const numbers = await linesOf(page, "Your year in numbers");
  expect(numbers[0]).toBe(`${aa.segments.created} segments created`);
  expect(numbers[1]).toBe(`${aa.segments.edited} edits to the ones you already had`);
  expect(numbers.at(-1)).toBe(`Created and edited count segments only. ${aa.snapshots} snapshots.`);
  expect((await linesOf(page, "Busiest month"))[1]).toBe(aa.segments.busiestMonth.name);
  expect((await linesOf(page, "Top builders")).slice(0, 2)).toEqual([
    `${aa.topBuilders.owners} people created ${aa.topBuilders.created} segments this year.`,
    `1. Builder 1, ${aa.builders[0].created} created`,
  ]);
  expect((await linesOf(page, "Vintage award"))[2]).toBe(aa.oldest.name);
  expect((await linesOf(page, "Your naming style"))[1]).toBe(aa.naming.label);
  expect((await linesOf(page, "Busiest day")).slice(1, 3)).toEqual([
    aa.busiestDay.name,
    `A ${aa.busiestDay.weekday}, with ${aa.busiestDay.count} creates and edits.`,
  ]);
  expect((await linesOf(page, "Your archetype")).slice(1, 3)).toEqual([
    aa.archetype.label,
    `${aa.archetype.ownersWhoCreated} people created segments this year. Good work is a team effort.`,
  ]);

  const body = page.locator("body");
  await expect(body).not.toContainText(aa.implementation.id);
  for (const builder of aa.builders) await expect(body).not.toContainText(builder.ownerId);
});

test("one snapshot is enough for the cards, with no change since January", async ({ page }) => {
  await page.goto("./");
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-12.json")]);
  await expect(page.locator("#card-list article")).toHaveCount(13);
  expect(await linesOf(page, "Your year in numbers")).toEqual([
    `${cja.built.created} segments and calculated metrics created`,
    `${cja.built.edited} edits to the ones you already had`,
    "Segments and calculated metrics, 1 snapshot.",
  ]);
});

test("two grades with no snapshot show the glow-up and the summary", async ({ page }) => {
  await page.goto("./");
  await chooseFiles(page, [fixture("grader", "grade-2026-01.json"), fixture("grader", "grade-2026-12.json")]);
  const { first, last } = cja.grades;
  const year = last.generatedAt.slice(0, 4);
  await expect(page.locator("#cards-note")).toHaveText(`1 card and a summary for ${year}. Each is a 1080 by 1080 image.`);
  expect(await cardNames(page)).toEqual(["Summary", "Glow-up"]);

  const glow = await linesOf(page, "Glow-up");
  expect(glow.slice(0, 3)).toEqual([
    "The glow-up",
    `${first.grade} to ${last.grade}`,
    `${first.overallPercent}% in January, ${last.overallPercent}% in December.`,
  ]);
  expect(glow).toContain("Governance: 52% to 79%, +27");
  expect(glow.slice(-2)).toEqual([
    `White mark: January. Bar: December. ${cja.grades.findingsStopped.length} findings stopped firing.`,
    `By sdr-grader's rubric, pack ${cja.grades.rubric.version}. A review aid, not a certificate.`,
  ]);
  const summary = await linesOf(page, "Summary");
  expect(summary.slice(0, 2)).toEqual([
    `${cja.implementation.name}, ${year}`,
    `GLOW-UP: ${first.grade} to ${last.grade}, ${first.overallPercent}% to ${last.overallPercent}%`,
  ]);
  expect(summary).toContain(`From ${cja.grades.files} grades.`);

  await expect(page.locator("#year")).toHaveText(year);
  await expect(page.locator("#year-select option")).toHaveText([year]);
  await expect(page.locator("#card-name")).toHaveValue(cja.implementation.name);
  await expect(page.locator("#names-switch")).toBeHidden();
});

test("files with no card for the summary say so in the note, and Download all saves the cards alone", async ({ page }) => {
  await page.goto("./");
  // A made-up file whose only component is one derived field, with its functions and a score.
  const december = JSON.parse(fixtureText("cja", "cja-sdr-2026-12.json")) as Record<string, unknown> & {
    derived_fields: { fields: unknown[] };
    segments: { segments: unknown[] };
    calculated_metrics: { metrics: unknown[] };
  };
  const one = {
    ...december,
    metrics: [],
    dimensions: [],
    derived_fields: { ...december.derived_fields, fields: december.derived_fields.fields.slice(0, 1) },
    segments: { ...december.segments, segments: [] },
    calculated_metrics: { ...december.calculated_metrics, metrics: [] },
  };
  await chooseFiles(page, [{ name: "one.json", text: JSON.stringify(one) }]);
  expect(await cardNames(page)).toEqual(["Favorite function", "Your archetype"]);
  await expect(page.locator("#cards-note")).toHaveText(`2 cards for ${cja.year}. Each is a 1080 by 1080 image.`);

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download all as PNG" }).click()]);
  const files = readZip(await readFile(await download.path()));
  expect([...files.keys()]).toEqual([`sdr-wrapped-${cja.year}-1-favorite-function.png`, `sdr-wrapped-${cja.year}-2-archetype.png`]);
});

test("there are no cards for one grade alone, for a mixed set, or after Start over", async ({ page }) => {
  await page.goto("./");
  await chooseFiles(page, [fixture("grader", "grade-2026-12.json")]);
  await expect(page.locator("#files .file")).toHaveCount(1);
  await expect(page.locator("#cards")).toBeHidden();
  await expect(page.locator("article")).toHaveCount(0);

  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#card-list article")).toHaveCount(15);

  // Files of the person's own, from two implementations.
  await page.getByRole("button", { name: "Start over" }).click();
  await chooseFiles(page, [fixture("cja", "cja-sdr-2026-12.json")]);
  await expect(page.locator("#card-list article")).toHaveCount(13);
  await chooseFiles(page, [fixture("aa", "aa-snapshot-2026-01.json")]);
  await expect(page.locator("#problem")).toBeVisible();
  await expect(page.locator("#cards")).toBeHidden();
  await expect(page.locator("article")).toHaveCount(0);

  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#card-list article")).toHaveCount(15);
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.locator("article")).toHaveCount(0);
});

test("a component name on a card is shown as text, never run as HTML", async ({ page }) => {
  await page.goto("./");
  const markup = `<img src=x onerror="document.title='run'"><script>document.title='run'</script>`;
  const hostile = JSON.parse(fixtureText("cja", "cja-sdr-2026-12.json")) as Record<string, Record<string, Array<Record<string, unknown>>>>;
  let renamed = 0;
  for (const [list, key] of [
    [hostile.segments?.segments, "segment_name"],
    [hostile.calculated_metrics?.metrics, "metric_name"],
  ] as const) {
    for (const component of list ?? []) {
      if (![cja.oldest.name, cja.mostComplex.name, cja.shared.top.name].includes(component[key])) continue;
      component[key] = markup;
      renamed += 1;
    }
  }
  expect(renamed).toBe(3);
  await chooseFiles(page, [{ name: "december.json", text: JSON.stringify(hostile) }]);

  expect((await linesOf(page, "Vintage award"))[2]).toBe(markup);
  expect((await linesOf(page, "Most complex"))[1]).toBe(markup);
  expect((await linesOf(page, "Most shared"))[2]).toBe(markup);
  await expect(page.locator("#loaded").locator("img, script")).toHaveCount(0);
  await expect(page).toHaveTitle("sdr-wrapped");
});

test("the cards fit a narrow screen with no sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#card-list article")).toHaveCount(15);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("once there are cards, they come before the drop zone for the keyboard too, and the status is above them", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#card-list article")).toHaveCount(15);
  // The page order is the order that is seen, so Tab reaches the year before the drop zone's buttons.
  const before = await page.evaluate(() => {
    const year = document.querySelector("#year-select");
    const choose = document.querySelector("#choose-files");
    return year !== null && choose !== null && (year.compareDocumentPosition(choose) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  });
  expect(before).toBe(true);
  const status = await page.locator("#status").boundingBox();
  const cards = await page.locator("#card-list").boundingBox();
  const drop = await page.locator("#drop-zone").boundingBox();
  expect(status && cards && status.y < cards.y).toBe(true);
  expect(cards && drop && cards.y < drop.y).toBe(true);
});

/** A cja_auto_sdr JSON output file of the sample, saved again in the shape of a cja_auto_sdr snapshot. */
function asCjaSnapshot(file: string): { name: string; text: string } {
  const output = JSON.parse(fixtureText("cja", file)) as Record<string, Record<string, unknown>>;
  const metadata = output.metadata as Record<string, string>;
  return {
    name: file.replace(".json", "-snapshot.json"),
    text: JSON.stringify({
      snapshot_version: "2.0",
      created_at: metadata["Generated Date & timestamp and timezone"],
      data_view_id: metadata["Data View ID"],
      data_view_name: metadata["Data View Name"],
      metrics: output.metrics,
      dimensions: output.dimensions,
      metadata: { tool_version: "1.0.0" },
      segments_inventory: output.segments?.segments,
      calculated_metrics_inventory: output.calculated_metrics?.metrics,
    }),
  };
}

test("a year of cja_auto_sdr snapshots gives the same counts as a year of its JSON output", async ({ page }) => {
  await page.goto("./");
  const files = readdirSync(fixture("cja")).filter((file) => file.startsWith("cja-sdr-"));
  expect(files).toHaveLength(cja.snapshots);
  await chooseFiles(page, files.map(asCjaSnapshot));
  await expect(page.locator("#files .file")).toHaveCount(cja.snapshots);
  await expect(page.locator("#chips")).toContainText(`${cja.snapshots} snapshots`);
  expect(await linesOf(page, "Your year in numbers")).toEqual([
    `${cja.built.created} segments and calculated metrics created`,
    `${cja.built.edited} edits to the ones you already had`,
    `+${cja.built.change} more segments and calculated metrics than in January`,
    `Segments and calculated metrics, ${cja.snapshots} snapshots.`,
  ]);
  expect(await cardNames(page)).toContain("The family grew");
});

test("JSON output and snapshots of one data view can be loaded together", async ({ page }) => {
  await page.goto("./");
  await chooseFiles(page, [
    { name: "cja-sdr-2026-01.json", text: fixtureText("cja", "cja-sdr-2026-01.json") },
    asCjaSnapshot("cja-sdr-2026-12.json"),
  ]);
  await expect(page.locator("#files .file")).toHaveCount(2);
  await expect(page.locator("#problem")).toBeHidden();
  await expect(page.locator("#chips")).toContainText("2 snapshots");
  expect(await cardNames(page)).toContain("The family grew");
});

test("the shapes of real files are drawn whole with the real fonts, in both shapes", async ({ page }) => {
  const { shapes } = expected;
  await page.goto("./");
  await chooseFiles(
    page,
    readdirSync(fixture("shapes")).map((file) => fixture("shapes", file)),
  );
  await expect(page.locator("#files .file")).toHaveCount(shapes.snapshots + 2);
  for (const shape of ["square", "story"]) {
    await page.locator("#shape-select").selectOption(shape);
    const texts = await page.locator("#card-list article svg text").allTextContents();
    // The long tag and the names in capitals are there, and no text on any card is cut.
    expect(texts).toContain(shapes.tag.name);
    expect(texts.join(" ")).toContain(`added, newest: ${shapes.fields.newest.join(", ")}`);
    expect(texts.filter((text) => text.includes("…"))).toEqual([]);
    // The dash in the name of the data view goes with the word after it.
    expect(texts.filter((text) => text.endsWith(" -"))).toEqual([]);
  }
});
