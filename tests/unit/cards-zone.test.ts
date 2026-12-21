/**
 * The cards cut days, months and years in the zone they are given. Each test has a time that the
 * zone moves across a line: a day, a month or a year. A time the file gives no zone for stays on
 * its own day in every zone.
 */
import { describe, expect, it } from "vitest";
import { glowUp } from "../../src/cards/glow-up.ts";
import { buildCards } from "../../src/cards/index.ts";
import { cardWords, summaryWords } from "../../src/cards/text.ts";
import { viewYear } from "../../src/cards/year-view.ts";
import type { Model } from "../../src/read/model.ts";
import { yearsToTry } from "../../src/page/describe.ts";
import { at, built, field, grade, modelOf, snapshot } from "./helpers/model.ts";
import { loadFixtures, modelOf as sampleOf } from "./helpers/fixtures.ts";

const YEAR = 2026;
const LA = "America/Los_Angeles";
const KIRITIMATI = "Pacific/Kiritimati";
const TOKYO = "Asia/Tokyo";

/** A snapshot taken at the time given, e.g., "2026-01-01T03:00:00.000Z". */
function takenAt(time: string, parts: Parameters<typeof snapshot>[1] = {}) {
  return { ...snapshot(time.slice(0, 10), parts), takenAt: time };
}

describe("the year of a change", () => {
  // 03:00 on January 1 in UTC is the evening of December 31 in Los Angeles. Two changes, since a busiest month needs two.
  const changed = { modified: "2026-01-01T03:00:00.000Z" };
  const model = modelOf(takenAt("2026-01-01T03:00:00.000Z", { segments: [built("a", changed), built("b", changed)] }));

  it("is the year of the change in the zone", () => {
    expect(buildCards(model, YEAR, "UTC").yearInNumbers).toMatchObject({ created: null, edited: 2 });
    expect(buildCards(model, YEAR - 1, "UTC").yearInNumbers).toBeNull();
    expect(buildCards(model, YEAR - 1, LA).yearInNumbers).toMatchObject({ created: null, edited: 2 });
    expect(buildCards(model, YEAR - 1, LA).busiestMonth?.months[11]).toBe(2);
    expect(buildCards(model, YEAR, LA).yearInNumbers).toBeNull();
  });

  it("is offered first by yearsToTry, in each zone", () => {
    expect(yearsToTry(model, "UTC")).toEqual([2026, 2025]);
    expect(yearsToTry(model, LA)).toEqual([2025, 2024]);
    expect(yearsToTry(model)).toEqual(yearsToTry(model, "UTC"));
  });

  it("stays as written in every zone for a time with no zone", () => {
    const noZone = { modified: "2026-01-01T00:00:00.000" };
    const written = modelOf(takenAt("2026-01-01T12:00:00.000", { segments: [built("a", noZone), built("b", noZone)] }));
    for (const zone of ["UTC", LA, KIRITIMATI]) {
      expect(buildCards(written, YEAR, zone).yearInNumbers, zone).toMatchObject({ created: null, edited: 2 });
      expect(buildCards(written, YEAR, zone).busiestMonth?.months[0], zone).toBe(2);
      expect(yearsToTry(written, zone)[0], zone).toBe(YEAR);
    }
  });
});

describe("the busiest day in a zone", () => {
  it("cuts two times of one UTC day into two days west of UTC, each with its own weekday", () => {
    const model = modelOf(
      snapshot("2026-06-30", {
        segments: [
          // Wednesday, January 14, in UTC. In Los Angeles in winter, 07:30 UTC is 23:30 on Tuesday, January 13.
          built("a", { created: "2026-01-14T07:30:00.000Z" }),
          built("b", { created: "2026-01-14T08:30:00.000Z" }),
          // Tuesday, January 13, at noon in Los Angeles.
          built("c", { created: "2026-01-13T20:00:00.000Z" }),
        ],
      }),
    );
    expect(buildCards(model, YEAR, "UTC").busiestDay).toMatchObject({
      day: "2026-01-14",
      weekday: "Wednesday",
      count: 2,
      favorite: { weekday: "Wednesday", count: 2 },
    });
    expect(buildCards(model, YEAR, LA).busiestDay).toMatchObject({
      day: "2026-01-13",
      weekday: "Tuesday",
      count: 2,
      favorite: { weekday: "Tuesday", count: 2 },
    });
  });

  it("counts a day when the clocks go forward once, on its own day", () => {
    const model = modelOf(
      snapshot("2026-06-30", {
        segments: [built("a", { created: "2026-03-08T09:30:00.000Z" }), built("b", { created: "2026-03-08T10:30:00.000Z" })],
      }),
    );
    expect(buildCards(model, YEAR, LA).busiestDay).toMatchObject({
      day: "2026-03-08",
      weekday: "Sunday",
      count: 2,
      favorite: { weekday: "Sunday", count: 2 },
    });
  });
});

