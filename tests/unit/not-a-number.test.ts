import { describe, expect, it } from "vitest";
import { nanAsNull } from "../../src/read/not-a-number.ts";

describe("nanAsNull", () => {
  it("changes the values and never a text", () => {
    expect(nanAsNull('{"a":NaN,"b":[-Infinity, Infinity ,1]}')).toBe('{"a":null,"b":[null, null ,1]}');
    expect(nanAsNull('{"NaN":"Infinity, NaN","b":NaN}')).toBe('{"NaN":"Infinity, NaN","b":null}');
    // A quote after a backslash is part of the text, and one after two is its end.
    expect(nanAsNull(String.raw`{"a":"x\", NaN","b":NaN}`)).toBe(String.raw`{"a":"x\", NaN","b":null}`);
    expect(nanAsNull(String.raw`{"a":"x\\","b":NaN}`)).toBe(String.raw`{"a":"x\\","b":null}`);
  });

  it("gives null when there is nothing to change, or a text does not end", () => {
    expect(nanAsNull('{"a":"NaN"}')).toBeNull();
    expect(nanAsNull("")).toBeNull();
    expect(nanAsNull('{"a":NaN,"b')).toBeNull();
  });

  it("walks a large file once", () => {
    const row = `{"id":"${"x".repeat(200)}","a":NaN},`;
    const start = performance.now();
    expect(nanAsNull(`[${row.repeat(50_000)}null]`)).not.toContain("NaN");
    expect(performance.now() - start).toBeLessThan(5_000);
  });
});
