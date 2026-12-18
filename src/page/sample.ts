/**
 * The sample data: the made-up CJA year and its two grades from fixtures/. The build copies the
 * files next to the page, and the page fetches them from its own origin when asked.
 *
 * The AA year is not part of the sample. One load holds one implementation.
 */
import type { FileSource } from "../read/read-all.ts";

const urls: Record<string, string> = {
  ...import.meta.glob<string>("../../fixtures/cja/*.json", { query: "?url", import: "default", eager: true }),
  ...import.meta.glob<string>("../../fixtures/grader/*.json", { query: "?url", import: "default", eager: true }),
};

export async function sampleSources(): Promise<FileSource[]> {
  const sources: FileSource[] = [];
  for (const [path, url] of Object.entries(urls)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`The sample file ${path} did not load.`);
    const text = await response.text();
    sources.push({ name: path.split("/").at(-1) ?? path, size: text.length, text: () => Promise.resolve(text) });
  }
  return sources;
}
