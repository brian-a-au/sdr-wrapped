# sdr-wrapped

[![CI](https://github.com/brian-a-au/sdr-wrapped/actions/workflows/ci.yml/badge.svg)](https://github.com/brian-a-au/sdr-wrapped/actions/workflows/ci.yml)
[![Pages](https://github.com/brian-a-au/sdr-wrapped/actions/workflows/pages.yml/badge.svg)](https://github.com/brian-a-au/sdr-wrapped/actions/workflows/pages.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

Turn the Adobe Analytics (AA) or Customer Journey Analytics (CJA) SDR snapshots you already save into shareable "year in review" cards about your team's year.

**[Open sdr-wrapped](https://brian-a-au.github.io/sdr-wrapped/)** and choose "CJA" or "AA" under "Try with sample SDR data" to see it with a made-up year.

![Four cards from the CJA sample: the summary, your year in numbers, the busiest month and the glow-up](docs/images/cards.png)

sdr-wrapped is a static web page. You drop files on it, and it reads them in your browser tab. Nothing is uploaded, and nothing is kept after you reload.

![The page with the CJA sample loaded: the year, the name on the cards, a switch for names, and the cards](docs/images/page.png)

**Status:** early. The page reads your files, shows up to eight cards and a summary as images, and saves them as PNG files. You choose the year, the name on the cards and which names are shown. It has been tried on real aa_auto_sdr and sdr-grader files.

## What it reads

| File | Written by |
|---|---|
| cja_auto_sdr JSON output | [cja_auto_sdr](https://github.com/brian-a-au/cja_auto_sdr) |
| aa_auto_sdr snapshots, or its JSON output (`--format json`) | [aa_auto_sdr](https://github.com/brian-a-au/aa_auto_sdr) |
| sdr-grader JSON output | [sdr-grader](https://github.com/brian-a-au/sdr-grader) |

One file works. A folder of dated snapshots of one data view or one report suite gives more. The page tells each kind of file by what is inside it, and takes the date from inside the file too, so you can name your files as you like.

Load the files of one data view or one report suite at a time. When the files are from more than one, the page stops and names the IDs it found.

## Try it

The page is at https://brian-a-au.github.io/sdr-wrapped/. To run it on your own computer, you need Node.js 26 or newer.

```bash
npm install
npm run preview
```

Open http://localhost:4173/ and find "Try with sample SDR data". Choose "CJA" or "AA". Each sample is a made-up year, for one CJA data view or one AA report suite.

## Privacy

- Your files are read in the browser tab. The page has no server, no analytics and no storage.
- The page asks no other site for anything. Its fonts are local files, and a Content Security Policy forbids every other origin. The browser tests fail on any request to another origin.
- Text from your files is shown as text and is never run.
- No ID goes on an image. Builders are shown as "Builder 1" until you turn names on.
- An image shows the name of your data view or report suite. You can change it in "Name on the cards".
- Three cards show the name of a component: the vintage award, the most complex build and the family grew. Each has a "Hide name" switch.
- The page stores none of these choices. Look at an image before you share it.

## Development

```bash
npm run dev          # dev server
npm run check:all    # every check, in order
npm run fixtures     # write the sample data again
```

`npm run check:all` runs the formatter, the type check, the linter, the unused code check, the unit tests, the build, the bundle size check, and the browser tests in Chromium, Firefox and WebKit. The first time, install the browsers with `npx playwright install`. A pre-push hook runs the same checks.

All data in `fixtures/` is synthetic. `scripts/make-fixtures.ts` writes it, along with `fixtures/expected.json`, the counts it planted. The tests check the page against that file.

See [AGENTS.md](AGENTS.md) for the rules of the code, [CHANGELOG.md](CHANGELOG.md) for changes, and [docs/RELEASING.md](docs/RELEASING.md) for how a version goes out.

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

The fonts Inter and Space Grotesk are under the SIL Open Font License 1.1. Their license files are in [public/fonts](public/fonts).

sdr-wrapped is a personal project and is not affiliated with Adobe. Adobe, Adobe Analytics and Customer Journey Analytics are trademarks of Adobe Inc.
