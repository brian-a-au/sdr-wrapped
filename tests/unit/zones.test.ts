import { describe, expect, it } from "vitest";
import { homeZone, zoneList } from "../../src/page/zones.ts";

describe("zoneList", () => {
  it("puts UTC first, keeps the browser's order, and adds the computer's zone in its place by name", () => {
    expect(zoneList(["Africa/Abidjan", "UTC", "Asia/Kolkata"], "Asia/Calcutta")).toEqual([
      "UTC",
      "Africa/Abidjan",
      "Asia/Calcutta",
      "Asia/Kolkata",
    ]);
    expect(zoneList(["Africa/Abidjan", "Asia/Kolkata"], "Asia/Kolkata")).toEqual(["UTC", "Africa/Abidjan", "Asia/Kolkata"]);
    expect(zoneList(["Africa/Abidjan"], "Pacific/Kiritimati")).toEqual(["UTC", "Africa/Abidjan", "Pacific/Kiritimati"]);
  });

  it("is UTC and the computer's zone for a browser with no list", () => {
    expect(zoneList(null, "Europe/Paris")).toEqual(["UTC", "Europe/Paris"]);
    expect(zoneList(null, "UTC")).toEqual(["UTC"]);
  });
});

describe("homeZone", () => {
  it("is the zone the browser names", () => {
    expect(homeZone("Asia/Tokyo")).toBe("Asia/Tokyo");
  });

  it("is UTC for a zone that is missing, empty, or one the browser does not know", () => {
    expect(homeZone(undefined)).toBe("UTC");
    expect(homeZone("")).toBe("UTC");
    expect(homeZone("Mars/Olympus")).toBe("UTC");
  });
});
