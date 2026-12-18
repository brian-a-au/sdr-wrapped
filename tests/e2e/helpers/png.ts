/**
 * Reads a PNG file into pixels, so a test can check what a download really holds. It reads the
 * kind of PNG a browser's canvas writes: 8 bits a channel, with or without alpha, not interlaced.
 */
import { inflateSync } from "node:zlib";

export interface Picture {
  width: number;
  height: number;
  /** The color of a pixel as "#RRGGBB". */
  at(x: number, y: number): string;
  /** How many pixels have exactly this color. */
  count(color: string): number;
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function isPng(bytes: Uint8Array): boolean {
  return SIGNATURE.every((byte, index) => bytes[index] === byte);
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

export function readPng(file: Buffer): Picture {
  if (!isPng(file)) throw new Error("This is not a PNG file.");
  let width = 0;
  let height = 0;
  let channels = 0;
  const data: Buffer[] = [];
  for (let at = 8; at < file.length;) {
    const length = file.readUInt32BE(at);
    const type = file.toString("latin1", at + 4, at + 8);
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      const [depth, colorType, , , interlace] = body.subarray(8);
      if (depth !== 8 || (colorType !== 2 && colorType !== 6) || interlace !== 0)
        throw new Error(`A PNG of a kind this reader does not know: ${depth}, ${colorType}, ${interlace}.`);
      channels = colorType === 6 ? 4 : 3;
    }
    if (type === "IDAT") data.push(body);
    at += 12 + length;
  }

  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)] ?? 0;
    for (let x = 0; x < stride; x += 1) {
      const value = raw[y * (stride + 1) + 1 + x] ?? 0;
      const left = x >= channels ? (pixels[y * stride + x - channels] ?? 0) : 0;
      const up = y > 0 ? (pixels[(y - 1) * stride + x] ?? 0) : 0;
      const upLeft = y > 0 && x >= channels ? (pixels[(y - 1) * stride + x - channels] ?? 0) : 0;
      const predicted = [0, left, up, Math.floor((left + up) / 2), paeth(left, up, upLeft)][filter] ?? 0;
      pixels[y * stride + x] = (value + predicted) & 0xff;
    }
  }

  const at = (x: number, y: number) =>
    `#${pixels
      .subarray((y * width + x) * channels, (y * width + x) * channels + 3)
      .toString("hex")
      .toUpperCase()}`;
  return {
    width,
    height,
    at,
    count: (color) => {
      let found = 0;
      for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (at(x, y) === color) found += 1;
      return found;
    },
  };
}

/** The files in a zip archive whose files are stored with no compression, by name. */
export function readZip(file: Buffer): Map<string, Buffer> {
  const end = file.length - 22;
  if (file.readUInt32LE(end) !== 0x06_05_4b_50) throw new Error("This is not a zip archive this reader knows.");
  const files = new Map<string, Buffer>();
  let entry = file.readUInt32LE(end + 16);
  for (let index = 0; index < file.readUInt16LE(end + 10); index += 1) {
    const size = file.readUInt32LE(entry + 20);
    const nameLength = file.readUInt16LE(entry + 28);
    const name = file.toString("utf8", entry + 46, entry + 46 + nameLength);
    const local = file.readUInt32LE(entry + 42);
    const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
    files.set(name, file.subarray(start, start + size));
    entry += 46 + nameLength + file.readUInt16LE(entry + 30) + file.readUInt16LE(entry + 32);
  }
  return files;
}
