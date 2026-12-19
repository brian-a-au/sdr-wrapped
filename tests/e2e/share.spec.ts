/** Sharing a card through the system's share sheet, and the two links to post the page. */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { cardsInPageFonts } from "./helpers/fonts.ts";
import { holdPng, pngsRead, releasePng } from "./helpers/hold-png.ts";
import { expect, test } from "./helpers/test.ts";

/** What the page handed to the share sheet, as the recorder kept it. */
interface Shared {
  /** The files each canShare call was asked about. */
  asked: { name: string; type: string; size: number }[];
  /** How many times share was called, counted as the call begins. */
  calls: number;
  shares: {
    /** The keys of what the page handed over, e.g., ["files"]. */
    keys: string[];
    files: { name: string; type: string; head: number[]; sha256: string }[];
    /** True when the click's permission still held when the page called share. */
    active: boolean | null;
  }[];
}

/**
 * How the recorder answers: "share" takes the file, "abort" is the person closing the sheet,
 * "busy" is a sheet still open from an earlier click, "fail" is any other failure, "cannot" is a
 * canShare that says no, and "missing" is a browser with no canShare at all.
 */
type Answer = "share" | "abort" | "busy" | "fail" | "cannot" | "missing";

/** Puts a recorder in place of navigator.canShare and navigator.share before the page loads. */
async function recordShare(page: Page, answer: Answer): Promise<void> {
  await page.addInitScript((how: Answer) => {
    const record: Shared = { asked: [], calls: 0, shares: [] };
    Object.assign(globalThis, { shared: record });
    const canShare = (data?: ShareData) => {
      for (const file of data?.files ?? []) record.asked.push({ name: file.name, type: file.type, size: file.size });
      return how !== "cannot";
    };
    Object.defineProperty(navigator, "canShare", { value: how === "missing" ? undefined : canShare, configurable: true });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: ShareData) => {
        record.calls += 1;
        const active = (navigator as { userActivation?: { isActive: boolean } }).userActivation?.isActive ?? null;
        const files = [];
        for (const file of data.files ?? []) {
          const bytes = await file.arrayBuffer();
          const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
          const sha256 = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
          files.push({ name: file.name, type: file.type, head: Array.from(new Uint8Array(bytes, 0, 8)), sha256 });
        }
        record.shares.push({ keys: Object.keys(data), files, active });
        if (how === "abort") throw new DOMException("The person closed the share sheet.", "AbortError");
        if (how === "busy") throw new DOMException("A share is already open.", "InvalidStateError");
        if (how === "fail") throw new DOMException("The share failed.", "DataError");
      },
    });
  }, answer);
}

async function shared(page: Page): Promise<Shared> {
  return page.evaluate(() => (globalThis as unknown as { shared: Shared }).shared);
}

async function loadSample(page: Page): Promise<void> {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#card-list article svg")).toHaveCount(15);
}

/** How long making a card's PNG may take. Headless Chromium can wait for an idle moment first. */
const MAKING_PNG = { timeout: 15_000 };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

test("Share hands the share sheet the card's PNG alone, named and made as the download is", async ({ page }) => {
  await recordShare(page, "share");
  await loadSample(page);
  // No late redraw with the page's fonts may drop the kept PNG between the steps below.
  await cardsInPageFonts(page);
  const card = page.getByRole("article", { name: "Busiest month", exact: true });
  const share = card.getByRole("button", { name: "Share Busiest month" });
  await expect(share).toHaveText("Share");
  await expect(share).toHaveAttribute("id", "share-busiest-month");
  await expect(page.getByRole("button", { name: /^Share / })).toHaveCount(15);
  // canShare was asked about a small made-up PNG, never about a card's image.
  const { asked } = await shared(page);
  expect(asked.length).toBeGreaterThan(0);
  for (const file of asked) expect(file.type).toBe("image/png");
  for (const file of asked) expect(file.size).toBeLessThan(100);

  await share.click();
  await expect.poll(async () => (await shared(page)).shares.length, MAKING_PNG).toBe(1);
  const [handed] = (await shared(page)).shares;
  // Only the file: no text, no title and no address.
  expect(handed?.keys).toEqual(["files"]);
  expect(handed?.files).toHaveLength(1);
  const [file] = handed?.files ?? [];
  expect(file?.type).toBe("image/png");
  expect(file?.head).toEqual(PNG_SIGNATURE);
  // No check of the click's permission here: on a first click the PNG is made after it, and
  // headless Chromium can take longer than the permission lasts. The next test checks it.

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    card.getByRole("button", { name: "Download Busiest month as PNG" }).click(),
  ]);
  expect(file?.name).toBe(download.suggestedFilename());
  expect(file?.sha256).toBe(
    createHash("sha256")
      .update(await readFile(await download.path()))
      .digest("hex"),
  );
  // A share that worked shows nothing: the share sheet itself says it.
  expect(await share.textContent()).toBe("Share");
  expect(await page.locator("#card-status").textContent()).toBe("");
});

