# AGENTS.md

Guidance for coding agents working in this repository. `CLAUDE.md` imports this file (`@AGENTS.md`).

## This repository is public

The repository is public, and the page is published at https://brian-a-au.github.io/sdr-wrapped/ from `main`. Every merge to `main` publishes the page again.

**Do not tag it, cut a release, or publish a package unless the owner asks for that step in so many words.** A go-ahead for one step is not a go-ahead for the next. `docs/RELEASING.md` has the steps for a version. The owner starts them, never an agent.

Everything committed here is public at once, and so is the whole history. A file that is deleted later stays in the history.

## Project overview

sdr-wrapped is a static web page. It turns SDR snapshots into shareable "year in review" cards about a team's year in Adobe Analytics (AA) or Customer Journey Analytics (CJA). There is no backend. Files are read in the browser tab and are gone on reload.

It reads the JSON output and the snapshots of aa_auto_sdr and of cja_auto_sdr, and sdr-grader JSON output. For each tool, the JSON output and the snapshot hold the same components in two shapes, except that a cja_auto_sdr snapshot has no derived fields.

The work is done in phases, one branch and one pull request each. The owner reviews and merges. Phase 1 was the skeleton, the readers and the fixtures. Phase 2 added cards 1 to 6. Phase 3 draws each card as a 1080 by 1080 image, adds the summary card, and lets the person download the images as PNG files. Phase 4 adds the two cards that compare files, the family grew and the glow-up, and what the person chooses before sharing: the year, the name on the cards, builders by name, and a switch on a card that hides a component's name. Phase 5 tried the page on real files on the owner's computer, kept outside the repository, and fixed what they showed. Phase 7 gave the page and the cards the look of design direction 2. Version 0.2.0 added six cards (favorite function, top tags, most shared, approved, busiest day and archetype), the "Copy", "Alt text" and "Share" buttons on each card, and two links to post the page on LinkedIn and on X. Version 0.3.0 added the "Time zone" select, which starts on UTC, kept a time with no zone as the file writes it, drew the year day by day on the busiest day card, and added a story shape of 1080 by 1920 for every card. Version 0.3.1 fixed what an unusual or very large file could do to the page, words on the cards that said the wrong thing, and the order of a time as written beside a time with a zone. Version 0.4.0 added a "Play" button that shows the cards one at a time, large, in a dialog called the player, with "Auto-play", and fixed the summary's "CHANGES" tile and a load that goes wrong. Version 0.5.0 kept the look of design direction 2 and changed only the page around the cards: the same two-line row under every card, buttons in two sizes, the controls in one panel with their labels above them, one style of note, a drop zone that is smaller after a load, and clearer badges in the list of files.

The plan of record and the mockup are in `docs/plans/` on the owner's computer. That folder is git-ignored on purpose. Follow the plan. If part of it looks wrong, say why before you change course.

The look follows design direction 2, "calm and data-first", which the owner chose in phase 7. Its page is `docs/plans/design/direction-2.html`, with a screenshot beside it. It takes the place of the mockup for layout and colors. The mockup still sets the wording. Where direction 2 made up a number or a word, the cards keep their own words from `src/cards/text.ts`.

## Data rules

