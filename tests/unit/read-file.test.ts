import { describe, expect, it } from "vitest";
import { MAX_FILE_BYTES } from "../../src/read/limits.ts";
import { readFile } from "../../src/read/read-file.ts";
import { aaSnapshot, cjaOutput, graderOutput, text } from "./helpers/samples.ts";

const KINDS = "It reads cja_auto_sdr JSON output, aa_auto_sdr snapshots and sdr-grader JSON output.";

describe("readFile", () => {
  it("never looks at the file name to decide the kind", () => {
    for (const name of ["grade.json", "aa-snapshot.json", "notes.txt", ""]) {
      const reading = readFile(name, text(cjaOutput()));
      expect(reading.status === "read" && reading.item.kind === "snapshot" && reading.item.platform).toBe("cja");
    }
  });

  it("turns a file that is not JSON into a plain message", () => {
    expect(readFile("a.json", "")).toEqual({ name: "a.json", status: "bad", message: "This file is empty." });
    expect(readFile("a.json", "   \n ")).toEqual({ name: "a.json", status: "bad", message: "This file is empty." });
    expect(readFile("a.csv", "id,name\n1,Orders")).toEqual({ name: "a.csv", status: "bad", message: "This is not a JSON file." });
    expect(readFile("a.json", '{"metadata": {')).toEqual({ name: "a.json", status: "bad", message: "This is not a JSON file." });
  });

  it("turns JSON of a kind it does not know into a plain message", () => {
    for (const other of ["[]", "null", "12", '"text"', "{}", '{"metadata": {}}', '{"schema": "other/v1"}']) {
      expect(readFile("a.json", other)).toEqual({ name: "a.json", status: "bad", message: `This is not a file this page knows. ${KINDS}` });
    }
  });

  it("names the two kinds of file that the tools write and the page does not read", () => {
    expect(
      readFile("a.json", text({ snapshot_version: "2.0", data_view_id: "dv_test_one", metrics: [], dimensions: [] })).status === "bad",
    ).toBe(true);
    expect(readFile("a.json", text({ snapshot_version: "2.0", data_view_id: "dv_test_one", metrics: [], dimensions: [] }))).toMatchObject({
      message: "This is a cja_auto_sdr diff snapshot. This page reads the JSON output of cja_auto_sdr, which has a metadata section.",
    });
    expect(readFile("a.json", text({ report_suite: { rsid: "testsuiteone" }, dimensions: [], metrics: [] }))).toMatchObject({
      message: 'This is the SDR JSON output of aa_auto_sdr. This page reads aa_auto_sdr snapshot files, which start with a "schema" field.',
    });
  });

  it("refuses a file that is too large before it reads it", () => {
    const huge = { length: MAX_FILE_BYTES + 1 } as unknown as string;
    expect(readFile("big.json", huge)).toEqual({
      name: "big.json",
      status: "bad",
      message: "This file is larger than 100 MB, which is more than this page reads.",
    });
  });

  it("turns JSON nested too deep to read into a plain message", () => {
    const deep = `${"[".repeat(200_000)}${"]".repeat(200_000)}`;
    expect(readFile("deep.json", deep).status).toBe("bad");
  });

  it("cuts a file name that is too long", () => {
    expect(readFile("n".repeat(2000), "{}").name).toHaveLength(200);
  });

  it("keeps the __proto__ key of a file as plain data", () => {
    const data = cjaOutput();
    const hostile = `${text(data).slice(0, -1)},"__proto__":{"polluted":true}}`;
    expect(readFile("a.json", hostile).status).toBe("read");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

/** Values of every JSON type, to put where a reader expects something else. */
const WRONG_VALUES: unknown[] = [
  null,
  true,
  0,
  -1,
  1.5,
  1e308,
  "",
  "x",
  "-",
  "nan",
  [],
  [null],
  [[]],
  {},
  { id: 1 },
  { name: [] },
  "9".repeat(3000),
];

/** Every path to a value in the data, as lists of keys and indexes. */
function paths(value: unknown, prefix: Array<string | number> = []): Array<Array<string | number>> {
  const here = prefix.length ? [prefix] : [];
  if (Array.isArray(value)) return [...here, ...value.flatMap((item, index) => paths(item, [...prefix, index]))];
  if (value && typeof value === "object")
    return [...here, ...Object.entries(value).flatMap(([key, item]) => paths(item, [...prefix, key]))];
  return here;
}

function withValueAt(data: unknown, path: Array<string | number>, replacement: unknown): unknown {
  const copy = structuredClone(data);
  let node = copy as Record<string | number, unknown>;
  for (const key of path.slice(0, -1)) node = node[key] as Record<string | number, unknown>;
  node[path.at(-1)!] = replacement;
  return copy;
}

function withoutValueAt(data: unknown, path: Array<string | number>): unknown {
  const copy = structuredClone(data);
  let node = copy as Record<string | number, unknown>;
  for (const key of path.slice(0, -1)) node = node[key] as Record<string | number, unknown>;
  const last = path.at(-1)!;
  if (Array.isArray(node)) node.splice(Number(last), 1);
  else delete node[last];
  return copy;
}

describe("a reader never throws", () => {
  const samples: Array<[string, unknown]> = [
    ["cja_auto_sdr output", cjaOutput()],
    ["aa_auto_sdr snapshot", aaSnapshot()],
    ["sdr-grader output", graderOutput()],
  ];

  it.each(samples)("%s with any field replaced by a value of another type", (_name, sample) => {
    const messages: string[] = [];
    let checked = 0;
    for (const path of paths(sample)) {
      for (const wrong of WRONG_VALUES) {
        const reading = readFile("f.json", text(withValueAt(sample, path, wrong)));
        expect(["read", "skipped", "bad"], path.join(".")).toContain(reading.status);
        if (reading.status !== "read") messages.push(reading.message);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(500);
    // Most wrong values make the file bad. Each message is a plain sentence, never a leaked error.
    expect(messages.length).toBeGreaterThan(checked / 4);
    expect(messages.filter((message) => message.length <= 10 || !message.endsWith("."))).toEqual([]);
    expect(messages.filter((message) => /undefined|\[object|TypeError|at \w+ \(/.test(message))).toEqual([]);
  });

  it.each(samples)("%s with any field removed", (_name, sample) => {
    for (const path of paths(sample)) {
      const reading = readFile("f.json", text(withoutValueAt(sample, path)));
      expect(["read", "skipped", "bad"], path.join(".")).toContain(reading.status);
    }
  });
});
