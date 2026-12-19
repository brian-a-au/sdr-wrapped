/**
 * Puts the readings of one load into the model: one implementation, its snapshots by date, and
 * its grades by date.
 *
 * All files must be from one implementation. A mixed set stops with a message that names the
 * IDs found, since cards made from two data views would be wrong in ways nobody could see.
 */
import { byCodeUnit } from "./compare.ts";
import type { FileReading, Grade, Implementation, Loaded, Model, Platform, Snapshot } from "./model.ts";
import { digitsOf } from "./time.ts";
import { localDate } from "./zone.ts";

/** The most IDs the message names. */
const MAX_IDS_NAMED = 10;

const PLATFORM_WORDS: Readonly<Record<Platform, string>> = { cja: "data view", aa: "report suite" };

export function buildModel(readings: readonly FileReading[]): Loaded {
  const files = [...readings];
  const items = files.flatMap((file) => (file.status === "read" ? [file.item] : []));

  const ids = implementationIds(items);
  if (ids.length > 1) {
    const named = ids.slice(0, MAX_IDS_NAMED).join(", ");
    const more = ids.length > MAX_IDS_NAMED ? ` and ${ids.length - MAX_IDS_NAMED} more` : "";
    const message = `These files are from more than one implementation: ${named}${more}. Load the files of one report suite or one data view at a time.`;
    return { ok: false, message, ids, files };
  }

  // The first file with a given time is kept. A later one with the same time is a copy. One
  // snapshot can be graded by more than one rubric pack, so a grade is a copy only when its
  // pack and version are the same too. A time is keyed by its digits, so a time with no zone
  // and one with "Z" and the same digits are one time, as the cards count them.
  const snapshots = new Map<string, Snapshot>();
  const grades = new Map<string, Grade>();
  const firstFile = new Map<string, string>();
  for (const [index, file] of files.entries()) {
    if (file.status !== "read") continue;
    const item = file.item;
    const key =
      item.kind === "snapshot"
        ? `snapshot ${digitsOf(item.takenAt)}`
        : `grade ${JSON.stringify([digitsOf(item.generatedAt), item.rubricPack, item.rubricVersion])}`;
    const first = firstFile.get(key);
    if (first !== undefined) {
      const same = item.kind === "snapshot" ? "the same time" : "the same time and rubric";
      files[index] = { name: file.name, status: "skipped", message: `This has ${same} as ${first}, so it was left out.` };
      continue;
    }
    firstFile.set(key, file.name);
    if (item.kind === "snapshot") snapshots.set(digitsOf(item.takenAt), item);
    else grades.set(key, item);
  }

  // The digits of ISO times sort as text, by code unit. Grades of one time go in the order of their pack and version.
  const sortedSnapshots = [...snapshots.entries()].toSorted(([a], [b]) => byCodeUnit(a, b)).map(([, snapshot]) => snapshot);
  const sortedGrades = [...grades.values()].toSorted(
    (a, b) =>
      byCodeUnit(digitsOf(a.generatedAt), digitsOf(b.generatedAt)) ||
      byCodeUnit(a.rubricPack ?? "", b.rubricPack ?? "") ||
      byCodeUnit(a.rubricVersion ?? "", b.rubricVersion ?? ""),
  );
  return { ok: true, model: modelOf(sortedSnapshots, sortedGrades), files };
}

function modelOf(snapshots: Snapshot[], grades: Grade[]): Model | null {
  const newestSnapshot = snapshots.at(-1);
  const newestGrade = grades.at(-1);
  let implementation: Implementation;
  let newestTime: string;
  if (newestSnapshot) {
    implementation = { platform: newestSnapshot.platform, id: newestSnapshot.implementationId, name: newestSnapshot.implementationName };
    newestTime = newestSnapshot.takenAt;
  } else if (newestGrade) {
    implementation = { platform: newestGrade.platform, id: newestGrade.implementationId, name: newestGrade.implementationName };
    newestTime = newestGrade.generatedAt;
  } else {
    return null;
  }
  return { implementation, snapshots, grades, year: localDate(newestTime, "UTC").year };
}

/**
 * The implementations the items are from, as the IDs to show, in order. A grade that names no
 * platform belongs to the snapshots with its ID. When one ID is used on two platforms, each
 * gets a word after it, so the message shows two entries.
 */
function implementationIds(items: ReadonlyArray<Snapshot | Grade>): string[] {
  const platformsById = new Map<string, Set<Platform | null>>();
  for (const item of items) {
    const platforms = platformsById.get(item.implementationId) ?? new Set<Platform | null>();
    platforms.add(item.platform);
    platformsById.set(item.implementationId, platforms);
  }

  const ids: string[] = [];
  for (const [id, platforms] of platformsById) {
    // A grade with no platform does not make a second implementation next to a known one.
    if (platforms.size > 1) platforms.delete(null);
    if (platforms.size === 1) ids.push(id);
    else for (const platform of platforms) ids.push(`${id} (${platform ? PLATFORM_WORDS[platform] : "grade"})`);
  }
  return ids.toSorted(byCodeUnit);
}
