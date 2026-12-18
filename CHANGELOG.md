# Changelog

All notable changes to sdr-wrapped are listed here. The project follows [semantic versioning](https://semver.org).

## Unreleased

### Added

- The page: a drop zone, a file picker and "Try with sample data". It lists each file it read, and says in plain words why a file was left out or not read. There are no cards yet.
- Readers for cja_auto_sdr JSON output, aa_auto_sdr snapshots and sdr-grader JSON output. Each kind is told by its shape, never by its file name. Every field is checked, and text is cut to a limit.
- A stop, with the IDs named, when the files are from more than one data view or report suite.
- Sample data: a made-up year for one CJA data view and one AA report suite, and two sdr-grader files, written by `npm run fixtures`.
- A Content Security Policy that names no other site, and local copies of the fonts Inter and Space Grotesk.
- Local checks in a pre-push hook: format, types, lint, unused code, unit tests, build, bundle size, and browser tests in Chromium, Firefox and WebKit.
