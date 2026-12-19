/** FileSystemPort over Node.js's file system in a temporary folder, and an ImageProcessor built on jpeg-js. */
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, copyFileSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as jpeg from 'jpeg-js';
import type { FileSystemPort } from '../../src/media/fileSystem';
import { pathFromUri } from '../../src/media/fileSystem';
import type { ImageProcessor } from '../../src/media/images';

export interface TestFiles extends FileSystemPort {
  root: string;
  remove(): void;
  /** Every file under the root, as paths relative to it with forward slashes. */
  list(): string[];
}

const slash = (p: string) => p.replace(/\\/g, '/');

export function makeTestFiles(): TestFiles {
  const root = slash(mkdtempSync(join(tmpdir(), 'frm-test-')));
  const documentDir = `${root}/documents`;
  const cacheDir = `${root}/cache`;
  mkdirSync(documentDir, { recursive: true });
  mkdirSync(cacheDir, { recursive: true });
  const list = (dir: string, prefix: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap(e =>
      e.isDirectory() ? list(`${dir}/${e.name}`, `${prefix}${e.name}/`) : [`${prefix}${e.name}`],
    );
  return {
    root,
    documentDir,
    cacheDir,
    exists: async p => existsSync(p),
    mkdir: async p => {
      mkdirSync(p, { recursive: true });
    },
    ls: async p => readdirSync(p),
    size: async p => statSync(p).size,
    mv: async (a, b) => renameSync(a, b),
    cp: async (a, b) => copyFileSync(a, b),
    unlink: async p => rmSync(p, { recursive: true, force: true }),
    readBase64: async p => readFileSync(p).toString('base64'),
    writeBase64: async (p, d) => writeFileSync(p, Buffer.from(d, 'base64')),
    appendBase64: async (p, d) => appendFileSync(p, Buffer.from(d, 'base64')),
    writeText: async (p, t) => writeFileSync(p, t, 'utf8'),
    sha256: async p => createHash('sha256').update(readFileSync(p)).digest('hex'),
    remove: () => rmSync(root, { recursive: true, force: true }),
    list: () => list(root, ''),
  };
}

/** A small JPEG of the given size and colour, for picked or captured images. */
export function makeJpeg(width = 32, height = 24, rgb: [number, number, number] = [200, 80, 40]): Buffer {
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = rgb[0];
    data[i * 4 + 1] = rgb[1];
    data[i * 4 + 2] = rgb[2];
    data[i * 4 + 3] = 255;
  }
  return jpeg.encode({ data, width, height }, 90).data;
}

/** A JPEG with an APP1 (EXIF) segment that holds a GPS marker, to check that stored copies lose it. */
export function makeJpegWithExif(): Buffer {
  const plain = makeJpeg();
  const payload = Buffer.from('Exif\0\0GPSLatitude=60.1699;GPSLongitude=24.9384', 'latin1');
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 0xff]), payload]);
  return Buffer.concat([plain.subarray(0, 2), app1, plain.subarray(2)]);
}

/**
 * Re-encodes with jpeg-js, which writes no metadata, as the native resizer does with keepMeta off. Scales down by
 * dropping pixels. Throws for files that are not JPEG, like the native resizer does for unreadable images.
 */
export function makeImageProcessor(newName: () => string = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`): ImageProcessor & {
  calls: number;
} {
  const processor = {
    calls: 0,
    async toStrippedJpeg(sourceUri: string, outputDir: string, maxEdge: number, quality: number) {
      processor.calls++;
      const src = readFileSync(pathFromUri(sourceUri));
      const img = jpeg.decode(src, { useTArray: true, formatAsRGBA: true });
      const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const data = Buffer.alloc(width * height * 4);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const sx = Math.min(img.width - 1, Math.floor(x / scale));
          const sy = Math.min(img.height - 1, Math.floor(y / scale));
          for (let c = 0; c < 4; c++) {
            data[(y * width + x) * 4 + c] = img.data[(sy * img.width + sx) * 4 + c];
          }
        }
      }
      const out = jpeg.encode({ data, width, height }, quality).data;
      mkdirSync(outputDir, { recursive: true });
      const path = `${outputDir}/${newName()}.jpg`;
      writeFileSync(path, out);
      return { path, width, height, byteSize: out.length };
    },
  };
  return processor;
}

export function unlinkIfExists(path: string): void {
  if (existsSync(path)) {
    unlinkSync(path);
  }
}