describe("the year day by day in a zone", () => {
  it("puts a change at 03:00 UTC on January 1 on the last day of the year before, west of UTC", () => {
    const model = modelOf(
      takenAt("2027-01-15T12:00:00.000Z", {
        segments: [built("a", { created: "2027-01-01T03:00:00.000Z" }), built("b", { created: "2026-12-31T20:00:00.000Z" })],
      }),
    );
    const days = buildCards(model, YEAR, LA).busiestDay?.days ?? [];
    expect(days).toHaveLength(365);
    expect(days[364]).toBe(2);
    expect(days.reduce((total, count) => total + count, 0)).toBe(2);
  });

  it("cuts the day the files end in the zone, and says so in the footnote when the snapshot's time is as written", () => {
    const changes = [built("a", { created: moment("2026-03-02") }), built("b", { created: moment("2026-03-02") })];
    // 20:00 UTC on October 4 is October 5 in Tokyo.
    const moved = modelOf(takenAt("2026-10-04T20:00:00.000Z", { segments: changes }));
    expect(buildCards(moved, YEAR, "UTC").busiestDay).toMatchObject({ knownDays: 277, end: { key: "2026-10-04" }, asWritten: false });
    expect(buildCards(moved, YEAR, TOKYO).busiestDay).toMatchObject({ knownDays: 278, end: { key: "2026-10-05" }, asWritten: false });
    expect(footnoteIn(moved, "busiest-day")).toMatch(/ Days in Asia\/Tokyo\.$/);
    // The same digits as written stay on October 4 in every zone, and the footnote does not claim the day is in Tokyo.
    const written = modelOf(takenAt("2026-10-04T20:00:00.000", { segments: changes }));
    expect(buildCards(written, YEAR, TOKYO).busiestDay).toMatchObject({ knownDays: 277, end: { key: "2026-10-04" }, asWritten: true });
    expect(footnoteIn(written, "busiest-day")).toMatch(/ Days in Asia\/Tokyo or as written\.$/);
    // With a snapshot after the year, no day is named as the end, so the time as written moves no day on the card.
    const later = modelOf(
      takenAt("2026-10-04T20:00:00.000", { segments: changes }),
      takenAt("2027-01-15T12:00:00.000Z", { segments: changes }),
    );
    expect(buildCards(later, YEAR, TOKYO).busiestDay).toMatchObject({ knownDays: 365, end: null, asWritten: false });
  });

  it("says 'or as written' only when the day the files end is the day of a snapshot as written", () => {
    const utcFootnote = (model: Model) => cardWords(buildCards(model, YEAR, "UTC")).find((words) => words.key === "busiest-day")?.footnote;
    // The snapshot is as written on June 30, and the last changes, on July 1, have a zone.
    const july = [built("a", { created: "2026-07-01T02:50:00.000Z" }), built("b", { created: "2026-07-01T02:50:00.000Z" })];
    const pastSnapshot = modelOf(takenAt("2026-06-30T20:00:00.000", { segments: july }));
    expect(buildCards(pastSnapshot, YEAR, "UTC").busiestDay).toMatchObject({
      day: "2026-07-01",
      end: { key: "2026-07-01" },
      asWritten: false,
    });
    expect(utcFootnote(pastSnapshot)).toMatch(/ Days in UTC\.$/);
    // The busiest month takes July as known, as the grid does.
    expect(viewYear(pastSnapshot, YEAR, "UTC")?.knownThrough).toBe(6);
    // A snapshot as written on October 5, with no later change, still ends the files on its own day.
    const march = [built("a", { created: at("2026-03-02") }), built("b", { created: at("2026-03-02") })];
    const october = modelOf(takenAt("2026-10-05T20:00:00.000", { segments: march }));
    expect(buildCards(october, YEAR, "UTC").busiestDay).toMatchObject({ end: { key: "2026-10-05" }, asWritten: true });
    expect(utcFootnote(october)).toMatch(/ Days in UTC or as written\.$/);
  });
});

