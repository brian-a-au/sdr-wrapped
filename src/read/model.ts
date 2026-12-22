/**
 * The one model every reader fills: an implementation, its snapshots by date, and its grades by date.
 * Everything in it has been checked. Text is cut to a limit. A time is an ISO text: a moment in
 * UTC that ends in "Z", or a time as the file writes it, with no "Z", when the file gives no zone
 * the page knows (see time.ts).
 */

export type Platform = "cja" | "aa";

/** A dimension or a metric. The files give these no dates. */
export interface Component {
  id: string;
  /** Null when the file gives no name. The ID never stands in for it, since IDs must not reach a card. */
  name: string | null;
  description: string | null;
  tags: string[];
}

/** A segment or a calculated metric. */
export interface BuiltComponent extends Component {
  /** The owner's name in CJA. The owner's number, as text, in AA. */
  owner: string | null;
  created: string | null;
  modified: string | null;
  approved: boolean | null;
  /** How many people or groups it is shared with. CJA only. */
  sharedTo: number | null;
  /** CJA only. */
  complexityScore: number | null;
  /** The names of the functions it uses, as cja_auto_sdr writes them, e.g., "Division". CJA only. */
  functionsUsed: string[];
  /** How many metrics a calculated metric is made of. CJA only, and null when the file does not say. */
  metricReferences: number | null;
}

/** A CJA derived field. */
export interface DerivedField {
  id: string;
  name: string | null;
  complexityScore: number | null;
  functionsUsed: string[];
}

/** A family that a file can be made without. */
export type HeldFamily = "segments" | "calculatedMetrics" | "derivedFields";

export interface Snapshot {
  kind: "snapshot";
  platform: Platform;
  /** The data view ID or the report suite ID. */
  implementationId: string;
  implementationName: string;
  /** When the snapshot was taken, read from inside the file. */
  takenAt: string;
  dimensions: Component[];
  metrics: Component[];
  segments: BuiltComponent[];
  calculatedMetrics: BuiltComponent[];
  derivedFields: DerivedField[];
  /**
   * The families the file holds, in this order. A file can be made without segments, calculated
   * metrics or derived fields, and then its list is empty, which is not a count of zero. A
   * cja_auto_sdr snapshot never holds derived fields.
   */
  holds: HeldFamily[];
}

export interface GradeCategory {
  name: string;
  pct: number;
  grade: string;
}

export interface GradeFinding {
  id: string;
  severity: string;
  category: string;
  title: string;
}

export interface Grade {
  kind: "grade";
  implementationId: string;
  implementationName: string;
  /** Null when the file names no platform, or one this page does not know. */
  platform: Platform | null;
  grade: string;
  overallPct: number;
  categories: GradeCategory[];
  findings: GradeFinding[];
  /** How many components the grade covers. Null when the file does not say. */
  componentsEvaluated: number | null;
  /** The time of the snapshot that was graded. */
  generatedAt: string;
  /** Two grades can be compared only when the pack and its version match. */
  rubricPack: string | null;
  rubricVersion: string | null;
}

export interface Implementation {
  platform: Platform | null;
  id: string;
  name: string;
}

export interface Model {
  implementation: Implementation;
  /** Oldest first. */
  snapshots: Snapshot[];
  /** Oldest first. */
  grades: Grade[];
  /** The calendar year of the newest snapshot, from its digits: in UTC for a moment. The page does not read it: it starts on a year cut in the zone chosen. */
  year: number;
}

/** What became of one file. */
export type FileReading =
  | { name: string; status: "read"; item: Snapshot | Grade; notes: string[] }
  | { name: string; status: "skipped"; message: string }
  | { name: string; status: "bad"; message: string };

/** What became of one load. A mixed set of implementations stops it. */
export type Loaded =
  | { ok: true; model: Model | null; files: FileReading[] }
  | { ok: false; message: string; ids: string[]; files: FileReading[] };
