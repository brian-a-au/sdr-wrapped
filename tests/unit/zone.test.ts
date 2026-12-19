import { describe, expect, it } from "vitest";
import { localDate } from "../../src/cards/zone.ts";

describe("localDate", () => {
  it("gives the calendar date of a moment in the zone", () => {
    expect(localDate("2026-01-01T03:00:00.000Z", "America/Los_Angeles")).toEqual({
      year: 2025,
      month: 12,
      day: 31,
      weekday: 2,
      key: "2025-12-31",
    });
    expect(localDate("2026-01-01T03:00:00.000Z", "UTC")).toEqual({ year: 2026, month: 1, day: 1, weekday: 3, key: "2026-01-01" });
    expect(localDate("2026-01-01T03:00:00.000Z", "Pacific/Kiritimati").key).toBe("2026-01-01");
  });

  it("gives a time as written its own digits, whatever the zone", () => {
    for (const zone of ["UTC", "America/Los_Angeles", "Pacific/Kiritimati"]) {
      expect(localDate("2026-01-01T00:00:00.000", zone), zone).toEqual({ year: 2026, month: 1, day: 1, weekday: 3, key: "2026-01-01" });
    }
    expect(localDate("2026-03-08T23:59:59.999", "Pacific/Kiritimati").key).toBe("2026-03-08");
  });

  it("gives the same day on both sides of the hour the clocks go forward", () => {
    for (const time of ["2026-03-08T09:30:00.000Z", "2026-03-08T10:30:00.000Z"]) {
      expect(localDate(time, "America/Los_Angeles"), time).toEqual({ year: 2026, month: 3, day: 8, weekday: 6, key: "2026-03-08" });
    }
  });

  it("counts a zone it does not know, and an empty zone, as UTC, and never throws", () => {
    const utc = localDate("2026-06-01T12:00:00.000Z", "UTC");
    expect(utc.key).toBe("2026-06-01");
    expect(localDate("2026-06-01T12:00:00.000Z", "Mars/Olympus")).toEqual(utc);
    expect(localDate("2026-06-01T12:00:00.000Z", "")).toEqual(utc);
    expect(localDate("2026-06-01T23:30:00.000Z", "Mars/Olympus").key).toBe("2026-06-01");
  });

  it("finds a leap day, and the day after it, in a zone ahead of UTC", () => {
    expect(localDate("2028-02-29T23:30:00.000Z", "Asia/Tokyo")).toEqual({ year: 2028, month: 3, day: 1, weekday: 2, key: "2028-03-01" });
    expect(localDate("2028-02-29T10:00:00.000Z", "Asia/Tokyo").key).toBe("2028-02-29");
  });
});
