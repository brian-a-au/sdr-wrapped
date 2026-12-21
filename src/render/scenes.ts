/**
 * The scene of each card: where every word and shape goes on the 1080 by 1080 image, or on a
 * story of 1080 by 1920, which holds the same card lower down. The sizes, gaps and colors follow
 * design direction 2.
 *
 * A scene takes the words of a card as they are. It works out no number and chooses no word,
 * so the image says what the text of the card says. Text that is too long for its place is
 * made smaller, then cut with three dots. It never runs off the image.
 */
import type { NamingStyle } from "../cards/naming-rules.ts";
import {
  type ApprovedWords,
  type ArchetypeWords,
  type BusiestDayWords,
  type BusiestMonthWords,
  type CardWords,
  CREDIT,
  type FamilyGrewWords,
  type FavoriteFunctionWords,
  type GlowUpWords,
  type MostComplexWords,
  type MostSharedWords,
  type NamingStyleWords,
  type RankedRow,
  type Row,
  type SummaryWords,
  type TopBuildersWords,
  type TopTagsWords,
  type VintageWords,
  type YearInNumbersWords,
} from "../cards/text.ts";
import {
  arrow,
  type Block,
  boxed,
  column,
  ends,
  fit,
  flow,
  layers,
  row,
  seal,
  shape,
  spread,
  text,
  textWidth,
  within,
  wrap,
} from "./layout.ts";
import { COLORS, type Font, type Measure, type Scene, type Shape, SIZE, STORY_HEIGHT } from "./scene.ts";

/** What every card shows besides its own words. */
export interface SceneContext {
  year: number;
  /** The name of the data view or report suite, for the top right corner. Never its ID. */
  implementation: string;
  shape: Shape;
}

interface Theme {
  background: string;
  text: string;
  /** Small text: the header and the footnote. */
  sub: string;
}

const INK: Theme = { background: COLORS.ink, text: COLORS.paper, sub: COLORS.onInk };
const PAPER: Theme = { background: COLORS.paper, text: COLORS.ink, sub: COLORS.onPaper };
const LIME: Theme = { background: COLORS.lime, text: COLORS.ink, sub: COLORS.onLime };
const CORAL: Theme = { background: COLORS.coral, text: COLORS.ink, sub: COLORS.onCoral };

const PAD = 88;
const WIDTH = SIZE - 2 * PAD;
/** The least space between the footnote and the credit beside it. */
const FOOT_GAP = 40;

/** Space Grotesk at a medium weight, as the design sets its headings and big numbers. */
function heading(size: number): Font {
  return { family: "heading", size, weight: 500 };
}

/** Headings and big numbers sit a little tighter than the font's own spacing: a share of the size. */
const TIGHT = -0.02;

function body(size: number, weight: 400 | 600 = 400): Font {
  return { family: "body", size, weight };
}

/** The year on the left and the implementation's name on the right, in small capitals. */
function header(measure: Measure, theme: Theme, context: SceneContext): Block {
  const style = { font: body(26, 600), fill: theme.sub, spacing: 0.08 };
  const left = text(measure, `SDR WRAPPED ${context.year}`, { ...style, maxWidth: WIDTH });
  const right = text(measure, context.implementation.toUpperCase(), { ...style, maxWidth: WIDTH - left.width - FOOT_GAP, maxLines: 1 });
  return ends(left, right, WIDTH);
}

/** What was counted on the left, and where the image came from on the right, with their last lines level. */
function footer(measure: Measure, theme: Theme, footnote: string, credit: string, width: number): Block {
  const right = text(measure, credit, { font: body(22, 600), fill: theme.text, maxWidth: width, maxLines: 1 });
  const left = text(measure, footnote, {
    font: body(22),
    fill: theme.sub,
    maxWidth: Math.max(120, width - right.width - FOOT_GAP),
    // Four lines, so a footnote that names a long zone, e.g., "Days in America/Argentina/Buenos_Aires or as written.", is whole.
    maxLines: 4,
  });
  const height = Math.max(left.height, right.height);
  return {
    width,
    height,
    baseline: height - left.height + left.baseline,
    draw: (x, y) => [...left.draw(x, y + height - left.height), ...right.draw(x + width - right.width, y + height - right.height)],
  };
}

/** The groups of a card from top to bottom, with the space shared between them. A story holds the card in its middle. */
function scene(key: string, theme: Theme, pad: number, imageShape: Shape, groups: readonly Block[]): Scene {
  const height = imageShape === "story" ? STORY_HEIGHT : SIZE;
  const top = (height - SIZE) / 2;
  return { key, width: SIZE, height, background: theme.background, items: spread(groups, SIZE - 2 * pad).draw(pad, top + pad) };
}

/** The groups of a card with the header above them and the footer below. */
function cardBlocks(measure: Measure, theme: Theme, context: SceneContext, footnote: string, groups: readonly Block[]): Block[] {
  return [header(measure, theme, context), ...groups, footer(measure, theme, footnote, CREDIT, WIDTH)];
}

function card(measure: Measure, key: string, theme: Theme, context: SceneContext, footnote: string, groups: readonly Block[]): Scene {
  return scene(key, theme, PAD, context.shape, cardBlocks(measure, theme, context, footnote, groups));
}

/** The least space between the groups of a card, top to bottom. */
const GROUP_GAP = 24;
/** The least space between the groups of top builders, favorite function, top tags, approved and the archetype, on the samples. */
const LEAST_GAP = 40;

/**
 * The room left for the one block of a card that is made smaller to fit: the height between the
 * pads, less `used`, the height of everything else on the card with its inner gaps, and less the
 * least gap between each two of its groups.
 */
function roomLeft(used: number, groups: number): number {
  return SIZE - 2 * PAD - used - (groups - 1) * LEAST_GAP;
}

/** The sizes of a label beside a big number, largest first. */
const ROW_LABEL_SIZES = [34, 30, 26, 22] as const;

/**
 * The sizes of the big numbers, largest first, by how many there are. Fewer numbers get more
 * room, so a card with one number has no empty space.
 */
const NUMBER_SIZES: Readonly<Record<number, readonly number[]>> = {
  1: [300, 250, 200, 150],
  2: [190, 160, 130, 100],
  3: [150, 120, 96, 72],
  4: [120, 100, 84, 64],
};
/** The sizes of the label under a number that stands alone, largest first. */
const ALONE_LABEL_SIZES = [48, 42, 36, 30] as const;

