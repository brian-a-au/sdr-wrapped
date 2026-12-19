import { describe, expect, it } from "vitest";
import { addReadings, type Held } from "../../src/page/held.ts";
import { buildModel } from "../../src/read/build-model.ts";
import { MAX_FILES } from "../../src/read/limits.ts";
import type { FileReading } from "../../src/read/model.ts";
import { snapshot } from "./helpers/model.ts";

/** A snapshot file of the made-up CJA data view of the helpers. */
function cjaFile(name: string, day = "2026-03-28"): FileReading {
  return { name, status: "read", item: snapshot(day), notes: [] };
}

/** A snapshot file of a made-up AA report suite. */
function aaFile(name: string, day = "2026-03-28"): FileReading {
  return {
    name,
    status: "read",
    item: snapshot(day, { platform: "aa", implementationId: "rs_test_two", implementationName: "Test report suite" }),
    notes: [],
  };
}

function badFile(name: string): FileReading {
  return { name, status: "bad", message: "This file is empty." };
}

const sample: Held = {
  files: [cjaFile("sample-01.json", "2026-01-28"), cjaFile("sample-12.json", "2026-12-28")],
  onlySample: true,
  sampleFiles: 2,
};

describe("addReadings", () => {
  it("lets the sample take the place of what was held", () => {
    const own: Held = { files: [aaFile("mine.json")], onlySample: false, sampleFiles: 0 };
    expect(addReadings(own, sample.files, true)).toEqual(sample);
  });

  it("drops the sample when the person's files are from another implementation", () => {
    const added = [aaFile("mine.json"), badFile("notes.txt")];
    const held = addReadings(sample, added, false);
    expect(held).toEqual({ files: added, onlySample: false, sampleFiles: 0 });
    expect(buildModel(held.files).ok).toBe(true);
  });

  it("keeps the rows of the person's own earlier files when the sample is dropped", () => {
    const bad = addReadings(sample, [badFile("notes.txt")], false);
    expect(bad.onlySample).toBe(true);
    const mine = aaFile("mine.json");
    expect(addReadings(bad, [mine], false)).toEqual({ files: [badFile("notes.txt"), mine], onlySample: false, sampleFiles: 0 });
  });

  it("keeps the sample and adds a file of its own data view, and the data is then the person's", () => {
    const added = [cjaFile("mine.json", "2026-12-30")];
    expect(addReadings(sample, added, false)).toEqual({ files: [...sample.files, ...added], onlySample: false, sampleFiles: 0 });
  });

  it("keeps files of the person's own from two implementations together, so the page stops", () => {
    const own: Held = { files: [cjaFile("mine-cja.json")], onlySample: false, sampleFiles: 0 };
    const held = addReadings(own, [aaFile("mine-aa.json")], false);
    expect(held.files.map((file) => file.name)).toEqual(["mine-cja.json", "mine-aa.json"]);
    expect(buildModel(held.files)).toMatchObject({ ok: false, ids: ["dv_test_one", "rs_test_two"] });
  });

  it("leaves the sample as it is when none of the new files was read", () => {
    const added = [badFile("notes.txt")];
    expect(addReadings(sample, added, false)).toEqual({ files: [...sample.files, ...added], onlySample: true, sampleFiles: 2 });
  });

  it("counts only the files that are kept toward the limit", () => {
    // Read on top of the sample, the new files were counted from zero.
    const many = Array.from({ length: MAX_FILES }, (_, i) => aaFile(`${i}.json`, `2026-01-${String((i % 28) + 1).padStart(2, "0")}`));
    const replaced = addReadings(sample, many, false);
    expect(replaced.files).toHaveLength(MAX_FILES);
    expect(replaced.files.every((file) => file.status === "read")).toBe(true);

    // Kept with the sample, the files past the limit are left out.
    const same = Array.from({ length: MAX_FILES }, (_, i) => cjaFile(`${i}.json`));
    const kept = addReadings(sample, same, false);
    expect(kept.files).toHaveLength(sample.files.length + MAX_FILES);
    expect(kept.files.filter((file) => file.status === "skipped").map((file) => file.name)).toEqual([
      `${MAX_FILES - 2}.json`,
      `${MAX_FILES - 1}.json`,
    ]);
    expect(kept.files.at(-1)).toEqual({
      name: `${MAX_FILES - 1}.json`,
      status: "skipped",
      message: `This page reads ${MAX_FILES.toLocaleString("en-US")} files at a time, so this one was left out.`,
    });
  });

  it("keeps the sample mark when every file read was left out past the limit", () => {
    // The room is filled with files that could not be read, so the one file that was read is left out.
    const room = MAX_FILES - sample.files.length;
    const added = [...Array.from({ length: room }, (_, i) => badFile(`${i}.txt`)), cjaFile("mine.json", "2026-12-30")];
    const held = addReadings(sample, added, false);
    expect(held.onlySample).toBe(true);
    expect(held.files.at(-1)).toMatchObject({ name: "mine.json", status: "skipped" });

    // The sample is still the only data, so files of the person's own from another implementation take its place.
    // The rows of the person's own earlier files stay.
    const own = [aaFile("mine-aa.json")];
    expect(addReadings(held, own, false)).toEqual({
      files: [...held.files.slice(sample.files.length), ...own],
      onlySample: false,
      sampleFiles: 0,
    });
  });
});
