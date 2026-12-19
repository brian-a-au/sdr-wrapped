/**
 * Turns a drop into a list of files. A drop can hold folders, which the browser gives as
 * entries to walk. The walk has a depth limit and a file limit, so a huge folder cannot hang the page.
 */
import { byCodeUnit } from "../read/compare.ts";
import { MAX_FILES } from "../read/limits.ts";

const MAX_DEPTH = 8;

function isFile(entry: FileSystemEntry): entry is FileSystemFileEntry {
  return entry.isFile;
}

function isFolder(entry: FileSystemEntry): entry is FileSystemDirectoryEntry {
  return entry.isDirectory;
}

function fileOf(entry: FileSystemFileEntry): Promise<File | null> {
  return new Promise((resolve) => {
    entry.file(resolve, () => resolve(null));
  });
}

/** A folder gives its entries in batches. An empty batch is the end. */
function batchOf(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve) => {
    reader.readEntries(resolve, () => resolve([]));
  });
}

async function walk(entry: FileSystemEntry, depth: number, out: File[]): Promise<void> {
  if (out.length > MAX_FILES) return;
  if (isFile(entry)) {
    const file = await fileOf(entry);
    if (file) out.push(file);
    return;
  }
  if (!isFolder(entry) || depth >= MAX_DEPTH) return;
  const reader = entry.createReader();
  for (let batch = await batchOf(reader); batch.length > 0 && out.length <= MAX_FILES; batch = await batchOf(reader)) {
    for (const child of batch.toSorted((a, b) => byCodeUnit(a.name, b.name))) await walk(child, depth + 1, out);
  }
}

/** The files of a drop, with the files inside dropped folders. */
export async function droppedFiles(transfer: DataTransfer): Promise<File[]> {
  // The items are only valid while the drop event is handled, so take what is needed from them first.
  const taken = [...transfer.items]
    .filter((item) => item.kind === "file")
    .map((item) => ({ entry: typeof item.webkitGetAsEntry === "function" ? item.webkitGetAsEntry() : null, file: item.getAsFile() }));
  if (taken.length === 0) return [...transfer.files];

  const files: File[] = [];
  for (const { entry, file } of taken) {
    if (entry?.isDirectory) await walk(entry, 0, files);
    else if (file) files.push(file);
  }
  return files;
}
