/** The zone each run of the unit tests is in. vitest.config.ts runs every file once in each of three. */
import { expect, it } from "vitest";
import config from "../../vitest.config.ts";

it("runs every unit test in three zones, each one really in force", () => {
  const projects = (config.test?.projects ?? []) as Array<{ test: { include: string[]; env: { TZ: string } } }>;
  expect(projects.map((project) => project.test.env.TZ)).toEqual(["UTC", "America/Los_Angeles", "Pacific/Kiritimati"]);
  for (const project of projects) expect(project.test.include).toEqual(["tests/unit/**/*.test.ts"]);
  expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(process.env.TZ);
  expect(new Date("2026-07-01T00:00:00").toISOString()).toBe(
    {
      UTC: "2026-07-01T00:00:00.000Z",
      "America/Los_Angeles": "2026-07-01T07:00:00.000Z",
      "Pacific/Kiritimati": "2026-06-30T10:00:00.000Z",
    }[process.env.TZ ?? ""],
  );
});
