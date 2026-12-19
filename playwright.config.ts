import { defineConfig, devices } from "@playwright/test";

/**
 * A port of its own, so the tests can run while "npm run preview" is open on 4173. Vite stops a
 * second preview server for one project unless it gets --bypass-lock, so the test server gets it.
 */
const PORT = 4183;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: "retain-on-failure",
    // The page starts on the computer's zone, and the sample's planted counts are in UTC. A test that needs another zone sets its own.
    timezoneId: "UTC",
  },
  // The tests run against a fresh build of the page, the same files that get published.
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
});
