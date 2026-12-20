/**
 * Builds one made-up year of an implementation from a spec of counts: how many components there
 * are in January, and how many are added, removed, created and edited in each month.
 *
 * Every count in the spec is planted exactly, and checked before the function returns. The
 * writers for CJA and AA turn the result into files in the shape each tool writes.
 */
import { madeUpDescription, madeUpTags, NameMaker, type Style, STYLES, type VersionEnding } from "./names.ts";
import { deal, makeRandom, type Random, repeated, sum } from "./random.ts";

export type Family = "dimension" | "metric" | "segment" | "calculatedMetric";
export type Owner = string | number;

/** Twelve counts, January first. */
export type ByMonth = readonly number[];

export const DECEMBER = 11;

/** A family whose components carry no dates in the files. */
export interface PlainSpec {
  family: Family;
  january: number;
  /** How many appear for the first time in each month's snapshot. January must be 0. */
  addedByMonth: ByMonth;
  /** How many are gone from each month's snapshot on. January must be 0. */
  removedByMonth: ByMonth;
  /** Names written by hand for components added in a month, 0 for January. */
  named?: ReadonlyArray<{ month: number; name: string }>;
}

/** Components with dates, split by what happens to them in the year. */
export interface DatedGroup {
  family: Family;
  /** There before the year, and edited once in it. */
  edited: number;
  /** There before the year, not touched in it, and removed during it. */
  removed: number;
  /** There before the year, and not touched in it. */
  untouched: number;
  /** Created in the year, and not edited after. */
  created: number;
}

export interface DatedSpec {
  groups: readonly DatedGroup[];
  createdByMonth: ByMonth;
  editedByMonth: ByMonth;
  removedByMonth: ByMonth;
  /** Who created how many in the year. */
  builders: ReadonlyArray<readonly [Owner, number]>;
  /** People who own older components and created none in the year. */
  otherOwners: readonly Owner[];
  /** The component that has gone longest without a change. It is one of the untouched. */
  oldest: { family: Family; name: string; created: string; modified: string };
  /** No other component was last changed before this date. */
  oldestOtherModified: string;
  /** Left out for files that carry no complexity score. */
  complexity?: {
    /** The highest score among components created in the year. */
    top: { family: Family; name: string; score: number; month: number };
    /** The highest score of any other component touched in the year. */
    highestOther: number;
    /** A higher score on an untouched component. A card about this year must not pick it. */
    untouchedScore: number;
  };
  /** How many segments and calculated metrics in December are shared, and the one shared with the most. Left out for AA files, which do not say. */
  shared?: {
    count: number;
    /** It gets this name, and a count above that of any other. */
    top: { family: Family; name: string; sharedTo: number };
  };
  /**
   * How many segments and calculated metrics in December are approved, family by family, and how
   * many of those were created or edited in the year. Left out for AA files, which do not say.
   */
  approved?: ReadonlyArray<{ family: Family; approved: number; changedThisYear: number }>;
}

/** When the creates and edits of segments and calculated metrics fall, by day, in UTC. */
export interface DaysSpec {
  /** The day with the most creates and edits, e.g., "2026-10-14". It lies in the busiest month. */
  busiest: string;
  busiestCount: number;
  /** The weekday with the most creates and edits over the year, 0 for Sunday as getUTCDay gives it. */
  weekday: number;
  weekdayCount: number;
}

/** Exact counts for the components in the December snapshot. */
export interface NamingSpec {
  described: number;
  tagged: number;
  /** Names that end in "v2" or "final". */
  versionEndings: number;
  styles: Readonly<Record<Style, number>>;
  /** How many components carry each tag. Each tagged component gets one or two of them. */
  tags: ReadonlyArray<readonly [string, number]>;
}

export interface YearSpec {
  seed: number;
  year: number;
  plain: readonly PlainSpec[];
  dated: DatedSpec;
  naming: NamingSpec;
  days: DaysSpec;
}

export interface Dates {
  owner: Owner;
  created: string;
  /** The last change before the year, or the time it was created in the year. */
  modified: string;
  /** The one edit in the year. */
  edited: string | null;
  editMonth: number | null;
  complexity: number | null;
  approved: boolean;
  sharedTo: number;
}

