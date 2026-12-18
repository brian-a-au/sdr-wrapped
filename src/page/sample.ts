/**
 * The sample data, from fixtures/: a made-up CJA year with its two grades, and a made-up AA
 * year. The build copies the files next to the page, and the page fetches the ones of the
 * sample that was asked for, from its own origin.
 *
 * The two samples are never loaded together. One load holds one implementation.
 */
import type { Platform } from "../read/model.ts";
import type { FileSource } from "../read/read-all.ts";

const urls: Record<Platform, Record<string, string>> = {
  cja: {
    ...import.meta.glob<string>("../../fixtures/cja/*.json", { query: "?url", import: "default", eager: true }),
    ...import.meta.glob<string>("../../fixtures/grader/*.json", { query: "?url", import: "default", eager: true }),
  },
  aa: import.meta.glob<string>("../../fixtures/aa/*.json", { query: "?url", import: "default", eager: true }),
};

export async function sampleSources(platform: Platform): Promise<FileSource[]> {
  const sources: FileSource[] = [];
  for (const [path, url] of Object.entries(urls[platform])) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`The sample file ${path} did not load.`);
    const text = await response.text();
    sources.push({ name: path.split("/").at(-1) ?? path, size: text.length, text: () => Promise.resolve(text) });
  }
  return sources;
}
