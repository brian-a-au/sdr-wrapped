/**
 * Draws the cards: each as an image, with its words as text for people who cannot see it, and
 * a button to download it as a PNG file.
 */
import { buildCards } from "../cards/index.ts";
import { cardWords, type CardWords, linesOf, summaryWords, type SummaryWords } from "../cards/text.ts";
import type { Model } from "../read/model.ts";
import { canvasMeasure, sceneToPng } from "../render/canvas.ts";
import type { Scene } from "../render/scene.ts";
import { cardScene } from "../render/scenes.ts";
import { sceneToSvg } from "../render/svg.ts";
import { zip } from "../render/zip.ts";
import { cardsNote, imageName } from "./describe.ts";

interface Drawn {
  name: string;
  /** The name of its PNG file. It holds the year and the card, and nothing from the files. */
  file: string;
  scene: Scene;
}

/** The images on the page now. */
let drawn: Drawn[] = [];
let year = 0;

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
  const files = [];
  for (const image of drawn) files.push({ name: image.file, data: await sceneToPng(image.scene) });
  save(new Uint8Array(zip(files)), "application/zip", `sdr-wrapped-${year}.zip`);
  return files.length;
}

function drawCard(words: CardWords | SummaryWords, image: Drawn, onError: () => void): HTMLElement {
  const card = document.createElement("article");
  card.className = "card";
  const title = make("h3", "card-name", words.name);
  title.id = `card-${words.key}`;
  card.setAttribute("aria-labelledby", title.id);

  // A screen reader skips the image and reads the same words as text below.
  const svg = sceneToSvg(image.scene);
  svg.setAttribute("class", "card-image");
  svg.setAttribute("aria-hidden", "true");

  const button = make("button", "button button-small", "PNG");
  button.setAttribute("type", "button");
  button.setAttribute("aria-label", `Download ${words.name} as PNG`);
  button.addEventListener("click", () => {
    savePng(image).catch(onError);
  });
  const bar = make("div", "card-bar", "");
  bar.append(title, button);

  const text = make("div", "visually-hidden", "");
  text.append(...linesOf(words).map((line) => make("p", "card-line", line)), make("p", "card-footnote", words.footnote));
  card.append(svg, bar, text);
  return card;
}

/**
 * Shows the cards of the model's year, or hides the section when there is no model or no card.
 * `sample` is true for the page's own sample data, and the summary then says so.
 */
export function showCards(model: Model | null, sample: boolean, onError: () => void): void {
  drawn = [];
  const articles: HTMLElement[] = [];
  let count = 0;
  if (model) {
    year = model.year;
    const cards = buildCards(model, year);
    const context = { year, implementation: model.implementation.name };
    const measure = canvasMeasure();
    const all = cardWords(cards);
    count = all.length;
    const summary = summaryWords(cards, { implementationName: context.implementation, sample });
    for (const [index, words] of [...all, ...(summary ? [summary] : [])].entries()) {
      const image = { name: words.name, file: imageName(year, words.key, index), scene: cardScene(words, context, measure) };
      drawn.push(image);
      articles.push(drawCard(words, image, onError));
    }
  }
  element("cards").hidden = articles.length === 0;
  element("card-list").replaceChildren(...articles);
  element("cards-note").textContent = model && count > 0 ? cardsNote(count, model.year) : "";
}