function yearInNumbers(measure: Measure, words: YearInNumbersWords, context: SceneContext): Scene {
  const theme = INK;
  const title = text(measure, words.title, { spacing: TIGHT, font: heading(72), fill: theme.text, maxWidth: WIDTH, lineHeight: 1 });
  const alone = words.rows.length === 1;
  const sizes = NUMBER_SIZES[words.rows.length] ?? NUMBER_SIZES[4] ?? [];
  const numberWidth = words.rows.length === 2 ? 460 : 400;
  const numbers = words.rows.map((line) => {
    const big = fit(measure, line.big, {
      spacing: TIGHT,
      font: heading(0),
      sizes,
      fill: COLORS.lime,
      maxWidth: alone ? WIDTH : numberWidth,
      maxLines: 1,
      lineHeight: 0.95,
    });
    // The numbers share a column, so the labels start in one line.
    return alone ? big : within(big, Math.max(350, big.width), big.height);
  });
  const rowsAt = (size: number) =>
    column(
      [
        title,
        column(
          words.rows.map((line, index) => {
            const number = numbers[index] ?? shape(350, 0, {});
            const rule = shape(WIDTH, 2, { fill: COLORS.ruleOnInk });
            if (alone) {
              const label = text(measure, line.label, { font: body(size), fill: theme.text, maxWidth: WIDTH, maxLines: 3 });
              return column([rule, number, label], 24);
            }
            const label = text(measure, line.label, {
              font: body(size),
              fill: theme.text,
              maxWidth: WIDTH - number.width - 28,
              maxLines: 3,
            });
            return column([rule, row([number, label], 28)], 20);
          }),
          20,
        ),
      ],
      36,
    );
  // Labels of three lines make tall rows. They get smaller until the rows leave room for the top and the bottom line.
  const room =
    SIZE - 2 * PAD - header(measure, theme, context).height - footer(measure, theme, words.footnote, CREDIT, WIDTH).height - 2 * GROUP_GAP;
  const labelSizes = alone ? ALONE_LABEL_SIZES : ROW_LABEL_SIZES;
  const size = labelSizes.find((candidate) => rowsAt(candidate).height <= room) ?? labelSizes.at(-1) ?? 22;
  return card(measure, words.key, theme, context, words.footnote, [rowsAt(size)]);
}

const COMPACT = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 });
const COMPACT_FROM = 10_000;

/** A count that fits over a bar: whole up to 9,999, then short, e.g., "12.3K". */
function barValue(value: number): string {
  return value < COMPACT_FROM ? value.toLocaleString("en-US") : COMPACT.format(value);
}

const CHART_HEIGHT = 330;
const BAR_HEIGHT = 230;
const BAR_GAP = 14;
const BAR_LABEL_GAP = 10;
const MIN_BAR = 4;

/** One bar for each month, its count above it and the month's letter below it. */
function chart(measure: Measure, words: BusiestMonthWords): Block {
  const count = Math.max(1, words.bars.length);
  const barWidth = (WIDTH - BAR_GAP * (count - 1)) / count;
  const most = Math.max(1, ...words.bars.map((bar) => bar.value));
  return {
    width: WIDTH,
    height: CHART_HEIGHT,
    baseline: CHART_HEIGHT,
    draw: (x, y) => {
      const bars: Block[] = [];
      const values: Block[] = [];
      const letters: Block[] = [];
      let letterHeight = 0;
      for (const bar of words.bars) {
        const letter = text(measure, bar.letter, { font: body(20), fill: COLORS.onPaper, maxWidth: barWidth, maxLines: 1 });
        letterHeight = Math.max(letterHeight, letter.height);
        letters.push(within(letter, barWidth, letter.height, "center"));
        const value = text(measure, barValue(bar.value), {
          font: body(20, 600),
          fill: bar.top ? COLORS.ink : COLORS.onPaper,
          maxWidth: barWidth,
          maxLines: 1,
        });
        values.push(within(value, barWidth, value.height, "center"));
        // Any count above zero gets a bar that can be seen, however small it is beside the busiest month.
        const height = bar.value > 0 ? Math.max(MIN_BAR, Math.round((bar.value / most) * BAR_HEIGHT)) : 0;
        bars.push(
          shape(barWidth, height, {
            fill: bar.top ? COLORS.coral : COLORS.bar,
            radii: [10, 10, 0, 0],
          }),
        );
      }
      // The line the bars stand on, at a whole pixel so every bar ends on it.
      const floor = Math.round(y + CHART_HEIGHT - letterHeight - BAR_LABEL_GAP);
      const left = (index: number) => x + index * (barWidth + BAR_GAP);
      return [
        // The line the bars stand on, under them.
        ...shape(WIDTH, 2, { fill: COLORS.ink }).draw(x, floor),
        ...bars.flatMap((bar, index) => (bar.height === 0 ? [] : bar.draw(left(index), floor - bar.height))),
        ...values.flatMap((value, index) => value.draw(left(index), floor - (bars[index]?.height ?? 0) - BAR_LABEL_GAP - value.height)),
        ...letters.flatMap((letter, index) => letter.draw(left(index), floor + BAR_LABEL_GAP)),
      ];
    },
  };
}

function busiestMonth(measure: Measure, words: BusiestMonthWords, context: SceneContext): Scene {
  const theme = PAPER;
  const top = column(
    [
      text(measure, words.lead, { font: body(36), fill: theme.text, maxWidth: WIDTH }),
      fit(measure, words.month, {
        spacing: TIGHT,
        font: heading(0),
        sizes: [150, 120],
        fill: theme.text,
        maxWidth: WIDTH,
        maxLines: 1,
        lineHeight: 0.95,
      }),
      text(measure, words.detail, { font: body(34), fill: COLORS.softOnPaper, maxWidth: WIDTH, maxLines: 2 }),
    ],
    20,
  );
  return card(measure, words.key, theme, context, words.footnote, [top, chart(measure, words)]);
}

/**
 * The squares of the year day by day: 14 pixels with a gap of 2, so 54 weeks are 862 wide and 7
 * days are 110 high. Each text on the card is cut to a number of lines, so the grid always fits at this size.
 */
const CELL = 14;
const CELL_GAP = 2;
const WEEK = 7;
/** The color of each level, 0 for a day with no change. */
const DAY_COLORS: readonly string[] = [COLORS.ruleOnInk, COLORS.grid1, COLORS.grid2, COLORS.grid3, COLORS.grid4];

/** The year day by day: weeks as columns from left to right, Monday at the top. A day after the files end is left blank. */
function dayGrid(grid: BusiestDayWords["grid"]): Block {
  const step = CELL + CELL_GAP;
  const weeks = Math.ceil((grid.firstWeekday + grid.levels.length) / WEEK);
  const height = WEEK * step - CELL_GAP;
  return {
    width: weeks * step - CELL_GAP,
    height,
    baseline: height,
    draw: (x, y) =>
      grid.levels.flatMap((level, index) => {
        if (level === null) return [];
        const slot = grid.firstWeekday + index;
        const square = shape(CELL, CELL, { fill: DAY_COLORS[level] ?? COLORS.grid4, radii: 3 });
        return square.draw(x + Math.floor(slot / WEEK) * step, y + (slot % WEEK) * step);
      }),
  };
}

