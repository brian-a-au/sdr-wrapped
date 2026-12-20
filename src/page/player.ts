/**
 * The player: the cards one at a time, large, in a modal dialog. It knows nothing about cards.
 * After every draw, the page hands it the cards in order, each with its name and a function that
 * draws it with its buttons, so a card in the player is the card on the page. It holds one card at
 * a time, and none while it is shut. Nothing the person does here is stored.
 */
import { playerCount, playerSays } from "./describe.ts";
import { AUTO_MS, isTap, move, type Step, stepForKey, stepForPointer } from "./steps.ts";

export interface PlayerCard {
  name: string;
  /** Draws the card with its buttons, under ids of the player's own. */
  draw: () => HTMLElement;
}

function element<T extends HTMLElement>(id: string, kind: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof kind)) throw new Error(`The page has no element with the id ${id}.`);
  return found;
}

const dialog = element("player", HTMLDialogElement);
const play = element("play", HTMLButtonElement);
const rail = element("player-rail", HTMLElement);
const count = element("player-count", HTMLElement);
const stage = element("player-stage", HTMLElement);
const status = element("player-status", HTMLElement);
const previous = element("player-previous", HTMLButtonElement);
const next = element("player-next", HTMLButtonElement);
const close = element("player-close", HTMLButtonElement);
const auto = element("player-auto", HTMLButtonElement);
const end = element("player-end", HTMLElement);
const replay = element("player-replay", HTMLButtonElement);
const downloadAll = element("player-download", HTMLButtonElement);
// The page's own "Download all as PNG", which the one on the last card runs.
const pageDownloadAll = element("download-all", HTMLButtonElement);

/** The cards of the last draw, in the order the player shows them. */
let cards: PlayerCard[] = [];
/** The card shown, counted from 0. */
let index = 0;
/** The one timer of auto-play, while it is on. */
let timer: ReturnType<typeof setTimeout> | undefined;

function isAuto(): boolean {
  return auto.getAttribute("aria-pressed") === "true";
}

/**
 * Turns auto-play off: its timer, its switch and the fill of the rail. Every way it ends comes
 * here: a move by hand, a press of a control of the card, the end of the last card, a close and a
 * hidden tab.
 */
function stopAuto(): void {
  clearTimeout(timer);
  timer = undefined;
  auto.setAttribute("aria-pressed", "false");
  dialog.classList.remove("is-auto");
}

/** Starts the six seconds of the card shown again, with no other timer left running. */
function startTimer(): void {
  clearTimeout(timer);
  timer = setTimeout(() => {
    timer = undefined;
    // After the last card's six seconds, auto-play is over, and the player stays there.
    if (index >= cards.length - 1 || !dialog.open) stopAuto();
    else step("next");
  }, AUTO_MS);
}

/**
 * Marks a move button off at an end. It keeps the focus and stays in the tab order, so a key held
 * on it never sends the focus, and the key, to the other button. A press on it does nothing.
 */
function setOff(button: HTMLButtonElement, off: boolean): void {
  if (off) button.setAttribute("aria-disabled", "true");
  else button.removeAttribute("aria-disabled");
}

function isOff(button: HTMLButtonElement): boolean {
  return button.getAttribute("aria-disabled") === "true";
}

/** Tells a screen reader which card is shown and where it is. */
function say(): void {
  const card = cards[index];
  if (card) status.textContent = playerSays(card.name, index, cards.length);
}

/** Shows the card at `at`. `andSay` tells a screen reader which card it is, as on a move. */
function show(at: number, andSay: boolean): void {
  const card = cards[at];
  if (!card) return;
  index = at;
  // A press on the card that leaves is no tap or swipe on the next one.
  forgetPointer();
  stage.replaceChildren(card.draw());
  count.textContent = playerCount(index, cards.length);
  rail.replaceChildren(
    ...cards.map((_, segment) => {
      const part = document.createElement("span");
      // A new segment for each card shown, so its fill starts again.
      part.className =
        segment < index ? "player-segment is-full" : segment === index ? "player-segment is-full is-shown" : "player-segment";
      return part;
    }),
  );
  setOff(previous, index === 0);
  setOff(next, index === cards.length - 1);
  end.hidden = index !== cards.length - 1;
  if (andSay) say();
  if (isAuto()) startTimer();
}

/** A move by the person, which ends auto-play. Past an end there is no move, and nothing changes. */
function stepByHand(to: Step): void {
  if (move(index, cards.length, to) === index) return;
  stopAuto();
  step(to);
}

function step(to: Step): void {
  const at = move(index, cards.length, to);
  if (at === index) return;
  // "Replay" and "Download all as PNG" go with the last card, so they count as its buttons here.
  const onCard = stage.contains(document.activeElement) || end.contains(document.activeElement);
  show(at, true);
  // The focus was on a button that left with the card, e.g., an arrow pressed on "PNG", so it goes to "Next".
  if (onCard) next.focus();
}

/**
 * Takes the cards of a new draw. When the player is open, it draws the card it was on again, or
 * the last card when the list got shorter, and it shuts when there is no card.
 */