describe("the lines a zone moves", () => {
  it("moves the last month the files know about", () => {
    // 03:00 on July 1 in UTC is June 30 in Los Angeles.
    const model = modelOf(takenAt("2026-07-01T03:00:00.000Z", { segments: [built("a", { created: at("2026-02-01") })] }));
    expect(viewYear(model, YEAR, "UTC")?.knownThrough).toBe(6);
    expect(viewYear(model, YEAR, LA)?.knownThrough).toBe(5);
    expect(viewYear(model, YEAR, LA)?.zone).toBe(LA);
  });

  it("moves the full years of the vintage award, and its year", () => {
    // 03:00 on June 15, 2020, in UTC is June 14 in Los Angeles: six full years before June 14, 2026, not five.
    const model = modelOf(
      takenAt("2026-06-14T20:00:00.000Z", {
        segments: [built("old", { created: at("2019-01-01"), modified: "2020-06-15T03:00:00.000Z" })],
      }),
    );
    expect(buildCards(model, YEAR, "UTC").vintage).toMatchObject({ name: "old", fullYears: 5 });
    expect(buildCards(model, YEAR, LA).vintage).toMatchObject({ name: "old", fullYears: 6 });
    const words = (zone: string) => cardWords(buildCards(model, YEAR, zone)).find((card) => card.key === "vintage");
    expect(words("UTC")).toMatchObject({ year: "2020", detail: "Last changed June 15, 2020. Five years without a single edit." });
    expect(words(LA)).toMatchObject({ year: "2020", detail: "Last changed June 14, 2020. Six years without a single edit." });

    // A change at 03:00 on January 1 in UTC is a change of 2025 in Los Angeles, so it has not changed in 2026 there.
    const newYear = modelOf(
      takenAt("2026-06-14T20:00:00.000Z", {
        segments: [built("eve", { created: at("2019-01-01"), modified: "2026-01-01T03:00:00.000Z" })],
      }),
    );
    expect(buildCards(newYear, YEAR, "UTC").vintage).toBeNull();
    expect(buildCards(newYear, YEAR, LA).vintage).toMatchObject({ name: "eve", fullYears: 0 });
    const summary = summaryWords(buildCards(newYear, YEAR, LA), { implementationName: "Test data view", sample: false });
    expect(summary?.tiles).toContainEqual({ label: "VINTAGE AWARD", big: "Since 2025", small: "the longest without an edit" });
  });

  it("moves the two months of the year in numbers", () => {
    // 03:00 on April 1 in UTC is March 31 in Los Angeles, the month of the first snapshot.
    const march = snapshot("2026-03-31", { segments: [built("a", { created: at("2026-03-02") })] });
    const april = takenAt("2026-04-01T03:00:00.000Z", {
      segments: [built("a", { created: at("2026-03-02") }), built("b", { created: at("2026-03-15") })],
    });
    expect(buildCards(modelOf(march, april), YEAR, "UTC").yearInNumbers?.change).toEqual({ count: 1, sinceMonth: 2 });
    expect(buildCards(modelOf(march, april), YEAR, LA).yearInNumbers?.change).toBeNull();
  });

  it("moves the year of a grade", () => {
    const model: Model = {
      ...modelOf(snapshot("2026-06-30")),
      grades: [
        { ...grade("2026-01-01", { overallPct: 60 }), generatedAt: "2026-01-01T03:00:00.000Z" },
        grade("2026-06-30", { overallPct: 80 }),
      ],
    };
    expect(glowUp(model, YEAR, "UTC")).toMatchObject({ first: { percent: 60 }, last: { percent: 80 } });
    expect(glowUp(model, YEAR, LA)).toBeNull();
  });
});

