/**
 * Draws the cards: each as an image, with its words as text for people who cannot see it, and
 * a button to download it as a PNG file.
 *
 * The person chooses the year, the name on the cards, whether builders are shown by name, and
 * whether a card shows the name of a component, or its tags. Names are off until the person
 * turns them on, and the image on the page is the image that is downloaded. None of these
 * choices is stored.
 */
import { buildCards, type Cards } from "../cards/index.ts";
import { type CardKey, CARDS_WITH_NAMES, cardWords, type CardWords, linesOf, summaryWords, type SummaryWords } from "../cards/text.ts";
import type { Model } from "../read/model.ts";
import { canvasMeasure, sceneToPng } from "../render/canvas.ts";
import type { Scene } from "../render/scene.ts";
import { cardScene } from "../render/scenes.ts";
import { sceneToSvg } from "../render/svg.ts";
import { zip } from "../render/zip.ts";
import { cardsNote, imageName, yearsToTry } from "./describe.ts";

interface Drawn {
  name: string;
  /** The name of its PNG file. It holds the year and the card, and nothing from the files. */
  file: string;
  scene: Scene;
}

/** What the person chose for the cards on the page. */
interface Choices {
  year: number;
  /** True once the person picked a year. Until then the year is the newest one that has cards. */
  yearPicked: boolean;
  /** The name on the cards. Empty means the name from the files. */
  name: string;
  /** True once the person typed in the name field. Until then the name follows the files. */
  nameTyped: boolean;
  showNames: boolean;
  hideNames: Set<CardKey>;
}

function noChoices(year: number): Choices {
  return { year, yearPicked: false, name: "", nameTyped: false, showNames: false, hideNames: new Set() };
}

/** The images on the page now. */
let drawn: Drawn[] = [];
/** What the cards are made from, or null when there is none. */
let shown: { model: Model; sample: boolean; onError: () => void } | null = null;
let choices: Choices = noChoices(0);