- **Commit only synthetic data that `scripts/make-fixtures.ts` writes.** Never commit a real snapshot, a value copied from one, a real ID, or a real person's name, not even for a moment.
- **Real snapshots stay outside the repository.** `.gitignore` lists a few folder names as a second guard. Do not rely on it.
- **Nothing in `fixtures/` is written by hand.** Change the script, run `npm run fixtures`, and commit the result. A unit test fails when the files differ from what the script writes.
- **Tests check the page against `fixtures/expected.json`**, the counts the script planted. Never check a count against another count the page worked out.
- Owner names in fixtures are made up, e.g., "Ana P.". Keep them that way.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Vite dev server. It has no Content Security Policy, since Vite injects inline styles there. |
| `npm run build` | Static build into `dist/`. |
| `npm run preview` | Builds, then serves `dist/` at http://localhost:4173/. This is how to try a change before it is merged. |
| `npm run format` / `npm run format:check` | oxfmt on TypeScript files (`.oxfmtrc.json`). Never Markdown, JSON, CSS or HTML. |
| `npm run check` | TypeScript, strict, with `noUncheckedIndexedAccess` and `erasableSyntaxOnly`. |
| `npm run lint` | Oxlint with type-aware rules (`.oxlintrc.json`). An unused disable comment fails. |
| `npm run check:unused` | knip: unused exports, files and dependencies. |
| `npm test` | Vitest unit tests in `tests/unit`, run three times: in UTC, in America/Los_Angeles and in Pacific/Kiritimati, so no card can depend on the zone it runs in. The three zones are the same on every computer. |
| `npm run check:size` | Size budgets for the built page (`scripts/check-bundle-size.ts`). Build first. |
| `npm run test:e2e` | Playwright in Chromium, Firefox and WebKit, against a fresh build. The browsers run in UTC, since the sample's planted counts are in UTC. A test that needs another zone sets its own. |
| `npm run check:all` | All of the checks above, in order. |
| `npm run fixtures` | Writes `fixtures/` again. The result is the same bytes every time. |

Run `npm run check:all` before each push. The pre-push hook (`.githooks/pre-push`) runs the same eight checks in the same order and stops the push on the first failure. `npm install` sets the hook up. CI runs them again on every pull request and on `main`.

## Layout

- `src/read/`: the readers. `read-file.ts` turns the text of one file into a snapshot, a grade or a plain message. `detect.ts` tells the kind from the shape. `aa.ts`, `cja.ts` and `grader.ts` read one tool each. `aa.ts` and `cja.ts` each read the JSON output and the snapshot of their tool. `fields.ts` checks one field at a time. `build-model.ts` puts the readings into one model and stops a mixed set. `model.ts` has the types. `limits.ts` has every limit. `read-all.ts` reads the files of one load. `time.ts` reads a time from a file, and `zone.ts` turns a model time into a calendar date in a time zone. `byDate` in it orders model times by that date, then by their digits. `compare.ts` orders two texts by code unit, the same on every computer. No sort uses `localeCompare`.
- `src/page/`: the page. `describe.ts` makes the words (no DOM, unit-tested). `view.ts` draws them. `cards-view.ts` draws the card images, holds what the person chose for them, saves them as PNG files, and hands the player the cards of each draw. `player.ts` is the player: it shows the cards one at a time in a dialog, and runs auto-play. `steps.ts` decides what a key, a swipe or a tap does in the player, and holds `AUTO_MS`, how long auto-play shows a card (no DOM, unit-tested). `copy.ts` puts a card's image or its alt text on the clipboard, hands its image to the system's share sheet, and says how that went on the button and in the live region of the page, or of the player when the button is in it. `dropped.ts` walks dropped folders. `held.ts` decides what the page holds after a load (no DOM, unit-tested). `sample.ts` fetches the AA sample or the CJA sample. `zones.ts` lists the time zones the person can choose, with "UTC" first and the computer's zone second (no DOM, unit-tested).
- `src/cards/`: the cards, one file each, as pure functions with no DOM: `year-in-numbers.ts`, `busiest-month.ts`, `busiest-day.ts`, `top-builders.ts`, `vintage.ts`, `most-complex.ts`, `naming-style.ts`, `favorite-function.ts`, `top-tags.ts`, `most-shared.ts`, `approved.ts`, `family-grew.ts`, `glow-up.ts` and `archetype.ts`, each named for its card. `year-view.ts` works out what the model says about one year, cut in one zone: which snapshot the cards read, and what was created and edited. `index.ts` builds every card, and a card whose input is missing is null. `naming-rules.ts` has the rules and thresholds of the naming style card in one table, and `archetype-rules.ts` those of the archetype card. `text.ts` makes the words of each card and of the summary, in the parts an image is drawn from.
- `src/render/`: the card images. `scenes.ts` lays out each card as a scene: a list of shapes and lines of text, each at its place. `layout.ts` wraps text and stacks blocks. `svg.ts` draws a scene as SVG for the page, and `canvas.ts` draws the same scene on a canvas for the PNG. `zip.ts` puts the PNG files in one archive. `scene.ts` has the types, the two shapes, the colors and the fonts.
- `scripts/`: `make-fixtures.ts` with `fixtures/` beside it, and `check-bundle-size.ts`.
- `fixtures/`: the synthetic year for one AA report suite and one CJA data view, two sdr-grader files, and `expected.json`.
- `public/fonts/`: Inter and Space Grotesk as local woff2 files (Latin subset), with their OFL license files.
- `tests/unit/` and `tests/e2e/`.

