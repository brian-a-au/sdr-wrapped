/**
 * Draws the cards: each as an image, with its words as text for people who cannot see it, and
 * buttons to download it as a PNG file, copy the image, copy its words as alt text, and share it.
 *
 * The person chooses the year, the time zone, the shape of the images, the name on the cards,
 * whether builders are shown by name, and whether a card shows the name of a component, or its
 * tags. Names are off until the person turns them on, and the zone starts on UTC, so a card names
 * the computer's zone only when the person chooses it. The image on the page is the image that is
 * downloaded. None of these choices is stored or sent anywhere.
 */
import { buildCards, type Cards } from "../cards/index.ts";
import { type CardKey, CARDS_WITH_NAMES, cardWords, type CardWords, linesOf, summaryWords, type SummaryWords } from "../cards/text.ts";
import type { Implementation, Model } from "../read/model.ts";
import { canvasMeasure, sceneToPng } from "../render/canvas.ts";
import type { Scene, Shape } from "../render/scene.ts";
import { cardScene } from "../render/scenes.ts";
import { sceneToSvg } from "../render/svg.ts";
import { zip } from "../render/zip.ts";
import { canCopyImage, canCopyText, canSharePng, copyImage, copyText, isNoFailure, sharePng, showDone, stopCopied } from "./copy.ts";
import { altText, cardsNote, imageName, yearsToTry } from "./describe.ts";
import { type PlayerCard, setPlayerCards } from "./player.ts";
import { homeZone, zoneList } from "./zones.ts";

interface Drawn {
  name: string;
  /** The name of its PNG file. It holds the year, the card and the shape, and nothing from the files. */
  file: string;
  scene: Scene;
  /**
   * Its PNG, once it was asked for. It is kept for this draw only: the next draw makes new images,
   * so the bytes are always those of the image shown now. A PNG that failed is not kept.
   */
  png: Promise<Uint8Array<ArrayBuffer>> | null;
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
  /** The zone the cards cut days, months and years in, always one of the select's list. */
  zone: string;
  /** A square image, or a story for a phone. */
  shape: Shape;
}

/**
 * The computer's zone, read once, as the page opens, only to put it second in the select's list.
 * A card never reads it: the cards get the zone from the select, which starts on UTC.
 */
const HOME = homeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);

function noChoices(): Choices {
  return { year: 0, yearPicked: false, name: "", nameTyped: false, showNames: false, hideNames: new Set(), zone: "UTC", shape: "square" };
}

/** The images on the page now. */
let drawn: Drawn[] = [];
/** What the cards are made from, or null when there is none. `onZone` draws the days the page shows outside the cards again. */
let shown: { model: Model; sample: boolean; onError: () => void; onZone: (zone: string) => void } | null = null;
let choices: Choices = noChoices();
/**
 * How many times the cards were drawn. A copy or a share whose PNG is made after they were drawn
 * again hands over nothing, since the image shown now may differ, e.g., with a name hidden. And
 * one that ends after they were drawn again shows nothing: the button with the same id may show
 * another image now.
 */