function busiestDay(measure: Measure, words: BusiestDayWords, context: SceneContext): Scene {
  const theme = INK;
  const top = column(
    [
      text(measure, words.lead, { font: body(36), fill: theme.text, maxWidth: WIDTH, maxLines: 1 }),
      fit(measure, words.day, {
        spacing: TIGHT,
        font: heading(0),
        sizes: [150, 120, 96],
        fill: COLORS.lime,
        maxWidth: WIDTH,
        maxLines: 1,
        lineHeight: 0.95,
      }),
      text(measure, words.detail, { font: body(34), fill: theme.text, maxWidth: WIDTH, maxLines: 3 }),
    ],
    20,
  );
  // The favorite weekday under a rule: a small lead, then the weekday beside its count.
  const weekday = fit(measure, words.weekdays.big, {
    spacing: TIGHT,
    font: heading(0),
    sizes: [96, 80, 64],
    fill: theme.text,
    maxWidth: WIDTH / 2,
    maxLines: 1,
    lineHeight: 1,
  });
  const count = text(measure, words.weekdays.label, {
    font: body(32),
    fill: theme.text,
    maxWidth: WIDTH - weekday.width - 28,
    maxLines: 3,
  });
  const favorite = column(
    [
      shape(WIDTH, 2, { fill: COLORS.ruleOnInk }),
      text(measure, words.weekdayLead, { font: body(26, 600), fill: theme.sub, maxWidth: WIDTH, maxLines: 1, spacing: 0.06 }),
      row([weekday, count], 28, "center"),
    ],
    18,
  );
  return card(measure, words.key, theme, context, words.footnote, [top, dayGrid(words.grid), favorite]);
}

const DISC_GAP = 28;
/** The space between a lead and the big line under it. */
const LEAD_GAP = 16;
const TRACK = 20;
const RANK_GAP = 28;

/** The sizes of a ranked list's rows. */
interface RankSizes {
  /** The heading size of a row's name. */
  name: number;
  track: number;
  /** The space between a row's name and its bar. */
  nameGap: number;
  disc: number;
  /** The heading size of the rank on the disc. */
  rank: number;
  /** The space between two rows. */
  rowGap: number;
}

/** One to three rows, at the larger sizes. */
const FEW_ROWS: RankSizes = { name: 48, track: TRACK, nameGap: 10, disc: 84, rank: 44, rowGap: RANK_GAP };
/** Four or five rows are a little smaller, so the card keeps room between its groups. */
const MANY_ROWS: RankSizes = { name: 44, track: 16, nameGap: 8, disc: 72, rank: 38, rowGap: 20 };

/** The colors of a ranked list on one ground. */
interface RankColors {
  text: string;
  /** The empty track of a bar, and the part that is filled. */
  track: string;
  bar: string;
  /** The disc that holds the rank, and the rank on it. */
  disc: string;
  rank: string;
}

const RANK_ON_LIME: RankColors = { text: COLORS.ink, track: COLORS.trackOnLime, bar: COLORS.ink, disc: COLORS.ink, rank: COLORS.lime };
const RANK_ON_PAPER: RankColors = { text: COLORS.ink, track: COLORS.bar, bar: COLORS.ink, disc: COLORS.ink, rank: COLORS.lime };
const RANK_ON_INK: RankColors = { text: COLORS.paper, track: COLORS.ruleOnInk, bar: COLORS.lime, disc: COLORS.lime, rank: COLORS.ink };

/** A bar as long as its part of the width, on a track as long as the width. */
function rankBar(width: number, part: number, colors: RankColors, track = TRACK): Block {
  return layers(
    shape(width, track, { fill: colors.track, radii: track / 2 }),
    shape(Math.max(track, width * share(part)), track, { fill: colors.bar, radii: track / 2 }),
  );
}

/**
 * A ranked list: each row has its name and its count, and a bar for the count under them. With
 * `discs`, the rank is on a disc before the row. Four or five rows are a little smaller than
 * one to three.
 */
/** How much smaller each size of a ranked name is than the one before, when the name does not fit whole. */
const NAME_STEP = 6;

/** A block set on the baseline of another, with the other's height. */
function onBaseline(block: Block, reference: Block): Block {
  const top = reference.baseline - block.baseline;
  return { width: block.width, height: reference.height, baseline: reference.baseline, draw: (x, y) => block.draw(x, y + top) };
}

function ranked(measure: Measure, rows: readonly RankedRow[], colors: RankColors, discs: boolean): Block {
  const sizes = rows.length > 3 ? MANY_ROWS : FEW_ROWS;
  const { disc: size } = sizes;
  const width = discs ? WIDTH - size - DISC_GAP : WIDTH;
  return column(
    rows.map((line) => {
      const count = text(measure, line.count, { font: body(32, 600), fill: colors.text, maxWidth: width / 2, maxLines: 1 });
      const nameStyle = { spacing: TIGHT, fill: colors.text, maxWidth: width - count.width - 24, maxLines: 1 };
      // A long name is set smaller before it is cut. It keeps the row's height and baseline, so the rows line up.
      const full = text(measure, line.name, { ...nameStyle, font: heading(sizes.name) });
      const name = onBaseline(
        fit(measure, line.name, {
          ...nameStyle,
          font: heading(0),
          sizes: [sizes.name, sizes.name - NAME_STEP, sizes.name - 2 * NAME_STEP],
        }),
        full,
      );
      const content = column([ends(name, count, width), rankBar(width, line.share, colors, sizes.track)], sizes.nameGap);
      if (!discs) return content;
      const rank = text(measure, line.rank, {
        spacing: TIGHT,
        font: heading(sizes.rank),
        fill: colors.rank,
        maxWidth: size,
        maxLines: 1,
        lineHeight: 1,
      });
      const disc = layers(shape(size, size, { fill: colors.disc, radii: size / 2 }), within(rank, size, size, "center", "center"));
      return row([disc, content], DISC_GAP, "center");
    }),
    sizes.rowGap,
  );
}

/** A big title, and a line under it. */
function titled(measure: Measure, theme: Theme, title: string, lead: string): Block {
  return column(
    [
      text(measure, title, { spacing: TIGHT, font: heading(96), fill: theme.text, maxWidth: WIDTH, lineHeight: 1 }),
      text(measure, lead, { font: body(34), fill: theme.sub, maxWidth: WIDTH, maxLines: 2 }),
    ],
    16,
  );
}

