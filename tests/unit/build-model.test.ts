import { describe, expect, it } from "vitest";
import { buildModel } from "../../src/read/build-model.ts";
import { byCodeUnit } from "../../src/read/compare.ts";
import { readFile } from "../../src/read/read-file.ts";
import { aaSnapshot, cjaOutput, graderOutput, text } from "./helpers/samples.ts";

type Json = Record<string, unknown>;

function cjaAt(time: string, id = "dv_test_one"): string {
  const data = cjaOutput();
  const metadata = data.metadata as Json;
  metadata["Generated Date & timestamp and timezone"] = time;
  metadata["Data View ID"] = id;
  return text(data);
}

function gradeAt(time: string, id = "dv_test_one", rubric = { pack: "default", version: "2.0" }): string {
  const data = graderOutput();
  data.generated_at = time;
  data.instance_id = id;
  data.rubric = rubric;
  return text(data);
}

function load(files: Array<[string, string]>) {
  return buildModel(files.map(([name, content]) => readFile(name, content)));
}

describe("buildModel", () => {
  it("puts snapshots and grades in order of the time inside each file, not the order or names of the files", () => {
    const loaded = load([
      ["a-first-by-name.json", cjaAt("2026-12-28 06:00:00 UTC")],
      ["z-last-by-name.json", cjaAt("2026-01-28 06:00:00 UTC")],
      ["m.json", cjaAt("2026-06-28 06:00:00 UTC")],
      ["grade-b.json", gradeAt("2026-12-28T06:00:00Z")],
      ["grade-a.json", gradeAt("2026-01-28T06:00:00Z")],
    ]);
    if (!loaded.ok || !loaded.model) throw new Error("no model");
    expect(loaded.model.implementation).toEqual({ platform: "cja", id: "dv_test_one", name: "Test data view" });
    expect(loaded.model.snapshots.map((s) => s.takenAt.slice(0, 10))).toEqual(["2026-01-28", "2026-06-28", "2026-12-28"]);
    expect(loaded.model.grades.map((g) => g.generatedAt.slice(0, 10))).toEqual(["2026-01-28", "2026-12-28"]);
  });

  it("takes the name of the implementation from the newest snapshot", () => {
    const older = cjaOutput();
    (older.metadata as Json)["Data View Name"] = "Old name";
    (older.metadata as Json)["Generated Date & timestamp and timezone"] = "2025-12-28 06:00:00 UTC";
    const loaded = load([
      ["new.json", cjaAt("2026-12-28 06:00:00 UTC")],
      ["old.json", text(older)],
    ]);
    expect(loaded.ok && loaded.model?.implementation.name).toBe("Test data view");
  });

  it("sets the year to the calendar year of the newest snapshot, in UTC", () => {
    const loaded = load([
      ["a.json", cjaAt("2025-06-28 06:00:00 UTC")],
      ["b.json", cjaAt("2026-12-31 20:00:00 PST")],
    ]);
    expect(loaded.ok && loaded.model?.year).toBe(2027);
  });

  it("takes the year from the digits of a newest time that has no zone", () => {
    const loaded = load([["a.json", cjaAt("2026-12-31 23:30:00")]]);
    expect(loaded.ok && loaded.model?.snapshots[0]?.takenAt).toBe("2026-12-31T23:30:00.000");
    expect(loaded.ok && loaded.model?.year).toBe(2026);
  });

  it("keeps one snapshot, and one grade, when a time with no zone has the same digits as one with Z", () => {
    const loaded = load([
      ["with-zone.json", cjaAt("2026-03-28 06:00:00 UTC")],
      ["no-zone.json", cjaAt("2026-03-28 06:00:00")],
      ["grade-no-zone.json", gradeAt("2026-03-28T06:00:00")],
      ["grade-with-zone.json", gradeAt("2026-03-28T06:00:00Z")],
    ]);
    if (!loaded.ok || !loaded.model) throw new Error("no model");
    expect(loaded.model.snapshots.map((s) => s.takenAt)).toEqual(["2026-03-28T06:00:00.000Z"]);
    expect(loaded.model.grades.map((g) => g.generatedAt)).toEqual(["2026-03-28T06:00:00.000"]);
    expect(loaded.files.map((file) => file.status)).toEqual(["read", "skipped", "read", "skipped"]);
  });

  it("stops with the IDs named when the snapshots are from more than one implementation", () => {
    const loaded = load([
      ["a.json", cjaAt("2026-01-28 06:00:00 UTC", "dv_test_one")],
      ["b.json", cjaAt("2026-02-28 06:00:00 UTC", "dv_test_two")],
      ["c.json", text(aaSnapshot())],
    ]);
    expect(loaded).toMatchObject({
      ok: false,
      ids: ["dv_test_one", "dv_test_two", "testsuiteone"],
      message:
        "These files are from more than one implementation: dv_test_one, dv_test_two, testsuiteone. Load the files of one report suite or one data view at a time.",
    });
  });

  it("stops the same way when a grade is for another implementation", () => {
    const loaded = load([
      ["a.json", cjaAt("2026-01-28 06:00:00 UTC")],
      ["grade.json", gradeAt("2026-01-28T06:00:00Z", "dv_other")],
    ]);
    expect(loaded).toMatchObject({ ok: false, ids: ["dv_other", "dv_test_one"] });
  });

  it("stops when a CJA data view and an AA report suite share one ID", () => {
    const aa = aaSnapshot();
    aa.rsid = "dv_test_one";
    const loaded = load([
      ["a.json", cjaAt("2026-01-28 06:00:00 UTC")],
      ["b.json", text(aa)],
    ]);
    expect(loaded).toMatchObject({ ok: false, ids: ["dv_test_one (data view)", "dv_test_one (report suite)"] });
  });

  it("names at most ten IDs, and says how many more there are", () => {
    const files: Array<[string, string]> = Array.from({ length: 14 }, (_, i) => [
      `${i}.json`,
      cjaAt("2026-01-28 06:00:00 UTC", `dv_${String(i).padStart(2, "0")}`),
    ]);
    const loaded = load(files);
    expect(loaded.ok).toBe(false);
    expect(!loaded.ok && loaded.message).toContain("dv_09 and 4 more. Load");
  });

  it("builds a model from grades alone", () => {
    const loaded = load([["grade.json", gradeAt("2026-01-28T06:00:00Z")]]);
    expect(loaded.ok && loaded.model).toMatchObject({
      implementation: { platform: "cja", id: "dv_test_one", name: "Test data view" },
      snapshots: [],
      year: 2026,
    });
  });

  it("leaves out the second of two snapshots with the same time, and says so", () => {
    const loaded = load([
      ["first.json", cjaAt("2026-01-28 06:00:00 UTC")],
      ["copy.json", cjaAt("2026-01-28 06:00:00 UTC")],
    ]);
    if (!loaded.ok || !loaded.model) throw new Error("no model");
    expect(loaded.model.snapshots).toHaveLength(1);
    expect(loaded.files[1]).toEqual({
      name: "copy.json",
      status: "skipped",
      message: "This has the same time as first.json, so it was left out.",
    });
  });

  it("keeps one grade for each rubric pack and version at one time, in the same order whatever the order of the files", () => {
    const files: Array<[string, string]> = [
      ["other-pack.json", gradeAt("2026-01-28T13:00:00Z", "dv_test_one", { pack: "other", version: "2.0" })],
      ["first.json", gradeAt("2026-01-28T13:00:00Z")],
      ["rerun.json", gradeAt("2026-01-28T13:00:00Z")],
      ["newer-version.json", gradeAt("2026-01-28T13:00:00Z", "dv_test_one", { pack: "default", version: "2.1" })],
    ];
    const rubrics = (loaded: ReturnType<typeof load>) =>
      loaded.ok ? loaded.model?.grades.map((grade) => `${grade.rubricPack} ${grade.rubricVersion}`) : [];
    const loaded = load(files);
    expect(rubrics(loaded)).toEqual(["default 2.0", "default 2.1", "other 2.0"]);
    expect(rubrics(load(files.toReversed()))).toEqual(["default 2.0", "default 2.1", "other 2.0"]);
    expect(loaded.files[2]).toEqual({
      name: "rerun.json",
      status: "skipped",
      message: "This has the same time and rubric as first.json, so it was left out.",
    });
  });

  it("orders grades of one time by pack name the same on every computer, not by the computer's locale", () => {
    const files: Array<[string, string]> = [
      ["apex.json", gradeAt("2026-01-28T13:00:00Z", "dv_test_one", { pack: "apex", version: "1.0" })],
      ["bloom.json", gradeAt("2026-01-28T13:00:00Z", "dv_test_one", { pack: "Bloom", version: "1.0" })],
    ];
    const packs = (loaded: ReturnType<typeof load>) => (loaded.ok ? loaded.model?.grades.map((grade) => grade.rubricPack) : []);
    // A locale puts "apex" before "Bloom". By code unit, "B" comes before "a".
    expect(packs(load(files))).toEqual(["Bloom", "apex"]);
    expect(packs(load(files.toReversed()))).toEqual(["Bloom", "apex"]);
  });

  it("orders snapshots by the digits of their times, a moment and a time as written alike", () => {
    const loaded = load([
      ["later.json", cjaAt("2026-01-28 07:00:00")],
      ["earlier.json", cjaAt("2026-01-28 06:00:00 UTC")],
    ]);
    if (!loaded.ok || !loaded.model) throw new Error("no model");
    expect(loaded.model.snapshots.map((s) => s.takenAt)).toEqual(["2026-01-28T06:00:00.000Z", "2026-01-28T07:00:00.000"]);
  });

  it("names the IDs of a mixed set in the same order on every computer, not by the computer's locale", () => {
    const loaded = load([
      ["a.json", cjaAt("2026-01-28 06:00:00 UTC", "dv_a")],
      ["b.json", cjaAt("2026-02-28 06:00:00 UTC", "DV_B")],
    ]);
    expect(loaded).toMatchObject({ ok: false, ids: ["DV_B", "dv_a"] });
  });

  it("keeps bad and skipped files in the list, and builds the model from the rest", () => {
    const fallback = graderOutput();
    fallback.generated_at_source = "fallback";
    const loaded = load([
      ["bad.json", "not json"],
      ["ok.json", cjaAt("2026-01-28 06:00:00 UTC")],
      ["fallback.json", text(fallback)],
    ]);
    if (!loaded.ok || !loaded.model) throw new Error("no model");
    expect(loaded.files.map((f) => f.status)).toEqual(["bad", "read", "skipped"]);
    expect(loaded.model.snapshots).toHaveLength(1);
    expect(loaded.model.grades).toEqual([]);
  });

  it("gives no model when no file could be read", () => {
    expect(load([["bad.json", "not json"]])).toMatchObject({ ok: true, model: null });
    expect(load([])).toMatchObject({ ok: true, model: null, files: [] });
  });
});

describe("byCodeUnit", () => {
  it("orders texts by code unit, the same on every computer", () => {
    expect(["a", "B"].toSorted(byCodeUnit)).toEqual(["B", "a"]);
    expect(["ä", "Z"].toSorted(byCodeUnit)).toEqual(["Z", "ä"]);
    expect(byCodeUnit("2026-01-28", "2026-01-28")).toBe(0);
  });
});
