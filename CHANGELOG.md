# Changelog

All notable changes to sdr-wrapped are listed here. The project follows [semantic versioning](https://semver.org).

## Unreleased

## 1.0.2 (2026-12-25)

### Changed

- The page is faster, with the same cards. With twelve large files, a load takes about half the time, and a letter typed in "Name on the cards" about a tenth. The files of a sample are fetched at once and not one after another, which counts most on a slow connection.

### Fixed

- "How it works" and "Privacy" at the top of the page mark the place they go to. Before, a click seemed to do nothing on a window as high as the page, since there was nothing to scroll.
- "How it works" goes to a new section that says so in three steps. Before, it went to the note about trademarks at the foot of the page.

## 1.0.1 (2026-12-21)

### Added

- "What was read" says so when an AA file has no eVars, props or custom events. Adobe leaves out what a login may not see, and aa_auto_sdr writes the file as if it were whole. The file is still read, and the cards are the same.
- The README says what access the login for aa_auto_sdr needs, and how to put a card in Photos on an iPhone or an iPad.

## 1.0.0 (2026-12-21)

The first version meant to stay as it is: the cards, the files the page reads, and what it keeps private. New cards come in a later version.

### Changed

- On a phone held sideways, the player shows the card beside its controls, as high as the window. Before, every row of controls took its height from the card, and the card was a thumbnail, e.g., 80 pixels high on a small phone.

### Added

- Browser tests on copies of an iPhone and an Android phone, upright and on their side, and of an iPad: the page is as wide as the window, the player fits it also when the device is turned, a card in the player is large, a tap saves one card or all of them, and fields and buttons are large enough.
- The README says how older files with `NaN` values are read, what the glow-up needs, and why to save files the same way each time.

No card moved.

## 0.9.1 (2026-12-21)

### Fixed

- The cards no longer show a growth that comes from the files and not from the team. One report suite can be saved whole and in part on one day, e.g., 102 components and 1,268 a few minutes apart, and the files do not say which is which. When the first and the last file of the year differ by more than double, and so do two files of one day, the family grew is left out, and your year in numbers shows no change since the first month. The glow-up does the same for grades that cover more than double the components of another of the same day.
- "What was read" says so on the smaller file, with both sizes.
- The cards read the whole file of a day also when the one saved in part is the last of it.
- Most complex says "From a later snapshot." for a year with no snapshot of its own, as the other cards that read one snapshot do.

On the samples, only the 2025 most complex card moved, for CJA.

## 0.9.0 (2026-12-21)

### Added

- Files with `NaN` or `Infinity` values, which older versions of cja_auto_sdr write, are now read, with each such value as empty. "What was read" says so on the file's row. Before, such a file had to be made again.
- The glow-up shows a rise of 5 points or more also when the letter grade stays the same, e.g., 70% to 78%. Its headline is then the percents, and it does not say the letter. A smaller rise within one letter is still no glow-up.

### Changed

- The approved card has a seal with a check mark beside its number when only one family has an approved one, so a small count no longer stands on an almost empty card.
- The two grades of the glow-up share one size, e.g., for "C" and "B+", as its two percents do.
- On a touch screen, the text of "Year", "Time zone", "Shape" and "Name on the cards" is 16 pixels, so Safari on an iPhone does not zoom in when one is tapped. A long press on a button no longer selects the text of the page.

No card of the samples moved.

## 0.8.1 (2026-12-21)

### Fixed

- The family grew has no card, and the summary has no "HELD STEADY AT" tile, for snapshots of one day that hold the same dimensions and metrics. JSON output and a snapshot saved together no longer read as a year in which nothing was added.
- The two counts on the family grew card share one size, so the words under them are in one line, e.g., for 100 and 1,268.
- The newest names on the family grew card take up to 50 letters, not 60, so names in capitals are shown whole with the page's own font.

### Added

- `fixtures/shapes/`, a small made-up year with the shapes that real files showed: calculated metrics with modified dates only, JSON output and a snapshot of one day, an owner whose name is an ID, a long tag, and a name two components share. The scene lock and the browser tests read it. The page does not.

On the samples, only the 2026 family grew card moved, for AA.

## 0.8.0 (2026-12-21)

### Changed

- No card or tile celebrates a count of none. Your year in numbers leaves out a row that counts none, and "+0 … the same number as in January", and a year with nothing to count has no card. The summary leaves out a "CREATED" or "CHANGES" tile of 0.
- Your year in numbers counts a family with modified dates only, beside one with created dates, in a row of its own, "created or edited", as the busiest month counts it. The two cards no longer disagree for CJA files whose calculated metrics have no created dates, and the footnote names that family.
- The glow-up needs a rise of the letter grade, so it no longer shows "F to F". Its bars show only the categories that rose.
- The busiest month needs two changes, as the busiest day does. It names its quietest month only when no other known month is level with it, so a quiet year no longer says "lowest in January at 0". It says "Something was launching." only for a month of more than one change.
- A mark that stands alone, e.g., the dash in "Web - EMEA", stays with the word after it, so a title no longer breaks to leave " -" at a line's end.
- A long name on top builders and top tags is tried at two smaller sizes before it is cut with three dots. Its row keeps its place.
- The family grew lists a newest name once, however many added components share it, and only as many names as its box shows whole.
- No scene of the samples moved.

## 0.7.1 (2026-12-21)

### Fixed

- "What was read" no longer counts a family that a file does not hold. A cja_auto_sdr snapshot holds no derived fields, and one saved without inventories holds no segments or calculated metrics, so its line no longer says "0 derived fields" or "0 segments". A newer file's `collected_components` list says which families it holds.
- When JSON output and a snapshot of one data view are taken on the same day, the cards read the one that holds more families. Before, a snapshot saved beside the JSON output took its place and dropped the derived fields from Favorite function and from Your archetype's count of components.
- A file with `NaN` or `Infinity` values, which older versions of cja_auto_sdr write, now says so and asks for the file to be made again with a newer version, instead of "This is not a JSON file."
- An owner whose name is an ID, e.g., the UUID of an API client, now shows as "Builder N" on Top builders and on the summary's top builder tile, also with names on.
- The vintage award of a year with no snapshot of its own now counts its years to the last day of that year, not to the later snapshot, and its footnote says "From a later snapshot.", as the other single-snapshot cards do.
- On the samples, only the 2025 vintage award moved, for AA and CJA. No 2026 card image changed.

## 0.7.0 (2026-12-21)

### Changed

- Every single-snapshot card now ends its footnote with `"From a later snapshot."` when a year has no snapshot of its own and is read from the first snapshot taken after it: Your naming style, Favorite function, Top tags, Most shared, Approved, and Your archetype join Summary, Your year in numbers, and Top builders.
- When "The builder" has no edits, or "The refiner" has no creations (or files give no created dates), Your archetype now shows `"active month this year"` or `"active months this year"` (counted from the same change times as Busiest month) as its second stat so all five archetype cards carry two balanced stats.
- On the samples, only the 2025 single-snapshot cards changed (naming-style, favorite-function, top-tags, most-shared, approved, and archetype for CJA; naming-style, top-tags, and archetype for AA). No 2026 card image changed.

## 0.6.4 (2026-12-21)

### Fixed

- Numbers in a stat row (e.g., Approved's family counts, Your naming style's stats, and Your archetype's stats) now share one font size across the row, so a wide number beside a short one is no longer drawn smaller than its neighbour.
- A single word wider than a line now ends each broken piece with a hyphen when it fits, instead of breaking mid-word with no mark.
- Clamping text that has a short word before a long word now pulls letters from the next line before the ellipsis instead of cutting right after the short word (e.g., `"Short…"`).
- No sample card image changed.

## 0.6.3 (2026-12-20)

### Fixed

- In a forced colors mode, e.g., Windows high contrast, a pressed switch's knob now takes the system's highlight text color so it stands out against its highlighted track, the player dialog and its progress rail keep a border and visible fill (and stay full at once with reduced motion), and the "Your files stay here" panel keeps a border, its heading bar, and its bullets.
- "Your cards" and "What was read" are now two separate section landmarks for screen readers. Before, the outer loaded container labelled the controls, the cards, and the file list together as "What was read".
- `.gitattributes` now pins `tests/unit/scene-lock.json` to LF line endings so a Windows checkout with `core.autocrlf` does not fail the byte-exact scene lock check.
- `tests/unit/render-scenes.test.ts` now runs `checkScene` with the measure each test uses (including `narrow` and `wide`), and replaces three `approved` stress entries whose word combinations `approvedWords` cannot produce.
- `tests/e2e/cards.spec.ts` now escapes tag names before building its whole-word regex.
- `docs/images/player.gif` was re-recorded without the focus ring on "Next" and reduced from 442 kB to 374 kB.
- No card image changed.

## 0.6.2 (2026-12-20)

### Fixed

- For a year with no snapshot of its own, read from the first snapshot taken after it, Top builders' footnote now ends "From a later snapshot.", e.g., "Segments and calculated metrics by owner. Names hidden. From a later snapshot.", as the summary and Your year in numbers already say. Its lead stays as it was.
- When none of the approved ones was created or edited in the year, Approved now says "All of them held steady this year, with no edits.", or "It held steady this year, with no edits." for one. Before, the card showed only its number and headline. It says so only when the year has a snapshot of its own and, for every approved one, the newest modified date in any snapshot, also one taken after the year, is from before the year. Otherwise the line is left out, as before.
- Approved's footnote names only the families with an approved one, as its headline does, e.g., "Segments, by approval, from cja_auto_sdr.". Before, it named every family whose file says yes or no, and so pointed at a family with none approved.
- On the samples, only Top builders for 2025 changed. No other card changed, and neither did the summary.

## 0.6.1 (2026-12-20)

### Fixed

- In a forced colors mode, e.g., Windows high contrast, each badge in the list of files shows its dot, in the color of its word. Before, the dot took the color of its pill and could not be seen.
- After a load, the drop zone's dashed line is the same color as before a load. Before, it turned lighter, and was hard to see against the zone's own ground.
- No card image changed.

## 0.6.0 (2026-12-20)

### Changed

- Top builders shows up to five people, in place of three, and its lead counts the team, e.g., "8 people created 148 segments and calculated metrics this year." With names off, the rows read "Builder 1" to "Builder 5". Four or five rows are a little smaller than three. The lead counts only what has an owner, so its number can be lower than on Your year in numbers.
- Top tags shows up to five tags, in place of three, and its lead counts the tags, e.g., "218 components carry 10 different tags." With one tag, the lead still says how many components have a tag. With "Hide tags" pressed, the rows read "Tag 1" to "Tag 5", and the lead stays.
- Favorite function shows the favorite and four more functions, in place of two. The favorite is on one line, at the largest size that fits. A name too long for one line at the smallest size takes two lines. When the two lines need more room than the card has, the line under the name is set smaller first, then the space between the parts of the card goes down, and every row stays. A name that two lines do not hold is cut with three dots at the end of the second line. With still no room, it is cut on one line. The line under it says how many functions are in use when there is more than one, e.g., "In 96 calculated metrics. One of 14 functions in use."
- Approved no longer shows "187 of 618" and its bar. Under the number and its headline, it shows each family's count side by side, e.g., "112 segments" and "75 calculated metrics", when two families have an approved one. Then it says how many of the approved ones were created or edited in the year, e.g., "150 of them were created or edited this year.", or "It was created or edited this year." when the one approved was, and leaves the line out when there are none. Its headline names only the families with an approved one.
- Your archetype shows all five labels as a row of chips, with the year's label lit: "The architect", "The collaborator", "The builder", "The refiner" and "The keeper". An AA card shows all five too. The numbers its label read are larger, and the label may be set smaller to make room. The alt text adds "One of five archetypes: the architect, the collaborator, the builder, the refiner and the keeper."
- The alt text of these five cards says each new line, in the order the image draws it.
- The CJA sample's approvals were planted again for each family, so its 2025 approved card reads 163 where 0.5.0 read 156. Its 2026 card still reads 187.
- No other card changed, and neither did the summary.

### Fixed

- The line under the favorite function now names only the families the favorite is in, each with its count. Before, it named every family that lists a function, e.g., "In 96 calculated metrics and derived fields." for a favorite that is in no derived field.

## 0.5.0 (2026-12-19)

### Changed

- Under every card, the row is the same two lines: the card's name, with "Hide name" or "Hide tags" at its right on the cards that have one, then "Copy", "Alt text", "Share" and "PNG" at equal widths, two by two on a card too narrow for four side by side. A name too long for its line is cut with three dots. Cards side by side have their rows in line. The player shows the same row, on one line in a window with little height, e.g., a phone held sideways.
- A pressed "Hide name" or "Hide tags" is dark with light text. One not pressed turns light grey under the pointer, so only a pressed one is dark, and you can see at a glance that the name or the tags are hidden.
- Buttons come in two sizes: a regular one for the main buttons of the page and the player, and a small one for the buttons of a card and the lesser ones, e.g., "AA", "CJA" and "Close".
- The controls are in one panel, each with its label above it. The names switch has a label, "People". On a phone, "Year" and "Time zone" share a line, and so do "Play" and "Download all as PNG".
- The small notes on the page, e.g., the line under "Your cards" and the line about the time zone, have one size and one color.
- Before a load, the drop zone is centered, on a ground a little deeper than the page. After a load it is smaller: its paragraph is not shown, and "Choose files" is an outline button. Under dragged files its ground is a little deeper still.
- "What was read" is no longer in a box. It has a line above it, its title is in the heading font, and "Start over" is at its right.
- In the list of files, each badge is white or grey with a colored dot, e.g., "Read" with a lime dot, in place of a lime badge. A file that was not read has a soft coral row. The message that stops a load of files from more than one implementation has the same look.
- On the dark panel, the heading "Your files stay here" is light, with a short lime bar above it, in place of lime text.
- No card image changed, and no word of the page changed besides the new "People".

### Fixed

- After a load, the page is now at its top, with the focus on its heading, so the status, the controls and the cards are in view, and the next Tab is the first control of what was loaded: "Year", or "What was read" when there are no cards. Before, it was left at its foot, on the button you pressed, under everything the load had shown. A message about files from more than one implementation is in view at the top too.

## 0.4.0 (2026-12-19)

### Added

- A "Play" button next to "Download all as PNG" shows your cards one at a time, large, in a player over the page, with the summary last. A rail on top and a count, e.g., "4 of 15", say where you are.
- In the player, "Previous" and "Next" and the left and right arrow keys move between the cards, and Space shows the next. Space moves only when the focus is not on a button. On a button, it presses that button.
- A swipe to the left on the image shows the next card, and a swipe to the right the card before. A tap on the right half of the image shows the next card, and a tap on the left half the card before. Both work with a finger or a mouse.
- Escape, "Close" or a click on the dark ground around the player closes it.
- An "Auto-play" switch shows each card for six seconds, while its part of the rail fills, then the next. It is off each time the player opens.
- "Auto-play" turns off after the last card's six seconds, on a move by hand, on a press of a card's button, on "Replay", when the player closes, and when the tab is hidden.
- The last card has "Replay", which goes back to the first card, and "Download all as PNG", which closes the player and saves every image in one zip file, as the button on the page does.
- Each card in the player has its usual buttons: "Hide name" or "Hide tags", "Copy", "Alt text", "Share" and "PNG". They hand over the same PNG as on the page. A name or tags hidden in the player are hidden on the page too, and the other way round.
- The image in the player is in the shape chosen on the page, square or story, and it fits in the browser window.
- With reduced motion set on your computer, the rail does not fill by degrees: the part for the card shown is full at once. "Auto-play" still changes the card every six seconds.
- Nothing you do in the player is stored, "Auto-play" included.

### Fixed

- When the files give no created dates, the summary's "CHANGES" tile now says "created or edited", as the busiest month tile beside it does, and names the family only for segments alone, e.g., "segments, created or edited". Before, it named every family counted, and that longer line did not always fit the tile.
- After a load that goes wrong, the status now says "Something went wrong while reading. Try again, or reload the page." Before, it told you to reload the page, which is no longer needed and loses what was loaded.
- A first load that goes wrong no longer leaves an empty "What was read" section and the page's heading made smaller. A load that goes wrong now leaves the page as it was, and a message about files from more than one implementation stays.

## 0.3.1 (2026-12-19)

### Fixed

- A date alone with a short word after it that the page does not know as a time zone, e.g., "2026-03-28 notes" or "2026-03-28 JST", is no longer read as a date. A component's date written so is counted with the dates that could not be read. A file whose own time is written so, with no other time the page can read, is not read: it "has no time this page can read". A date alone with a zone the page knows, e.g., "2026-03-28 UTC", is read as before.
- A list of tags, functions or metric references now has the same limit as any other list, whether the file writes it as a list or as text: more than 50,000 entries makes the file bad, with a message that says where. Before, these lists had no limit, written either way, and a very long text could slow the page down.
- A share count that is not a whole number of 0 or more, e.g., 3.5, now makes the file bad, with a message that says where, in place of "Shared with 3.5 people or groups." A count written as 3.0 is read as 3.
- The summary's footnote now says where its tiles are from: "From 2 snapshots." when snapshots were taken in the year, and "From a later snapshot." when the year is read from a snapshot taken after it. It says "From 2 grades." only when no snapshot was taken in the year or after it. Before, it could say "From 2 grades." or nothing for a year with snapshots.
- When the files give no created dates, the busiest month now says "created or edited", e.g., "5 segments created or edited", as the busiest day and your year in numbers do, and its tile on the summary says "5 created or edited". Before, they said "creates and edits".
- A snapshot whose time has no zone and one with a zone, a few hours apart, no longer make a range run backwards in a zone where they fall on two days, e.g., "2 snapshots, Jul to Jun" or "60% in July, 80% in June." The chip, the family grew, your year in numbers and the glow-up take the first and the last by their days in the zone, and the cards read the last snapshot by day. The list of files is now in that order too.
- The line under "Your cards" no longer says "and a summary" when there is no summary card, e.g., "2 cards for 2026."
- The busiest day's footnote no longer says "or as written" when the day the files end comes from a change with a zone, after a snapshot whose time is as written. The busiest month's lowest month now counts the same months as the busiest day's squares.
- A very large snapshot, with many scored segments, calculated metrics or derived fields, no longer stops the cards with "Something went wrong while reading".
- A load that goes wrong no longer keeps its files, so the next load works without "Start over". When it goes wrong while the cards are drawn, the cards and your choices stay on what was loaded before, and a later change of the time zone, the year or the name, and "Download all", show those cards.

## 0.3.0 (2026-12-19)

### Added

- A "Time zone" select next to the year. It starts on UTC, so the cards are cut in UTC as before unless you choose another zone. Your computer's zone is second in the list. The cards, the years offered, the list of files and the snapshot chip take days, months and years in the zone chosen. The zone is not stored or sent anywhere, and it is forgotten with the other choices.
- A "Shape" select next to the time zone. It starts on "Square, 1080 × 1080". "Story, 1080 × 1920" draws every card for a phone story: the same card on a taller ground in its own color. "PNG", "Copy", "Share" and "Download all" then hand over the story images, with names that end in "-story.png". The shape is not stored, and it is forgotten with the other choices.
- The busiest day card shows the year day by day: one small square for each day, brighter for a day with more creates and edits. Days after the files end are left blank. The card's alt text and its words for a screen reader say what the squares show, and the day the files end.

### Changed

- A time the file gives no zone for is now kept as the file writes it, not read as UTC, and it stays on its own day in every zone. This is a time with no zone, a date alone, or a time with a zone name the page does not know. The note on such a zone name now says the time "is used as the file writes it" in place of "was read as UTC".
- More cards name the zone of the days they show in their footnote: the vintage award, the family grew when both its snapshots are in one month, and the glow-up when its two grades are on two days of one month. The busiest day already did. The footnote reads "Days in <zone>.", or "Days in <zone> or as written." when a day behind the card is as the file writes it.

## 0.2.0 (2026-12-19)

### Added

- A favorite function card: the three functions used by the most calculated metrics, segments and derived fields, with how many use each. It is for CJA, since only cja_auto_sdr files list functions.
- A top tags card: the three tags on the most dimensions, metrics, segments and calculated metrics, with how many components carry each, and how many have a tag at all. A "Hide tags" switch shows them as "Tag 1" to "Tag 3".
- A most shared card: the segment or calculated metric shared with the most people or groups, with that count, and how many are shared with others. It never says who. A "Hide name" switch hides the name. It is for CJA, since only cja_auto_sdr files give the count.
- An approved card: how many segments and calculated metrics are approved, out of those whose file says yes or no, with a bar. A year with nothing approved has no card. It is for CJA, since only cja_auto_sdr files say.
- A busiest day card: the day with the most creates and edits of segments and calculated metrics, with its weekday and count, and the weekday with the most over the year. Days are taken in UTC. It comes right after the busiest month.
- An archetype card, the last card: one label for the year, the architect, the collaborator, the builder, the refiner or the keeper, with one sentence that says why and the numbers its rule read. The architect is for CJA only.
- A "Copy" button on each card puts its image on the clipboard, the same PNG that the "PNG" button saves. It reads "Copied" for about two seconds, or "Not copied" when the copy fails. A browser that cannot copy an image does not show it.
- An "Alt text" button on each card copies its words as one short paragraph to paste as the image's alt text. It reads "Copied", or "Not copied" when the copy fails. With a name or tags hidden on the card, the text hides them too.
- A "Share" button on each card hands its PNG, the same one the "PNG" button saves, to the system's share sheet, with no words of its own. It reads "Not shared" for about two seconds when the share fails. A browser that cannot share a PNG file does not show it.
- Two links next to "Download all as PNG", "Post a link on LinkedIn" and "Post a link on X", open each site with a link to the page. They carry the page's own address and nothing else, and nothing is sent unless the person clicks one.

### Changed

- The page's privacy line now reads "People's names off by default". A component's name and a tag are shown, each with a switch on its card that hides it, so "Names off by default" was not true of them.

### Fixed

- The busiest month card's footnote no longer says "by created and modified dates" when the files give no created dates. It now says "by modified dates" and that the files give no created dates.

## 0.1.2 (2026-12-19)

### Changed

- The page, its messages and the docs now name AA before CJA, as the line under the page's heading does. Under "Try with sample SDR data", the "AA" button now comes before the "CJA" button. The record of going public in the release steps is kept as it was.

### Fixed

- A time with "UTC" or "GMT" and an offset after it, such as "2026-03-28 06:00:00 UTC+2", is now read with that offset. Before, it was read as UTC, which gave the wrong time, and a note said the zone was not known.
- A time with the zone name "Coordinated Universal Time", which Windows writes on a computer set to UTC, is now read as UTC with no note.
- The note on an sdr-grader file with a zone name the page does not know now says "grade time". Before, it said "snapshot time".
- For a year with sdr-grader grades and no snapshot, the summary card now says how many grades it is from, e.g., "From 2 grades.". Before, its footnote was empty.
- When files of your own take the place of the sample data, the rows of your earlier files that were not read or were left out now stay in the file list, and they count toward the limit of files. Before, they went with the sample, and the new files were counted from zero.
- When the page's fonts come after its ten seconds of waiting, the cards are now drawn again with them. What you chose for the cards stays. Before, the cards kept the layout of the browser's own font, and the page's fonts were squeezed into it.

## 0.1.1 (2026-12-19)

### Fixed

- A cja_auto_sdr file made on Windows, with a long time zone name such as "Pacific Daylight Time", is no longer refused. Its time is read as UTC, and a note names the zone.
- A file with the same ID on two rows of one family, which older aa_auto_sdr releases can write, is no longer refused. The first row is kept, the later rows are left out, and a note counts them.
- The glow-up card no longer needs a snapshot of its year. Two sdr-grader grades of one year now give it, and the summary, when both use one rubric pack and version and the score rose. Before, a year with grades and no snapshot had no cards.
- When a font download stalls, the page now waits for its fonts no longer than ten seconds after it opens. The cards then come in the browser's own font. Before, the page could stay on "Reading files." for as long as the font request lasted.
- Files of your own from another data view or report suite now take the place of the sample data. Before, the page stopped with a message that the files could not be used together, and you had to choose "Start over" first.

## 0.1.0 (2026-12-18)

### Added

- The page: a drop zone, a file picker, and "Try with sample SDR data" with a CJA and an AA sample. It lists each file it read, and says in plain words why a file was left out or not read.
- Six cards: your year in numbers, busiest month, top builders, vintage award, most complex and your naming style. One snapshot is enough for them. Builders are shown as "Builder 1" unless you turn names on, and no ID is shown.
- Each card as a square image of 1080 by 1080, in the mockup's four colors, with a "PNG" button to download it. "Download all as PNG" saves every image in one zip file.
- A summary card with one tile for each of up to six cards.
- Two cards that compare files. "The family grew" counts the dimensions and metrics added and removed between the first and the last snapshot of the year. "Glow-up" shows the first and the last sdr-grader grade of the year, when both use one rubric pack and version and the score rose.
- Choices before sharing: the year, the name on the cards, a switch that shows builders by name, and a "Hide name" switch on each card that shows the name of a component. Names are off until you turn them on, and no choice is stored.
- The naming style card gives one of six labels: Librarian, Purist, Chaotic Neutral, Version Collector, Minimalist or Easygoing.
- Readers for the JSON output and the snapshots of cja_auto_sdr and aa_auto_sdr, and for sdr-grader JSON output. Each kind is told by its shape, never by its file name. Every field is checked, and text is cut to a limit. The CJA reader also takes the functions a component uses and the metrics a calculated metric is made of.
- A stop, with the IDs named, when the files are from more than one data view or report suite.
- Sample data: a made-up year for one CJA data view and one AA report suite, and two sdr-grader files, written by `npm run fixtures`.
- A Content Security Policy that names no other site, and local copies of the fonts Inter and Space Grotesk.
- Local checks in a pre-push hook: format, types, lint, unused code, unit tests, build, bundle size, and browser tests in Chromium, Firefox and WebKit.
- The page reads the JSON output of aa_auto_sdr (`--format json`) as well as its snapshots. Both give the same report suite.

- The page is published at https://brian-a-au.github.io/sdr-wrapped/, and the README shows the cards and the page.
- CI runs every check on each pull request and on `main`, and dependency review checks new dependencies.


- A preview card for links to the page and to the repository.
- `SECURITY.md`, with private reporting, and issue templates that ask people to leave out real names, IDs and files.

### Changed

- The page and the cards have a calmer, data-first look. Once files are loaded, the cards come first, the summary is shown large, and the list of files read folds away.
- A new logo in the header and as the favicon: a box tied with a ribbon, with a block of data in each part.
- The names switch says "Show names", and a card's switch says "Hide name". Their state alone says whether they are on.

### Fixed

- In WebKit, the cards could now and then be laid out with the browser's own font. The page now waits until its fonts are in use.
- Tab and screen readers follow the order of the page once cards are shown, and the status line shows above the cards.
- The heading keeps the year the person picked when a file is added, and the cards start on the newest year that has cards.
- Top builders names only the families with created dates in its footnote.

- Files with modified dates and no created dates, as aa_auto_sdr often writes them, no longer count every change as an edit. Your year in numbers shows one "created or edited" number for them and says why.
- Grades of one snapshot by two rubric packs are both kept. Before, the second was left out as a copy. The glow-up picks its pack the same way whatever the order of the files, and names the pack when there is more than one.
- In WebKit, a letter-spaced name at the top of a card could reach past the card's margin. Every line is now drawn at the width the layout measured.
- The "GitHub" link at the top of the page goes to this repository, not to the owner's profile.