function topBuildersGroups(measure: Measure, words: TopBuildersWords, context: SceneContext): Grouped {
  const theme = LIME;
  const rows = words.rows.map((line) => ({ ...line, name: line.builder }));
  return {
    theme,
    groups: cardBlocks(measure, theme, context, words.footnote, [
      titled(measure, theme, words.title, words.lead),
      ranked(measure, rows, RANK_ON_LIME, true),
    ]),
  };
}

/** The sizes of the favorite function, largest first. It is drawn at the largest that leaves the least gap. */
const FAVORITE_SIZES = [150, 120, 96, 72] as const;
/** The sizes of the line under the favorite function, largest first. */
const DETAIL_SIZES = [34, 30, 26] as const;

/** The favorite's line height, as a share of its size. */
const FAVORITE_LINE = 0.95;

/** The least space between the groups of the favorite function card when its name needs the room to stay whole. */
const FAVORITE_LEAST_GAP = 16;

/**
 * How many lines the favorite takes whole at a size, as `fit` counts them. Infinity when a word
 * alone is wider than the card, since then no number of lines holds it whole.
 */
function wholeLines(measure: Measure, favorite: string, size: number): number {
  const font = heading(size);
  const words = favorite.split(/\s+/).filter((part) => part !== "");
  if (!words.every((word) => textWidth(measure, word, font, TIGHT * size) <= WIDTH)) return Number.POSITIVE_INFINITY;
  return wrap(measure, favorite, font, WIDTH, TIGHT * size).length;
}

/**
 * How many lines the favorite function may take. One, whenever it fits whole on one line at the
 * smallest size. A name too long for that takes two when the room holds two lines at the smallest
 * size, so it is cut only when two lines do not hold it either.
 */
function favoriteLines(measure: Measure, favorite: string, room: number): 1 | 2 {
  const size = FAVORITE_SIZES.at(-1) ?? 0;
  return wholeLines(measure, favorite, size) <= 1 || 2 * FAVORITE_LINE * size > room ? 1 : 2;
}

/**
 * The functions with a smaller detail, for a favorite whose two lines at the smallest size have no
 * room. The detail gives way first, at the largest of the smaller sizes that leaves room for
 * `two`. If even the smallest does not, the gaps between the four groups may go down to
 * `FAVORITE_LEAST_GAP`: the groups are spread, so they go down only as far as the two lines need.
 * Null when that is not enough either.
 */
function roomForTwo(functionsAt: (sizes: readonly number[]) => Block, used: (functions: Block) => number, two: number): Block | null {
  let smaller: Block | null = null;
  for (const size of DETAIL_SIZES.slice(1)) {
    smaller = functionsAt(DETAIL_SIZES.filter((one) => one <= size));
    if (roomLeft(used(smaller), 4) >= two) return smaller;
  }
  return smaller !== null && roomLeft(used(smaller), 4) + 3 * (LEAST_GAP - FAVORITE_LEAST_GAP) >= two ? smaller : null;
}

/**
 * The favorite function card. The favorite is the card's headline, so its name whole comes first.
 * It takes one line at the largest size that fits, or two lines for a name too long for one line
 * at the smallest size. When two lines at the smallest size have no room, the detail is set
 * smaller first, then the space between the groups goes down, to no less than 16. Only when that
 * is not enough is the name cut after one line. A name that two lines do not hold either gets the
 * same help, since two lines show more of it, and is cut with three dots at the end of the second.
 * No row is ever dropped, since the alt text says every row.
 */
function favoriteFunctionGroups(measure: Measure, words: FavoriteFunctionWords, context: SceneContext): Grouped {
  const theme = INK;
  const head = header(measure, theme, context);
  const foot = footer(measure, theme, words.footnote, CREDIT, WIDTH);
  const lead = text(measure, words.lead, { font: body(36), fill: theme.text, maxWidth: WIDTH });
  // The detail at the largest of these sizes whose two lines hold it, with the bars under it.
  const functionsAt = (sizes: readonly number[]) => {
    const detail = fit(measure, words.detail, { font: body(0), sizes, fill: theme.text, maxWidth: WIDTH, maxLines: 2 });
    // The first function's bar is full, and the bars of the next four are shares of it.
    const first = column([detail, rankBar(WIDTH, 1, RANK_ON_INK)], 14);
    const next = words.rows.length === 0 ? [] : [ranked(measure, words.rows, RANK_ON_INK, false)];
    return column([first, ...next], RANK_GAP);
  };
  const groups = (favorite: Block, functions: Block) => ({ theme, groups: [head, column([lead, favorite], LEAD_GAP), functions, foot] });
  // The height of everything but the favorite, with the gap between the lead and the favorite.
  const used = (functions: Block) => head.height + lead.height + LEAD_GAP + functions.height + foot.height;

  const smallest = FAVORITE_SIZES.at(-1) ?? 0;
  const two = 2 * FAVORITE_LINE * smallest;
  const functions = functionsAt(DETAIL_SIZES);
  // The favorite takes the room the rest leaves, so the four groups keep the least gap between them.
  const room = roomLeft(used(functions), 4);
  if (room < two && wholeLines(measure, words.favorite, smallest) > 1) {
    const smaller = roomForTwo(functionsAt, used, two);
    if (smaller !== null) {
      const favorite = text(measure, words.favorite, {
        spacing: TIGHT,
        font: heading(smallest),
        fill: COLORS.lime,
        maxWidth: WIDTH,
        maxLines: 2,
        lineHeight: FAVORITE_LINE,
      });
      return groups(favorite, smaller);
    }
  }
  const favorite = fit(measure, words.favorite, {
    spacing: TIGHT,
    font: heading(0),
    sizes: FAVORITE_SIZES,
    fill: COLORS.lime,
    maxWidth: WIDTH,
    maxLines: favoriteLines(measure, words.favorite, room),
    lineHeight: FAVORITE_LINE,
    maxHeight: room,
  });
  return groups(favorite, functions);
}

function topTagsGroups(measure: Measure, words: TopTagsWords, context: SceneContext): Grouped {
  const theme = PAPER;
  return {
    theme,
    groups: cardBlocks(measure, theme, context, words.footnote, [
      titled(measure, theme, words.title, words.lead),
      ranked(measure, words.rows, RANK_ON_PAPER, true),
    ]),
  };
}

/**
 * A component's family and its name in a paper box with an ink border, as the vintage and most
 * shared cards show it. With no name, the box holds the family alone.
 */