describe("cards with no zone", () => {
  it("are the cards in UTC", () => {
    const model = modelOf(
      snapshot("2026-03-31", { dimensions: [field("d1")], segments: [built("a", { created: at("2026-03-02") })] }),
      snapshot("2026-06-30", {
        dimensions: [field("d1"), field("d2")],
        segments: [built("a", { created: at("2026-03-02"), modified: at("2026-05-02") }), built("b", { created: at("2026-05-02") })],
      }),
    );
    expect(buildCards(model, YEAR)).toEqual(buildCards(model, YEAR, "UTC"));
    expect(buildCards(model, YEAR).zone).toBe("UTC");
    expect(buildCards(model, YEAR, LA).zone).toBe(LA);
  });
});

/** The footnote of each card of the year in Los Angeles, by its key. */
function footnotesIn(model: Model): Map<string, string> {
  return new Map(cardWords(buildCards(model, YEAR, LA)).map((words) => [words.key, words.footnote]));
}

describe("the footnotes that name the zone", () => {
  const DAYS_IN_LA = "Days in America/Los_Angeles.";

  it("end with the zone on each sample card that shows a day, and on no other", () => {
    for (const folders of [["cja", "grader"], ["aa"]]) {
      const cards = buildCards(sampleOf(loadFixtures(...folders)), YEAR, LA);
      const withZone = cardWords(cards)
        .filter((words) => words.footnote.includes("Days in"))
        .map((words) => words.key);
      expect(withZone, folders[0]).toEqual(["busiest-day", "vintage"]);
      for (const words of cardWords(cards).filter((card) => withZone.includes(card.key)))
        expect(words.footnote).toMatch(/ Days in America\/Los_Angeles\.$/);
      expect(cardWords(buildCards(sampleOf(loadFixtures(...folders)), YEAR)).find((card) => card.key === "busiest-day")?.footnote).toMatch(
        / Days in UTC\.$/,
      );
    }
  });

  it("end with the zone on the family grew and the glow-up only when they show days", () => {
    const first = snapshot("2026-09-13", { dimensions: [field("d1")] });
    const last = snapshot("2026-09-28", { dimensions: [field("d1"), field("d2")] });
    const grades = [grade("2026-09-13", { overallPct: 60 }), grade("2026-09-28", { overallPct: 80 })];
    const oneMonth: Model = { ...modelOf(first, last), grades };
    expect(footnotesIn(oneMonth).get("family-grew")).toBe(`Compared by component ID across 2 snapshots. ${DAYS_IN_LA}`);
    expect(footnotesIn(oneMonth).get("glow-up")).toBe(`By sdr-grader's rubric, pack 1.0. A review aid, not a certificate. ${DAYS_IN_LA}`);

    // On one day, the family grew names the day, and the glow-up says the start and the end of it.
    const oneDay: Model = {
      ...modelOf(snapshot("2026-09-13", { dimensions: [field("d1")] }), takenAt("2026-09-13T20:00:00.000Z", { dimensions: [field("d2")] })),
      grades: [
        grade("2026-09-13", { overallPct: 60 }),
        { ...grade("2026-09-13", { overallPct: 80 }), generatedAt: "2026-09-13T20:00:00.000Z" },
      ],
    };
    expect(footnotesIn(oneDay).get("family-grew")).toBe(`Compared by component ID across 2 snapshots. ${DAYS_IN_LA}`);
    expect(footnotesIn(oneDay).get("glow-up")).toBe("By sdr-grader's rubric, pack 1.0. A review aid, not a certificate.");

    const twoMonths: Model = {
      ...modelOf(snapshot("2026-08-13", { dimensions: [field("d1")] }), last),
      grades: [grade("2026-08-13", { overallPct: 60 }), grades[1] ?? grade("2026-09-28")],
    };
    expect(footnotesIn(twoMonths).get("family-grew")).toBe("Compared by component ID across 2 snapshots.");
    expect(footnotesIn(twoMonths).get("glow-up")).toBe("By sdr-grader's rubric, pack 1.0. A review aid, not a certificate.");
  });
});

/** The footnote of one card of the year in Tokyo. */
function footnoteIn(model: Model, key: string): string | undefined {
  return cardWords(buildCards(model, YEAR, TOKYO)).find((words) => words.key === key)?.footnote;
}

/** A moment at 03:00 UTC on a day, and the same digits as the file writes them, with no zone. */
function moment(day: string): string {
  return `${day}T03:00:00.000Z`;
}

function asWritten(day: string): string {
  return `${day}T03:00:00.000`;
}

