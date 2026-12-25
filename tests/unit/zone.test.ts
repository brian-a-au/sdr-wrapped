import { describe, expect, it } from "vitest";
import { localDate } from "../../src/read/zone.ts";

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

/** The date as the browser's own formatter gives it, asked for each moment. */
function asked(time: string, zone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" })
    .formatToParts(new Date(time))
    .filter((part) => part.type !== "literal")
    .map((part) => [part.type, part.value]);
  const { year, month, day, weekday } = Object.fromEntries(parts) as Record<string, string>;
  return `${year}-${month}-${day} ${weekday}`;
}

function given(time: string, zone: string): string {
  const { key, weekday } = localDate(time, zone);
  return `${key} ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][weekday]}`;
}

describe("localDate by a zone's offset", () => {
  it("agrees with the browser's formatter around each change of offset, also one at midnight and a day left out", () => {
    const changes: Array<[string, string]> = [
      ["America/Los_Angeles", "2026-11-01"],
      // The clocks went from 24:00 to 23:00 and from 0:00 to 1:00, so the change is at the edge of a day.
      ["America/Sao_Paulo", "2018-11-04"],
      ["America/Sao_Paulo", "2019-02-17"],
      ["America/Havana", "2026-03-08"],
      // Half an hour, and a zone 45 minutes off the hour.
      ["Australia/Lord_Howe", "2026-04-04"],
      ["Pacific/Chatham", "2026-04-04"],
      // Samoa had no December 30, 2011.
      ["Pacific/Apia", "2011-12-30"],
    ];
    for (const [zone, day] of changes) {
      const middle = Date.parse(`${day}T00:00:00.000Z`);
      for (let minutes = -48 * 60; minutes <= 72 * 60; minutes += 15) {
        for (const milliseconds of [-1, 0]) {
          const time = new Date(middle + minutes * 60_000 + milliseconds).toISOString();
          expect(given(time, zone), `${time} in ${zone}`).toBe(asked(time, zone));
        }
      }
    }
  });

  it("agrees with the browser's formatter at the edges of the years it works out by the offset, and outside them", () => {
    const edges = ["1889-06-01T00:10:00.000Z", "1989-12-31T23:59:59.999Z", "1990-01-01T00:00:00.000Z", "2100-12-31T23:59:59.999Z"];
    for (const time of [...edges, "2101-01-01T00:00:00.000Z"]) {
      for (const zone of ["UTC", "America/Los_Angeles", "Pacific/Kiritimati", "Asia/Kathmandu"]) {
        expect(given(time, zone), `${time} in ${zone}`).toBe(asked(time, zone));
      }
    }
  });
});
