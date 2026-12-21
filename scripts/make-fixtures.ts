/**
 * Writes the fixtures: a made-up year for one CJA data view and one AA report suite, two
 * sdr-grader files, a small set with the shapes that real files showed, and expected.json with the counts that were planted.
 *
 * Run it with: npm run fixtures
 *
 * It writes the same bytes every time. Nothing in fixtures/ is written by hand, and nothing in
 * it comes from a real snapshot.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { makeFixtures } from "./fixtures/index.ts";

const root = path.join(import.meta.dirname, "..", "fixtures");
const files = makeFixtures();

// Take out files from an older run that this run does not write.
const folders = new Set([...files.keys()].map((file) => path.dirname(file)));
for (const folder of folders) {
  mkdirSync(path.join(root, folder), { recursive: true });
  for (const name of readdirSync(path.join(root, folder))) {
    const relative = path.join(folder, name).split(path.sep).join("/");
    if (name.endsWith(".json") && !files.has(relative.replace(/^\.\//, ""))) rmSync(path.join(root, folder, name));
  }
}

let bytes = 0;
for (const [file, content] of files) {
  writeFileSync(path.join(root, file), content);
  bytes += Buffer.byteLength(content);
}
console.log(`Wrote ${files.size} files (${(bytes / 1024 / 1024).toFixed(1)} MB) to fixtures/.`);
