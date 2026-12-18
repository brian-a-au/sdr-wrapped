/**
 * Checks the checks. The helper in helpers/test.ts fails a test when the page asks another
 * origin for anything. This test makes a page do that, and looks for the record of it.
 */
import { expect, test } from "./helpers/test.ts";

test("the test helper sees and stops a request to another origin", async ({ page, outside }) => {
  // A page with no Content Security Policy, so the request is tried.
  await page.route("**/no-policy.html", (route) =>
    route.fulfill({ contentType: "text/html", body: '<!doctype html><title>t</title><img src="https://example.com/a.png" alt="">' }),
  );
  await page.goto("./no-policy.html");
  await expect.poll(() => outside.requests).toEqual(["https://example.com/a.png"]);
  expect(await page.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(0);
  outside.requests.length = 0;
  outside.errors.length = 0;
});

test("the test helper sees an error in the page", async ({ page, outside }) => {
  await page.goto("./");
  await page.evaluate(() => {
    console.error("made by the test");
    setTimeout(() => {
      throw new Error("thrown by the test");
    });
  });
  await expect.poll(() => outside.errors).toEqual(["made by the test", "Error: thrown by the test"]);
  outside.errors.length = 0;
});
