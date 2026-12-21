import { describe, expect, it } from "vitest";
import { MAX_FILE_BYTES } from "../../src/read/limits.ts";
import { NOT_A_NUMBER_NOTE } from "../../src/read/not-a-number.ts";
import { readFile } from "../../src/read/read-file.ts";
import { aaOutput, aaSnapshot, cjaOutput, cjaSnapshot, graderOutput, text } from "./helpers/samples.ts";

const KINDS = "It reads aa_auto_sdr or cja_auto_sdr JSON output or snapshots, and sdr-grader JSON output.";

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

  it("reads NaN and Infinity as empty, and says so, since older cja_auto_sdr versions write them", () => {
    const data = cjaOutput();
    const good = readFile("a.json", JSON.stringify(data));
    const older = JSON.stringify(data).replace("{", '{"a": NaN, "b": [-Infinity, Infinity], "c": "NaN \\" NaN", ');
    expect(() => JSON.parse(older)).toThrow("JSON");
    if (good.status !== "read") throw new Error("The sample was not read.");
    expect(readFile("a.json", older)).toEqual({ ...good, notes: [...good.notes, NOT_A_NUMBER_NOTE] });
    // An ID cannot be empty, so its own message says what is missing.
    const noId = older.replace(/"segment_id":"[^"]*"/, '"segment_id":NaN');
    expect(readFile("a.json", noId)).toMatchObject({
      status: "bad",
      message: "This looks like cja_auto_sdr output, but segments.segments[0].segment_id is missing.",
    });
    // A file that is broken in another way is still not JSON.
    for (const broken of ['{"name": "NaN" ', '{"a": NaN', '{"a": NaN, "b', '{"a": NaNa}']) {
      expect(readFile("a.json", broken)).toMatchObject({ message: "This is not a JSON file." });
    }
  });

  it("turns JSON of a kind it does not know into a plain message", () => {
    for (const other of ["[]", "null", "12", '"text"', "{}", '{"metadata": {}}', '{"schema": "other/v1"}']) {
      expect(readFile("a.json", other)).toEqual({ name: "a.json", status: "bad", message: `This is not a file this page knows. ${KINDS}` });
    }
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
    ["cja_auto_sdr snapshot", cjaSnapshot()],
    ["aa_auto_sdr snapshot", aaSnapshot()],
    ["aa_auto_sdr JSON output", aaOutput()],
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