/** A snapshot whose one segment was last changed at the time given. */
function vintageOf(time: string): Model {
  return modelOf(snapshot("2026-06-30", { segments: [built("old", { modified: time })] }));
}

/** Two grades of September, the first at the time given. */
function glow(first: string): Model {
  return {
    ...modelOf(snapshot("2026-09-30")),
    grades: [{ ...grade("2026-09-13", { overallPct: 60 }), generatedAt: first }, grade("2026-09-28", { overallPct: 80 })],
  };
}

describe("the footnotes of days the file writes with no zone", () => {
  const DAYS = " Days in Asia/Tokyo.";
  const OR_AS_WRITTEN = " Days in Asia/Tokyo or as written.";

  it("say so on the busiest day when any change it counts is as written", () => {
    const changes = (second: string) =>
      modelOf(
        snapshot("2026-06-30", {
          segments: [
            built("a", { created: moment("2026-01-14") }),
            built("b", { created: second }),
            built("c", { created: at("2026-03-02") }),
          ],
        }),
      );
    expect(buildCards(changes(moment("2026-01-14")), YEAR, TOKYO).busiestDay).toMatchObject({ asWritten: false, count: 2 });
    expect(footnoteIn(changes(moment("2026-01-14")), "busiest-day")).toMatch(new RegExp(`dates\\.${DAYS}$`));
    // The time as written is not on the busiest day, but it is counted toward the weekdays, so the card says so.
    const twoWritten = modelOf(
      snapshot("2026-06-30", {
        segments: [
          built("a", { created: moment("2026-01-14") }),
          built("b", { created: moment("2026-01-14") }),
          built("c", { created: asWritten("2026-02-14") }),
        ],
      }),
    );
    expect(buildCards(twoWritten, YEAR, TOKYO).busiestDay).toMatchObject({ asWritten: true, day: "2026-01-14", count: 2 });
    expect(footnoteIn(twoWritten, "busiest-day")).toMatch(new RegExp(`dates\\.${OR_AS_WRITTEN}$`));
  });

  it("say so on the vintage award when its last change is as written", () => {
    expect(buildCards(vintageOf(moment("2020-06-15")), YEAR, TOKYO).vintage).toMatchObject({ asWritten: false });
    expect(footnoteIn(vintageOf(moment("2020-06-15")), "vintage")).toBe(`Oldest segment nobody changed this year.${DAYS}`);
    expect(buildCards(vintageOf(asWritten("2020-06-15")), YEAR, TOKYO).vintage).toMatchObject({ asWritten: true });
    expect(footnoteIn(vintageOf(asWritten("2020-06-15")), "vintage")).toBe(`Oldest segment nobody changed this year.${OR_AS_WRITTEN}`);
  });

  it("say so on the family grew when either snapshot time is as written", () => {
    const grew = (last: string) =>
      modelOf(takenAt(moment("2026-09-13"), { dimensions: [field("d1")] }), takenAt(last, { dimensions: [field("d1"), field("d2")] }));
    expect(buildCards(grew(moment("2026-09-28")), YEAR, TOKYO).familyGrew).toMatchObject({ asWritten: false });
    expect(footnoteIn(grew(moment("2026-09-28")), "family-grew")).toBe(`Compared by component ID across 2 snapshots.${DAYS}`);
    expect(buildCards(grew(asWritten("2026-09-28")), YEAR, TOKYO).familyGrew).toMatchObject({ asWritten: true });
    expect(footnoteIn(grew(asWritten("2026-09-28")), "family-grew")).toBe(`Compared by component ID across 2 snapshots.${OR_AS_WRITTEN}`);
  });

  it("say so on the glow-up when either grade time is as written", () => {
    const rubric = "By sdr-grader's rubric, pack 1.0. A review aid, not a certificate.";
    expect(buildCards(glow(moment("2026-09-13")), YEAR, TOKYO).glowUp).toMatchObject({ asWritten: false });
    expect(footnoteIn(glow(moment("2026-09-13")), "glow-up")).toBe(`${rubric}${DAYS}`);
    expect(buildCards(glow(asWritten("2026-09-13")), YEAR, TOKYO).glowUp).toMatchObject({ asWritten: true });
    expect(footnoteIn(glow(asWritten("2026-09-13")), "glow-up")).toBe(`${rubric}${OR_AS_WRITTEN}`);
  });
});