let draws = 0;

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
function save(file: Blob, name: string): void {
  const url = URL.createObjectURL(file);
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

/**
 * The PNG of a card. The download, the archive, the copy and the share all take it from here, so
 * each is the image that was shown. It is made once for each draw, on the first click that needs it.
 */
function pngBytes(image: Drawn): Promise<Uint8Array<ArrayBuffer>> {
  if (image.png) return image.png;
  const made = sceneToPng(image.scene).then((buffer) => new Uint8Array(buffer));
  image.png = made;
  // The next click tries again. The caller still gets the failure.
  made.catch(() => {
    if (image.png === made) image.png = null;
  });
  return made;
}

/** The PNG of a card as a file, for the download and the copy. */
async function cardPng(image: Drawn): Promise<Blob> {
  return new Blob([await pngBytes(image)], { type: "image/png" });
}

/** The PNG of a card for a copy. It fails when the cards were drawn again before it was made, so the clipboard gets nothing. */
async function copiedPng(image: Drawn, isShown: () => boolean): Promise<Blob> {
  const png = await cardPng(image);
  if (!isShown()) throw new Error("The cards were drawn again.");
  return png;
}

/** Saves a card's PNG. When the cards were drawn again before it was made, it saves nothing, since the image shown now may differ. */
async function savePng(image: Drawn, isShown: () => boolean): Promise<void> {
  const png = await cardPng(image);
  if (isShown()) save(png, image.file);
}

/** Saves every image in one zip file. Returns how many there were. */
export async function saveAll(): Promise<number> {
  // The images and the year as they are now. A choice made while the files are drawn does not change this archive.
  const images = drawn;
  const { year } = choices;
  const files = [];
  for (const image of images) files.push({ name: image.file, data: await pngBytes(image) });
  save(new Blob([new Uint8Array(zip(files))], { type: "application/zip" }), `sdr-wrapped-${year}.zip`);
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

/**
 * A switch on a card that hides the name of its component, or its tags. The same choice holds on
 * the page and in the player, so a name hidden in one is hidden in the other.
 */
function hideButton(key: CardKey, describedBy: string, prefix: string): HTMLElement {
  const isHidden = choices.hideNames.has(key);
  const button = make("button", "button button-small", key === "top-tags" ? "Hide tags" : "Hide name");
  button.id = `${prefix}hide-${key}`;
  button.setAttribute("type", "button");
  button.setAttribute("aria-pressed", String(isHidden));
  button.setAttribute("aria-describedby", describedBy);
  button.addEventListener("click", () => {
    if (isHidden) choices.hideNames.delete(key);
    else choices.hideNames.add(key);
    render();
    // The cards were drawn again, so the focus goes back to the new button: the player's own when it was in the player.
    document.getElementById(button.id)?.focus();
  });
  return button;
}

/** A small button on a card, with an id that stays the same when the cards are drawn again. */
function cardButton(id: string, label: string, ariaLabel: string, onClick: (button: HTMLElement) => void): HTMLElement {
  const button = make("button", "button button-small", label);
  button.id = id;
  button.setAttribute("type", "button");
  button.setAttribute("aria-label", ariaLabel);
  button.addEventListener("click", () => onClick(button));
  return button;
}

/**
 * A button that copies or shares, and then says how it went: `done` for a copy that worked, or
 * `failed`. `run` is told whether the cards are still the ones drawn at the click. Nothing is said
 * when the cards were drawn again meanwhile, nor for what `quiet` lets pass.
 */
function doButton(
  id: string,
  label: string,
  ariaLabel: string,
  run: (isShown: () => boolean) => Promise<void>,
  said: { done?: string; failed: string; quiet?: (error: unknown) => boolean },
): HTMLElement {
  return cardButton(id, label, ariaLabel, (button) => {
    const at = draws;
    const isShown = () => draws === at;
    let ran: Promise<void>;
    // A browser can refuse at once, e.g., an image type it does not take. That is a failure too.
    try {
      ran = run(isShown);
    } catch (error) {
      ran = Promise.reject(error);
    }
    ran.then(
      () => {
        if (isShown() && said.done) showDone(button, label, said.done);
      },
      (error: unknown) => {
        if (isShown() && !said.quiet?.(error)) showDone(button, label, said.failed);
      },
    );
  });
}

const COPIED = { done: "Copied", failed: "Not copied" };

/** What the browser can do with a card, asked once for each draw. */
interface Can {
  copyImage: boolean;
  copyText: boolean;
  share: boolean;
}

/**
 * Draws a card with its buttons. `prefix` goes before every id it sets: "" on the page, and
 * "player-" in the player, so no id is in the document twice. Both take the PNG from the same
 * `Drawn`, so a card's PNG, copy and share are the same in either place.
 */
function drawCard(
  words: CardWords | SummaryWords,
  image: Drawn,
  canHide: boolean,
  can: Can,
  onError: () => void,
  prefix: string,
): HTMLElement {
  const card = document.createElement("article");
  // On the page, the summary leads, larger than the other cards. In the player, every card is one size.
  card.className = words.key === "summary" && prefix === "" ? "card card-featured" : "card";
  const title = make("h3", "card-name", words.name);
  title.id = `${prefix}card-${words.key}`;
  card.setAttribute("aria-labelledby", title.id);

  // A screen reader skips the image and reads the same words as text below.
  const svg = sceneToSvg(image.scene);
  svg.setAttribute("class", "card-image");
  svg.setAttribute("aria-hidden", "true");

  // Line one: the name, and the hide button where the card has one. Line two: the other buttons.
  const bar = make("div", "card-bar", "");
  bar.append(title);
  if (canHide && words.key !== "summary") bar.append(hideButton(words.key, title.id, prefix));
  const buttons = make("div", "card-buttons", "");
  // Safari allows a copy only inside the click, so the PNG is asked for there and not awaited.
  if (can.copyImage)
    buttons.append(
      doButton(
        `${prefix}copy-${words.key}`,
        "Copy",
        `Copy ${words.name} as an image`,
        (isShown) => copyImage(copiedPng(image, isShown)),
        COPIED,
      ),
    );
  // The alt text is made at the click from the words shown then, so a hidden name is hidden here too.
  if (can.copyText)
    buttons.append(
      doButton(`${prefix}alt-${words.key}`, "Alt text", `Copy alt text for ${words.name}`, () => copyText(altText(words)), COPIED),
    );
  // A share that works says nothing here: the share sheet itself is the answer. Closing it is no failure.
  if (can.share)
    buttons.append(
      doButton(`${prefix}share-${words.key}`, "Share", `Share ${words.name}`, (isShown) => sharePng(image.file, pngBytes(image), isShown), {
        failed: "Not shared",
        quiet: isNoFailure,
      }),
    );
  buttons.append(
    cardButton(`${prefix}png-${words.key}`, "PNG", `Download ${words.name} as PNG`, () => {
      const at = draws;
      savePng(image, () => draws === at).catch(onError);
    }),
  );
  bar.append(buttons);

  const text = make("div", "visually-hidden", "");
  text.append(...linesOf(words).map((line) => make("p", "card-line", line)), make("p", "card-footnote", words.footnote));
  card.append(svg, bar, text);
  return card;
}

/** Draws the cards again from what is loaded and what the person chose. */
function render(): void {
  // The buttons are drawn again, so a "Copied" on the old ones is over, and a copy that is still running says nothing.
  stopCopied();
  draws += 1;
  drawn = [];
  const articles: HTMLElement[] = [];
  // The same cards for the player, in the order of the files: the summary last, as the recap.
  const playerCards: PlayerCard[] = [];
  let count = 0;
  if (shown) {
    const { model, sample, onError } = shown;
    const { year, shape } = choices;
    const cards = buildCards(model, year, choices.zone);
    const implementationName = choices.name.trim() || model.implementation.name;
    const context = { year, implementation: implementationName, shape };
    const options = { showNames: choices.showNames, hideNames: choices.hideNames };
    const measure = canvasMeasure();
    const can = { copyImage: canCopyImage(), copyText: canCopyText(), share: canSharePng() };
    const all = cardWords(cards, options);
    count = all.length;
    const summary = summaryWords(cards, { ...options, implementationName, sample });
    for (const [index, words] of [...all, ...(summary ? [summary] : [])].entries()) {
      const image = {
        name: words.name,
        file: imageName(year, words.key, index, shape),
        scene: cardScene(words, context, measure),
        png: null,
      };
      drawn.push(image);
      const canHide = CARDS_WITH_NAMES.some((key) => key === words.key) && hasName(cards, words.key);
      const article = drawCard(words, image, canHide, can, onError, "");
      playerCards.push({ name: words.name, draw: () => drawCard(words, image, canHide, can, onError, "player-") });
      // The summary is drawn last, so its file comes last in the archive, but it is shown first.
      if (words.key === "summary") articles.unshift(article);
      else articles.push(article);
    }
    // Only a CJA file has owners by name. An AA owner is a number, and it is never shown.
    const names = element("names-switch");
    names.hidden = !(cards.topBuilders?.ownersAreNames ?? false);
    names.setAttribute("aria-pressed", String(choices.showNames));
    element("year").textContent = String(year);
    element("cards-note").textContent = count > 0 ? cardsNote(count, year, shape, summary !== null) : "";
  } else {
    element("cards-note").textContent = "";
  }
  element("cards").hidden = articles.length === 0;
  element("card-list").replaceChildren(...articles);
  // An open player draws its card again from these, and shuts when there is none.
  setPlayerCards(playerCards);
}

/**
 * Draws the cards again with what the person chose, e.g., when the page's fonts came after the cards
 * were laid out. The focus on a control of a card, on the page or in the player, goes back to the
 * same control. With no cards, it does nothing.
 */
export function redrawCards(): void {
  if (!shown) return;
  const focused = document.activeElement;
  const onCard = focused instanceof HTMLElement && (element("card-list").contains(focused) || element("player-stage").contains(focused));
  const id = onCard ? focused.id : "";
  render();
  if (id) document.getElementById(id)?.focus();
}

/**
 * Chooses the year in the zone and fills the year select with the years that have cards, newest
 * first. A year the person picked stays while it still has cards. Else the year is the newest one
 * with cards, or with none, the newest year in the zone.
 */
function chooseYear(model: Model | null): void {
  const tried = model ? yearsToTry(model, choices.zone) : [];
  const years = model ? tried.filter((year) => cardWords(buildCards(model, year, choices.zone)).length > 0) : [];
  if (!(choices.yearPicked && years.includes(choices.year))) choices = { ...choices, year: years[0] ?? tried[0] ?? 0, yearPicked: false };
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
}

/**
 * One implementation: the same ID, on platforms that do not differ. A platform not yet known, as
 * on a grade that names none, differs from nothing. buildModel judges a mixed set the same way.
 */
function sameImplementation(a: Implementation, b: Implementation): boolean {
  return a.id === b.id && (a.platform === null || b.platform === null || a.platform === b.platform);
}

/** Sets the controls to what the person chose, fills the year select for the model, and draws the cards. */
function showChoices(model: Model | null): void {
  const zone = element("zone-select");
  if (zone instanceof HTMLSelectElement) zone.value = choices.zone;
  const shape = element("shape-select");
  if (shape instanceof HTMLSelectElement) shape.value = choices.shape;
  chooseYear(model);

  // A name the person typed stays, also when a failed load put back the choices. Else the field
  // shows the name from the files, which a newer file can change.
  const name = element("card-name");
  if (name instanceof HTMLInputElement) {
    name.value = choices.nameTyped ? choices.name : (model?.implementation.name ?? "");
    choices.name = name.value;
  }
  render();
}

/**
 * Shows the cards of the year the person picked, or of the newest year that has cards. Hides the
 * section when there is no model or no card.
 * `sample` is true for the page's own sample data, and the summary then says so.
 * Returns the zone the cards use, for the days the page shows outside them.
 */
export function showCards(model: Model | null, sample: boolean, onError: () => void, onZone: (zone: string) => void): string {
  // What the person chose stays while they add files of the same implementation. Another one starts with people's names off again, the zone on UTC and the square shape.
  const same = shown !== null && model !== null && sameImplementation(shown.model.implementation, model.implementation);
  const before = { shown, choices: { ...choices, hideNames: new Set(choices.hideNames) } };
  shown = model ? { model, sample, onError, onZone } : null;
  if (!same) choices = noChoices();
  try {
    showChoices(model);
  } catch (error) {
    // A load that fails leaves the cards on what was shown before, so a later change of the zone,
    // the year or the name, or "Download all", never draws the failed files.
    ({ shown, choices } = before);
    showChoices(shown?.model ?? null);
    throw error;
  }
  return choices.zone;
}

// The zones are listed once. Each option's text and value are the zone's name as the browser gives it.
element("zone-select").replaceChildren(
  ...zoneList(Intl.supportedValuesOf?.("timeZone") ?? null, HOME).map((zone) => {
    const option = document.createElement("option");
    option.value = zone;
    option.textContent = zone;
    return option;
  }),
);

// A change of zone is a redraw like any other. The years are cut again, and a picked year stays while it has cards.
element("zone-select").addEventListener("change", (event) => {
  if (!(event.target instanceof HTMLSelectElement) || !shown) return;
  choices.zone = event.target.value;
  chooseYear(shown.model);
  render();
  shown.onZone(choices.zone);
});

/** Gives the value a select changed to, then draws the cards again. */
function onSelect(id: string, choose: (value: string) => void): void {
  element(id).addEventListener("change", (event) => {
    if (!(event.target instanceof HTMLSelectElement) || !shown) return;
    choose(event.target.value);
    render();
  });
}

onSelect("year-select", (value) => {
  choices.year = Number(value);
  choices.yearPicked = true;
});

// A change of shape is a redraw like any other: each kept PNG is dropped, and the files are named for the shape.
onSelect("shape-select", (value) => {
  choices.shape = value === "story" ? "story" : "square";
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
