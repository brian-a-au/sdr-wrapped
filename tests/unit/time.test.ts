import { describe, expect, it } from "vitest";
import { digitsOf, millisOf, parseTimestamp } from "../../src/read/time.ts";

describe("parseTimestamp", () => {
  it("reads ISO times with Z, with an offset, and with fractions of a second", () => {
    expect(parseTimestamp("2026-03-28T13:00:00Z")?.iso).toBe("2026-03-28T13:00:00.000Z");
    expect(parseTimestamp("2026-03-28T06:00:00-07:00")?.iso).toBe("2026-03-28T13:00:00.000Z");
    expect(parseTimestamp("2026-03-28T15:30:00.123456+02:30")?.iso).toBe("2026-03-28T13:00:00.123Z");
    expect(parseTimestamp("2026-03-28T13:00:00+0000")?.iso).toBe("2026-03-28T13:00:00.000Z");
  });

  it("reads a time in the usual shape as it reads the same time in a rarer one", () => {
    // The usual shape is read from its digits alone. "+0000" and a space are read the long way, to the same moment.
    const days = ["1989-12-31", "1990-01-01", "2026-02-28", "2026-02-29", "2028-02-29", "2026-04-30", "2026-04-31", "2099-12-28"];
    const times = ["00:00:00", "23:59:59", "24:00:00", "09:60:00", "09:00:60", "09:00:00.120", "09:00:00.999"];
    for (const day of [...days, "2100-06-01", "2101-01-01", "2026-13-01", "2026-00-10", "2026-01-00"]) {
      for (const time of times) {
        const rare = parseTimestamp(`${day} ${time}+0000`);
        for (const zone of ["Z", "+00:00"]) expect(parseTimestamp(` ${day}T${time}${zone}`), `${day}T${time}${zone}`).toEqual(rare);
      }
    }
    expect(parseTimestamp("2026-03-28T09:00:00.120Z")).toEqual({ iso: "2026-03-28T09:00:00.120Z", zoneGuessed: null });
    expect(parseTimestamp("2026-03-28T09:00:00Z")).toEqual({ iso: "2026-03-28T09:00:00.000Z", zoneGuessed: null });
  });

  it("reads a lowercase z as UTC, with no note about the zone", () => {
    expect(parseTimestamp("2026-03-28T06:00:00z")).toEqual({ iso: "2026-03-28T06:00:00.000Z", zoneGuessed: null });
  });

  it("keeps a time with no zone, and a date alone, as the file writes it, with no Z", () => {
    expect(parseTimestamp("2026-03-28 06:00:00")).toEqual({ iso: "2026-03-28T06:00:00.000", zoneGuessed: null });
    expect(parseTimestamp("2026-03-28 13:00")?.iso).toBe("2026-03-28T13:00:00.000");
    expect(parseTimestamp("2026-03-28T13:00:05")?.iso).toBe("2026-03-28T13:00:05.000");
    expect(parseTimestamp("2026-03-28")?.iso).toBe("2026-03-28T00:00:00.000");
    expect(parseTimestamp("  2026-03-28  ")?.zoneGuessed).toBeNull();
  });

  it("reads the zone names that cja_auto_sdr writes after the time", () => {
    expect(parseTimestamp("2026-03-28 06:00:00 PDT")).toEqual({ iso: "2026-03-28T13:00:00.000Z", zoneGuessed: null });
    expect(parseTimestamp("2026-01-28 06:00:00 PST")?.iso).toBe("2026-01-28T14:00:00.000Z");
    expect(parseTimestamp("2026-01-28 06:00:00 UTC")?.iso).toBe("2026-01-28T06:00:00.000Z");
    expect(parseTimestamp("2026-07-01 12:00:00 CEST")?.iso).toBe("2026-07-01T10:00:00.000Z");
    expect(parseTimestamp("2026-01-28 06:00:00 pst")?.zoneGuessed).toBeNull();
  });

  it("keeps a time with a zone name it does not know as the file writes it, and says which name it was", () => {
    expect(parseTimestamp("2026-03-28 06:00:00 XYZ")).toEqual({ iso: "2026-03-28T06:00:00.000", zoneGuessed: "XYZ" });
    const parsed = parseTimestamp("2026-03-28 06:00:00 CST");
    expect(parsed?.iso).toBe("2026-03-28T06:00:00.000");
    expect(parsed?.zoneGuessed).toBe("CST");
  });

  it("keeps a time with a long zone name, as Windows writes it, as the file writes it, and keeps the name as written", () => {
    for (const zone of ["Pacific Daylight Time", "W. Europe Standard Time", "Mitteleuropäische Zeit"]) {
      const parsed = parseTimestamp(`2026-03-28 06:00:00 ${zone}`);
      expect(parsed?.iso, zone).toBe("2026-03-28T06:00:00.000");
      expect(parsed?.zoneGuessed, zone).toBe(zone);
    }
  });

  it("reads Coordinated Universal Time as UTC, in any letter case, with no note about the zone", () => {
    for (const zone of ["Coordinated Universal Time", "coordinated universal time"]) {
      expect(parseTimestamp(`2026-03-28 06:00:00 ${zone}`), zone).toEqual({ iso: "2026-03-28T06:00:00.000Z", zoneGuessed: null });
    }
  });

  it("reads UTC or GMT with an offset after it, with no note about the zone", () => {
    for (const zone of ["UTC+2", "UTC+02:00", "GMT+0200", "utc+2"]) {
      expect(parseTimestamp(`2026-03-28 06:00:00 ${zone}`), zone).toEqual({ iso: "2026-03-28T04:00:00.000Z", zoneGuessed: null });
    }
    expect(parseTimestamp("2026-03-28 06:00:00 UTC-08:00")).toEqual({ iso: "2026-03-28T14:00:00.000Z", zoneGuessed: null });
  });

  it("reads GMT with an offset of one digit, with no note about the zone", () => {
    expect(parseTimestamp("2026-03-28 06:00:00 GMT-8")).toEqual({ iso: "2026-03-28T14:00:00.000Z", zoneGuessed: null });
  });

  it("keeps UTC with a sign and no hours, or with text after the offset, as the file writes it, and keeps the zone as written", () => {
    for (const zone of ["UTC+", "UTC+2 extra"]) {
      expect(parseTimestamp(`2026-03-28 06:00:00 ${zone}`), zone).toEqual({ iso: "2026-03-28T06:00:00.000", zoneGuessed: zone });
    }
  });

  it("gives null for UTC with an offset no zone has", () => {
    expect(parseTimestamp("2026-03-28 06:00:00 UTC+15")).toBeNull();
    expect(parseTimestamp("2026-03-28 06:00:00 UTC+02:60")).toBeNull();
  });

  it("gives null for a zone name that is too long or holds other characters", () => {
    const longest = `A${"b".repeat(63)}`;
    expect(parseTimestamp(`2026-03-28 06:00:00 ${longest}`)?.zoneGuessed).toBe(longest);
    expect(parseTimestamp(`2026-03-28 06:00:00 ${longest}c`)).toBeNull();
    expect(parseTimestamp("2026-03-28 06:00:00 7 Pacific Time")).toBeNull();
    expect(parseTimestamp("2026-03-28 06:00:00 Pacific <b>Time")).toBeNull();
  });

  it("gives null for a long zone name after a date with no time", () => {
    for (const bad of ["2026-03-28 Pacific Daylight Time", "2026-03-28 last spring", "2026-03-28 to 2026-04-01"]) {
      expect(parseTimestamp(bad), bad).toBeNull();
    }
  });

  it("gives null for a short word it does not know as a zone after a date with no time, and reads a short zone it knows", () => {
    for (const bad of ["2026-03-28 notes", "2026-03-28 XYZ", "2026-03-28 JST"]) expect(parseTimestamp(bad), bad).toBeNull();
    expect(parseTimestamp("2026-03-28 UTC")).toEqual({ iso: "2026-03-28T00:00:00.000Z", zoneGuessed: null });
    expect(parseTimestamp("2026-03-28 PST")).toEqual({ iso: "2026-03-28T08:00:00.000Z", zoneGuessed: null });
    // After a time, a short word it does not know is kept for the note, and the time is kept as written.
    expect(parseTimestamp("2026-03-28 09:00 JST")).toEqual({ iso: "2026-03-28T09:00:00.000", zoneGuessed: "JST" });
  });

  it("gives null for text that is not a time", () => {
    for (const bad of [
      "",
      "-",
      "yesterday",
      "2026-13-01",
      "2026-02-30",
      "2026-03-28T25:00:00Z",
      "2026-03-28T13:61:00Z",
      "28/03/2026",
      "2026-03-28T13:00:00+99:00",
    ]) {
      expect(parseTimestamp(bad), bad).toBeNull();
    }
  });

  it("gives null for a year far outside the range of a snapshot", () => {
    expect(parseTimestamp("0001-01-01T00:00:00Z")).toBeNull();
    expect(parseTimestamp("9999-12-31T23:59:59Z")).toBeNull();
  });
});

describe("digitsOf and millisOf", () => {
  it("give a moment and a time as written with the same digits the same key and the same count", () => {
    expect(digitsOf("2026-03-28T06:00:00.000Z")).toBe("2026-03-28T06:00:00.000");
    expect(digitsOf("2026-03-28T06:00:00.000")).toBe("2026-03-28T06:00:00.000");
    expect(millisOf("2026-03-28T06:00:00.000")).toBe(millisOf("2026-03-28T06:00:00.000Z"));
    expect(millisOf("2026-03-28T06:00:30.000") - millisOf("2026-03-28T06:00:00.000Z")).toBe(30_000);
  });
});
