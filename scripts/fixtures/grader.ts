/**
 * Two made-up sdr-grader files for the CJA data view: one for the January snapshot and one for
 * the December snapshot. They use one rubric pack and version, so the two can be compared.
 *
 * The pack is made up, and so is its grade scale. sdr-grader's own packs give 68% a D+ and 84%
 * a B. The mockup shows C+ and B+, and these files follow the mockup.
 */
import { CJA_DATA_VIEW, CJA_YEAR } from "./cja.ts";

const RUBRIC = { pack: "sample", version: "2.0" };

/** The lowest score for each letter in the made-up pack. sdr-grader writes the minus as U+2212. */
const SCALE: ReadonlyArray<readonly [number, string]> = [
  [93, "A"],
  [89, "A−"],
  [84, "B+"],
  [79, "B"],
  [74, "B−"],
  [68, "C+"],
  [62, "C"],
  [56, "C−"],
  [52, "D+"],
  [48, "D"],
  [44, "D−"],
  [0, "F"],
];

function letter(pct: number): string {
  return SCALE.find(([min]) => pct >= min)?.[1] ?? "F";
}

/** Each category's share of the overall score, then its score in January and in December. */
const CATEGORIES: ReadonlyArray<readonly [name: string, weight: number, january: number, december: number]> = [
  ["Governance", 0.2, 52, 79],
  ["Naming consistency", 0.2, 61, 74],
  ["Schema hygiene", 0.3, 70, 88],
  ["Segment complexity", 0.3, 81, 90],
];

type When = "january" | "december" | "both";

/** The rules that fire. Nine stop by December, five still fire, and one starts. */
const FINDINGS: ReadonlyArray<readonly [id: string, severity: string, category: string, title: string, when: When]> = [
  ["SAMPLE-GOV-01", "high", "Governance", "Shared segments that nobody has approved", "january"],
  ["SAMPLE-GOV-02", "high", "Governance", "Calculated metrics with no description", "both"],
  ["SAMPLE-GOV-03", "medium", "Governance", "Segments with no tag", "both"],
  ["SAMPLE-GOV-04", "medium", "Governance", "Components that one person owns alone", "january"],
  ["SAMPLE-GOV-05", "low", "Governance", "Approved components changed after approval", "january"],
  ["SAMPLE-GOV-06", "low", "Governance", "Tags used on one component only", "december"],
  ["SAMPLE-NAM-01", "medium", "Naming consistency", "Names that end in a version word", "both"],
  ["SAMPLE-NAM-02", "medium", "Naming consistency", "More than one casing style in dimension names", "january"],
  ["SAMPLE-NAM-03", "low", "Naming consistency", "More than one separator in metric names", "january"],
  ["SAMPLE-NAM-04", "low", "Naming consistency", "Two components with almost the same name", "january"],
  ["SAMPLE-SCH-01", "high", "Schema hygiene", "Dimensions with no description", "both"],
  ["SAMPLE-SCH-02", "medium", "Schema hygiene", "Metrics with no description", "january"],
  ["SAMPLE-SCH-03", "low", "Schema hygiene", "Dimensions that no segment or metric uses", "january"],
  ["SAMPLE-SEG-01", "medium", "Segment complexity", "Segments nested more than three levels deep", "both"],
  ["SAMPLE-SEG-02", "low", "Segment complexity", "Segments that repeat the same rule", "january"],
];

function gradeFile(when: "january" | "december", componentsEvaluated: number) {
  const first = when === "january";
  const month = first ? "01" : "12";
  const categories = CATEGORIES.map(([name, weight, january, december]) => ({ name, weight, pct: first ? january : december }));
  const overall = Math.round(categories.reduce((total, category) => total + category.weight * category.pct, 0));
  const findings = FINDINGS.filter(([, , , , fires]) => fires === "both" || fires === when);
  const generatedAt = `${CJA_YEAR}-${month}-28T14:00:00Z`;
  const output = {
    schema_version: 1,
    id: `SAMPLE-${CJA_YEAR}-${month}-28`,
    instance_name: CJA_DATA_VIEW.name,
    instance_id: CJA_DATA_VIEW.id,
    grade: letter(overall),
    overall_pct: overall,
    components_evaluated: componentsEvaluated,
    components_skipped: 0,
    components_skipped_reason: null,
    adapter: { platform: "CJA", tool: "cja_auto_sdr", version: "sample" },
    rubric: RUBRIC,
    generated_at: generatedAt,
    generated_at_source: "snapshot",
    tldr_html: "",
    categories: categories.map(({ name, pct }) => ({ name, pct, grade: letter(pct) })),
    remediations: [],
    findings: findings.map(([id, severity, category, title]) => ({ id, severity, category, title, body: [], actions: [] })),
    methodology: { paragraphs: [], skipped: [] },
    distribution: null,
    tool_version: "sample",
    tool_url: "",
  };
  return { path: `grader/grade-${CJA_YEAR}-${month}.json`, output, generatedAt: generatedAt.replace("Z", ".000Z") };
}

export function gradeFiles(componentsByMonth: readonly number[]): {
  files: Array<[path: string, content: string]>;
  expected: Record<string, unknown>;
} {
  const january = gradeFile("january", componentsByMonth[0] ?? 0);
  const december = gradeFile("december", componentsByMonth.at(-1) ?? 0);
  const summary = ({ output, generatedAt }: typeof january) => ({
    generatedAt,
    grade: output.grade,
    overallPercent: output.overall_pct,
    categories: output.categories.map(({ name, pct }) => ({ name, percent: pct })),
    findings: output.findings.length,
  });
  const fires = (when: When) => FINDINGS.filter(([, , , , value]) => value === when).map(([id]) => id);
  return {
    files: [january, december].map(({ path, output }) => [path, `${JSON.stringify(output, null, 2)}\n`]),
    expected: {
      files: 2,
      rubric: RUBRIC,
      first: summary(january),
      last: summary(december),
      findingsStopped: fires("january"),
      findingsKept: fires("both"),
      findingsStarted: fires("december"),
    },
  };
}
