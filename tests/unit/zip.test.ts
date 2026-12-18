import { crc32 as nodeCrc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import { crc32, zip } from "../../src/render/zip.ts";

const encode = (text: string) => new TextEncoder().encode(text);

describe("zip", () => {
  it("works out the standard checksum", () => {
    expect(crc32(encode("123456789"))).toBe(0xcb_f4_39_26);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it("agrees with Node's own checksum on every byte value", () => {
    const data = Uint8Array.from({ length: 5000 }, (_, index) => (index * 97 + 13) % 256);
    expect(crc32(data)).toBe(nodeCrc32(data));
  });

  it("stores each file whole, with a directory at the end", () => {
    const files = [
      { name: "one.txt", data: encode("first file") },
      { name: "two.txt", data: encode("the second file") },
    ];
    const bytes = zip(files);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const decode = (from: number, length: number) => new TextDecoder().decode(bytes.subarray(from, from + length));

    // The end record: its mark, the count of files, and where the directory is.
    const end = bytes.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06_05_4b_50);
    expect(view.getUint16(end + 10, true)).toBe(2);
    let entry = view.getUint32(end + 16, true);
    expect(entry + view.getUint32(end + 12, true)).toBe(end);

    for (const file of files) {
      expect(view.getUint32(entry, true)).toBe(0x02_01_4b_50);
      // Method 0 is "stored": the bytes are there as they are.
      expect(view.getUint16(entry + 10, true)).toBe(0);
      expect(view.getUint32(entry + 16, true)).toBe(crc32(file.data));
      expect(view.getUint32(entry + 20, true)).toBe(file.data.length);
      expect(view.getUint32(entry + 24, true)).toBe(file.data.length);
      const nameLength = view.getUint16(entry + 28, true);
      expect(decode(entry + 46, nameLength)).toBe(file.name);

      const local = view.getUint32(entry + 42, true);
      expect(view.getUint32(local, true)).toBe(0x04_03_4b_50);
      // The local header says the same as the directory: stored, with Node's checksum and the true sizes. Bit 11 marks a UTF-8 name.
      expect(view.getUint16(local + 6, true)).toBe(view.getUint16(entry + 8, true));
      expect(view.getUint16(local + 6, true) & ~0x08_00).toBe(0);
      expect(view.getUint16(local + 8, true)).toBe(0);
      expect(view.getUint32(local + 14, true)).toBe(nodeCrc32(file.data));
      expect(view.getUint32(local + 18, true)).toBe(file.data.length);
      expect(view.getUint32(local + 22, true)).toBe(file.data.length);
      expect(view.getUint16(local + 26, true)).toBe(nameLength);
      expect(view.getUint16(local + 28, true)).toBe(0);
      expect(decode(local + 30, nameLength)).toBe(file.name);
      expect(decode(local + 30 + nameLength, file.data.length)).toBe(new TextDecoder().decode(file.data));
      entry += 46 + nameLength;
    }
    expect(entry).toBe(end);
  });

  it("makes an empty archive from no files", () => {
    expect(zip([])).toHaveLength(22);
  });
});
