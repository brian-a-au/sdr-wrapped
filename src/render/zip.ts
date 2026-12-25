/**
 * A zip archive of files that are stored as they are, with no compression. A PNG is already
 * compressed, so there is nothing to gain, and this way the page needs no zip library.
 */

export interface ZipFile {
  name: string;
  data: Uint8Array;
}

const TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xed_b8_83_20 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

/** The CRC-32 checksum that a zip archive keeps for each file. */
export function crc32(data: Uint8Array): number {
  let crc = 0xff_ff_ff_ff;
  // By index, which is about twice as fast as "of" over the bytes of a large image.
  for (let at = 0; at < data.length; at += 1) crc = (TABLE[(crc ^ (data[at] ?? 0)) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xff_ff_ff_ff) >>> 0;
}

const LOCAL_HEADER = 30;
const DIRECTORY_ENTRY = 46;
const END_RECORD = 22;
/** Names are UTF-8. */
const UTF8_FLAG = 0x08_00;
/** A fixed date, January 1, 1980, the first one a zip archive can hold: the same cards give the same bytes. */
const DOS_DATE = 0x00_21;

export function zip(files: readonly ZipFile[]): Uint8Array {
  const names = files.map((file) => new TextEncoder().encode(file.name));
  const size = files.reduce(
    (total, file, index) => total + LOCAL_HEADER + DIRECTORY_ENTRY + 2 * (names[index]?.length ?? 0) + file.data.length,
    END_RECORD,
  );
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  const offsets: number[] = [];
  const sums = files.map((file) => crc32(file.data));
  let at = 0;

  /** The fields that the local header and the directory entry share, from "version needed" to "extra length". */
  const common = (index: number): void => {
    const length = files[index]?.data.length ?? 0;
    view.setUint16(at, 20, true);
    view.setUint16(at + 2, UTF8_FLAG, true);
    view.setUint16(at + 4, 0, true);
    view.setUint16(at + 6, 0, true);
    view.setUint16(at + 8, DOS_DATE, true);
    view.setUint32(at + 10, sums[index] ?? 0, true);
    view.setUint32(at + 14, length, true);
    view.setUint32(at + 18, length, true);
    view.setUint16(at + 22, names[index]?.length ?? 0, true);
    view.setUint16(at + 24, 0, true);
    at += 26;
  };

  for (const [index, file] of files.entries()) {
    offsets.push(at);
    view.setUint32(at, 0x04_03_4b_50, true);
    at += 4;
    common(index);
    bytes.set(names[index] ?? [], at);
    at += names[index]?.length ?? 0;
    bytes.set(file.data, at);
    at += file.data.length;
  }

  const directory = at;
  for (const [index] of files.entries()) {
    view.setUint32(at, 0x02_01_4b_50, true);
    view.setUint16(at + 4, 20, true);
    at += 6;
    common(index);
    // The comment length, the disk number and the two fields of attributes stay zero.
    view.setUint32(at + 10, offsets[index] ?? 0, true);
    at += 14;
    bytes.set(names[index] ?? [], at);
    at += names[index]?.length ?? 0;
  }

  view.setUint32(at, 0x06_05_4b_50, true);
  view.setUint16(at + 8, files.length, true);
  view.setUint16(at + 10, files.length, true);
  view.setUint32(at + 12, at - directory, true);
  view.setUint32(at + 16, directory, true);
  return bytes;
}
