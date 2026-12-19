import { describe, expect, it } from "vitest";
import { homeZone, zoneList } from "../../src/page/zones.ts";

describe("zoneList", () => {
  it("puts UTC first, the computer's zone second, then the browser's zones in its order, with no repeat", () => {
    const listed = ["Africa/Abidjan", "UTC", "Asia/Kolkata"];
    expect(zoneList(listed, "Asia/Calcutta")).toEqual(["UTC", "Asia/Calcutta", "Africa/Abidjan", "Asia/Kolkata"]);
    expect(zoneList(listed, "Asia/Kolkata")).toEqual(["UTC", "Asia/Kolkata", "Africa/Abidjan"]);
    expect(zoneList(listed, "UTC")).toEqual(["UTC", "Africa/Abidjan", "Asia/Kolkata"]);
    expect(zoneList(["Africa/Abidjan", "Africa/Abidjan"], "Pacific/Kiritimati")).toEqual(["UTC", "Pacific/Kiritimati", "Africa/Abidjan"]);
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

  it("is UTC for another name of UTC, so the list does not hold UTC twice", () => {
    for (const name of ["Etc/UTC", "Etc/GMT", "GMT", "Universal", "Zulu"]) expect(homeZone(name), name).toBe("UTC");
    expect(zoneList(["Africa/Abidjan"], homeZone("Etc/UTC"))).toEqual(["UTC", "Africa/Abidjan"]);
  });

  it("is not UTC for a zone that is only near it", () => {
    // London keeps UTC's clock in winter only, and "Etc/GMT+1" is an hour behind it.
    expect(homeZone("Europe/London")).toBe("Europe/London");
    expect(homeZone("Etc/GMT+1")).toBe("Etc/GMT+1");
  });
});
