import { defineConfig, devices } from "@playwright/test";

/**
 * A port of its own, so the tests can run while "npm run preview" is open on 4173. Vite stops a
 * second preview server for one project unless it gets --bypass-lock, so the test server gets it.
 */
const PORT = 4183;

/** The tests for a phone and a tablet. */
const PHONE = /phone\.spec\.ts$/;

/** CI splits the tests over computers, e.g., E2E_SHARD=2/6. With no E2E_SHARD, every test runs here. */
const [current, total] = (process.env.E2E_SHARD ?? "1/1").split("/").map(Number);
if (!current || !total || current > total) throw new Error("E2E_SHARD must be, e.g., 2/6.");

export default defineConfig({
  shard: { current, total },
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: "retain-on-failure",
    // The "Time zone" select starts on UTC, and its second entry is the computer's zone. A test that needs another zone sets its own.
    timezoneId: "UTC",
  },
  // The tests run against a fresh build of the page, the same files that get published.
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
  },
  // The desktop browsers run every file but one. That one, phone.spec.ts, runs on copies of a phone
  // and a tablet, with touch: Safari's engine for the iPhone and the iPad, and Chromium for the
  // Android phone, whose window on its side is the least high of all.
  projects: [
    { name: "chromium", testIgnore: PHONE, use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", testIgnore: PHONE, use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", testIgnore: PHONE, use: { ...devices["Desktop Safari"] } },
    { name: "iphone", testMatch: PHONE, use: { ...devices["iPhone 17"] } },
    { name: "iphone-side", testMatch: PHONE, use: { ...devices["iPhone 17 landscape"] } },
    { name: "ipad", testMatch: PHONE, use: { ...devices["iPad Pro 11"] } },
    { name: "android", testMatch: PHONE, use: { ...devices["Pixel 9"] } },
    { name: "android-side", testMatch: PHONE, use: { ...devices["Pixel 9 landscape"] } },
  ],
});
