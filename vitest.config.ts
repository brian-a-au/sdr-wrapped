import { defineConfig } from "vitest/config";

/** Every unit test runs once in each of these zones, so no card can depend on the zone it runs in. */
const ZONES = ["UTC", "America/Los_Angeles", "Pacific/Kiritimati"];

export default defineConfig({
  test: {
    projects: ZONES.map((zone) => ({
      test: {
        name: zone,
        include: ["tests/unit/**/*.test.ts"],
        environment: "node" as const,
        // TZ counts only in a process of its own. In a worker thread it is ignored without a word,
        // and tests/unit/test-zone.test.ts fails.
        pool: "forks" as const,
        env: { TZ: zone },
      },
    })),
  },
});
