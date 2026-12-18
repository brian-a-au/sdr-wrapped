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

/** A download did not work. */
function showDownloadProblem(): void {
  showStatus("The image could not be made. Reload the page and try again.");
}

/**
 * Shows what was read, and the cards. `sample` is true for the page's own sample data.
 */
export function showLoaded(loaded: Loaded | null, sample = false): void {
  const section = element("loaded");
  const chips = element("chips");
  const problem = element("problem");
  const files = element("files");

  section.hidden = loaded === null || loaded.files.length === 0;
  chips.replaceChildren();
  files.replaceChildren();
  problem.hidden = true;
  problem.textContent = "";
  showCards(loaded?.ok ? loaded.model : null, sample, showDownloadProblem);
  if (loaded === null) {
    showYear(new Date().getFullYear());
    return;
  }

  if (loaded.ok && loaded.model) {
    chips.append(make("span", "chips-label", "Loaded:"), ...chipsFor(loaded.model).map((chip) => make("span", "chip", chip)));
    showYear(loaded.model.year);
  } else {
    showYear(new Date().getFullYear());
  }
  chips.hidden = chips.childElementCount === 0;

  if (!loaded.ok) {
    problem.textContent = loaded.message;
    problem.hidden = false;
  }

  element("files-summary").textContent = summaryLine(loaded.files);
  for (const row of fileRows(loaded.files)) {
    const item = make("li", `file file-${row.status}`, "");
    item.append(make("span", "file-name", row.name), make("span", "file-label", row.label), make("p", "file-detail", row.detail));
    for (const note of row.notes) item.append(make("p", "file-note", note));
    files.append(item);
  }
}
