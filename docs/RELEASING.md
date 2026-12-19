# Releasing

[Back to the README](../README.md)

The repository went public on 2026-12-18, after the steps under "Going public". They are kept here as the record of what was checked. The owner starts every step on this page. Nobody else does, and no tool does it on its own.

## Going public

Do the steps in order. Stop at the first one that fails.

1. **Scan the whole history with gitleaks.** Scan every commit, not only the files as they are now.
   ```bash
   gitleaks git --log-opts="--all" --redact -v
   ```
2. **Check that no real snapshot, real name or real ID was ever committed.** Look through the whole history, e.g., with `git log --all --stat` and `git grep <text> $(git rev-list --all)` for the names and IDs of real data views, report suites and people. Every file in `fixtures/` must be one that `npm run fixtures` writes: run it and check that `git status` shows no change.

   **If real data was ever committed, do not switch this repository to public.** A deleted file stays in the history. Publish a fresh copy in its place: a new repository with one new first commit made from the current files, after the real data is gone from them.
3. **Check the font license files.** `public/fonts/` must hold `OFL-Inter.txt` and `OFL-SpaceGrotesk.txt` next to the two woff2 files, and a build must copy all four to `dist/fonts/`.
4. **Run every check on the commit that will go public.**
   ```bash
   npm ci
   npm run check:all
   ```
5. **Switch the repository to public.** Settings > General > Danger Zone > Change repository visibility.
6. **Set Pages to "GitHub Actions" as its source.** Settings > Pages > Build and deployment > Source. Then run the Pages workflow from the Actions tab. Its jobs run only when the repository is public.
7. **Confirm the page loads** at https://brian-a-au.github.io/sdr-wrapped/. Under "Try with sample SDR data", choose "CJA" and then "AA", and check in the browser's network panel that every request goes to brian-a-au.github.io.
8. **Turn on CodeQL and dependency review.** Settings > Code security: turn on CodeQL default setup, the dependency graph, Dependabot alerts, and secret scanning with push protection. Add the dependency review action to the CI workflow, pinned to a commit SHA.
9. **Tag v0.1.0.** See the steps below.

## Cutting a version

Only after the repository is public.

1. Choose the version. The project follows [semantic versioning](https://semver.org).
2. Open a pull request that sets `version` in `package.json` (run `npm install` so `package-lock.json` gets it too), and in `CHANGELOG.md` renames `## Unreleased` to `## X.Y.Z (YYYY-MM-DD)` with a new, empty `## Unreleased` above it.
3. Run `npm run check:all` on the last commit of the pull request, and merge it.
4. Tag the merge commit as `vX.Y.Z`, signed, and push the tag.
5. Make a GitHub release for the tag. Every tag gets one. Its title is the tag, e.g., `v0.1.2`, and its notes are the ones GitHub writes.
   ```bash
   gh release create vX.Y.Z --verify-tag --title vX.Y.Z --generate-notes
   ```
6. Check that the Pages workflow published the page, and that the page loads.
