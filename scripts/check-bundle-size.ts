/**
 * Fails when the built page grows past its budget, or holds a kind of file nobody planned for.
 *
 * Run it after a build: npm run build && npm run check:size
 *
 * Raise a budget on purpose, in the same change that needs it, and say why in the change.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const dist = path.join(import.meta.dirname, "..", "dist");
const KB = 1024;

interface Budget {
  what: string;
  matches: (file: string) => boolean;
  /** The size that counts: as sent with gzip, or as it is on disk. */
  measure: "gzip" | "raw";
  limit: number;
}

const BUDGETS: Budget[] = [
  // The script lays out and draws the card images, and writes the PNG and zip files, with no library.
  // Raised from 25 kB to 30 kB for 0.2.0, which adds six cards and three ways to share a card.
  // Raised from 30 kB to 40 kB for 0.3.1, which fixes twelve defects, with room left for the next version.
  { what: "Script", matches: (file) => file.endsWith(".js"), measure: "gzip", limit: 40 * KB },
  // Raised from 4 kB to 5 kB for the "How it works" section and the mark on the place a header link goes to.
  { what: "Styles", matches: (file) => file.endsWith(".css"), measure: "gzip", limit: 5 * KB },
  { what: "Page", matches: (file) => file.endsWith(".html"), measure: "gzip", limit: 4 * KB },
  { what: "Fonts", matches: (file) => file.endsWith(".woff2"), measure: "raw", limit: 80 * KB },
  // Two samples, a CJA year and an AA year. The page fetches one of them, and only when asked.
  { what: "Sample data", matches: (file) => file.endsWith(".json"), measure: "raw", limit: 4 * KB * KB },
  // The picture that a chat app or a social site shows for a link to the page. The page itself never loads it.
  { what: "Link preview image", matches: (file) => file.endsWith(".png"), measure: "raw", limit: 200 * KB },
  { what: "Icon and license files", matches: (file) => file.endsWith(".svg") || file.endsWith(".txt"), measure: "raw", limit: 16 * KB },
];

function show(bytes: number): string {
  return bytes >= KB * KB ? `${(bytes / KB / KB).toFixed(2)} MB` : `${(bytes / KB).toFixed(1)} kB`;
}

if (!existsSync(dist)) {
  console.error("There is no dist folder. Run npm run build first.");
  process.exit(1);
}

const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(dist, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"));

let failed = false;
const unplanned = files.filter((file) => !BUDGETS.some((budget) => budget.matches(file)));
if (unplanned.length > 0) {
  console.error(`Files of a kind with no budget: ${unplanned.join(", ")}`);
  failed = true;
}

for (const budget of BUDGETS) {
  const size = files
    .filter(budget.matches)
    .map((file) => readFileSync(path.join(dist, file)))
    .reduce((total, content) => total + (budget.measure === "gzip" ? gzipSync(content).length : content.length), 0);
  const over = size > budget.limit;
  failed ||= over;
  const line = `${budget.what}: ${show(size)} of ${show(budget.limit)}${budget.measure === "gzip" ? " (gzip)" : ""}`;
  if (over) console.error(`${line}. Over budget.`);
  else console.log(line);
}

process.exit(failed ? 1 : 0);
