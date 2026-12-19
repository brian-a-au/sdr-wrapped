/**
 * A small random number source with a seed, so the fixture script writes the same files every
 * time. Math.random would make every run differ, and the files could not be checked.
 */
export interface Random {
  /** A number from 0 up to, not including, 1. */
  next(): number;
  /** A whole number from min to max, both included. */
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  /** A shuffled copy. */
  shuffle<T>(items: readonly T[]): T[];
}

/** The mulberry32 generator. */
export function makeRandom(seed: number): Random {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return {
    next,
    int,
    pick<T>(items: readonly T[]): T {
      const item = items[int(0, items.length - 1)];
      if (item === undefined) throw new Error("pick needs a list with at least one item.");
      return item;
    },
    shuffle<T>(items: readonly T[]): T[] {
      const out = [...items];
      for (let i = out.length - 1; i > 0; i -= 1) {
        const j = int(0, i);
        [out[i], out[j]] = [out[j] as T, out[i] as T];
      }
      return out;
    },
  };
}

/** A list with each label repeated as many times as its count, e.g., [["a", 2], ["b", 1]] gives ["a", "a", "b"]. */
export function repeated<T>(counts: ReadonlyArray<readonly [T, number]>): T[] {
  return counts.flatMap(([label, count]) => Array.from({ length: count }, () => label));
}

export function sum(numbers: readonly number[]): number {
  return numbers.reduce((total, n) => total + n, 0);
}

/**
 * Gives each label to as many items as its count says, going round the items in turn. A label
 * goes to an item once at most, so its count is the number of items that carry it.
 */
export function deal<T>(items: readonly T[], counts: ReadonlyArray<readonly [string, number]>): Map<T, string[]> {
  const tooMany = counts.find(([, count]) => count > items.length);
  if (tooMany) throw new Error(`There are too few items to deal ${tooMany[0]} to ${tooMany[1]} of them.`);
  const dealt = new Map<T, string[]>(items.map((item) => [item, []]));
  repeated(counts).forEach((label, index) => {
    const item = items[index % items.length];
    if (item !== undefined) dealt.get(item)?.push(label);
  });
  return dealt;
}
