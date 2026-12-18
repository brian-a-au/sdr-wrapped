# Changelog

All notable changes to sdr-wrapped are listed here. The project follows [semantic versioning](https://semver.org).

## Unreleased

### Added

- The page: a drop zone, a file picker, and "Try with sample SDR data" with a CJA and an AA sample. It lists each file it read, and says in plain words why a file was left out or not read.
- Six cards: your year in numbers, busiest month, top builders, vintage award, most complex and your naming style. One snapshot is enough for them. Builders are shown as "Builder 1" unless you turn names on, and no ID is shown.
- Each card as a square image of 1080 by 1080, in the mockup's four colors, with a "PNG" button to download it. "Download all as PNG" saves every image in one zip file.
- A summary card with one tile for each of up to six cards.
- Two cards that compare files. "The family grew" counts the dimensions and metrics added and removed between the first and the last snapshot of the year. "Glow-up" shows the first and the last sdr-grader grade of the year, when both use one rubric pack and version and the score rose.
- Choices before sharing: the year, the name on the cards, a switch that shows builders by name, and a "Hide name" switch on each card that shows the name of a component. Names are off until you turn them on, and no choice is stored.
- The naming style card gives one of six labels: Librarian, Purist, Chaotic Neutral, Version Collector, Minimalist or Easygoing.
- Readers for cja_auto_sdr JSON output, aa_auto_sdr snapshots and JSON output, and sdr-grader JSON output. Each kind is told by its shape, never by its file name. Every field is checked, and text is cut to a limit. The CJA reader also takes the functions a component uses and the metrics a calculated metric is made of.
- A stop, with the IDs named, when the files are from more than one data view or report suite.
- Sample data: a made-up year for one CJA data view and one AA report suite, and two sdr-grader files, written by `npm run fixtures`.
- A Content Security Policy that names no other site, and local copies of the fonts Inter and Space Grotesk.
- Local checks in a pre-push hook: format, types, lint, unused code, unit tests, build, bundle size, and browser tests in Chromium, Firefox and WebKit.
- The page reads the JSON output of aa_auto_sdr (`--format json`) as well as its snapshots. Both give the same report suite.

### Fixed

- Files with modified dates and no created dates, as aa_auto_sdr often writes them, no longer count every change as an edit. Your year in numbers shows one "created or edited" number for them and says why.
- Grades of one snapshot by two rubric packs are both kept. Before, the second was left out as a copy. The glow-up picks its pack the same way whatever the order of the files, and names the pack when there is more than one.
- In WebKit, a letter-spaced name at the top of a card could reach past the card's margin. Every line is now drawn at the width the layout measured.
- The "GitHub" link at the top of the page goes to this repository, not to the owner's profile.
