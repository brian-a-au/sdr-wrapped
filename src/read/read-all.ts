/**
 * Reads the files of one load, one at a time. A browser File fits FileSource as it is. Files
 * stay in the page's memory and go nowhere else.
 */
import { MAX_FILE_BYTES, MAX_FILES } from "./limits.ts";
import type { FileReading } from "./model.ts";
import { readFile, shownName, TOO_LARGE } from "./read-file.ts";

export interface FileSource {
  name: string;
  /** The size in bytes. */
  size: number;
  text(): Promise<string>;
}

/** The message for a file past the limit of MAX_FILES. */
export function leftOut(name: string): FileReading {
  return {
    name,
    status: "skipped",
    message: `This page reads ${MAX_FILES.toLocaleString("en-US")} files at a time, so this one was left out.`,
  };
}

/** Reads each source. alreadyHeld is how many files the page read before, which count toward the limit. */
export async function readSources(sources: readonly FileSource[], alreadyHeld = 0): Promise<FileReading[]> {
  const readings: FileReading[] = [];
  for (const [index, source] of sources.entries()) {
    const name = shownName(source.name);
    if (alreadyHeld + index >= MAX_FILES) {
      readings.push(leftOut(name));
    } else if (source.size > MAX_FILE_BYTES) {
      readings.push({ name, status: "bad", message: TOO_LARGE });
    } else {
      let text: string | null = null;
      try {
        text = await source.text();
      } catch {
        readings.push({ name, status: "bad", message: "The browser could not read this file." });
      }
      if (text !== null) readings.push(readFile(name, text));
    }
  }
  return readings;
}