## Rules

### Reading files

- **A file is untrusted.** Tell its kind from its shape, never from its name. Check the type of every field. Cut every text to a limit from `limits.ts`. An ID over its limit makes the file bad, since a cut ID could match another. A list over `MAX_ENTRIES` makes the file bad, whether the file writes it as a list or as text.
- **Never spread a list whose length a file sets into a call**, e.g., `Math.max(...scores)`, since a very large list throws. Walk it and keep the result, as `src/cards/archetype.ts` does for the highest score.
- **A reader never throws.** A bad file becomes a plain message that says what is wrong and where, e.g., `segments.segments[0].segment_id is missing.` Add a unit test for each new message.
- **Take the time from inside the file**, never from its name or its date on disk.
- **A time with no zone stays as the file writes it.** A time with a zone the page knows becomes a moment, an ISO text in UTC that ends in "Z". A time with no zone, a date alone, or a time with a zone name the page does not know becomes the same ISO text with no "Z", and the page never moves it to another zone. Only `src/read/time.ts` and `src/read/zone.ts` give a model time to `new Date` or `Date.parse`. `localDate` in `src/read/zone.ts` turns a model time into a calendar date in a zone.
- **One implementation per load.** Files from more than one report suite or data view stop the page with the IDs named. Do not weaken this. The one exception is the page's own sample: files of the person's own from another implementation take its place (`src/page/held.ts`).
- **A load that fails is not held.** `main.ts` holds the new files only once they are shown. When drawing the cards throws, `showCards` puts the cards and the choices back as they were.
- **Show text from a file as text.** Use `textContent`. Lint bans `innerHTML`, `outerHTML` and `insertAdjacentHTML`.

### Cards

