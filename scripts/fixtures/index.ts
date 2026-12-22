/**
 * Every fixture file as text, by its path inside fixtures/. The script writes these files, and a
 * test checks that the files in the repository are the ones this function gives.
 */
import { aaYear } from "./aa.ts";
import { cjaYear } from "./cja.ts";
import { gradeFiles } from "./grader.ts";
import { shapeFiles, unevenFiles } from "./shapes.ts";

export const EXPECTED_FILE = "expected.json";

export function makeFixtures(): Map<string, string> {
  const cja = cjaYear();
  const aa = aaYear();
  const grades = gradeFiles(cja.componentsByMonth);
  const shapes = shapeFiles();
  const uneven = unevenFiles();
  const expected = {
    about:
      "Written by scripts/make-fixtures.ts. These are the counts the script planted in the fixture files. Tests check the page against this file. All of the data is made up.",
    cja: { ...cja.expected, grades: grades.expected },
    aa: aa.expected,
    shapes: shapes.expected,
    uneven: uneven.expected,
  };
  return new Map([
    ...cja.files,
    ...aa.files,
    ...grades.files,
    ...shapes.files,
    ...uneven.files,
    [EXPECTED_FILE, `${JSON.stringify(expected, null, 2)}\n`],
  ]);
}
