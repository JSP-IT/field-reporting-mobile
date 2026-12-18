/**
 * A small ZIP writer (stored entries, no compression: photos are JPEG already). Entries are written to a sink one at a
 * time, so an export with many photos never holds more than one photo in memory. File names are UTF-8.
 */
import { crc32, utf8 } from './bytes';

export type ZipSink = (chunk: Uint8Array) => Promise<void>;

/** ZIP without the ZIP64 extension holds at most 65,535 entries and 4 GiB. */
export const ZIP_MAX_BYTES = 0xffffffff;
export const ZIP_MAX_ENTRIES = 0xffff;

interface Entry {
  name: Uint8Array;
  crc: number;
  size: number;
  offset: number;
}

function dosDateTime(d: Date): { time: number; date: number } {
  const year = Math.max(1980, d.getUTCFullYear());
  return {
    time: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate(),
  };
}

export class ZipWriter {
  private offset = 0;
  private readonly entries: Entry[] = [];
  private readonly stamp: { time: number; date: number };
  private finished = false;

  /** `modified` is written as every entry's time, so that the same content gives the same archive. */
  constructor(
    private readonly sink: ZipSink,
    modified: Date,
  ) {
    this.stamp = dosDateTime(modified);
  }

  private async write(chunk: Uint8Array): Promise<void> {
    if (this.offset + chunk.length > ZIP_MAX_BYTES) {
      throw new Error('The archive would be larger than 4 GiB');
    }
    await this.sink(chunk);
    this.offset += chunk.length;
  }

  async add(name: string, data: Uint8Array): Promise<void> {
    if (this.finished) {
      throw new Error('The archive is already finished');
    }
    if (this.entries.length >= ZIP_MAX_ENTRIES) {
      throw new Error('Too many files for one archive');
    }
    if (!name || name.startsWith('/') || name.includes('..') || name.includes('\\')) {
      throw new Error(`Invalid file name in archive: ${name}`);
    }
    const nameBytes = utf8(name);
    const crc = crc32(data);
    const header = new Uint8Array(30 + nameBytes.length);
    const v = new DataView(header.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true); // version needed
    v.setUint16(6, 0x0800, true); // UTF-8 names
    v.setUint16(8, 0, true); // stored
    v.setUint16(10, this.stamp.time, true);
    v.setUint16(12, this.stamp.date, true);
    v.setUint32(14, crc, true);
    v.setUint32(18, data.length, true);
    v.setUint32(22, data.length, true);
    v.setUint16(26, nameBytes.length, true);
    v.setUint16(28, 0, true);
    header.set(nameBytes, 30);
    const entry = { name: nameBytes, crc, size: data.length, offset: this.offset };
    await this.write(header);
    await this.write(data);
    this.entries.push(entry);
  }

  async finish(): Promise<number> {
    if (this.finished) {
      return this.offset;
    }
    const start = this.offset;
    for (const e of this.entries) {
      const h = new Uint8Array(46 + e.name.length);
      const v = new DataView(h.buffer);
      v.setUint32(0, 0x02014b50, true);
      v.setUint16(4, 0x0314, true); // made by: Unix, 2.0
      v.setUint16(6, 20, true);
      v.setUint16(8, 0x0800, true);
      v.setUint16(10, 0, true);
      v.setUint16(12, this.stamp.time, true);
      v.setUint16(14, this.stamp.date, true);
      v.setUint32(16, e.crc, true);
      v.setUint32(20, e.size, true);
      v.setUint32(24, e.size, true);
      v.setUint16(28, e.name.length, true);
      v.setUint16(30, 0, true);
      v.setUint16(32, 0, true);
      v.setUint16(34, 0, true);
      v.setUint16(36, 0, true);
      v.setUint32(38, (0o100644 << 16) >>> 0, true); // a regular file, rw-r--r--
      v.setUint32(42, e.offset, true);
      h.set(e.name, 46);
      await this.write(h);
    }
    const size = this.offset - start;
    const end = new Uint8Array(22);
    const v = new DataView(end.buffer);
    v.setUint32(0, 0x06054b50, true);
    v.setUint16(8, this.entries.length, true);
    v.setUint16(10, this.entries.length, true);
    v.setUint32(12, size, true);
    v.setUint32(16, start, true);
    await this.write(end);
    this.finished = true;
    return this.offset;
  }
}