- **A card is a pure function of the model, the year and the zone.** The same files, year and zone give the same card on every computer, so break a tie by name. A card with no input is null, and the page leaves it out. Every card cuts days, months and years with `localDate` in the zone it is given. A time the file gives no zone for stays on its own day in every zone. Only the page reads the computer's zone, once, to put it second in the "Time zone" select's list, and it gives the cards only a zone from that list. A card that shows a day ends its footnote "Days in <zone>.", or "Days in <zone> or as written." when a time behind a day it shows is as written. A footnote takes up to four lines, so this sentence is whole with a zone of 30 characters. The card works that out, not `text.ts`.
- **Celebrate, never shame.** Say what a number counts. Never call a component unused: the files cannot show that.
- **Only segments and calculated metrics carry dates**, and in AA files only segments do. The words of a card name the families it counted.
- **A family with no created dates cannot tell a creation from an edit.** aa_auto_sdr files often give only modified dates. Your year in numbers then shows one number, "created or edited", and says the files give no created dates.
- **An empty list is not a count of zero.** A file can be made without segments, calculated metrics or derived fields. Compare two snapshots only when both have the family.
- **A component name goes on the vintage, most complex, most shared and family grew cards only, and a tag on the top tags card only.** Each of them has a switch that hides it (`CARDS_WITH_NAMES`). Hidden, the tags read "Tag 1", "Tag 2" and "Tag 3", and the counts stay. The examples on the naming style card are made up.
- **A function's name is cja_auto_sdr's word, not the person's**, so the favorite function card has no switch. It counts only the families that list a function, and names only those. AA files list no functions, so the card is CJA only.
- **The favorite function and top tags cards read one snapshot**, the one the cards of the year read. A component counts once for each function or tag it has. A tag keeps its letter case, so "KPI" and "kpi" are two tags. The reader trims the outer spaces of every tag.
- **The most shared and approved cards read the same snapshot, and only CJA files give their input.** AA files say neither, so both cards are null for AA. Most shared shows how many people or groups a component is shared with, and never who. Approved counts only the components whose file says yes or no, and a year with nothing approved has no card: it never points at what was not approved.
- **The busiest day counts the same times as the busiest month**, so the two cards never disagree. A day and a weekday are taken in the zone the person chose, and the card never shows a time of day. A level day goes to the earlier one, and a level weekday to the first from Monday. A busiest day of one change is no busiest day, so the card is null. Its grid of the year day by day counts the same times. The grid's last known day is the day of the snapshot the cards read, or of a later counted change when a time as written falls after it. A day after it is left blank, never drawn as a day with none, and the shade of a day is a level of four by its share of the busiest day.
- **The archetype is one label for the year, by the first rule in `ARCHETYPE_RULES` that holds**, and the card holds the numbers that rule read. It is null when no snapshot was taken in or after the year, and when the snapshot holds no component. The keeper is given only for a year with a snapshot of its own: for a year read from a later snapshot, only the other four labels can be given, and with none of them the card is null. The architect reads every component of the year's snapshot, whenever it was built, so its score can be above the most complex card's, and its words say so. The collaborator counts owners and never names them. With no created dates, the collaborator and the builder do not apply, and the refiner reads "created or edited". No label is a naming style label, no sentence compares the person with anyone, and a count of none is left out.
- **A first and a last of snapshots or grades whose day, month or year is shown are taken in the order of `byDate` in `src/read/zone.ts`**: by their date in the zone, then by their digits. So is the snapshot the cards read. The model orders them by their digits alone, which can put a time as written and a moment a few hours apart the wrong way round in a zone.
- **The family grew compares the first and the last snapshot of the year by ID**, with the family as part of the key.
- **The glow-up compares two grades only when their rubric pack and version match**, and only shows a rise. It says "by sdr-grader's rubric" and names the pack version. A finding's ID never goes on a card.
- **One snapshot can have grades from more than one rubric pack.** The model keeps one grade for each pack and version at each time. The glow-up takes the pack with the latest grade, the first by name when two are level, and names the pack when there is more than one.
- **The summary's footnote says where its tiles are from**: "From 2 snapshots." for snapshots taken in the year, "From a later snapshot." for a year read from a snapshot taken after it, and its grades only when no snapshot was taken in or after the year.
- **Change a naming label's threshold in `NAMING_RULES`**, and keep a unit test for each label.
- **Change an archetype's threshold in `ARCHETYPE_RULES`**, and keep a unit test for each label.

### Card images