function awardBox(measure: Measure, kind: string, component: string | null, sizes: readonly number[], maxLines: number): Block {
  const border = 4;
  const padX = 48;
  const inner = WIDTH - 2 * (padX + border);
  const family = text(measure, kind, { font: body(26, 600), fill: COLORS.onPaper, maxWidth: inner, maxLines: 1, spacing: 0.06 });
  const name =
    component === null
      ? []
      : [
          fit(measure, component, {
            spacing: TIGHT,
            font: heading(0),
            sizes,
            fill: COLORS.ink,
            maxWidth: inner,
            maxLines,
            lineHeight: 1.05,
          }),
        ];
  return boxed(column([family, ...name], 14), {
    width: WIDTH,
    padX,
    padY: 44,
    fill: COLORS.paper,
    stroke: COLORS.ink,
    strokeWidth: border,
    radii: 28,
  });
}

function vintage(measure: Measure, words: VintageWords, context: SceneContext): Scene {
  const theme = CORAL;
  const award = awardBox(measure, words.kind, words.component, [72, 60, 48], 3);
  const top = column([text(measure, words.lead, { font: body(36, 600), fill: theme.text, maxWidth: WIDTH }), award], 16);

  const year = text(measure, words.year, {
    spacing: TIGHT,
    font: heading(190),
    fill: theme.text,
    maxWidth: WIDTH,
    maxLines: 1,
    lineHeight: 0.9,
  });
  const detail = text(measure, words.detail, {
    font: body(34),
    fill: theme.text,
    maxWidth: WIDTH - year.width - 32,
    maxLines: 5,
    lineHeight: 1.25,
  });
  return card(measure, words.key, theme, context, words.footnote, [top, row([year, detail], 32)]);
}

function mostShared(measure: Measure, words: MostSharedWords, context: SceneContext): Scene {
  const theme = CORAL;
  const award = awardBox(measure, words.kind, words.component, [72, 60, 48], 2);
  const top = column([text(measure, words.lead, { font: body(36, 600), fill: theme.text, maxWidth: WIDTH }), award], 16);
  const detail = fit(measure, words.detail, {
    spacing: TIGHT,
    font: heading(0),
    sizes: [72, 60, 48],
    fill: theme.text,
    maxWidth: WIDTH,
    maxLines: 2,
    lineHeight: 1,
  });
  const big = fit(measure, words.stat.big, {
    spacing: TIGHT,
    font: heading(0),
    sizes: [120, 96, 72],
    fill: theme.text,
    maxWidth: WIDTH / 2,
    maxLines: 1,
    lineHeight: 0.95,
  });
  const label = text(measure, words.stat.label, { font: body(32), fill: theme.text, maxWidth: WIDTH - big.width - 28, maxLines: 3 });
  const stat = column([shape(WIDTH, 4, { fill: COLORS.ink }), row([big, label], 28)], 20);
  return card(measure, words.key, theme, context, words.footnote, [top, detail, stat]);
}

/** The colors of each family's approved count on the ink ground. */
const APPROVED_STATS: StatColors = { rule: COLORS.ruleOnInk, big: COLORS.paper, label: COLORS.onInk };

/** The seal beside the approved count, and the least space between the two. */
const SEAL_SIZE = 260;
const SEAL_GAP = 48;

function approvedGroups(measure: Measure, words: ApprovedWords, context: SceneContext): Grouped {
  const theme = INK;
  const big = fit(measure, words.big, {
    spacing: TIGHT,
    font: heading(0),
    sizes: NUMBER_SIZES[1] ?? [],
    fill: COLORS.lime,
    maxWidth: WIDTH,
    maxLines: 1,
    lineHeight: 0.95,
  });
  // With no count for each family under it, the number has a seal at its right, when there is room, so a small count does not stand on an empty card.
  const sealed = words.split.length === 0 && big.width + SEAL_GAP + SEAL_SIZE <= WIDTH;
  const top = column(
    [
      sealed ? row([within(big, WIDTH - SEAL_SIZE, big.height), seal(SEAL_SIZE, COLORS.lime, COLORS.ink)], 0, "center") : big,
      text(measure, words.label, { font: body(48), fill: theme.text, maxWidth: WIDTH, maxLines: 3 }),
    ],
    24,
  );
  // Each family's count side by side, then how many of them were changed this year. Each is left out when it is empty.
  const split = words.split.length === 0 ? [] : [statsRow(measure, words.split, APPROVED_STATS, [96, 72, 60, 48])];
  const line =
    words.thisYear === "" ? [] : [text(measure, words.thisYear, { font: body(32), fill: theme.text, maxWidth: WIDTH, maxLines: 2 })];
  return { theme, groups: cardBlocks(measure, theme, context, words.footnote, [top, ...split, ...line]) };
}

function mostComplex(measure: Measure, words: MostComplexWords, context: SceneContext): Scene {
  const theme = INK;
  const name =
    words.component === null
      ? []
      : [
          fit(measure, words.component, {
            spacing: TIGHT,
            font: heading(0),
            sizes: [76, 64, 52],
            fill: theme.text,
            maxWidth: WIDTH,
            maxLines: 3,
            lineHeight: 1.05,
          }),
        ];
  const top = column(
    [
      text(measure, words.lead, { font: body(36), fill: theme.text, maxWidth: WIDTH }),
      ...name,
      text(measure, words.kind, { font: body(26, 600), fill: theme.sub, maxWidth: WIDTH, maxLines: 1, spacing: 0.06 }),
    ],
    18,
  );

  const score = row(
    [
      text(measure, words.score, { spacing: TIGHT, font: heading(190), fill: COLORS.coral, maxWidth: WIDTH, maxLines: 1, lineHeight: 0.9 }),
      text(measure, words.outOf, { font: body(44), fill: theme.sub, maxWidth: WIDTH / 2, maxLines: 1 }),
    ],
    16,
  );
  const thick = 22;
  const filled = WIDTH * Math.max(0, Math.min(1, words.share));
  const track = layers(
    shape(WIDTH, thick, { fill: COLORS.ruleOnInk, radii: thick / 2 }),
    ...(filled === 0 ? [] : [shape(Math.max(thick, filled), thick, { fill: COLORS.coral, radii: thick / 2 })]),
  );
  const chipPadX = 20;
  const chipBorder = 2;
  const chips = words.chips.map((chip) =>
    boxed(text(measure, chip, { font: body(24), fill: theme.text, maxWidth: WIDTH - 2 * (chipPadX + chipBorder), maxLines: 1 }), {
      padX: chipPadX,
      padY: 10,
      fill: COLORS.chipFillOnInk,
      stroke: COLORS.chipOnInk,
      strokeWidth: chipBorder,
      radii: SIZE,
    }),
  );
  const bottom = column([score, track, ...(chips.length === 0 ? [] : [flow(chips, WIDTH, 12, 12, 2)])], 22);
  return card(measure, words.key, theme, context, words.footnote, [top, bottom]);
}

