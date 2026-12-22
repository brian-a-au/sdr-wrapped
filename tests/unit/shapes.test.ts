/**
 * The cards on fixtures/shapes/, a small year with the shapes that real files showed. Every count
 * is the one the fixture script planted.
 */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildCards } from "../../src/cards/index.ts";
import { cardWords, summaryWords } from "../../src/cards/text.ts";
import { NOT_A_NUMBER_NOTE } from "../../src/read/not-a-number.ts";
import { readFile } from "../../src/read/read-file.ts";
import { committedFixtures, expectedCounts, loadFixtureFiles, loadFixtures, modelOf } from "./helpers/fixtures.ts";

const { shapes } = expectedCounts();
const model = modelOf(loadFixtures("shapes"));
const cards = buildCards(model, shapes.year);

describe("the cards on the shapes of real files", () => {
  it("is one data view with every file read", () => {
    expect(model.implementation).toEqual(shapes.implementation);
    expect(model.snapshots).toHaveLength(shapes.snapshots);
    expect(model.grades).toHaveLength(2);
  });

  it("reads the file with NaN values, and says so on it alone", () => {
    const noted = [...committedFixtures()]
      .filter(([file]) => file.startsWith("shapes/"))
      .map(([file, text]) => readFile(path.basename(file), text))
      .filter((reading) => reading.status === "read" && reading.notes.includes(NOT_A_NUMBER_NOTE));
    expect(noted.map((reading) => reading.name)).toEqual(shapes.filesWithNaN);
  });

  it("shows the percents, and no letter, for a glow-up within one letter", () => {
    const { first, last, rose } = shapes.grades;
    const words = cardWords(cards).find((card) => card.key === "glow-up");
    expect(words).toMatchObject({
      before: `${first}%`,
      after: `${last}%`,
      detail: `${last - first} points higher in December than in March.`,
      categories: rose.map(({ name }: { name: string }) => ({ name })),
    });
    const tiles = summaryWords(cards, { implementationName: "Ours", sample: false })?.tiles;
    expect(tiles).toContainEqual({ label: "GLOW-UP", big: `${first}% to ${last}%`, small: `${last - first} points higher` });
  });

  it("counts calculated metrics with no created dates on their own, as the busiest month does", () => {
    expect(cards.yearInNumbers).toMatchObject({
      created: shapes.segmentsCreated,
      undated: { count: shapes.calculatedMetricsChanged, counted: ["calculatedMetric"] },
    });
    expect(cards.busiestMonth?.total).toBe(shapes.busiestMonth.total);
    expect(Math.max(...(cards.busiestMonth?.months ?? []))).toBe(shapes.busiestMonth.count);
    expect(cards.busiestMonth?.quietest).toBeNull();
  });

  it("reads the JSON output's derived fields, not the snapshot of the same day that has none", () => {
    expect(cards.favoriteFunction?.inUse).toBe(shapes.functionsInUse);
  });

  it("never shows an owner whose name is an ID", () => {
    const words = cardWords(cards, { showNames: true }).find((card) => card.key === "top-builders");
    expect(words).toMatchObject({ rows: shapes.owners.map((owner: { shown: string }) => ({ builder: owner.shown })) });
    expect(JSON.stringify(cardWords(cards, { showNames: true }))).not.toContain(shapes.owners[0].name);
  });

  it("counts the long tag, the approved segment, and lists a shared name once", () => {
    expect(cards.topTags?.tags).toEqual([shapes.tag]);
    expect(cards.approved?.approved).toBe(shapes.approved);
    expect(cards.familyGrew).toMatchObject({
      first: { count: shapes.fields.march },
      last: { count: shapes.fields.december },
      added: shapes.fields.added,
      removed: shapes.fields.removed,
      newest: shapes.fields.newest,
    });
  });

  it("gives no family card for files of one day that hold the same fields", () => {
    const oneDay = buildCards(
      modelOf(loadFixtureFiles("shapes/shapes-sdr-2026-12.json", "shapes/shapes-snapshot-2026-12.json")),
      shapes.year,
    );
    expect(oneDay.familyGrew).toBeNull();
    const tiles = summaryWords(oneDay, { implementationName: "Ours", sample: false })?.tiles.map((tile) => tile.label);
    expect(tiles).not.toContain("HELD STEADY AT");
    // Two days with no change are a year that held steady.
    const march = modelOf(loadFixtureFiles("shapes/shapes-sdr-2026-03.json"));
    const first = march.snapshots[0];
    if (!first) throw new Error("There is no March snapshot.");
    const steady = { ...march, snapshots: [first, { ...first, takenAt: "2026-06-01T10:00:00.000Z" }] };
    expect(buildCards(steady, shapes.year).familyGrew).toMatchObject({ added: 0, removed: 0 });
  });
});
