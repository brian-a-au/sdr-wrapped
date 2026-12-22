# sdr-wrapped

[![Version](https://img.shields.io/github/v/tag/brian-a-au/sdr-wrapped)](https://github.com/brian-a-au/sdr-wrapped/blob/main/CHANGELOG.md)
[![Tests](https://github.com/brian-a-au/sdr-wrapped/actions/workflows/ci.yml/badge.svg)](https://github.com/brian-a-au/sdr-wrapped/actions/workflows/ci.yml)
[![Pages](https://github.com/brian-a-au/sdr-wrapped/actions/workflows/pages.yml/badge.svg)](https://github.com/brian-a-au/sdr-wrapped/actions/workflows/pages.yml)
[![Node.js 26+](https://img.shields.io/badge/node-26%2B-blue.svg)](https://nodejs.org/)
[![Oxlint](https://img.shields.io/badge/lint-oxlint-blue.svg)](https://oxc.rs/docs/guide/usage/linter)
[![Vite](https://img.shields.io/badge/build-vite-blue.svg)](https://vite.dev/)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](https://github.com/brian-a-au/sdr-wrapped/blob/main/LICENSE)

sdr-wrapped makes shareable "year in review" cards from the SDR snapshots you save for Adobe Analytics (AA) or Customer Journey Analytics (CJA). Your files are read in your browser tab and are never uploaded.

**[Open sdr-wrapped](https://brian-a-au.github.io/sdr-wrapped/)**

![Four cards from the CJA sample: the summary, the busiest day with the year day by day, the archetype and the glow-up](docs/images/cards.png)

## Try it

1. Open https://brian-a-au.github.io/sdr-wrapped/.
2. Under "Try with sample SDR data", choose "AA" or "CJA". Each sample is a made-up year.
3. To use your own files, drop them on the page, or use "Choose files".

## What you get

- Up to fourteen cards about your year, and a summary card. Each card is a square image, 1080 by 1080 pixels, or, with "Shape" set to "Story", an image of 1080 by 1920 for a phone story, with the same card in its middle.
- A PNG file of each card, or all of the cards in one zip file.
- "Play" shows your cards one at a time, large, in the shape you chose, with the summary last. Move with "Previous" and "Next", the left and right arrow keys, Space, a swipe, or a tap on either half of the image. "Auto-play" shows each card for six seconds. It is off each time you open the player, and a move by hand turns it off. Each card keeps its buttons there, and a name you hide there is hidden on the page too.
- Under each card, "Copy" puts its image on the clipboard, the same PNG that "PNG" saves, and "Alt text" copies its words as one paragraph to paste as the image's alt text in a post. A browser that cannot copy an image or text does not show the button. Where the browser can hand a PNG file to the system's share sheet, "Share" hands it the same PNG, with no words of its own. On an iPhone or an iPad, use "Share" and then "Save Image" to put a card in Photos.
- Next to "Download all as PNG", "Post a link on LinkedIn" and "Post a link on X" open each site with a link to this page. Add your card there yourself.
- Choices before you share. You pick the year, the time zone, the shape and the name on the cards, and you decide whether builders are shown by name. The time zone starts on UTC, and your computer's zone is second in the list.

![The page with the CJA sample loaded, with the year, the time zone, the shape, the name on the cards, the names switch, "Play", "Download all as PNG", and the cards](docs/images/page.png)

![The player showing the fifteen cards of the CJA sample one at a time, with a rail of fifteen segments, "Auto-play", "Close", the card's buttons, "Previous" and "Next"](docs/images/player.gif)

## Make your files

For AA and for CJA, the page reads the JSON output of the tool and its snapshots. Use whichever you already save. You can mix the two for one report suite or data view.

| Platform | Tool | JSON output | Snapshot | Docs |
|---|---|---|---|---|
| AA | [aa_auto_sdr](https://github.com/brian-a-au/aa_auto_sdr) | `aa_auto_sdr <report suite ID> --format json` | `aa_auto_sdr <report suite ID> --snapshot` | [Output formats](https://github.com/brian-a-au/aa_auto_sdr/blob/main/docs/OUTPUT_FORMATS.md), [snapshots](https://github.com/brian-a-au/aa_auto_sdr/blob/main/docs/SNAPSHOT_DIFF.md#capturing-snapshots) |
| CJA | [cja_auto_sdr](https://github.com/brian-a-au/cja_auto_sdr) | `cja_auto_sdr <data view ID> --include-all-inventory --format json` | `cja_auto_sdr <data view ID> --include-segments --include-calculated --snapshot <file>` | [JSON format](https://github.com/brian-a-au/cja_auto_sdr/blob/main/docs/OUTPUT_FORMATS.md#3-json-format), [snapshots](https://github.com/brian-a-au/cja_auto_sdr/blob/main/docs/DIFF_COMPARISON.md) |
| Grades, for AA or CJA | [sdr-grader](https://github.com/brian-a-au/sdr-grader) | `sdr-grader output.json --json grade.json` | | [Using sdr-grader](https://github.com/brian-a-au/sdr-grader#using-sdr-grader) |

Notes on the commands:

- For AA, segments and calculated metrics are in every file. For CJA, the inventory flags add the segments and calculated metrics. Most cards count them. Without the flags, the file has only dimensions and metrics.
- For AA, the login you give aa_auto_sdr needs access to your eVars, props and custom events, which its product profile in the Adobe Admin Console sets. Without it, Adobe leaves them out and the file looks whole. The page says so next to a file that has none.
- aa_auto_sdr saves each snapshot in `~/.aa/orgs/<profile>/snapshots/<report suite ID>/`.
- A CJA snapshot has no derived fields, so the most complex card looks only at segments and calculated metrics.
- Only cja_auto_sdr files list the functions a component uses, so the favorite function card is for CJA only. The top tags card is for both.
- Only cja_auto_sdr files say how many people or groups a component is shared with, and whether it is approved, so the most shared and approved cards are for CJA only.
- The cards take days, months and years in the time zone you choose. A time the file gives no zone for stays as the file writes it, and a card that shows such a day says so. The archetype card gives the year one of five labels. The architect label is for CJA only, since it reads functions and complexity scores.
- Older versions of cja_auto_sdr write `NaN` for a missing value, which JSON does not allow. The page reads such a file, with each one as empty.
- For sdr-grader, `output.json` is the JSON output of aa_auto_sdr or cja_auto_sdr. Grades are optional. They give the glow-up card.

### One file or a whole year

One file is enough for most cards. Two cards compare files, so they need two or more files from the same year:

- "The family grew" needs two files from aa_auto_sdr or cja_auto_sdr.
- "Glow-up" needs two sdr-grader grades by the same rubric pack and version, with a new letter grade or a rise of 5 points or more.

To build up a year, run the same command once a month, e.g., from a scheduled job, and keep every file. Grade each month's file with sdr-grader too.

When you load files:

- Load the files of one report suite or one data view at a time. If the files come from more than one, the page stops and shows the IDs it found. Files of your own take the place of the sample data.
- Save the files the same way each time. When two files of one day differ by more than double, one of them was most likely saved in part, so the page leaves out a change over the year that could come from that, and says so next to the file.
- You can name the files as you like. The kind and the date of each file are taken from inside the file.

## Privacy

- Your files are read in your browser tab. Nothing is uploaded, and nothing is kept after you reload.
- The page has no server and no analytics, and it stores nothing. It makes no requests to other sites, and its fonts are local files.
- Text from your files is only ever shown as text. It is never run as code.
- No ID is shown on a card. Builders are shown as "Builder 1" until you turn names on. The archetype card counts the people who created something, and never names them.
- Each card shows the name of your report suite or data view. You can change it in "Name on the cards".
- Four cards show the name of a component: the vintage award, the most complex build, the most shared and the family grew. Each of them has a "Hide name" switch.
- The top tags card shows your tags. It has a "Hide tags" switch.
- A card that shows a day names the time zone you chose in its footnote. It starts on UTC, so a card does not name your computer's zone unless you choose it.
- None of your choices are saved or sent anywhere, the time zone included. Check each image before you share it.
- The copy buttons only put a card on the clipboard. The page never reads the clipboard.
- "Share" hands the card's PNG to your system's share sheet, and you choose where it goes. The page sends nothing itself.
- Besides "GitHub", which links to this repository, the page has two links to other sites: "Post a link on LinkedIn" and "Post a link on X". Each carries the page's own address and nothing else, never a card, a file or a name. Nothing is sent to LinkedIn or X unless you click one.

## Report a problem

If the page cannot read a file, it says why. If the message looks wrong, [open an issue](https://github.com/brian-a-au/sdr-wrapped/issues/new/choose). Leave out any real names or IDs.

To report a security problem, follow [SECURITY.md](SECURITY.md).

## Run it on your computer

You need Node.js 26 or newer.

```bash
npm install
npm run preview
```

Then open http://localhost:4173/.

## Development

```bash
npm run dev          # dev server
npm run check:all    # every check, in order
npm run fixtures     # write the sample data again
```

- `npm run check:all` runs the formatter, the type check, the linter, the unused code check, the unit tests, the build, the bundle size check, and the browser tests in Chromium, Firefox and WebKit, and on copies of an iPhone, an iPad and an Android phone. Before the first run, install the browsers with `npx playwright install`.
- A pre-push hook runs the same checks, and CI runs them on every pull request.
- All data in `fixtures/` is made up. `npm run fixtures` writes it, along with `fixtures/expected.json`. That file holds the counts the tests check the page against.

See [AGENTS.md](AGENTS.md) for the rules of the code, [CHANGELOG.md](CHANGELOG.md) for changes, and [docs/RELEASING.md](docs/RELEASING.md) for releases.

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

The fonts Inter and Space Grotesk are under the SIL Open Font License 1.1. Their license files are in [public/fonts](public/fonts).

sdr-wrapped is a personal project and is not affiliated with Adobe. Adobe, Adobe Analytics and Customer Journey Analytics are trademarks of Adobe Inc.