/** The ground and the text color of the made-up example of each naming style. */
const EXAMPLE_COLORS: Readonly<Record<NamingStyle, readonly [string, string]>> = {
  snake: [COLORS.lime, COLORS.ink],
  spaces: [COLORS.coral, COLORS.ink],
  pascal: [COLORS.ink, COLORS.paper],
  kebab: [COLORS.chip, COLORS.ink],
};

function namingStyle(measure: Measure, words: NamingStyleWords, context: SceneContext): Scene {
  const theme = PAPER;
  const top = column(
    [
      text(measure, words.lead, { font: body(36), fill: theme.text, maxWidth: WIDTH }),
      fit(measure, words.label, {
        spacing: TIGHT,
        font: heading(0),
        sizes: [128, 104, 88],
        fill: theme.text,
        maxWidth: WIDTH,
        maxLines: 2,
        lineHeight: 0.95,
      }),
      text(measure, words.blurb, { font: body(32), fill: COLORS.softOnPaper, maxWidth: WIDTH, maxLines: 3 }),
    ],
    14,
  );
  const examples = words.examples.map((example) => {
    const [ground, color] = EXAMPLE_COLORS[example.style];
    const label = text(measure, example.text, {
      font: { family: "mono", size: 28, weight: 400 },
      fill: color,
      maxWidth: WIDTH - 36,
      maxLines: 1,
    });
    return boxed(label, { padX: 18, padY: 10, fill: ground, radii: 12 });
  });

  const groups = [
    top,
    ...(examples.length === 0 ? [] : [flow(examples, WIDTH, 12, 12, 2)]),
    statsRow(measure, words.stats, PAPER_STATS, [72, 60, 48]),
  ];
  return card(measure, words.key, theme, context, words.footnote, groups);
}

/** The colors of a row of numbers: the rule over each, the number, and what it counts. */
interface StatColors {
  rule: string;
  big: string;
  label: string;
}

/** Numbers on paper, in ink, with what each counts in a softer color. */
const PAPER_STATS: StatColors = { rule: COLORS.ink, big: COLORS.ink, label: COLORS.softOnPaper };

/** The largest of the sizes at which every number fits its width on one line, so numbers side by side share one size. */
function sharedSize(measure: Measure, bigs: readonly string[], sizes: readonly number[], width: number): number {
  return sizes.find((size) => bigs.every((big) => textWidth(measure, big, heading(size), TIGHT * size) <= width)) ?? sizes.at(-1) ?? 0;
}

/** Numbers side by side, each under a rule, with what it counts under it. Every number in the row shares the largest of `sizes` that fits all of them. */
function statsRow(measure: Measure, rows: readonly Row[], colors: StatColors, sizes: readonly number[]): Block {
  const gap = 20;
  const statWidth = (WIDTH - gap * Math.max(0, rows.length - 1)) / Math.max(1, rows.length);
  const shared = sharedSize(
    measure,
    rows.map((stat) => stat.big),
    sizes,
    statWidth,
  );
  const stats = rows.map((stat) =>
    column(
      [
        shape(statWidth, 4, { fill: colors.rule }),
        column(
          [
            text(measure, stat.big, {
              spacing: TIGHT,
              font: heading(shared),
              fill: colors.big,
              maxWidth: statWidth,
              maxLines: 1,
              lineHeight: 1,
            }),
            text(measure, stat.label, { font: body(24), fill: colors.label, maxWidth: statWidth, maxLines: 3 }),
          ],
          4,
        ),
      ],
      14,
    ),
  );
  return row(stats, gap, "start");
}

/** The sizes of the archetype's label, largest first, and its line height as a share of its size. */
const ARCHETYPE_LABEL_SIZES = [128, 104, 88] as const;
const ARCHETYPE_LINE = 0.95;
/** The space between the lead, the label and the sentence of the archetype. */
const ARCHETYPE_INNER = 14;

/**
 * The five labels as chips, the year's lit: ink with lime text, and the others quiet. All the same
 * height. Their size lets all five sit on one row with the real fonts, with room to spare.
 */
function archetypeChips(measure: Measure, chips: ArchetypeWords["chips"]): Block {
  const padX = 14;
  const border = 2;
  const gap = 12;
  const blocks = chips.map((chip) =>
    boxed(
      text(measure, chip.label, {
        font: body(22, chip.lit ? 600 : 400),
        fill: chip.lit ? COLORS.lime : COLORS.onPaper,
        maxWidth: WIDTH - 2 * (padX + border),
        maxLines: 1,
      }),
      {
        padX,
        padY: 10,
        fill: chip.lit ? COLORS.ink : COLORS.chip,
        stroke: chip.lit ? COLORS.ink : COLORS.bar,
        strokeWidth: border,
        radii: SIZE,
      },
    ),
  );
  // As many rows as chips, so no chip is ever left out.
  return flow(blocks, WIDTH, gap, gap, blocks.length);
}

function archetypeGroups(measure: Measure, words: ArchetypeWords, context: SceneContext): Grouped {
  const theme = PAPER;
  const head = header(measure, theme, context);
  const foot = footer(measure, theme, words.footnote, CREDIT, WIDTH);
  const lead = text(measure, words.lead, { font: body(36), fill: theme.text, maxWidth: WIDTH });
  const why = text(measure, words.why, { font: body(32), fill: COLORS.softOnPaper, maxWidth: WIDTH, maxLines: 4 });
  const chips = archetypeChips(measure, words.chips);
  const stats = statsRow(measure, words.stats, PAPER_STATS, [120, 96, 72, 60, 48]);
  // The label takes the room the rest leaves, so the five groups keep the least gap between them.
  const used = head.height + lead.height + why.height + 2 * ARCHETYPE_INNER + chips.height + stats.height + foot.height;
  const label = fit(measure, words.label, {
    spacing: TIGHT,
    font: heading(0),
    sizes: ARCHETYPE_LABEL_SIZES,
    fill: theme.text,
    maxWidth: WIDTH,
    maxLines: 2,
    lineHeight: ARCHETYPE_LINE,
    maxHeight: roomLeft(used, 5),
  });
  return { theme, groups: [head, column([lead, label, why], ARCHETYPE_INNER), chips, stats, foot] };
}

interface TileColors {
  ground: string;
  big: string;
  sub: string;
}

