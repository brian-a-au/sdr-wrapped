import { expect, test } from "./helpers/test.ts";

const POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

test("the page carries a Content Security Policy that names no other site", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute("content", POLICY);
  expect(POLICY).not.toMatch(/https?:|\*|unsafe|data:|blob:/);
});

test("the page has no inline script and no inline style", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try with sample CJA SDR data" }).click();
  await expect(page.locator("#files .file")).not.toHaveCount(0);
  expect(await page.locator("script:not([src]), style, [style]").count()).toBe(0);
  expect(
    await page
      .locator("*")
      .evaluateAll((nodes) => nodes.flatMap((node) => node.getAttributeNames().filter((name) => name.startsWith("on")))),
  ).toEqual([]);
});

test("the policy stops a request to another site, an inline script and an inline style", async ({ page, outside }) => {
  await page.goto("./");
  const result = await page.evaluate(async () => {
    const sent = await fetch("https://example.com/").then(
      () => "sent",
      () => "stopped",
    );
    const script = document.createElement("script");
    script.textContent = "document.title = 'inline script ran'";
    document.head.append(script);
    const box = document.createElement("p");
    box.setAttribute("style", "color: rgb(1, 2, 3)");
    document.body.append(box);
    const color = getComputedStyle(box).color;
    return { sent, title: document.title, color };
  });
  expect(result).toEqual({ sent: "stopped", title: "sdr-wrapped", color: "rgb(20, 24, 38)" });

  await expect
    .poll(() => outside.violations.map((violation) => violation.replace(/(-elem|-attr)? .*$/, "")).toSorted())
    .toEqual(["connect-src", "script-src", "style-src"]);
  expect(outside.requests).toEqual([]);
  // The three violations were asked for. Empty the lists, so the checks after the test see only what was not.
  outside.violations.length = 0;
  outside.errors.length = 0;
});