function element(id: string): HTMLElement {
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

/** Hands a file to the browser to save. */
function save(bytes: Uint8Array<ArrayBuffer>, type: string, name: string): void {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // The browser has the file by now. This lets it free the memory.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function savePng(image: Drawn): Promise<void> {
  save(new Uint8Array(await sceneToPng(image.scene)), "image/png", image.file);
}

/** Saves every image in one zip file. Returns how many there were. */
export async function saveAll(): Promise<number> {
  // The images and the year as they are now. A choice made while the files are drawn does not change this archive.
  const images = drawn;
  const { year } = choices;
  const files = [];
  for (const image of images) files.push({ name: image.file, data: await sceneToPng(image.scene) });
  save(new Uint8Array(zip(files)), "application/zip", `sdr-wrapped-${year}.zip`);
  return files.length;
}

/** True when the card has a component's name, or a tag, that the person can hide. */
function hasName(cards: Cards, key: CardKey | "summary"): key is CardKey {
  if (key === "vintage") return cards.vintage?.name != null;
  if (key === "most-complex") return cards.mostComplex?.name != null;
  if (key === "top-tags") return cards.topTags !== null;
  if (key === "most-shared") return cards.mostShared?.name != null;
  return key === "family-grew" && (cards.familyGrew?.newest.length ?? 0) > 0;
}

/** A switch on a card that hides the name of its component, or its tags. */
function hideButton(key: CardKey, describedBy: string): HTMLElement {
  const isHidden = choices.hideNames.has(key);
  const button = make("button", "button button-small", key === "top-tags" ? "Hide tags" : "Hide name");
  button.id = `hide-${key}`;
  button.setAttribute("type", "button");
  button.setAttribute("aria-pressed", String(isHidden));
  button.setAttribute("aria-describedby", describedBy);
  button.addEventListener("click", () => {
    if (isHidden) choices.hideNames.delete(key);
    else choices.hideNames.add(key);
    render();
    // The cards were drawn again, so the focus goes back to the new button.
    document.getElementById(button.id)?.focus();
  });
  return button;
}

function drawCard(words: CardWords | SummaryWords, image: Drawn, canHide: boolean, onError: () => void): HTMLElement {
  const card = document.createElement("article");
  // The summary leads, larger than the other cards.
  card.className = words.key === "summary" ? "card card-featured" : "card";
  const title = make("h3", "card-name", words.name);
  title.id = `card-${words.key}`;
  card.setAttribute("aria-labelledby", title.id);

  // A screen reader skips the image and reads the same words as text below.
  const svg = sceneToSvg(image.scene);
  svg.setAttribute("class", "card-image");
  svg.setAttribute("aria-hidden", "true");

  const button = make("button", "button button-small", "PNG");
  button.id = `png-${words.key}`;
  button.setAttribute("type", "button");
  button.setAttribute("aria-label", `Download ${words.name} as PNG`);
  button.addEventListener("click", () => {
    savePng(image).catch(onError);
  });
  const buttons = make("div", "card-buttons", "");
  if (canHide && words.key !== "summary") buttons.append(hideButton(words.key, title.id));
  buttons.append(button);
  const bar = make("div", "card-bar", "");
  bar.append(title, buttons);

  const text = make("div", "visually-hidden", "");
  text.append(...linesOf(words).map((line) => make("p", "card-line", line)), make("p", "card-footnote", words.footnote));
  card.append(svg, bar, text);
  return card;
}

/** Draws the cards again from what is loaded and what the person chose. */
function render(): void {
  drawn = [];
  const articles: HTMLElement[] = [];
  let count = 0;
  if (shown) {
    const { model, sample, onError } = shown;
    const { year } = choices;
    const cards = buildCards(model, year);
    const implementationName = choices.name.trim() || model.implementation.name;
    const context = { year, implementation: implementationName };
    const options = { showNames: choices.showNames, hideNames: choices.hideNames };
    const measure = canvasMeasure();
    const all = cardWords(cards, options);
    count = all.length;
    const summary = summaryWords(cards, { ...options, implementationName, sample });
    for (const [index, words] of [...all, ...(summary ? [summary] : [])].entries()) {
      const image = { name: words.name, file: imageName(year, words.key, index), scene: cardScene(words, context, measure) };
      drawn.push(image);
      const article = drawCard(words, image, CARDS_WITH_NAMES.some((key) => key === words.key) && hasName(cards, words.key), onError);
      // The summary is drawn last, so its file comes last in the archive, but it is shown first.
      if (words.key === "summary") articles.unshift(article);
      else articles.push(article);
    }
    // Only a CJA file has owners by name. An AA owner is a number, and it is never shown.
    const names = element("names-switch");
    names.hidden = !(cards.topBuilders?.ownersAreNames ?? false);
    names.setAttribute("aria-pressed", String(choices.showNames));
    element("year").textContent = String(year);
    element("cards-note").textContent = count > 0 ? cardsNote(count, year) : "";
  } else {
    element("cards-note").textContent = "";
  }
  element("cards").hidden = articles.length === 0;
  element("card-list").replaceChildren(...articles);
}

/**
 * Draws the cards again with what the person chose, e.g., when the page's fonts came after the cards
 * were laid out. The focus on a control of a card goes back to the same control. With no cards, it does nothing.
 */
export function redrawCards(): void {
  if (!shown) return;
  const focused = document.activeElement;
  const id = focused instanceof HTMLElement && element("card-list").contains(focused) ? focused.id : "";
  render();
  if (id) document.getElementById(id)?.focus();
}

/** The years that have a card, newest first. */
function yearsWithCards(model: Model): number[] {
  return yearsToTry(model).filter((year) => cardWords(buildCards(model, year)).length > 0);
}

/**
 * Shows the cards of the year the person picked, or of the newest year that has cards. Hides the
 * section when there is no model or no card.
 * `sample` is true for the page's own sample data, and the summary then says so.
 */
export function showCards(model: Model | null, sample: boolean, onError: () => void): void {
  // What the person chose stays while they add files of the same implementation. Another one starts with names off again.
  const same = shown !== null && model !== null && shown.model.implementation.id === model.implementation.id;
  shown = model ? { model, sample, onError } : null;
  if (!same) choices = noChoices(model?.year ?? 0);

  // A year the person picked stays while it still has cards. Else the year is the newest one with cards.
  const years = model ? yearsWithCards(model) : [];
  if (model && !(choices.yearPicked && years.includes(choices.year)))
    choices = { ...choices, year: years[0] ?? model.year, yearPicked: false };
  const select = element("year-select");
  select.replaceChildren(
    ...years.map((year) => {
      const option = document.createElement("option");
      option.value = String(year);
      option.textContent = String(year);
      return option;
    }),
  );
  if (select instanceof HTMLSelectElement) select.value = String(choices.year);

  // A name the person typed stays. Else the field shows the name from the files, which a newer file can change.
  const name = element("card-name");
  if (name instanceof HTMLInputElement) {
    if (!choices.nameTyped) name.value = model?.implementation.name ?? "";
    choices.name = name.value;
  }
  render();
}

element("year-select").addEventListener("change", (event) => {
  if (!(event.target instanceof HTMLSelectElement) || !shown) return;
  choices.year = Number(event.target.value);
  choices.yearPicked = true;
  render();
});

element("card-name").addEventListener("input", (event) => {
  if (!(event.target instanceof HTMLInputElement) || !shown) return;
  choices.name = event.target.value;
  choices.nameTyped = true;
  render();
});

element("names-switch").addEventListener("click", () => {
  if (!shown) return;
  choices.showNames = !choices.showNames;
  render();
});