const TILE_INK: TileColors = { ground: COLORS.ink, big: COLORS.lime, sub: COLORS.onInk };
const TILE_PAPER: TileColors = { ground: COLORS.paper, big: COLORS.ink, sub: COLORS.onPaper };
const TILE_LIME: TileColors = { ground: COLORS.lime, big: COLORS.ink, sub: COLORS.onLime };
/** The colors of the summary's tiles, in order, as on the mockup. */
const TILE_COLORS: readonly TileColors[] = [TILE_INK, TILE_PAPER, TILE_LIME, TILE_PAPER, TILE_LIME, TILE_INK];

const SUMMARY_PAD = 80;
const SUMMARY_WIDTH = SIZE - 2 * SUMMARY_PAD;
const SUMMARY_GAP = 32;
const TILE_GAP = 18;
const TILE_PAD = 26;
/** The sizes of the big text of a tile, largest first: on one line, and on two. */
const TILE_ONE_LINE = [96, 72, 56, 52, 44] as const;
const TILE_TWO_LINES = [56, 52, 44, 36, 30] as const;

function tile(measure: Measure, words: SummaryWords["tiles"][number], colors: TileColors, width: number, height: number): Block {
  const maxWidth = width - 2 * TILE_PAD;
  const room = height - 2 * TILE_PAD;
  const label = text(measure, words.label, { font: body(22, 600), fill: colors.sub, maxWidth, maxLines: 1, spacing: 0.04 });
  const small = text(measure, words.small, { font: body(22), fill: colors.sub, maxWidth, maxLines: 2 });
  const bigStyle = { font: { family: "heading", weight: 500 }, spacing: TIGHT, fill: colors.big, maxWidth, lineHeight: 1 } as const;
  // On one line when that leaves the text large enough, else on two.
  const oneLine = textWidth(measure, words.big, heading(TILE_ONE_LINE.at(-1) ?? 0)) <= maxWidth;
  const big = oneLine
    ? fit(measure, words.big, { ...bigStyle, sizes: TILE_ONE_LINE, maxLines: 1 })
    : fit(measure, words.big, { ...bigStyle, sizes: TILE_TWO_LINES, maxLines: 2, maxHeight: room - label.height - small.height - 2 * 8 });
  return boxed(within(spread([label, big, small], room), maxWidth, room), {
    width,
    padX: TILE_PAD,
    padY: TILE_PAD,
    fill: colors.ground,
    radii: 24,
  });
}

/** The tiles in one row of up to three, or in two rows. The tiles of a row share its width. */
function tiles(measure: Measure, words: SummaryWords["tiles"], height: number): Block {
  const firstRow = words.length <= 3 ? words.length : Math.ceil(words.length / 2);
  const rows = [words.slice(0, firstRow), words.slice(firstRow)].filter((tilesOfRow) => tilesOfRow.length > 0);
  const rowHeight = (height - TILE_GAP * (rows.length - 1)) / Math.max(1, rows.length);
  let index = 0;
  return column(
    rows.map((tilesOfRow) => {
      const width = (SUMMARY_WIDTH - TILE_GAP * (tilesOfRow.length - 1)) / tilesOfRow.length;
      return row(
        tilesOfRow.map((one) => {
          const colors = TILE_COLORS[index % TILE_COLORS.length] ?? TILE_INK;
          index += 1;
          return tile(measure, one, colors, width, rowHeight);
        }),
        TILE_GAP,
        "start",
      );
    }),
    TILE_GAP,
  );
}

function summary(measure: Measure, words: SummaryWords, imageShape: Shape): Scene {
  const theme = CORAL;
  const top = column(
    [
      text(measure, words.eyebrow, { font: body(26, 600), fill: theme.sub, maxWidth: SUMMARY_WIDTH, maxLines: 1, spacing: 0.08 }),
      fit(measure, words.title, {
        // The year stays when a long name is cut.
        tail: `, ${words.year}`,
        spacing: TIGHT,
        font: heading(0),
        sizes: [104, 88, 72, 60],
        fill: theme.text,
        maxWidth: SUMMARY_WIDTH,
        maxLines: 2,
        lineHeight: 0.95,
      }),
    ],
    8,
  );
  const foot = footer(measure, theme, words.footnote, words.credit, SUMMARY_WIDTH);
  const height = SUMMARY_WIDTH - top.height - foot.height - 2 * SUMMARY_GAP;
  return scene(words.key, theme, SUMMARY_PAD, imageShape, [top, tiles(measure, words.tiles, height), foot]);
}

const ARROW_GAP = 36;
const BOX_GAP = 20;

/** A change in a box: a big number, and what it counts. */
function changeBox(measure: Measure, words: Row, width: number, colors: { big: string; label: string }): Block {
  const inner = width - 2 * 32;
  return column(
    [
      text(measure, words.big, { spacing: TIGHT, font: heading(64), fill: colors.big, maxWidth: inner, maxLines: 1, lineHeight: 1 }),
      text(measure, words.label, { font: body(24), fill: colors.label, maxWidth: inner, maxLines: 3 }),
    ],
    8,
  );
}

function familyGrew(measure: Measure, words: FamilyGrewWords, context: SceneContext): Scene {
  const theme = LIME;
  const top = column(
    [
      fit(measure, words.title, {
        spacing: TIGHT,
        font: heading(0),
        sizes: [96, 80, 64],
        fill: theme.text,
        maxWidth: WIDTH,
        maxLines: 2,
        lineHeight: 1,
      }),
      text(measure, words.lead, { font: body(34), fill: theme.sub, maxWidth: WIDTH, maxLines: 2 }),
    ],
    16,
  );

  const pointer = arrow(110, COLORS.ink);
  const room = (WIDTH - pointer.width - 2 * ARROW_GAP) / 2;
  // The two counts share one size, so the words under them are in one line.
  const size = sharedSize(measure, [words.before.big, words.after.big], [150, 120, 96, 72], room);
  const count = (line: Row, fill: string) =>
    column([
      text(measure, line.big, {
        spacing: TIGHT,
        font: heading(size),
        fill,
        maxWidth: room,
        maxLines: 1,
        lineHeight: 0.9,
      }),
      text(measure, line.label, { font: body(26), fill: theme.sub, maxWidth: room, maxLines: 1 }),
    ]);
  const counts = row([count(words.before, COLORS.softOnPaper), pointer, count(words.after, theme.text)], ARROW_GAP, "center");

  // The two boxes are as tall as the taller one.
  const width = (WIDTH - BOX_GAP) / 2;
  const added = changeBox(measure, words.added, width, { big: COLORS.lime, label: COLORS.paper });
  const removed = changeBox(measure, words.removed, width, { big: theme.text, label: theme.text });
  const height = Math.max(added.height, removed.height);
  const boxes = row(
    [
      boxed(within(added, width - 64, height), { width, padX: 32, padY: 28, fill: COLORS.ink, radii: 24 }),
      boxed(within(removed, width - 64, height), { width, padX: 28, padY: 24, stroke: COLORS.ink, strokeWidth: 4, radii: 24 }),
    ],
    BOX_GAP,
    "start",
  );
  return card(measure, words.key, theme, context, words.footnote, [top, counts, boxes]);
}

