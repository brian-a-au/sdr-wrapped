import { describe, expect, it } from "vitest";
import { MAX_FILE_BYTES, MAX_FILES } from "../../src/read/limits.ts";
import { type FileSource, readSources } from "../../src/read/read-all.ts";
import { cjaOutput, text } from "./helpers/samples.ts";

function source(name: string, content: string, read = { count: 0 }): FileSource {
  return {
    name,
    size: content.length,
    text: () => {
      read.count += 1;
      return Promise.resolve(content);
    },
  };
}

describe("readSources", () => {
  it("reads each file, in the order given", async () => {
    const readings = await readSources([source("a.json", text(cjaOutput())), source("b.txt", "not json")]);
    expect(readings.map((reading) => [reading.name, reading.status])).toEqual([
      ["a.json", "read"],
      ["b.txt", "bad"],
    ]);
  });

  it("refuses a file that is too large without reading it", async () => {
    const read = { count: 0 };
    const big: FileSource = { ...source("big.json", "{}", read), size: MAX_FILE_BYTES + 1 };
    expect(await readSources([big])).toEqual([
      { name: "big.json", status: "bad", message: "This file is larger than 100 MB, which is more than this page reads." },
    ]);
    expect(read.count).toBe(0);
  });

  it("turns a file the browser cannot read into a plain message", async () => {
    const broken: FileSource = { name: "gone.json", size: 10, text: () => Promise.reject(new Error("NotReadableError")) };
    expect(await readSources([broken])).toEqual([{ name: "gone.json", status: "bad", message: "The browser could not read this file." }]);
  });

  it("reads files up to the limit, and leaves out the rest without reading them", async () => {
    const read = { count: 0 };
    const readings = await readSources(Array.from({ length: MAX_FILES + 2 }, (_, i) => source(`${i}.json`, "not json", read)));
    expect(readings).toHaveLength(MAX_FILES + 2);
    expect(read.count).toBe(MAX_FILES);
    expect(readings.at(-1)).toEqual({
      name: `${MAX_FILES + 1}.json`,
      status: "skipped",
      message: `This page reads ${MAX_FILES.toLocaleString("en-US")} files at a time, so this one was left out.`,
    });
  });

  it("counts the files the page already holds toward the limit", async () => {
    const read = { count: 0 };
    const readings = await readSources([source("a.json", "not json", read), source("b.json", "not json", read)], MAX_FILES - 1);
    expect(readings.map((reading) => reading.status)).toEqual(["bad", "skipped"]);
    expect(read.count).toBe(1);
  });
});
