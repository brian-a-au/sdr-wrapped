/**
 * Draws what was read. Every text from a file goes in through textContent, so a name with HTML
 * in it shows as text and does nothing.
 */
import type { Loaded } from "../read/model.ts";
import { showCards } from "./cards-view.ts";
import { chipsFor, fileRows, summaryLine } from "./describe.ts";

export function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) throw new Error(`The page has no element with the id ${id}.`);
  return found;
}

function make(tag: string, className: string, text: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** Shows the year in the heading: the year of the data, or this year when nothing is loaded. */
function showYear(year: number): void {
  element("year").textContent = String(year);
}

export function showStatus(text: string): void {
  element("status").textContent = text;
}

/** True when the person opened the list of files. It is shut again on "Start over". */
let filesOpen = false;

/** Opens or shuts the list of files. */
function showFiles(open: boolean): void {
  element("files-toggle").setAttribute("aria-expanded", String(open));
  element("files").hidden = !open;
}

element("files-toggle").addEventListener("click", () => {
  filesOpen = element("files-toggle").getAttribute("aria-expanded") !== "true";
  showFiles(filesOpen);
});

/** A download did not work. */
function showDownloadProblem(): void {
  showStatus("The image could not be made. Reload the page and try again.");
}

/** The chips and the list of files, each day in the zone the cards use. */
function showRead(loaded: Loaded, zone: string): void {
  const chips = element("chips");
  const files = element("files");
  chips.replaceChildren();
  files.replaceChildren();
  if (loaded.ok && loaded.model)
    chips.append(make("span", "chips-label", "Loaded:"), ...chipsFor(loaded.model, zone).map((chip) => make("span", "chip", chip)));
  chips.hidden = chips.childElementCount === 0;
  for (const row of fileRows(loaded.files, zone)) {
    const item = make("li", `file file-${row.status}`, "");
    item.append(make("span", "file-name", row.name), make("span", "file-label", row.label), make("p", "file-detail", row.detail));
    for (const note of row.notes) item.append(make("p", "file-note", note));
    files.append(item);
  }
}

/**
 * Shows what was read, and the cards. `sample` is true for the page's own sample data.
 */
export function showLoaded(loaded: Loaded | null, sample = false): void {
  const section = element("loaded");
  const problem = element("problem");

  // A change of zone draws the chips and the list again, so a file's day agrees with its cards.
  // The cards come first: when they throw, the section, the heading and a message shown stay as they were.
  const zone = showCards(loaded?.ok ? loaded.model : null, sample, showDownloadProblem, (chosen) => {
    if (loaded) showRead(loaded, chosen);
  });
  section.hidden = loaded === null || loaded.files.length === 0;
  // Once something is loaded, the heading gets smaller and the lede goes.
  element("page").classList.toggle("is-loaded", !section.hidden);
  problem.hidden = true;
  problem.textContent = "";
  if (loaded === null) {
    element("chips").replaceChildren();
    element("files").replaceChildren();
    filesOpen = false;
    showFiles(false);
    showYear(new Date().getFullYear());
    return;
  }

  // With a model, the heading shows the year of the cards, in the zone. The cards set it.
  if (!loaded.ok || !loaded.model) showYear(new Date().getFullYear());

  if (!loaded.ok) {
    problem.textContent = loaded.message;
    problem.hidden = false;
  }

  // The list is shut, unless the person opened it or a file was not read: then it shows why.
  showFiles(filesOpen || !loaded.ok || loaded.files.some((file) => file.status !== "read"));
  element("files-summary").textContent = summaryLine(loaded.files);
  showRead(loaded, zone);
}