export function setPlayerCards(list: PlayerCard[]): void {
  cards = list;
  if (!dialog.open) return;
  if (cards.length === 0) dialog.close();
  else show(Math.min(index, cards.length - 1), false);
}

play.addEventListener("click", () => {
  if (cards.length === 0) return;
  // The page behind does not scroll while the player is open.
  document.documentElement.classList.add("is-playing");
  show(0, false);
  dialog.showModal();
  next.focus();
  // Said once the dialog is open: a live region that holds its text before it is shown is often not read.
  say();
});

previous.addEventListener("click", () => {
  if (!isOff(previous)) stepByHand("previous");
});
next.addEventListener("click", () => {
  if (!isOff(next)) stepByHand("next");
});
close.addEventListener("click", () => dialog.close());

auto.addEventListener("click", () => {
  if (isAuto()) {
    stopAuto();
    return;
  }
  auto.setAttribute("aria-pressed", "true");
  dialog.classList.add("is-auto");
  startTimer();
});

// "Replay" goes back to the first card. It hides itself there, so the focus goes to "Next".
replay.addEventListener("click", () => {
  stopAuto();
  show(0, true);
  next.focus();
});

// Closes the player and runs the page's own button, so the page's status says how it went. The
// focus goes to "Play" first: the page gives it back there when the archive is made.
downloadAll.addEventListener("click", () => {
  stopAuto();
  dialog.close();
  play.focus();
  pageDownloadAll.click();
});

// A press of a control of the card, e.g., "Alt text" or the hide switch, ends auto-play. This runs
// before the control's own click, so a redraw by the hide switch starts no timer.
stage.addEventListener(
  "click",
  (event) => {
    if (event.target instanceof Element && event.target.closest("button")) stopAuto();
  },
  true,
);

// A hidden tab ends auto-play, so no card goes by unseen.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") stopAuto();
});

/**
 * A swipe or a tap on the image. Only a pointer that goes down on the image is followed, so the
 * card's buttons stay buttons. A swipe moves when the pointer comes up. A tap moves on the click
 * that follows it, on the image, while the card is still there: a move on the way up would change
 * what is under the finger, and the click that a touch sends after it would press a button of the
 * next card. Every pointer, a mouse, a finger or a pen, sends that click after a tap. No click is
 * ever held back, so a button pressed after a move always works.
 */
interface Down {
  id: number;
  x: number;
  y: number;
  at: number;
  width: number;
}
/** The pointer that went down on the image, until it comes up, is cancelled, or the card changes. */
let down: Down | null = null;
/** The move a tap asks for, until the click on the image that follows it, another press, or a new card. */
let tapped: Step | null = null;

/** Forgets a press on the image, e.g., when the card it was on is gone. */
function forgetPointer(): void {
  down = null;
  tapped = null;
}

stage.addEventListener("pointerdown", (event) => {
  forgetPointer();
  const image = event.target instanceof Element ? event.target.closest(".card-image") : null;
  if (!image || !event.isPrimary || event.button !== 0) return;
  const box = image.getBoundingClientRect();
  down = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.clientX - box.left, width: box.width };
});
// A press on the image takes no focus and starts no text selection: the focus stays where it was.
stage.addEventListener("mousedown", (event) => {
  if (event.target instanceof Element && event.target.closest(".card-image")) event.preventDefault();
});
dialog.addEventListener("pointerup", (event) => {
  if (!down || event.pointerId !== down.id) return;
  const dx = event.clientX - down.x;
  const dy = event.clientY - down.y;
  const to = stepForPointer(dx, dy, down.at, down.width);
  down = null;
  if (to && isTap(dx, dy)) tapped = to;
  else if (to) stepByHand(to);
});
// The browser took the pointer, e.g., for a scroll up or down.
dialog.addEventListener("pointercancel", forgetPointer);
stage.addEventListener("click", (event) => {
  const to = tapped;
  tapped = null;
  if (to && event.target instanceof Element && event.target.closest(".card-image")) stepByHand(to);
});

document.addEventListener("keydown", (event) => {
  if (!dialog.open || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  const to = stepForKey(event.key, document.activeElement instanceof HTMLButtonElement);
  if (!to) return;
  // Space would scroll the dialog, and an arrow would move the page's own focus.
  event.preventDefault();
  stepByHand(to);
});

// A click on the dark ground closes. The ground belongs to the dialog itself, whose frame fills
// its whole box, so a click inside the frame has another target. The press must start there too,
// so a text selection dragged out of the frame does not close it.
let downOnGround = false;
dialog.addEventListener("pointerdown", (event) => {
  downOnGround = event.target === dialog;
});
dialog.addEventListener("click", (event) => {
  if (event.target === dialog && downOnGround) dialog.close();
  downOnGround = false;
});

// Escape, "Close" and a click on the ground all end here.
dialog.addEventListener("close", () => {
  stopAuto();
  forgetPointer();
  stage.replaceChildren();
  rail.replaceChildren();
  count.textContent = "";
  status.textContent = "";
  document.documentElement.classList.remove("is-playing");
  // A browser gives the focus back to what opened the dialog, but not every one does it alike.
  if (document.activeElement !== play) play.focus();
});
