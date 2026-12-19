/**
 * What the page holds after a load. No DOM, so a unit test can cover it.
 *
 * One load holds one implementation. The page's own sample is the one exception to how files are
 * kept together: files of the person's own from another implementation take its place, so they
 * need not find "Start over" first. Only the sample's files go. Files of the person's own, also
 * ones that were not read or were left out, are never dropped this way.
 */
import { buildModel } from "../read/build-model.ts";
import { MAX_FILES } from "../read/limits.ts";
import type { FileReading } from "../read/model.ts";
import { leftOut } from "../read/read-all.ts";

export interface Held {
  /** Every file read since the page loaded or since "Start over". */
  files: FileReading[];
  /** True while the page holds its own sample data and nothing else. */
  onlySample: boolean;
  /** How many files at the front of `files` are the sample's, while `onlySample` is true. Otherwise 0. */
  sampleFiles: number;
}

/**
 * Adds the files of one load to what the page holds. `sample` is true for the page's sample,
 * which takes the place of what was held.
 *
 * On top of the sample alone, the files were read as if the page held only the person's own
 * files, since the sample may be dropped. When the sample is kept, the files past the limit are
 * left out here.
 */
export function addReadings(held: Held, added: readonly FileReading[], sample: boolean): Held {
  if (sample) return { files: [...added], onlySample: true, sampleFiles: added.length };
  const anyRead = added.some((file) => file.status === "read");
  if (held.onlySample && anyRead && !buildModel([...held.files, ...added]).ok) {
    return { files: [...held.files.slice(held.sampleFiles), ...added], onlySample: false, sampleFiles: 0 };
  }
  const room = MAX_FILES - held.files.length;
  const kept = held.onlySample ? added.map((file, index) => (index < room ? file : leftOut(file.name))) : added;
  // The mark goes only when a file of the person's own was kept, not one that was left out.
  const onlySample = held.onlySample && !kept.some((file) => file.status === "read");
  return { files: [...held.files, ...kept], onlySample, sampleFiles: onlySample ? held.sampleFiles : 0 };
}