/** The space on each side of a grade, inside its pill. */
const PILL_PAD_X = 44;
const SCORE_NAME = 290;
const SCORE_DELTA = 110;
const SCORE_GAP = 20;
const SCORE_TRACK = 18;
const SCORE_MARK = { width: 4, height: 30 };

/** A share kept between none and all. */
function share(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** One category: its name, a bar for the later score with a mark at the earlier one, and the change. */
function scoreRow(measure: Measure, words: GlowUpWords["categories"][number]): Block {
  const color = words.top ? COLORS.lime : COLORS.barOnInk;
  const width = WIDTH - SCORE_NAME - SCORE_DELTA - 2 * SCORE_GAP;
  const down = (SCORE_MARK.height - SCORE_TRACK) / 2;
  const filled = width * share(words.after);
  const track: Block = {
    width,
    height: SCORE_MARK.height,
    baseline: SCORE_MARK.height,
    draw: (x, y) => [
      ...shape(width, SCORE_TRACK, { fill: COLORS.ruleOnInk, radii: SCORE_TRACK / 2 }).draw(x, y + down),
      ...(filled > 0 ? shape(Math.max(SCORE_TRACK, filled), SCORE_TRACK, { fill: color, radii: SCORE_TRACK / 2 }).draw(x, y + down) : []),
      ...shape(SCORE_MARK.width, SCORE_MARK.height, { fill: COLORS.paper }).draw(x + (width - SCORE_MARK.width) * share(words.before), y),
    ],
  };
  const name = text(measure, words.name, { font: body(26), fill: COLORS.paper, maxWidth: SCORE_NAME, maxLines: 1 });
  const delta = text(measure, words.delta, { font: body(26, 600), fill: color, maxWidth: SCORE_DELTA, maxLines: 1 });
  return row([within(name, SCORE_NAME, name.height), track, within(delta, SCORE_DELTA, delta.height, "end")], SCORE_GAP, "center");
}

function glowUp(measure: Measure, words: GlowUpWords, context: SceneContext): Scene {
  const theme = INK;
  const pointer = arrow(100, COLORS.lime);
  const room = (WIDTH - pointer.width - 2 * ARROW_GAP) / 2;
  // Each grade, or each percent, sits on a pill, and the two share one size.
  const size = sharedSize(measure, [words.before, words.after], [150, 120, 96, 72], room - 2 * PILL_PAD_X);
  // The earlier one on paper, the later one on lime.
  const grade = (content: string, ground: string) =>
    boxed(
      text(measure, content, {
        spacing: TIGHT,
        font: heading(size),
        fill: COLORS.ink,
        maxWidth: room - 2 * PILL_PAD_X,
        maxLines: 1,
        lineHeight: 0.9,
      }),
      { padX: PILL_PAD_X, padY: 24, fill: ground, radii: SIZE },
    );
  const top = column(
    [
      text(measure, words.title, { font: body(36), fill: theme.text, maxWidth: WIDTH, maxLines: 1 }),
      row([grade(words.before, COLORS.paper), pointer, grade(words.after, COLORS.lime)], ARROW_GAP, "center"),
      text(measure, words.detail, { font: body(34), fill: theme.text, maxWidth: WIDTH, maxLines: 2 }),
    ],
    10,
  );
  const scores = column(
    [
      ...words.categories.map((category) => scoreRow(measure, category)),
      ...(words.legend === "" ? [] : [text(measure, words.legend, { font: body(24), fill: theme.sub, maxWidth: WIDTH, maxLines: 2 })]),
    ],
    18,
  );
  return card(measure, words.key, theme, context, words.footnote, scores.height === 0 ? [top] : [top, scores]);
}

/** A card whose groups are spread from top to bottom: its theme, and its groups with the header and footer. */
interface Grouped {
  theme: Theme;
  groups: Block[];
}

/** The words of top builders, favorite function, top tags, approved and the archetype. */
type GroupedWords = TopBuildersWords | FavoriteFunctionWords | TopTagsWords | ApprovedWords | ArchetypeWords;

/** The theme and the groups of top builders, favorite function, top tags, approved and the archetype. Null for every other card. */
function grouped(measure: Measure, words: GroupedWords, context: SceneContext): Grouped;
function grouped(measure: Measure, words: CardWords | SummaryWords, context: SceneContext): Grouped | null;
function grouped(measure: Measure, words: CardWords | SummaryWords, context: SceneContext): Grouped | null {
  switch (words.key) {
    case "top-builders":
      return topBuildersGroups(measure, words, context);
    case "favorite-function":
      return favoriteFunctionGroups(measure, words, context);
    case "top-tags":
      return topTagsGroups(measure, words, context);
    case "approved":
      return approvedGroups(measure, words, context);
    case "archetype":
      return archetypeGroups(measure, words, context);
    default:
      return null;
  }
}

/**
 * The blocks that top builders, favorite function, top tags, approved and the archetype spread
 * from top to bottom, their header and footer included. Their scenes are built from exactly
 * these. Null for every other card and the summary.
 */
export function cardGroups(measure: Measure, words: CardWords | SummaryWords, context: SceneContext): Block[] | null {
  return grouped(measure, words, context)?.groups ?? null;
}

/** The scene of one card, or of the summary. */
export function cardScene(words: CardWords | SummaryWords, context: SceneContext, measure: Measure): Scene {
  switch (words.key) {
    case "year-in-numbers":
      return yearInNumbers(measure, words, context);
    case "busiest-month":
      return busiestMonth(measure, words, context);
    case "busiest-day":
      return busiestDay(measure, words, context);
    case "vintage":
      return vintage(measure, words, context);
    case "most-complex":
      return mostComplex(measure, words, context);
    case "naming-style":
      return namingStyle(measure, words, context);
    case "most-shared":
      return mostShared(measure, words, context);
    case "family-grew":
      return familyGrew(measure, words, context);
    case "glow-up":
      return glowUp(measure, words, context);
    case "summary":
      return summary(measure, words, context.shape);
    default: {
      // Top builders, favorite function, top tags, approved and the archetype: every other key is above.
      const { theme, groups } = grouped(measure, words, context);
      return scene(words.key, theme, PAD, context.shape, groups);
    }
  }
}