- **One scene, drawn twice.** The SVG on the page and the PNG file come from the same list of shapes and text, so the download is the image that was shown. Change a card's look in `scenes.ts`, never in `svg.ts` or `canvas.ts`.
- **A card is 1080 by 1080, or, in the story shape, 1080 by 1920, from one layout.** A story is the same card set 420 pixels lower on a taller ground in the card's own color. The layout takes its top from the shape in `scene` in `scenes.ts`, and `svg.ts` and `canvas.ts` take the size from the scene. No item is added above or below the card.
- **A scene chooses no word and works out no number.** It takes the words from `src/cards/text.ts` as they are.
- **Text never leaves the image.** Text that is too long is made smaller, then cut with three dots. Each text item carries the width the layout measured, and the SVG sets `textLength` to it, so no browser draws a line wider than the PNG has it. A unit test checks every scene with very long words, and a browser test checks the sample with the real fonts against each card's margin.
- **All text has a contrast of 4.5 to 1 or more.** A unit test checks every text against the color under it.
- **The PNG is drawn on a canvas from the scene.** The page loads no image for it, so the Content Security Policy needs no `blob:` or `data:` source. Keep it that way.
- **A file name holds the year, the card and the shape**, and nothing from the files. A story's name ends in "-story.png".
- **A copied image and a shared image are the PNG that the download saves.** They all take it from `pngBytes` in `cards-view.ts`, as the archive does, and it keeps a card's bytes for one draw only. A copy or a share whose PNG is made after the cards were drawn again hands over nothing, since the image shown now may differ, e.g., with a name hidden. The alt text is made in `describe.ts` from the same card words that the image draws, and the busiest day's line that says what its squares show, so a hidden name stays hidden, and a unit test checks that it says every line that `linesOf` gives. The page never reads the clipboard. A share hands over the PNG file only, with no text, title or address.

### Player

- **The player is a `<dialog>` opened with `showModal()`, and its name is "the player".** "Story" is a shape of the image, so never call the player a story. The dialog keeps the focus inside it while it is open, and the page behind does not scroll (`is-playing` on `<html>`).
- **A card in the player is drawn by `drawCard` in `cards-view.ts`, from the same words and the same `Drawn` as on the page.** Its ids start with "player-", so no id is in the document twice. Its PNG, copy, share and alt text are the page's, and its hide switch holds the same choice, so a name hidden in one place is hidden in the other. Never make a second copy of a card's words, ids or PNG logic.
- **`player.ts` knows nothing about cards, and `steps.ts` decides what a key, a swipe or a tap does.** After every draw, `cards-view.ts` hands the player each card's name and a function that draws it (`setPlayerCards`). `steps.ts` has no DOM, so unit tests check every key, every gesture and both ends of the list. The player holds one card at a time, and none while it is shut. The list does not wrap.
- **Space moves only when the focus is not on a button.** On a button, Space presses that button, and the card stays. The left and right arrow keys move wherever the focus is. A key with Alt, Control or Meta is left alone.
- **One swipe or one tap on the image is one move, and presses nothing else.** Only a pointer that goes down on the image is followed. A swipe moves when the pointer comes up. A tap moves on the click that follows it on the image, while the card is still there, since a touch sends its click after the pointer comes up and would press a button of the next card. No click is ever held back, so a button pressed right after a move works. A card shown in any way forgets a press that was on the card before. A press on the image takes no focus and selects no text.
- **"Previous" and "Next" stay focusable at an end.** They are marked `aria-disabled`, and a press does nothing, so a key held on one never sends the focus, and the key, to another control. When a move takes away the card whose button had the focus, or "Replay" or "Download all as PNG" of the last card, the focus goes to "Next".
- **Auto-play is off each time the player opens, and it is one timer of `AUTO_MS`.** `stopAuto` is the one function that turns it off, and every way it ends calls it: a move by hand, a press of a button of the card, "Auto-play" pressed again, "Replay", "Download all as PNG" on the last card, the end of the last card's time, the close, and a hidden tab. A card drawn again starts its time again, with no second timer.
- **The rail's fill is a CSS animation as long as `AUTO_MS`.** A unit test (`tests/unit/steps.test.ts`) checks the length in `src/styles.css` against it, so change both together.
- **With reduced motion, nothing in the player moves or fades.** The segment of the card shown is full at once. Auto-play still changes the card.
- **Closing empties the stage, the rail, the count and the status, and puts the focus on "Play".** Escape, "Close" and a click on the dark ground all end in the dialog's `close` handler. A click on the ground closes only when the press started there too, so a text selection dragged out of the frame does not close it.
- **"Download all as PNG" on the last card closes the player, puts the focus on "Play", and clicks the page's own button**, so there is one way to make the archive, and the page's status says how it went.
- **Nothing in the player is stored.** Of the person's computer it reads only `document.visibilityState` and, through CSS, the reduced-motion setting.
- **The player's look changes by classes.** No inline style: the rail, its fill and the end buttons change by classes and the `hidden` attribute, and their look is in `src/styles.css`.