/** One component across the year. */
export interface Item {
  family: Family;
  /** Its number in its family, from 1. The writers make IDs from it. */
  serial: number;
  name: string;
  handNamed: boolean;
  description: string | null;
  tags: string[];
  /** The first and the last snapshot that has it: 0 for January, 11 for December. */
  first: number;
  last: number;
  dates: Dates | null;
}

export function itemsAt(items: readonly Item[], month: number, family: Family): Item[] {
  return items.filter((item) => item.family === family && item.first <= month && month <= item.last);
}

/** The modified date as the snapshot of a month shows it. */
export function modifiedAt(dates: Dates, month: number): string {
  return dates.edited !== null && dates.editMonth !== null && dates.editMonth <= month ? dates.edited : dates.modified;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** A time on day 1 to 27 of a month, so the snapshot on the 28th has it. */
function timeIn(random: Random, year: number, month: number): string {
  return `${year}-${pad(month + 1)}-${pad(random.int(1, 27))}T${pad(random.int(8, 22))}:${pad(random.int(0, 59))}:${pad(random.int(0, 59))}Z`;
}

function timeBetween(random: Random, from: string, to: string): string {
  const start = Date.parse(from);
  const end = Date.parse(to);
  const time = start + Math.floor(random.next() * (end - start));
  return `${new Date(time).toISOString().slice(0, 19)}Z`;
}

function take<T>(items: T[], what: string): T {
  const item = items.pop();
  if (item === undefined) throw new Error(`The spec has too few ${what}.`);
  return item;
}

function months(counts: ByMonth): number[] {
  return repeated(counts.map((count, month) => [month, count] as const));
}

export function check(what: string, actual: number, expected: number): void {
  if (actual !== expected) throw new Error(`${what}: the year has ${actual}, the spec says ${expected}.`);
}

/** Stops the script unless the count of one label is above the count of every other. */
function checkLeads(what: string, counts: ReadonlyMap<string | number, number>, leader: string | number): void {
  const top = counts.get(leader) ?? 0;
  for (const [label, count] of counts) {
    if (label !== leader && count >= top) throw new Error(`${what}: ${label} has ${count}, as many as ${leader} or more.`);
  }
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The busiest day and the favorite weekday of the spec, as expected.json writes them. */
export function plantedDays(days: DaysSpec, families: readonly Family[], monthNames: readonly string[]) {
  return {
    /** Creates and edits, by day in UTC. */
    busiestDay: {
      families,
      date: days.busiest,
      name: `${monthNames[Number(days.busiest.slice(5, 7)) - 1]} ${Number(days.busiest.slice(8, 10))}`,
      weekday: WEEKDAYS[new Date(days.busiest).getUTCDay()],
      count: days.busiestCount,
    },
    favoriteWeekday: { weekday: WEEKDAYS[days.weekday], count: days.weekdayCount },
  };
}

/** The zone the samples are also cut in. It is nine hours ahead of UTC, so every change from 15:00 UTC on falls on the next day there. */
export const OTHER_ZONE = "Asia/Tokyo";

/** The key with the highest count. A level count goes to the first key in the order given. */
function leader<K>(order: readonly K[], counts: ReadonlyMap<K, number>): [K, number] {
  let top: [K, number] | null = null;
  for (const key of order) {
    const count = counts.get(key) ?? 0;
    if (top === null || count > top[1]) top = [key, count];
  }
  if (top === null) throw new Error("There is nothing to count.");
  return top;
}

/**
 * The busiest day, the favorite weekday and the busiest month when the creates and edits are cut
 * in a zone, with the rules of the cards: a level day goes to the earlier one, a level weekday to
 * the first from Monday, and a level month to the earlier one. Each time the files hold is cut
 * here with a formatter of its own, so the page's own code for zones is not used to plant them.
 */
export function zonedDays(items: readonly Item[], year: number, zone: string) {
  const format = new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", weekday: "long" });
  const byDay = new Map<string, number>();
  const weekdayOfDay = new Map<string, string>();
  const byWeekday = new Map<string, number>();
  const byMonth = new Map<number, number>();
  for (const { dates } of items) {
    if (!dates) continue;
    // Every change the snapshots show: the creation, the last change before the year, and the edit in it.
    const times = new Set([dates.created, dates.modified, ...(dates.edited === null ? [] : [dates.edited])]);
    for (const time of times) {
      const parts = new Map(format.formatToParts(new Date(time)).map((part) => [part.type, part.value]));
      if (Number(parts.get("year")) !== year) continue;
      const month = Number(parts.get("month"));
      const day = `${year}-${parts.get("month")}-${parts.get("day")}`;
      const weekday = parts.get("weekday") ?? "";
      byDay.set(day, (byDay.get(day) ?? 0) + 1);
      weekdayOfDay.set(day, weekday);
      byWeekday.set(weekday, (byWeekday.get(weekday) ?? 0) + 1);
      byMonth.set(month, (byMonth.get(month) ?? 0) + 1);
    }
  }
  const [day, dayCount] = leader([...byDay.keys()].toSorted(), byDay);
  const [weekday, weekdayCount] = leader([...WEEKDAYS.slice(1), WEEKDAYS[0] ?? ""], byWeekday);
  const [month, monthCount] = leader(
    Array.from({ length: 12 }, (_, index) => index + 1),
    byMonth,
  );
  return {
    zone,
    busiestDay: { day, weekday: weekdayOfDay.get(day), count: dayCount },
    favoriteWeekday: { weekday, count: weekdayCount },
    busiestMonth: { month, count: monthCount },
    /** The days of the year with one create or edit or more, and the creates and edits of the whole year. */
    activeDays: byDay.size,
    changes: sum([...byDay.values()]),
  };
}

/** The days with a change and the changes of the year, by day in UTC, for the grid of the busiest day card. */
export function dayTotals(items: readonly Item[], year: number) {
  const { activeDays, changes } = zonedDays(items, year, "UTC");
  return { activeDays, changes };
}

/** The labels with their counts, the most first, level ones by name. */
export function topOf(counts: ReadonlyArray<readonly [string, number]>, length = 3): Array<{ name: string; components: number }> {
  return counts
    .toSorted(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .slice(0, length)
    .map(([name, components]) => ({ name, components }));
}

export function buildYear(spec: YearSpec): Item[] {
  const random = makeRandom(spec.seed);
  const items: Item[] = [];
  const serials = new Map<Family, number>();
  const add = (family: Family, first: number, dates: Dates | null = null): Item => {
    const serial = (serials.get(family) ?? 0) + 1;
    serials.set(family, serial);
    const item: Item = { family, serial, name: "", handNamed: false, description: null, tags: [], first, last: DECEMBER, dates };
    items.push(item);
    return item;
  };
  const nameByHand = (item: Item, name: string) => {
    item.name = name;
    item.handNamed = true;
  };

  for (const plain of spec.plain) {
    check(`${plain.family} added in January`, plain.addedByMonth[0] ?? 0, 0);
    check(`${plain.family} removed in January`, plain.removedByMonth[0] ?? 0, 0);
    const january = Array.from({ length: plain.january }, () => add(plain.family, 0));
    plain.addedByMonth.forEach((count, month) => {
      const names = (plain.named ?? []).filter((named) => named.month === month).map((named) => named.name);
      for (let i = 0; i < count; i += 1) {
        const item = add(plain.family, month);
        const name = names[i];
        if (name !== undefined) nameByHand(item, name);
      }
    });
    // Only components from January are removed, so nothing is both added and removed in the year.
    const leaving = random.shuffle(january);
    plain.removedByMonth.forEach((count, month) => {
      for (let i = 0; i < count; i += 1) take(leaving, `${plain.family} components to remove`).last = month - 1;
    });
  }

  const dated = spec.dated;
  const scores = dated.complexity;
  const score = () => (scores ? random.int(50, scores.highestOther * 10) / 10 : null);
  const owners = [...dated.builders.map(([owner]) => owner), ...dated.otherOwners];
  const editMonths = random.shuffle(months(dated.editedByMonth));
  const createMonths = random.shuffle(months(dated.createdByMonth));
  const removeMonths = random.shuffle(months(dated.removedByMonth));
  const builders = random.shuffle(repeated(dated.builders));

  const beforeYear = (family: Family): [Item, Dates] => {
    const created = timeBetween(random, `${spec.year - 10}-01-01T00:00:00Z`, `${spec.year - 1}-07-01T00:00:00Z`);
    const from = created > dated.oldestOtherModified ? created : dated.oldestOtherModified;
    const dates: Dates = {
      owner: random.pick(owners),
      created,
      modified: timeBetween(random, from, `${spec.year - 1}-12-20T00:00:00Z`),
      edited: null,
      editMonth: null,
      complexity: score(),
      approved: random.next() < 0.3,
      sharedTo: random.next() < 0.6 ? 0 : random.int(1, 12),
    };
    return [add(family, 0, dates), dates];
  };

  const untouched: Array<[Item, Dates]> = [];
  const created: Array<[Item, Dates]> = [];
  for (const group of dated.groups) {
    for (let i = 0; i < group.edited; i += 1) {
      const [, dates] = beforeYear(group.family);
      dates.editMonth = take(editMonths, "months for edits");
      dates.edited = timeIn(random, spec.year, dates.editMonth);
    }
    for (let i = 0; i < group.removed; i += 1) beforeYear(group.family)[0].last = take(removeMonths, "months for removals") - 1;
    for (let i = 0; i < group.untouched; i += 1) untouched.push(beforeYear(group.family));
    for (let i = 0; i < group.created; i += 1) {
      const month = take(createMonths, "months for new components");
      const time = timeIn(random, spec.year, month);
      const dates: Dates = {
        owner: take(builders, "builders"),
        created: time,
        modified: time,
        edited: null,
        editMonth: null,
        complexity: score(),
        approved: random.next() < 0.2,
        sharedTo: random.next() < 0.6 ? 0 : random.int(1, 12),
      };
      created.push([add(group.family, month, dates), dates]);
    }
  }
  for (const [what, left] of [
    ["edits", editMonths],
    ["new components", createMonths],
    ["removals", removeMonths],
    ["builders", builders],
  ] as const) {
    check(`${what} the groups did not use`, left.length, 0);
  }

  const oldest = untouched.find(([item]) => item.family === dated.oldest.family);
  if (!oldest) throw new Error("The spec has no untouched component to be the oldest.");
  nameByHand(oldest[0], dated.oldest.name);
  oldest[1].created = dated.oldest.created;
  oldest[1].modified = dated.oldest.modified;

  if (scores) {
    const top = created.find(([item]) => item.family === scores.top.family && item.first === scores.top.month);
    const trap = untouched.find(([item]) => item.family === scores.top.family && item !== oldest[0]);
    if (!top || !trap) throw new Error("The spec has no component to carry the highest complexity score.");
    nameByHand(top[0], scores.top.name);
    top[1].complexity = scores.top.score;
    trap[1].complexity = scores.untouchedScore;
  }

  nameAndDescribe(random, spec.naming, items);
  // What follows has a random source of its own, so the steps above give what they gave before it.
  const planting = makeRandom(spec.seed + 7);
  plantTags(planting, spec.naming, items);
  plantDays(planting, spec, items);
  plantShared(planting, spec.dated, items);
  plantApproved(planting, spec.year, spec.dated, items);
  verify(spec, items);
  return items;
}

/** The segments and calculated metrics in the December snapshot. */
function datedInDecember(items: readonly Item[]): Array<[Item, Dates]> {
  return items.flatMap((item) => (item.dates && item.last === DECEMBER ? [[item, item.dates] as [Item, Dates]] : []));
}

/** Gives the tagged components in December the tags of the spec, with the exact count of each. */
function plantTags(random: Random, naming: NamingSpec, items: readonly Item[]): void {
  const tagged = random.shuffle(items.filter((item) => item.last === DECEMBER && item.tags.length > 0));
  const dealt = sum(naming.tags.map(([, count]) => count));
  if (dealt < tagged.length || dealt > 2 * tagged.length)
    throw new Error(`The spec deals ${dealt} tags to ${tagged.length} tagged components. Each gets one or two.`);
  for (const [item, tags] of deal(tagged, naming.tags)) item.tags = tags;
}

/**
 * Moves each create and edit to a day of its month, so the spec's busiest day and favorite
 * weekday have their counts and lead alone. A create or an edit keeps its month and its time of
 * day. The rest are spread evenly over the other days, so no other day comes near.
 */
function plantDays(random: Random, spec: YearSpec, items: readonly Item[]): void {
  const year = String(spec.year);
  const { busiest, busiestCount, weekday, weekdayCount } = spec.days;
  const byMonth: Array<Array<{ time: string; set: (time: string) => void }>> = Array.from({ length: 12 }, () => []);
  for (const item of items) {
    const dates = item.dates;
    if (!dates) continue;
    if (dates.created.startsWith(year)) {
      byMonth[Number(dates.created.slice(5, 7)) - 1]?.push({
        time: dates.created,
        set: (time) => {
          dates.created = time;
          dates.modified = time;
        },
      });
    }
    if (dates.edited !== null) {
      byMonth[Number(dates.edited.slice(5, 7)) - 1]?.push({
        time: dates.edited,
        set: (time) => {
          dates.edited = time;
        },
      });
    }
  }

  // How many of each month's creates and edits fall on the favorite weekday, in proportion to
  // the month's share of the year. The largest remainders take what rounding down leaves.
  const total = sum(byMonth.map((events) => events.length));
  const shares = byMonth.map((events) => (weekdayCount * events.length) / total);
  const onWeekday = shares.map(Math.floor);
  const order = shares.map((share, month) => [share - Math.floor(share), month] as const).toSorted(([a], [b]) => b - a);
  for (const [, month] of order.slice(0, weekdayCount - sum(onWeekday))) onWeekday[month] = (onWeekday[month] ?? 0) + 1;

  const busiestMonth = Number(busiest.slice(5, 7)) - 1;
  const busiestDay = Number(busiest.slice(8, 10));
  const busiestOnWeekday = new Date(busiest).getUTCDay() === weekday;
  byMonth.forEach((events, month) => {
    const prefix = `${year}-${pad(month + 1)}`;
    const days = Array.from({ length: 27 }, (_, index) => index + 1);
    const isWeekday = (day: number) => new Date(`${prefix}-${pad(day)}`).getUTCDay() === weekday;
    const shuffled = random.shuffle(events);
    const favorite = shuffled.slice(0, onWeekday[month]);
    const other = shuffled.slice(onWeekday[month]);
    const put = (event: (typeof events)[number], day: number) => event.set(`${prefix}-${pad(day)}${event.time.slice(10)}`);
    if (month === busiestMonth) {
      const pool = busiestOnWeekday ? favorite : other;
      if (pool.length < busiestCount) throw new Error(`The busiest month has too few creates and edits for ${busiest}.`);
      for (const event of pool.splice(0, busiestCount)) put(event, busiestDay);
    }
    const free = (day: number) => month !== busiestMonth || day !== busiestDay;
    for (const [pool, onDays] of [
      [favorite, random.shuffle(days.filter((day) => isWeekday(day) && free(day)))],
      [other, random.shuffle(days.filter((day) => !isWeekday(day) && free(day)))],
    ] as const) {
      pool.forEach((event, index) => put(event, onDays[index % onDays.length] ?? 1));
    }
  });
}

/** Shares the December segments and calculated metrics as the spec says, and names the one shared with the most. */
function plantShared(random: Random, dated: DatedSpec, items: readonly Item[]): void {
  const shared = dated.shared;
  if (!shared) return;
  const december = random.shuffle(datedInDecember(items));
  // A name made in the spaces style, so the December count of each style stays as planted.
  const top = december.find(
    ([item]) => item.family === shared.top.family && !item.handNamed && item.name.includes(" ") && !/(v2|final)$/i.test(item.name),
  );
  if (!top) throw new Error("The spec has no component to be the most shared.");
  top[0].name = shared.top.name;
  top[0].handNamed = true;
  const others = december.filter((entry) => entry !== top);
  // Every other count is 12 or less, below the top one.
  others.forEach(([, dates], index) => {
    dates.sharedTo = index < shared.count - 1 ? random.int(1, 12) : 0;
  });
  top[1].sharedTo = shared.top.sharedTo;
}

/** True when a component was created in the year or edited in it. */
function changedIn(year: number, dates: Dates): boolean {
  return dates.created.startsWith(String(year)) || dates.edited !== null;
}

/**
 * Approves the December segments and calculated metrics as the spec says, family by family:
 * `changedThisYear` of those created or edited in the year, and the rest from those untouched.
 * Every other one in December is not approved.
 */
function plantApproved(random: Random, year: number, dated: DatedSpec, items: readonly Item[]): void {
  const approved = dated.approved;
  if (approved === undefined) return;
  const december = random.shuffle(datedInDecember(items));
  for (const [, dates] of december) dates.approved = false;
  for (const { family, approved: count, changedThisYear } of approved) {
    const ofFamily = december.filter(([item]) => item.family === family);
    const changed = ofFamily.filter(([, dates]) => changedIn(year, dates));
    const untouched = ofFamily.filter(([, dates]) => !changedIn(year, dates));
    if (changedThisYear > count) throw new Error(`The spec has more ${family} components changed than approved.`);
    if (changed.length < changedThisYear || untouched.length < count - changedThisYear)
      throw new Error(`The spec approves more ${family} components than December has.`);
    for (const [, dates] of [...changed.slice(0, changedThisYear), ...untouched.slice(0, count - changedThisYear)]) dates.approved = true;
  }
}

/** Gives every component its name, description and tags, with the exact December counts of the spec. */
function nameAndDescribe(random: Random, naming: NamingSpec, items: Item[]): void {
  const names = new NameMaker(random);
  for (const item of items) if (item.handNamed) names.reserve(item.name);

  const december = items.filter((item) => item.last === DECEMBER);
  const toName = random.shuffle(december.filter((item) => !item.handNamed));
  // A name written by hand has spaces between its words.
  const byHand = december.length - toName.length;
  const styles = random.shuffle(
    repeated(STYLES.map((style) => [style, naming.styles[style] - (style === "spaces" ? byHand : 0)] as const)),
  );
  check("styles for December names", styles.length, toName.length);
  toName.forEach((item, index) => {
    const ending: VersionEnding | null = index < naming.versionEndings ? (index % 2 === 0 ? "v2" : "final") : null;
    item.name = names.next(take(styles, "styles"), ending);
  });
  for (const item of random.shuffle(december).slice(0, naming.described)) item.description = madeUpDescription(random);
  for (const item of random.shuffle(december).slice(0, naming.tagged)) item.tags = madeUpTags(random);

  // Components that are gone by December do not count toward the naming numbers.
  for (const item of items) {
    if (item.last === DECEMBER) continue;
    item.name = names.next(random.pick(STYLES));
    if (random.next() < 0.4) item.description = madeUpDescription(random);
    if (random.next() < 0.2) item.tags = madeUpTags(random);
  }
}

/** Counts the year again from the components, and stops the script if a count is not the planted one. */
function verify(spec: YearSpec, items: readonly Item[]): void {
  const year = String(spec.year);
  const dated = items.flatMap((item) => (item.dates ? [{ item, dates: item.dates }] : []));
  const created = dated.filter(({ dates }) => dates.created.startsWith(year));
  const edited = dated.filter(({ dates }) => dates.edited !== null);

  check("created in the year", created.length, sum(spec.dated.createdByMonth));
  check("edited in the year", edited.length, sum(spec.dated.editedByMonth));
  for (let month = 0; month <= DECEMBER; month += 1) {
    const prefix = `${year}-${pad(month + 1)}`;
    check(
      `created in month ${month + 1}`,
      created.filter(({ dates }) => dates.created.startsWith(prefix)).length,
      spec.dated.createdByMonth[month] ?? 0,
    );
    check(
      `edited in month ${month + 1}`,
      edited.filter(({ dates }) => dates.edited?.startsWith(prefix)).length,
      spec.dated.editedByMonth[month] ?? 0,
    );
  }
  for (const [owner, count] of spec.dated.builders) {
    check(`created by ${owner}`, created.filter(({ dates }) => dates.owner === owner).length, count);
  }
  // Only the spec's builders created in the year, so the top builders card counts exactly them.
  const builders = new Set(spec.dated.builders.map(([owner]) => owner));
  check("owners who created in the year", new Set(created.map(({ dates }) => dates.owner)).size, builders.size);
  for (const { dates } of created) {
    if (!builders.has(dates.owner)) throw new Error(`${dates.owner} created in the year but is not a builder.`);
  }
  for (const { item, dates } of dated) {
    const lastChange = dates.edited ?? dates.modified;
    if (item.name !== spec.dated.oldest.name && lastChange < spec.dated.oldestOtherModified)
      throw new Error(`${item.name} is older than the oldest.`);
    if (dates.created > dates.modified) throw new Error(`${item.name} was modified before it was created.`);
  }

  const december = items.filter((item) => item.last === DECEMBER);
  check("described in December", december.filter((item) => item.description !== null).length, spec.naming.described);
  check("tagged in December", december.filter((item) => item.tags.length > 0).length, spec.naming.tagged);
  check("version endings in December", december.filter((item) => /(v2|final)$/i.test(item.name)).length, spec.naming.versionEndings);
  check("names in December", december.length, sum(Object.values(spec.naming.styles)));
  check("names used once", new Set(items.map((item) => item.name)).size, items.length);
  for (const [tag, count] of spec.naming.tags) {
    check(`components tagged ${tag} in December`, december.filter((item) => item.tags.includes(tag)).length, count);
  }
  check("different tags in December", new Set(december.flatMap((item) => item.tags)).size, spec.naming.tags.length);

  // The day and the weekday of each create and edit, in UTC.
  const times = [
    ...created.map(({ dates }) => dates.created),
    ...edited.flatMap(({ dates }) => (dates.edited === null ? [] : [dates.edited])),
  ];
  const byDay = new Map<string, number>();
  const byWeekday = new Map<number, number>();
  for (const time of times) {
    byDay.set(time.slice(0, 10), (byDay.get(time.slice(0, 10)) ?? 0) + 1);
    const weekday = new Date(time).getUTCDay();
    byWeekday.set(weekday, (byWeekday.get(weekday) ?? 0) + 1);
  }
  const { days } = spec;
  check(`creates and edits on ${days.busiest}`, byDay.get(days.busiest) ?? 0, days.busiestCount);
  checkLeads("the busiest day", byDay, days.busiest);
  check(`creates and edits on weekday ${days.weekday}`, byWeekday.get(days.weekday) ?? 0, days.weekdayCount);
  checkLeads("the favorite weekday", byWeekday, days.weekday);
  const activity = spec.dated.createdByMonth.map((count, month) => count + (spec.dated.editedByMonth[month] ?? 0));
  check("the month of the busiest day", Number(days.busiest.slice(5, 7)) - 1, activity.indexOf(Math.max(...activity)));

  const inDecember = datedInDecember(items);
  const shared = spec.dated.shared;
  if (shared) {
    check("shared in December", inDecember.filter(([, dates]) => dates.sharedTo > 0).length, shared.count);
    const top = inDecember.find(([item]) => item.name === shared.top.name && item.family === shared.top.family);
    check(`${shared.top.name} in December`, top ? 1 : 0, 1);
    checkLeads("the most shared", new Map(inDecember.map(([item, dates]) => [item.name, dates.sharedTo])), shared.top.name);
  }
  const approved = spec.dated.approved;
  if (approved !== undefined) {
    for (const { family, approved: count, changedThisYear } of approved) {
      const yes = inDecember.filter(([item, dates]) => item.family === family && dates.approved);
      check(`${family} approved in December`, yes.length, count);
      check(`${family} approved and changed in the year`, yes.filter(([, dates]) => changedIn(spec.year, dates)).length, changedThisYear);
    }
    check(
      "approved in December",
      inDecember.filter(([, dates]) => dates.approved).length,
      sum(approved.map(({ approved: count }) => count)),
    );
  }
}
