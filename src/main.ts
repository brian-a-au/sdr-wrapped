/**
 * The page: a drop zone, a file picker and the sample data. Files are read in this tab and kept
 * in memory until the page is reloaded. Nothing is stored and nothing is sent anywhere.
 */
import "./styles.css";
import { droppedFiles } from "./page/dropped.ts";
import { sampleSources } from "./page/sample.ts";
import { element, showLoaded, showStatus } from "./page/view.ts";
import { buildModel } from "./read/build-model.ts";
import type { FileReading } from "./read/model.ts";
import { type FileSource, readSources } from "./read/read-all.ts";

const dropZone = element("drop-zone");
const fileInput = element("file-input");
const buttons = [element("choose-files"), element("try-sample-cja"), element("try-sample-aa"), element("start-over")];

/** Every file read since the page loaded or since "Start over". */
let held: FileReading[] = [];
let busy = false;

function setBusy(value: boolean): void {
  busy = value;
  for (const button of buttons) button.toggleAttribute("disabled", value);
}

/** Reads the files and adds them to the ones the page holds. */
async function add(getSources: () => Promise<FileSource[]>, replace = false): Promise<void> {
  if (busy) return;
  setBusy(true);
  try {
    showStatus("Reading files.");
    const sources = await getSources();
    if (sources.length === 0) {
      showStatus("No files were found in what you dropped.");
      return;
    }
    if (replace) held = [];
    held = [...held, ...(await readSources(sources, held.length))];
    const loaded = buildModel(held);
    showLoaded(loaded);
    const read = loaded.files.filter((file) => file.status === "read").length;
    showStatus(
      loaded.ok
        ? `Done. ${read.toLocaleString("en-US")} of ${loaded.files.length.toLocaleString("en-US")} read.`
        : "These files cannot be used together.",
    );
  } catch {
    showStatus("Something went wrong while reading. Reload the page and try again.");
  } finally {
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

element("start-over").addEventListener("click", () => {
  held = [];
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