### Page look

- **Every card's row is the same two lines.** Line one is the card's name, cut with three dots when it is too long, and the hide button where the card has one. Line two is the other buttons at equal widths, two by two when the row is under 331 pixels wide, too narrow for four of them with the longest label, "Not shared" (a flex basis in `.card-buttons` that is a half under 331 and a quarter from 331), and no label wraps or is cut, so a row keeps its height when a label changes. Line one is as high as a small button, so the rows of a grid line up with a hide button or without (`.card-bar` in `src/styles.css`). The player shows the same row, on one line in a window with little height: there the buttons never wrap (`flex-wrap: nowrap`), whatever the row's width, so the image keeps its room. Use no container query on a card: Safari then moves the page when the cards are drawn again, e.g., on a change of year or a hide button.
- **The hide button stays right after the card's name in the document**, and "Copy", "Alt text", "Share" and "PNG" follow it in `.card-buttons`, so the Tab order is that of 0.4.0. `drawCard` in `cards-view.ts` builds the row. Keep the card's buttons in this order in the document, never moved with CSS `order`.
- **Every control's label is above it**, in one panel (`.controls`). "People" above the names switch is plain text and no part of the switch's name, which stays "Show names". A rule in the stylesheet, `.control:has(> [hidden])`, hides "People" with the switch, so no script hides it. With no switch, `.controls-grid:has(> .control > [hidden])` gives the grid four columns on a wide window, or "Name on the cards" its whole line at 900 pixels wide or less, so no hole is left.
- **Buttons come in two sizes.** `.button` is the regular one, 44 high, for the main buttons of the page and the player. `.button-small` is the small one, 32 high, for a card's buttons and the lesser ones. Both are outline by default, and `.button-solid` is for the one main action of a group. "Start over" is a link-styled button, `.button-link`.
- **A hide button has four looks a person can tell apart, and one that is on is the only dark one.** Off is an outline, and light (`--chip`) under the pointer. On is the ink ground with white text, and `--text-soft` under the pointer. `.button-small[aria-pressed="false"]:hover` has the same specificity as `.button:hover:not(…)`, so it must stay after it in `src/styles.css`. `look.spec.ts` checks the four apart, on the page and in the player.
- **A note has one style**: one size and one color, from one rule in `src/styles.css` that lists every note. A new note joins that rule.
- **The drop zone is smaller after a load by `is-loaded` on the page, and by rules in the stylesheet only.** `view.ts` sets `is-loaded` when the files are shown. No script hides or moves a part of the drop zone, so "Start over" brings it back as it was.
- **A file that was not read is easy to spot and no alarm.** Its row has a soft coral ground and a left edge, with its words in the usual colors, and the message that stops a mixed set has the same look.
- **After a load that is shown, the page is at its top, with the focus on its heading.** What was loaded is above the drop zone, so the browser would keep the pressed button in view and leave the person at the foot. `toTop` in `src/main.ts` jumps to the top at once, with no animation, and focuses the `h1`, which has `tabindex="-1"`: it is no Tab stop, and the next Tab is the first control of what was loaded, "Year" when there are cards and "What was read" when there are none, e.g., after a mixed set. It runs in the `finally` of `add`, before `setBusy`, only when the cards or the message of a mixed set were shown, so it can never turn a load that was shown into "Something went wrong", and `setBusy` gives no focus back, since the heading has it. It never runs after a load that finds nothing or goes wrong. The page sets no smooth scrolling, so `scrollTo(0, 0)` is a jump. The heading's ring is the page's own, drawn only for `:focus-visible`, so a click shows none. Nothing else puts the page at its top or the focus on the heading. From the middle of the page, drawing the cards again leaves `scrollY` as it was, on a change of a control, on a card's button, and with the player opened and shut. A page that gets shorter, e.g., on a change to the square shape, with "What was read" shut, or on "Start over", ends at its new foot, as any page does. `tests/e2e/top.spec.ts` checks it in the three browsers.
- **`tests/e2e/look.spec.ts` and `tests/unit/page-colors.test.ts` hold these rules.** The first checks in a browser the rows, the controls, the notes, the hide button's four looks, the drop zone before and after a load and under dragged files, "Choose files" after a load, the badges, and the Tab order of the controls, of the drop zone, and of a card's row on the page and in the player. The second checks the contrast of the page's pairs of colors, text at 4.5 to 1 and a control's border at 3 to 1, so a new pair goes in it.