test("with Story chosen, Share hands over the story PNG that the PNG button saves, by its name", async ({ page }) => {
  await recordShare(page, "share");
  await loadSample(page);
  await page.getByLabel("Shape", { exact: true }).selectOption("story");
  // No late redraw with the page's fonts may drop the kept PNG between the steps below.
  await cardsInPageFonts(page);
  const card = page.getByRole("article", { name: "Busiest day", exact: true });
  await expect(card.locator("svg")).toHaveAttribute("viewBox", "0 0 1080 1920");
  await card.getByRole("button", { name: "Share Busiest day" }).click();
  await expect.poll(async () => (await shared(page)).shares.length, MAKING_PNG).toBe(1);
  const [file] = (await shared(page)).shares[0]?.files ?? [];
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    card.getByRole("button", { name: "Download Busiest day as PNG" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/-3-busiest-day-story\.png$/);
  expect(file?.name).toBe(download.suggestedFilename());
  expect(file?.sha256).toBe(
    createHash("sha256")
      .update(await readFile(await download.path()))
      .digest("hex"),
  );
});

test("with the card's PNG already made, the share starts while the click's permission holds", async ({ page }) => {
  await recordShare(page, "share");
  await loadSample(page);
  // No late redraw with the page's fonts may drop the kept PNG between the steps below.
  await cardsInPageFonts(page);
  const card = page.getByRole("article", { name: "Approved", exact: true });
  // The download makes the PNG, and the page keeps it while the card is shown.
  await Promise.all([page.waitForEvent("download"), card.getByRole("button", { name: "Download Approved as PNG" }).click()]);
  await card.getByRole("button", { name: "Share Approved" }).click();
  await expect.poll(async () => (await shared(page)).shares.length).toBe(1);
  expect((await shared(page)).shares[0]?.active).toBe(true);
});

test("closing the share sheet shows nothing", async ({ page }) => {
  await recordShare(page, "abort");
  await loadSample(page);
  const share = page.getByRole("button", { name: "Share Approved" });
  await share.click();
  await expect.poll(async () => (await shared(page)).shares.length, MAKING_PNG).toBe(1);
  // Read at once: the page answers the refused share before the recorder can be read.
  expect(await share.textContent()).toBe("Share");
  expect(await page.locator("#card-status").textContent()).toBe("");
  await expect(page.locator("#problem")).toBeHidden();
});

test("a second click while the share sheet is open shows nothing", async ({ page }) => {
  await recordShare(page, "busy");
  await loadSample(page);
  const share = page.getByRole("button", { name: "Share Approved" });
  await share.click();
  await expect.poll(async () => (await shared(page)).shares.length, MAKING_PNG).toBe(1);
  // Read at once: the page answers the refused share before the recorder can be read.
  expect(await share.textContent()).toBe("Share");
  expect(await page.locator("#card-status").textContent()).toBe("");
});

test("a share whose PNG comes after the cards were drawn again hands over nothing and shows nothing", async ({ page }) => {
  // The page's timers run on a clock the test moves, to look past the live region's short wait.
  await page.clock.install();
  await holdPng(page);
  await recordShare(page, "share");
  await loadSample(page);
  const card = page.getByRole("article", { name: "Vintage award", exact: true });
  const first = card.getByRole("button", { name: "Share Vintage award" });
  const old = await first.elementHandle();
  await first.click();
  // The held PNG shows the name. The image on the page now hides it.
  await card.getByRole("button", { name: "Hide name", pressed: false }).click();
  await expect(card.getByRole("button", { name: "Hide name", pressed: true })).toBeVisible();
  await releasePng(page);
  // Once the page has the PNG's bytes, it decides before the test can look. It called nothing.
  await expect.poll(async () => pngsRead(page), MAKING_PNG).toBe(1);
  expect((await shared(page)).calls).toBe(0);
  await page.clock.runFor(500);
  expect(await old?.textContent()).toBe("Share");
  expect(await card.getByRole("button", { name: "Share Vintage award" }).textContent()).toBe("Share");
  expect(await page.locator("#card-status").textContent()).toBe("");
});

test("a share that fails reads Not shared, and then Share again", async ({ page }) => {
  await recordShare(page, "fail");
  await loadSample(page);
  const share = page.getByRole("button", { name: "Share Approved" });
  await share.click();
  await expect(share).toHaveText("Not shared", MAKING_PNG);
  await expect(page.locator("#card-status")).toHaveText("Not shared");
  await expect(page.locator("#problem")).toBeHidden();
  await expect(share).toHaveText("Share");
  await expect(page.locator("#card-status")).toHaveText("");
});

for (const answer of ["cannot", "missing"] as const) {
  test(`with canShare ${answer === "cannot" ? "saying no" : "missing"}, there is no Share button`, async ({ page }) => {
    await recordShare(page, answer);
    await loadSample(page);
    await expect(page.getByRole("button", { name: /as PNG$/ })).toHaveCount(16);
    await expect(page.getByRole("button", { name: /^Share / })).toHaveCount(0);
  });
}

test.describe("with the real share sheet", () => {
  // Only WebKit on macOS has a share sheet these tests can use. Elsewhere navigator.share may be
  // missing, may refuse files, or may never settle with no share sheet to answer it. CI runs on
  // Linux, so it never runs this test: there, the tests above with the recorder are all the share
  // tests that run.
  test.skip(
    ({ browserName }) => browserName !== "webkit" || process.platform !== "darwin",
    "Only WebKit on macOS has navigator.share with files here.",
  );

  test("the share starts inside the click's permission, after the PNG is made", async ({ page }) => {
    await page.goto("./");
    const canShare = await page.evaluate(() => {
      if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
      return navigator.canShare({ files: [new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "card.png", { type: "image/png" })] });
    });
    test.skip(!canShare, "This browser cannot share a PNG file.");
    // The real share is kept. The page's call is only watched, to see how it ended.
    await page.addInitScript(() => {
      if (typeof navigator.share !== "function") return;
      const share = navigator.share.bind(navigator);
      const ended: string[] = [];
      Object.assign(globalThis, { ended });
      navigator.share = (data?: ShareData) => {
        const promise = share(data);
        promise.then(
          () => ended.push("shared"),
          (error: unknown) => ended.push(error instanceof DOMException ? error.name : "error"),
        );
        return promise;
      };
    });
    await loadSample(page);
    await page.getByRole("button", { name: "Share Approved" }).click();
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as { ended: string[] }).ended), MAKING_PNG).toEqual(["shared"]);
    await expect(page.getByRole("button", { name: "Share Approved" })).toHaveText("Share");
  });
});

test("the links to post the page carry its address alone, open a new tab, and are never clicked", async ({ page }) => {
  await page.goto("./");
  const linkedIn = page.getByRole("link", { name: "Post a link on LinkedIn" });
  const x = page.getByRole("link", { name: "Post a link on X" });
  // With no cards, the links are hidden with them.
  await expect(linkedIn).toBeHidden();
  await expect(x).toBeHidden();

  await loadSample(page);
  await expect(linkedIn).toBeVisible();
  await expect(linkedIn).toHaveAttribute(
    "href",
    "https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fbrian-a-au.github.io%2Fsdr-wrapped%2F",
  );
  await expect(x).toBeVisible();
  await expect(x).toHaveAttribute("href", "https://x.com/intent/post?url=https%3A%2F%2Fbrian-a-au.github.io%2Fsdr-wrapped%2F");
  for (const link of [linkedIn, x]) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  await expect(page.locator("#post-links")).toContainText(
    "Each opens the site with a link to this page, and nothing more. Add a card there yourself: attach its PNG, or paste it if you copied it.",
  );
});
