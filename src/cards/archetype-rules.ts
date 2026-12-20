/**
 * The rules of the archetype card, in one place: which label a year gets from its numbers.
 *
 * Change a threshold in ARCHETYPE_RULES. tests/unit/cards.test.ts has a test for each label, at
 * its threshold and just under it.
 */

export const ARCHETYPE_RULES = {
  /** The architect, CJA only: at least this many different functions in use, and one score at least this high, out of 100. */
  architectFunctions: 8,
  architectScore: 80,
  /** The collaborator: at least this many owners created something this year. */
  collaboratorOwners: 5,
  /** The builder: at least this many created, and no fewer created than edited. */
  builderCreated: 10,
  /** The refiner: at least this many edited, and at least this many times as many edited as created. */
  refinerEdited: 10,
  refinerTimes: 2,
} as const;

export type ArchetypeLabel = "The architect" | "The collaborator" | "The builder" | "The refiner" | "The keeper";

export interface ArchetypeFacts {
  /** The architect is for CJA only: aa_auto_sdr files list no functions and give no score. */
  cja: boolean;
  /** Different functions in use in the year's snapshot. */
  functionsInUse: number;
  /** The highest complexity score in the year's snapshot. Null when there is none. */
  highestScore: number | null;
  /** Owners who created something this year. */
  ownersWhoCreated: number;
  /** Created this year. Null when the files give no created dates. */
  created: number | null;
  /** Edits to the ones there before the year. With no created dates, every create and edit together. */
  edited: number;
}

/** The first label whose rule holds is the one given. The last one always holds. */
const LABELS: ReadonlyArray<readonly [ArchetypeLabel, (facts: ArchetypeFacts) => boolean]> = [
  [
    "The architect",
    (facts) =>
      facts.cja &&
      facts.functionsInUse >= ARCHETYPE_RULES.architectFunctions &&
      (facts.highestScore ?? 0) >= ARCHETYPE_RULES.architectScore,
  ],
  // With no created dates, a creation cannot be told from an edit, and nobody is known to have
  // created anything. The collaborator and the builder then cannot be told, and the refiner reads
  // every create and edit together.
  ["The collaborator", (facts) => facts.created !== null && facts.ownersWhoCreated >= ARCHETYPE_RULES.collaboratorOwners],
  ["The builder", (facts) => facts.created !== null && facts.created >= ARCHETYPE_RULES.builderCreated && facts.created >= facts.edited],
  [
    "The refiner",
    (facts) =>
      facts.edited >= ARCHETYPE_RULES.refinerEdited &&
      (facts.created === null || facts.edited >= ARCHETYPE_RULES.refinerTimes * facts.created),
  ],
  ["The keeper", () => true],
];

/** The five labels, in the order of the rules, for the card's row of chips and the line that names them. */
export const ARCHETYPE_LABELS: readonly ArchetypeLabel[] = LABELS.map(([label]) => label);

export function archetypeFor(facts: ArchetypeFacts): ArchetypeLabel {
  return LABELS.find(([, holds]) => holds(facts))?.[0] ?? "The keeper";
}
