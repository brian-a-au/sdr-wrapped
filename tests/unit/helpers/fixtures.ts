import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildModel } from "../../../src/read/build-model.ts";
import type { BuiltComponent, Loaded, Model, Snapshot } from "../../../src/read/model.ts";
import { readFile } from "../../../src/read/read-file.ts";

const FIXTURES = path.join(import.meta.dirname, "..", "..", "..", "fixtures");

/** The committed fixture files as text, by path inside fixtures/. */
export function committedFixtures(): Map<string, string> {
  const files = new Map<string, string>();
  for (const entry of readdirSync(FIXTURES, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = path.join(entry.parentPath, entry.name);
    files.set(path.relative(FIXTURES, full).split(path.sep).join("/"), readFileSync(full, "utf8"));
  }
  return files;
}

/** Reads the fixture files of the given folders, in an order that is not the order of time. */
export function loadFixtures(...folders: string[]): Loaded {
  const files = [...committedFixtures()].filter(([file]) => folders.some((folder) => file.startsWith(`${folder}/`))).toReversed();
  return buildModel(files.map(([file, content]) => readFile(path.basename(file), content)));
}

/** Reads the named fixture files only, e.g., "cja/cja-sdr-2026-12.json". */
export function loadFixtureFiles(...files: string[]): Loaded {
  const all = committedFixtures();
  return buildModel(files.map((file) => readFile(path.basename(file), all.get(file) ?? "")));
}

export function modelOf(loaded: Loaded): Model {
  if (!loaded.ok || !loaded.model) throw new Error("The fixtures gave no model.");
  return loaded.model;
}

export function expectedCounts(): { cja: Expected; aa: Expected; shapes: Expected; uneven: Expected } {
  return JSON.parse(readFileSync(path.join(FIXTURES, "expected.json"), "utf8")) as {
    cja: Expected;
    aa: Expected;
    shapes: Expected;
    uneven: Expected;
  };
}

// oxlint-disable-next-line typescript/no-explicit-any -- expected.json is read as loose data, and each test names the count it checks.
export type Expected = Record<string, any>;

export function dated(snapshot: Snapshot, families: ReadonlyArray<"segments" | "calculatedMetrics">): BuiltComponent[] {
  return families.flatMap((family) => snapshot[family]);
}
