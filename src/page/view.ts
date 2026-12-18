/**
 * Draws what was read. Every text from a file goes in through textContent, so a name with HTML
 * in it shows as text and does nothing.
 */
import { buildCards } from "../cards/index.ts";
import { cardTexts, type CardText } from "../cards/text.ts";
import type { Loaded, Model } from "../read/model.ts";
import { cardsNote, chipsFor, fileRows, summaryLine } from "./describe.ts";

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

/** One card as plain text: its name, its lines and its footnote. The card images come in a later phase. */
function drawCard(text: CardText): HTMLElement {
  const card = document.createElement("article");
  card.className = "card";
  const title = make("h3", "card-name", text.name);
  title.id = `card-${text.key}`;
  card.setAttribute("aria-labelledby", title.id);
  card.append(title, ...text.lines.map((line) => make("p", "card-line", line)), make("p", "card-footnote", text.footnote));
  return card;
}

/** Shows the cards of the model's year, or hides the section when there is no model or no card. */
function showCards(model: Model | null): void {
  const texts = model ? cardTexts(buildCards(model, model.year)) : [];
  element("cards").hidden = texts.length === 0;
  element("card-list").replaceChildren(...texts.map(drawCard));
  element("cards-note").textContent = model ? cardsNote(texts.length, model.year) : "";
}

export function showLoaded(loaded: Loaded | null): void {
  const section = element("loaded");
  const chips = element("chips");
  const problem = element("problem");
  const files = element("files");

  section.hidden = loaded === null || loaded.files.length === 0;
  chips.replaceChildren();
  files.replaceChildren();
  problem.hidden = true;
  problem.textContent = "";
  showCards(loaded?.ok ? loaded.model : null);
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
