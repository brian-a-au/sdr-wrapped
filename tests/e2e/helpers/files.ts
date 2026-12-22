import { readFileSync } from "node:fs";
import path from "node:path";
import type { Locator, Page } from "@playwright/test";

const FIXTURES = path.join(import.meta.dirname, "..", "..", "..", "fixtures");

// oxlint-disable-next-line typescript/no-explicit-any -- expected.json is read as loose data, and each test names the count it checks.
export const expected: { cja: Record<string, any>; aa: Record<string, any>; shapes: Record<string, any>; uneven: Record<string, any> } =
  JSON.parse(readFileSync(path.join(FIXTURES, "expected.json"), "utf8"));

export function fixture(...parts: string[]): string {
  return path.join(FIXTURES, ...parts);
}

export function fixtureText(...parts: string[]): string {
  return readFileSync(fixture(...parts), "utf8");
}

export interface TestFile {
  name: string;
  text: string;
}

function asUpload(file: TestFile): { name: string; mimeType: string; buffer: Buffer } {
  return { name: file.name, mimeType: "application/json", buffer: Buffer.from(file.text) };
}

/** Chooses files with the file picker. */
export async function chooseFiles(page: Page, files: Array<TestFile | string>): Promise<void> {
  await page.locator("#file-input").setInputFiles(files.map((file) => (typeof file === "string" ? file : asUpload(file))) as string[]);
}

/** Drops files on an element, as a drag from the desktop does. */
export async function dropFiles(page: Page, target: Locator, files: TestFile[]): Promise<void> {
  const transfer = await page.evaluateHandle((list) => {
    const data = new DataTransfer();
    for (const file of list) data.items.add(new File([file.text], file.name, { type: "application/json" }));
    return data;
  }, files);
  await target.dispatchEvent("dragenter", { dataTransfer: transfer });
  await target.dispatchEvent("dragover", { dataTransfer: transfer });
  await target.dispatchEvent("drop", { dataTransfer: transfer });
}

/** The rows of "What was read", as [name, label, detail]. */
export async function rows(page: Page): Promise<string[][]> {
  return page
    .locator("#files .file")
    .evaluateAll((items) =>
      items.map((item) => [".file-name", ".file-label", ".file-detail"].map((selector) => item.querySelector(selector)?.textContent ?? "")),
    );
}
