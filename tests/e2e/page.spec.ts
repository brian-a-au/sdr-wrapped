import { expect, test } from "./helpers/test.ts";

test("shows the heading, the drop zone, the privacy notes and the footer", async ({ page }) => {
  await page.goto("./");
  await expect(page).toHaveTitle("sdr-wrapped");
  // The browser runs in UTC, so the page's year is the UTC year, whatever the zone of this computer.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Your ${new Date().getUTCFullYear()} implementation, wrapped.`);
  await expect(page.locator(".lede")).toHaveText(
    "Drop the Adobe Analytics (AA) or Customer Journey Analytics (CJA) SDR snapshots you already save. Get a set of cards about your team's year, ready to share.",
  );

  const dropZone = page.getByRole("region", { name: "Drop snapshot files here" });
  await expect(dropZone).toContainText(
    "aa_auto_sdr or cja_auto_sdr JSON output or snapshots, and sdr-grader JSON. One file works. A folder of dated snapshots unlocks more cards.",
  );
  await expect(dropZone.getByRole("button")).toHaveText(["Choose files", "AA", "CJA"]);
  const sample = dropZone.getByRole("group", { name: "Try with sample SDR data" });
  await expect(sample.locator("#sample-label")).toHaveText("Try with sample SDR data");
  await expect(sample.getByRole("button", { name: "Try with sample CJA SDR data" })).toHaveText("CJA");
  await expect(sample.getByRole("button", { name: "Try with sample AA SDR data" })).toHaveText("AA");

  const privacy = page.getByRole("complementary", { name: "Your files stay here" });
  await expect(privacy.getByRole("listitem")).toHaveText([
    "Read in this browser tab. Nothing is uploaded.",
    "Gone when you reload the page.",
    "People's names off by default. No IDs on any card.",
  ]);

  await expect(page.locator("main > .footnote")).toHaveText(
    "Made from files that aa_auto_sdr, cja_auto_sdr and sdr-grader write. sdr-wrapped is a personal project and is not affiliated with Adobe. Adobe, Adobe Analytics and Customer Journey Analytics are trademarks of Adobe Inc.",
  );
  await expect(page.getByRole("navigation").getByRole("link")).toHaveText(["How it works", "Privacy", "GitHub"]);
  // The link goes to the repository, not to the owner's profile.
  await expect(page.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/brian-a-au/sdr-wrapped");
});

test("says how it works in three steps", async ({ page }) => {
  await page.goto("./");
  const how = page.getByRole("region", { name: "How it works" });
  await expect(how.getByRole("listitem")).toHaveText([
    /^Save your SDR\. .*aa_auto_sdr or cja_auto_sdr/,
    /^Drop the files here\. .*in this browser tab/,
    /^Share your cards\. .*PNG/,
  ]);
});

// On a window as high as the page, nothing can scroll, so the link has to mark the place it goes to.
for (const [size, viewport] of [
  ["a window higher than the page", { width: 1920, height: 1600 }],
  ["a small window", { width: 1280, height: 600 }],
] as const) {
  test(`a link in the header shows and marks its place, in ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("./");
    const places = [
      { link: "How it works", place: page.getByRole("region", { name: "How it works" }) },
      { link: "Privacy", place: page.getByRole("complementary", { name: "Your files stay here" }) },
    ];
    for (const { place } of places) await expect(place).toHaveCSS("outline-style", "none");
    for (const { link, place } of places) {
      await page.getByRole("navigation").getByRole("link", { name: link }).click();
      await expect(place).toBeInViewport({ ratio: 1 });
      await expect(place).toHaveCSS("outline-style", "solid");
      // Only the place of the last link is marked.
      for (const other of places) if (other.link !== link) await expect(other.place).toHaveCSS("outline-style", "none");
    }
  });
}

test("shows nothing about files, and no cards, before a file is loaded", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("#loaded")).toBeHidden();
  await expect(page.locator("article")).toHaveCount(0);
  await expect(page.locator("#status")).toHaveText("");
});

test("uses the design's colors", async ({ page }) => {
  await page.goto("./");
  const color = (selector: string, property: string) =>
    page.locator(selector).evaluate((node, name) => getComputedStyle(node).getPropertyValue(name), property);
  expect(await color("body", "background-color")).toBe("rgb(241, 241, 233)");
  expect(await color("body", "color")).toBe("rgb(20, 24, 38)");
  expect(await color("#privacy", "background-color")).toBe("rgb(20, 24, 38)");
  // The heading is in the panel's light text, under a short lime bar.
  expect(await color("#privacy-title", "color")).toBe("rgb(230, 230, 230)");
  expect(await page.locator("#privacy-title").evaluate((node) => getComputedStyle(node, "::before").backgroundColor)).toBe(
    "rgb(200, 241, 105)",
  );
  expect(await color("#choose-files", "background-color")).toBe("rgb(20, 24, 38)");
  expect(await color("#drop-zone", "border-top-style")).toBe("dashed");
});

test("loads Space Grotesk and Inter from its own files", async ({ page, baseURL }) => {
  const fonts: string[] = [];
  page.on("response", (response) => {
    if (response.url().endsWith(".woff2") && response.ok()) fonts.push(response.url());
  });
  await page.goto("./");
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((font) => font.status === "loaded").map((font) => font.family.replaceAll('"', ""));
  });
  expect(loaded.toSorted()).toEqual(["Inter", "Space Grotesk"]);
  expect(fonts.toSorted()).toEqual([
    `${baseURL}fonts/inter-latin-wght-normal.woff2`,
    `${baseURL}fonts/space-grotesk-latin-wght-normal.woff2`,
  ]);
  expect(await page.getByRole("heading", { level: 1 }).evaluate((node) => getComputedStyle(node).fontFamily)).toContain("Space Grotesk");
  expect(await page.locator("body").evaluate((node) => getComputedStyle(node).fontFamily)).toContain("Inter");
});

test("serves the font license files next to the fonts", async ({ page }) => {
  for (const file of ["OFL-Inter.txt", "OFL-SpaceGrotesk.txt"]) {
    const response = await page.request.get(`./fonts/${file}`);
    expect(response.ok(), file).toBe(true);
    expect(await response.text(), file).toContain("SIL OPEN FONT LICENSE Version 1.1");
  }
});

test("puts the AA sample before the CJA sample, on the page and for the keyboard", async ({ page, browserName }) => {
  await page.goto("./");
  const sample = page.getByRole("group", { name: "Try with sample SDR data" });
  await expect(sample.getByRole("button")).toHaveText(["AA", "CJA"]);
  await sample.getByRole("button", { name: "Try with sample AA SDR data" }).focus();
  // WebKit on the Mac moves to a button with Option and Tab. Tab alone skips buttons there.
  await page.keyboard.press(browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab");
  await expect(sample.getByRole("button", { name: "Try with sample CJA SDR data" })).toBeFocused();
});

test("opens the file picker from the keyboard", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Choose files" }).focus();
  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  expect((await chooser).isMultiple()).toBe(true);
});

test("fits a narrow screen with no sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#files .file")).not.toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
