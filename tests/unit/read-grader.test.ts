import { describe, expect, it } from "vitest";
import { readFile } from "../../src/read/read-file.ts";
import { graderOutput, text } from "./helpers/samples.ts";

type Json = Record<string, unknown>;

function badMessage(data: unknown): string {
  const reading = readFile("grade.json", text(data));
  if (reading.status !== "bad") throw new Error(`read without a problem: ${reading.status}`);
  return reading.message;
}

describe("sdr-grader JSON output", () => {
  it("reads the grade, the categories, the findings, the time and the rubric", () => {
    const reading = readFile("grade.json", text(graderOutput()));
    expect(reading).toEqual({
      name: "grade.json",
      status: "read",
      notes: [],
      item: {
        kind: "grade",
        implementationId: "dv_test_one",
        implementationName: "Test data view",
        platform: "cja",
        grade: "B-",
        overallPct: 81,
        categories: [
          { name: "Governance", pct: 70, grade: "C" },
          { name: "Naming consistency", pct: 90, grade: "A-" },
        ],
        findings: [
          { id: "TEST-001", severity: "high", category: "Governance", title: "Components without an owner" },
          { id: "TEST-002", severity: "low", category: "Naming consistency", title: "Mixed separators" },
        ],
        componentsEvaluated: 7,
        generatedAt: "2026-03-28T13:00:00.000Z",
        rubricPack: "default",
        rubricVersion: "2.0",
      },
    });
  });

  it("skips a file whose time is the fallback, since that time is not real", () => {
    const data = graderOutput();
    data.generated_at = "2026-01-01T00:00:00Z";
    data.generated_at_source = "fallback";
    expect(readFile("grade.json", text(data))).toEqual({
      name: "grade.json",
      status: "skipped",
      message: "This grade has no real snapshot time, so it was left out.",
    });
  });

  it("says grade time, not snapshot time, in the note on a zone name it does not know", () => {
    const data = graderOutput();
    data.generated_at = "2026-03-28 06:00:00 Pacific Daylight Time";
    const reading = readFile("grade.json", text(data));
    expect(reading.status === "read" ? reading.notes : null).toEqual([
      'The time zone "Pacific Daylight Time" is not one this page knows, so the grade time is used as the file writes it.',
    ]);
  });

  it("reads a file from an older version, which has no generated_at_source", () => {
    const data = graderOutput();
    delete data.generated_at_source;
    expect(readFile("grade.json", text(data)).status).toBe("read");
  });

  it("reads a file with no rubric or adapter as a grade it cannot compare", () => {
    const data = graderOutput();
    delete data.rubric;
    delete data.adapter;
    const reading = readFile("grade.json", text(data));
    expect(
      reading.status === "read" && reading.item.kind === "grade"
        ? [reading.item.rubricPack, reading.item.rubricVersion, reading.item.platform]
        : null,
    ).toEqual([null, null, null]);
  });

  describe("a file with a problem", () => {
    const start = "This looks like sdr-grader output, but ";
    const cases: Array<[string, (data: Json) => void, string]> = [
      [
        "a schema version it does not know",
        (d) => (d.schema_version = 2),
        "This is sdr-grader output with schema version 2. This page reads version 1.",
      ],
      ["a schema version that is not a number", (d) => (d.schema_version = "1"), `${start}schema_version is not a number.`],
      ["no instance ID", (d) => delete d.instance_id, `${start}instance_id is missing.`],
      ["a grade that is not text", (d) => (d.grade = 4), `${start}grade is not text.`],
      ["a grade that is too long", (d) => (d.grade = "A".repeat(40)), `${start}grade is longer than 8 characters.`],
      ["a score that is not a number", (d) => (d.overall_pct = "81"), `${start}overall_pct is not a number.`],
      ["a score over 100", (d) => (d.overall_pct = 181), `${start}overall_pct is not between 0 and 100.`],
      ["categories that are not a list", (d) => (d.categories = { Governance: 70 }), `${start}categories is not a list.`],
      [
        "a category score that is not a number",
        (d) => ((d.categories as Json[])[1]!.pct = null),
        `${start}categories[1].pct is not a number.`,
      ],
      ["no findings", (d) => delete d.findings, `${start}findings is missing.`],
      ["a finding with no ID", (d) => delete (d.findings as Json[])[0]!.id, `${start}findings[0].id is missing.`],
      ["no time", (d) => delete d.generated_at, `${start}it has no time this page can read. The page takes the time from inside the file.`],
      [
        "a time source it does not know",
        (d) => (d.generated_at_source = "guess"),
        `${start}generated_at_source is not "snapshot" or "fallback".`,
      ],
      ["a rubric version that is not text", (d) => ((d.rubric as Json).version = 2), `${start}rubric.version is not text.`],
    ];
    it.each(cases)("%s", (_name, change, message) => {
      const data = graderOutput();
      change(data);
      expect(badMessage(data)).toBe(message);
    });
  });
});
