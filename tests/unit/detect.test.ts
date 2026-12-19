import { describe, expect, it } from "vitest";
import { detectKind } from "../../src/read/detect.ts";
import { aaOutput, aaSnapshot, cjaFlatOutput, cjaOutput, graderOutput, cjaSnapshot } from "./helpers/samples.ts";

describe("detectKind", () => {
  it("knows each of the three kinds by its shape", () => {
    expect(detectKind(cjaOutput())).toBe("cja");
    expect(detectKind(cjaFlatOutput())).toBe("cja");
    expect(detectKind(aaSnapshot())).toBe("aa");
    expect(detectKind(aaOutput())).toBe("aa-output");
    // A file that is both a snapshot and an output is neither.
    expect(detectKind({ ...aaOutput(), schema: "aa-sdr-snapshot/v4" })).toBeNull();
    expect(detectKind(graderOutput())).toBe("grader");
  });

  it("knows typed cja_auto_sdr output, which also has schema_version, as CJA", () => {
    expect(detectKind({ schema_version: 1, ...cjaOutput() })).toBe("cja");
  });

  it("knows a cja_auto_sdr snapshot, which also has metadata, metrics and dimensions", () => {
    expect(detectKind(cjaSnapshot())).toBe("cja-snapshot");
    expect(detectKind({ snapshot_version: "1.0", data_view_id: "dv_test_one", metrics: [], dimensions: [] })).toBe("cja-snapshot");
  });

  it("gives null for anything else", () => {
    for (const other of [
      null,
      3,
      "text",
      [],
      [cjaOutput()],
      {},
      { metadata: {} },
      { metadata: { "Data View ID": "dv_x" } },
      { schema: "other/v1" },
      { schema: 4 },
      { schema_version: 1 },
    ]) {
      expect(detectKind(other)).toBeNull();
    }
  });

  it("gives null for a file that has the marks of two kinds", () => {
    expect(detectKind({ ...cjaOutput(), schema: "aa-sdr-snapshot/v4" })).toBeNull();
    expect(detectKind({ ...graderOutput(), ...cjaOutput() })).toBeNull();
  });
});