### Privacy and security

- **No backend, no telemetry, no storage, and no request to another origin.** Every browser test imports `test` and `expect` from `tests/e2e/helpers/test.ts`, which fails the test on a request to another origin, a Content Security Policy violation, or an error in the page.
- **The build adds a Content Security Policy** (`vite.config.ts`). Never add another origin, `'unsafe-inline'` or `'unsafe-eval'`. Widen a directive only when a browser test shows the page needs it, and write the reason next to the policy.
- **No inline styles and no inline scripts.** Styles go in `src/styles.css`.
- **The link preview tags in `index.html` name only the page's own site.** A chat app or a social site fetches `public/social-preview.png` for a link. The page never loads it. A unit test checks the addresses.
- **Besides "GitHub" in the header, which links to this repository, the page has two links to other sites: "Post a link on LinkedIn" and "Post a link on X".** These two are fixed text in `index.html`, next to "Download all as PNG". Each carries the page's own address and nothing else: nothing from a file, and nothing the person chose. No script builds, changes or reads them. Nothing is sent unless the person clicks one, and then the browser opens the site in a new tab with no referrer. The page never fetches, preloads or prefetches either address. A unit test allows exactly these three addresses, and a browser test checks the two without clicking.
- **Fonts are local files.** Never link to Google Fonts or any other site. Keep each font's license file next to it.
- **No IDs on any card, and people's names off by default.** The only place an ID is shown is the message that stops a mixed set. An AA owner is a number, so it is never shown, even with names on. A component's name and a tag are shown by default, each with a switch on its card that hides it (the rule under "Cards" lists which cards).
- **The time zone starts on UTC.** A card that shows a day names the zone in its footnote, so a card that started on the computer's zone would hint at where the person is without their choosing it. The computer's zone is second in the list, one choice away.
- **Nothing the person chooses is stored.** The year, the time zone, the shape, the name on the cards and the name switches live in page memory. They are forgotten on reload, on "Start over", and when another implementation is loaded, so people's names are off again, the zone is back on UTC and the shape on the square. The zone is never sent anywhere. The player's "Auto-play" is not kept either: it is off each time the player opens.
- **Keep Vite `base` as `./`**, so one build works at `/` and under `/sdr-wrapped/`.
- **Pin every GitHub Action to a commit SHA**, with the version in a comment. A unit test checks this, and that every job in `pages.yml` runs only when the repository is public.

### Writing

- Plain words and short sentences in docs, comments and messages.
- Write "e.g.," with a comma after it.
- UI text in sentence case. Never "successfully" or "please".
- Match design direction 2 for layout and colors, and the mockup for wording.

### Git and GitHub

- Use only the `brian-a-au` GitHub account. The git settings for it are in this repository's `.git/config`, never in the global config. Commits are signed.
- **Never add AI attribution of any kind**: no `Co-Authored-By` trailer, no "Generated with" line, nothing in commits, pull requests, code, docs or the README.
- `main` takes pull requests only, squash merged. One branch and one pull request for each phase.
- Dependabot follows version 1 of the standard in `brian-a-au/bau-claude-skills` (`.github/dependabot.yml`). The owner merges every update.
