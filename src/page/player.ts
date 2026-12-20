/**
 * The player: the cards one at a time, large, in a modal dialog. It knows nothing about cards.
 * After every draw, the page hands it the cards in order, each with its name and a function that
 * draws it with its buttons, so a card in the player is the card on the page. It holds one card at
 * a time, and none while it is shut. Nothing the person does here is stored.
 */
import { playerCount, playerSays } from "./describe.ts";
import { move, type Step, stepForKey } from "./steps.ts";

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

/** The cards of the last draw, in the order the player shows them. */
let cards: PlayerCard[] = [];
/** The card shown, counted from 0. */
let index = 0;

/** Shows the card at `at`. `say` tells a screen reader which card it is, as on a move. */
function show(at: number, say: boolean): void {
  const card = cards[at];
  if (!card) return;
  index = at;
  stage.replaceChildren(card.draw());
  count.textContent = playerCount(index, cards.length);
  rail.replaceChildren(
    ...cards.map((_, segment) => {
      const part = document.createElement("span");
      part.className = segment <= index ? "player-segment is-full" : "player-segment";
      return part;
    }),
  );
  const focused = document.activeElement;
  previous.disabled = index === 0;
  next.disabled = index === cards.length - 1;
  // A button that was just turned off loses the focus, so it goes to the other one.
  if (focused === next && next.disabled) (previous.disabled ? close : previous).focus();
  if (focused === previous && previous.disabled) (next.disabled ? close : next).focus();
  if (say) status.textContent = playerSays(card.name, index, cards.length);
}

function step(to: Step): void {
  const at = move(index, cards.length, to);
  if (at === index) return;
  const onCard = stage.contains(document.activeElement);
  show(at, true);
  // The focus was on a button of the card that left, e.g., an arrow pressed on "PNG", so it goes to a move.
  if (onCard) (next.disabled ? previous : next).focus();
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
  show(0, true);
  dialog.showModal();
  (next.disabled ? close : next).focus();
});

previous.addEventListener("click", () => step("previous"));
next.addEventListener("click", () => step("next"));
close.addEventListener("click", () => dialog.close());

document.addEventListener("keydown", (event) => {
  if (!dialog.open || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  const to = stepForKey(event.key, document.activeElement instanceof HTMLButtonElement);
  if (!to) return;
  // Space would scroll the dialog, and an arrow would move the page's own focus.
  event.preventDefault();
  step(to);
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
  stage.replaceChildren();
  rail.replaceChildren();
  count.textContent = "";
  status.textContent = "";
  document.documentElement.classList.remove("is-playing");
  // A browser gives the focus back to what opened the dialog, but not every one does it alike.
  if (document.activeElement !== play) play.focus();
});
