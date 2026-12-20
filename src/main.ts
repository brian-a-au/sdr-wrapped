/**
 * The page: a drop zone, a file picker and the sample data. Files are read in this tab and kept
 * in memory until the page is reloaded. Nothing is stored and nothing is sent anywhere.
 */
import "./styles.css";
import { droppedFiles } from "./page/dropped.ts";
import { sampleSources } from "./page/sample.ts";
import { redrawCards, saveAll } from "./page/cards-view.ts";
import { addReadings, type Held } from "./page/held.ts";
import { element, showLoaded, showStatus } from "./page/view.ts";
import { buildModel } from "./read/build-model.ts";
import { type FileSource, readSources } from "./read/read-all.ts";
import { loadFonts } from "./render/canvas.ts";

const dropZone = element("drop-zone");
const heading = element("page").querySelector("h1");
const fileInput = element("file-input");
const buttons = [
  element("choose-files"),
  element("try-sample-cja"),
  element("try-sample-aa"),
  element("start-over"),
  element("download-all"),
  // The player is not opened while the page is busy, so nothing in it draws the cards again then.
  element("play"),
];

let held: Held = { files: [], onlySample: false, sampleFiles: 0 };
let busy = false;
/** True when the fonts came late while the page was busy, so the cards are drawn again after. */
let redrawLater = false;
/** What had the focus when the page became busy, to give it back after. */
let focusedBefore: Element | null = null;

/**
 * The choices for the cards and every control on a card. They are off while the page is busy, so
 * nothing draws the cards again while, e.g., "Download all" makes the archive from them.
 */
function cardControls(): Element[] {
  return [
    element("year-select"),
    element("zone-select"),
    element("shape-select"),
    element("card-name"),
    element("names-switch"),
    ...element("card-list").querySelectorAll("button"),
  ];
}

function setBusy(value: boolean): void {
  busy = value;
  if (value) focusedBefore = document.activeElement;
  for (const control of [...buttons, ...cardControls()]) control.toggleAttribute("disabled", value);
  // A browser can take the focus from a control that was turned off. It goes back if nothing else has it.
  if (
    !value &&
    focusedBefore instanceof HTMLElement &&
    focusedBefore.isConnected &&
    (document.activeElement ?? document.body) === document.body
  )
    focusedBefore.focus();
  if (!value) focusedBefore = null;
  if (!value && redrawLater) {
    redrawLater = false;
    redrawCards();
  }
}

/**
 * The card images are laid out with the page's own fonts, so the fonts are fetched as the page
 * opens. If one does not load, the cards are still drawn, with the browser's stand-in font. If the
 * fonts come after the page stopped waiting, the cards are drawn again with them.
 */
const fonts = loadFonts(() => {
  if (busy) redrawLater = true;
  else redrawCards();
}).catch(() => {});

/**
 * After a load is shown, the page is at its top with the focus on its heading. What was loaded is
 * above the drop zone, so the button that was pressed is far down, and a browser keeps it in view.
 * The heading is focused by script only. The next Tab is the first control of what was loaded.
 * It runs in add's finally, before setBusy, which then gives no focus back, since the heading has it.
 */
function toTop(): void {
  heading?.focus({ preventScroll: true });
  // A jump, since the stylesheet sets no smooth scrolling. With numbers, no browser can throw here.
  window.scrollTo(0, 0);
}

/** Reads the files and adds them to the ones the page holds. */
async function add(getSources: () => Promise<FileSource[]>, sample = false): Promise<void> {
  if (busy) return;
  setBusy(true);
  // True once the load is shown and held. The page then goes to its top, outside the try, so nothing
  // there can turn a load that was shown into "Something went wrong".
  let shown = false;
  try {
    showStatus("Reading files.");
    const sources = await getSources();
    if (sources.length === 0) {
      showStatus("No files were found in what you dropped.");
      return;
    }
    // A sample takes the place of what was loaded. On top of the sample alone, the sample's files
    // do not count toward the limit, since the new files may take its place. addReadings decides.
    const added = await readSources(sources, sample ? 0 : held.files.length - held.sampleFiles);
    // The page holds the new files only once they are shown. A load that fails leaves what was held as it was.
    const next = addReadings(held, added, sample);
    const loaded = buildModel(next.files);
    await fonts;
    showLoaded(loaded, next.onlySample);
    held = next;
    const read = loaded.files.filter((file) => file.status === "read").length;
    showStatus(
      loaded.ok
        ? `Done. ${read.toLocaleString("en-US")} of ${loaded.files.length.toLocaleString("en-US")} read.`
        : "These files cannot be used together.",
    );
    shown = true;
  } catch {
    showStatus("Something went wrong while reading. Try again, or reload the page.");
  } finally {
    if (shown) toTop();
    setBusy(false);
  }
}

element("choose-files").addEventListener("click", () => fileInput.click());

fileInput.addEventListener("change", () => {
  if (!(fileInput instanceof HTMLInputElement)) return;
  const files = [...(fileInput.files ?? [])];
  // Empty the input, so choosing the same file again fires a change.
  fileInput.value = "";
  void add(() => Promise.resolve(files));
});

element("try-sample-cja").addEventListener("click", () => void add(() => sampleSources("cja"), true));
element("try-sample-aa").addEventListener("click", () => void add(() => sampleSources("aa"), true));

element("download-all").addEventListener("click", () => {
  if (busy) return;
  setBusy(true);
  showStatus("Making the images.");
  saveAll()
    .then((count) => showStatus(`Done. ${count.toLocaleString("en-US")} ${count === 1 ? "image" : "images"} saved in one file.`))
    .catch(() => showStatus("The images could not be made. Reload the page and try again."))
    .finally(() => setBusy(false));
});

element("start-over").addEventListener("click", () => {
  held = { files: [], onlySample: false, sampleFiles: 0 };
  showLoaded(null);
  showStatus("");
});

function hasFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes("Files") ?? false;
}

// Without these, a file dropped beside the drop zone makes the browser open it and leave the page.
for (const type of ["dragover", "drop"] as const) {
  window.addEventListener(type, (event) => {
    if (hasFiles(event)) event.preventDefault();
  });
}

dropZone.addEventListener("dragenter", (event) => {
  if (hasFiles(event)) dropZone.classList.add("is-over");
});
dropZone.addEventListener("dragover", (event) => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  dropZone.classList.add("is-over");
});
dropZone.addEventListener("dragleave", (event) => {
  if (!(event.relatedTarget instanceof Node) || !dropZone.contains(event.relatedTarget)) dropZone.classList.remove("is-over");
});
dropZone.addEventListener("drop", (event) => {
  event.preventDefault();
  dropZone.classList.remove("is-over");
  const transfer = event.dataTransfer;
  if (!transfer) return;
  // The files must be taken from the event before the first await.
  const files = droppedFiles(transfer);
  void add(() => files);
});

showLoaded(null);
