/**
 * A minimal PDF 1.4 writer: A4 pages, the standard Helvetica fonts (Windows-1252 text, which covers Finnish and the
 * other Western European languages) and JPEG photos embedded as they are. Written for this app so that PDFs are made
 * on the phone without native code or a web view, and so that the tests can check them.
 */
import { concat, utf8 } from './bytes';

export const A4 = { width: 595.28, height: 841.89 };

// Advance widths (1/1000 em) of the printable ASCII characters 32-126 in Helvetica and Helvetica-Bold.
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833,
  722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556,
  556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334,
  260, 334, 584,
];
const HELVETICA_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833,
  722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611,
  556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389,
  280, 389, 584,
];

// Windows-1252 code points 0x80-0x9F.
const CP1252_HIGH: Record<string, number> = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87,
  'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91,
  '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98,
  '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
};

const SPECIAL_WIDTHS: Record<number, [number, number]> = {
  0x80: [556, 556], 0x85: [1000, 1000], 0x91: [222, 278], 0x92: [222, 278], 0x93: [333, 500], 0x94: [333, 500],
  0x95: [350, 350], 0x96: [556, 556], 0x97: [1000, 1000], 0xb0: [400, 400], 0xb7: [278, 278], 0xd7: [584, 584],
  0xa0: [278, 278], 0xdf: [611, 611],
};

const ACCENT_BASE = 'AAAAAAACEEEEIIIIDNOOOOOxOUUUUYPsaaaaaaaceeeeiiiidnooooo/ouuuuypy';

/** Maps text to Windows-1252 bytes; characters outside it become "?". Line breaks and tabs become spaces. */
export function encodeWinAnsi(text: string): number[] {
  const out: number[] = [];
  for (const ch of text.replace(/[\t\r\n]/g, ' ')) {
    const c = ch.codePointAt(0)!;
    if (c >= 32 && c <= 126) {
      out.push(c);
    } else if (c >= 0xa0 && c <= 0xff) {
      out.push(c);
    } else if (CP1252_HIGH[ch] !== undefined) {
      out.push(CP1252_HIGH[ch]);
    } else {
      out.push(63);
    }
  }
  return out;
}

function charWidth(code: number, bold: boolean): number {
  const table = bold ? HELVETICA_BOLD : HELVETICA;
  if (code >= 32 && code <= 126) {
    return table[code - 32];
  }
  const special = SPECIAL_WIDTHS[code];
  if (special) {
    return special[bold ? 1 : 0];
  }
  if (code >= 0xc0 && code <= 0xff) {
    const base = ACCENT_BASE.charCodeAt(code - 0xc0);
    if (base >= 32 && base <= 126) {
      return table[base - 32];
    }
  }
  if (code === 0x8a || code === 0x9a) {
    return table[(code === 0x8a ? 83 : 115) - 32];
  }
  if (code === 0x8e || code === 0x9e) {
    return table[(code === 0x8e ? 90 : 122) - 32];
  }
  return bold ? 611 : 556;
}

export function textWidth(text: string, size: number, bold = false): number {
  let w = 0;
  for (const c of encodeWinAnsi(text)) {
    w += charWidth(c, bold);
  }
  return (w * size) / 1000;
}

/** Splits text into lines no wider than `maxWidth`, keeping the author's own line breaks. */
export function wrapText(text: string, size: number, maxWidth: number, bold = false): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.split(/ +/);
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (textWidth(candidate, size, bold) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) {
        lines.push(line);
      }
      // A word longer than the line is broken by characters.
      let rest = word;
      while (textWidth(rest, size, bold) > maxWidth && rest.length > 1) {
        let n = rest.length - 1;
        while (n > 1 && textWidth(rest.slice(0, n), size, bold) > maxWidth) {
          n--;
        }
        lines.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

export interface JpegInfo {
  width: number;
  height: number;
  components: number;
}

/** Reads the size of a JPEG from its frame header. Returns null when the data is not a JPEG. */
export function jpegInfo(data: Uint8Array): JpegInfo | null {
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) {
    return null;
  }
  let i = 2;
  while (i + 9 < data.length) {
    if (data[i] !== 0xff) {
      return null;
    }
    const marker = data[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const length = (data[i + 2] << 8) | data[i + 3];
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof) {
      const height = (data[i + 5] << 8) | data[i + 6];
      const width = (data[i + 7] << 8) | data[i + 8];
      const components = data[i + 9];
      if (!width || !height || ![1, 3, 4].includes(components)) {
        return null;
      }
      return { width, height, components };
    }
    if (marker === 0xd9 || marker === 0xda) {
      return null;
    }
    i += 2 + length;
  }
  return null;
}

export type Rgb = [number, number, number];

const fmt = (n: number) => (Math.round(n * 100) / 100).toString();
const rgb = (c: Rgb) => c.map(x => fmt(x / 255)).join(' ');

function hexString(bytes: number[]): string {
  return `<${bytes.map(b => b.toString(16).padStart(2, '0')).join('')}>`;
}

export interface ImageRef {
  name: string;
  info: JpegInfo;
}

/** One page. Coordinates are in points from the top-left corner. */
export class PdfPage {
  readonly ops: string[] = [];
  readonly images = new Set<string>();

  text(x: number, top: number, text: string, size: number, opts: { bold?: boolean; color?: Rgb } = {}): void {
    const y = A4.height - top - size;
    this.ops.push(
      `BT /${opts.bold ? 'F2' : 'F1'} ${fmt(size)} Tf ${rgb(opts.color ?? [0, 0, 0])} rg ${fmt(x)} ${fmt(y)} Td ${hexString(
        encodeWinAnsi(text),
      )} Tj ET`,
    );
  }

  rect(x: number, top: number, w: number, h: number, fill: Rgb): void {
    this.ops.push(`${rgb(fill)} rg ${fmt(x)} ${fmt(A4.height - top - h)} ${fmt(w)} ${fmt(h)} re f`);
  }

  line(x1: number, top1: number, x2: number, top2: number, color: Rgb, width = 0.5): void {
    this.ops.push(
      `${rgb(color)} RG ${fmt(width)} w ${fmt(x1)} ${fmt(A4.height - top1)} m ${fmt(x2)} ${fmt(A4.height - top2)} l S`,
    );
  }

  image(ref: ImageRef, x: number, top: number, w: number, h: number): void {
    this.images.add(ref.name);
    this.ops.push(`q ${fmt(w)} 0 0 ${fmt(h)} ${fmt(x)} ${fmt(A4.height - top - h)} cm /${ref.name} Do Q`);
  }
}

export class PdfDocument {
  readonly pages: PdfPage[] = [];
  private readonly imageData = new Map<string, { info: JpegInfo; data: Uint8Array }>();

  constructor(private readonly meta: { title: string; creator: string; created: Date }) {}

  addPage(): PdfPage {
    const p = new PdfPage();
    this.pages.push(p);
    return p;
  }

  /** Registers a JPEG; returns null when the data is not a JPEG the writer understands. */
  addJpeg(data: Uint8Array): ImageRef | null {
    const info = jpegInfo(data);
    if (!info) {
      return null;
    }
    const name = `Im${this.imageData.size + 1}`;
    this.imageData.set(name, { info, data });
    return { name, info };
  }

  toBytes(): Uint8Array {
    const chunks: Uint8Array[] = [];
    const offsets: number[] = [];
    let length = 0;
    const push = (b: Uint8Array) => {
      chunks.push(b);
      length += b.length;
    };
    const ascii = (s: string) => push(utf8(s));
    const objects: (() => void)[] = [];
    // Object numbers: 1 catalog, 2 pages, 3 F1, 4 F2, 5 info, then images, then page + content pairs.
    const imageNames = [...this.imageData.keys()];
    const firstImage = 6;
    const firstPage = firstImage + imageNames.length;
    const pageObj = (i: number) => firstPage + i * 2;
    const total = firstPage + this.pages.length * 2 - 1;

    const begin = (n: number) => {
      offsets[n] = length;
      ascii(`${n} 0 obj\n`);
    };
    ascii('%PDF-1.4\n');
    push(Uint8Array.from([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    objects.push(() => {
      begin(1);
      ascii('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    });
    objects.push(() => {
      begin(2);
      const kids = this.pages.map((_, i) => `${pageObj(i)} 0 R`).join(' ');
      ascii(`<< /Type /Pages /Kids [${kids}] /Count ${this.pages.length} >>\nendobj\n`);
    });
    objects.push(() => {
      begin(3);
      ascii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n');
    });
    objects.push(() => {
      begin(4);
      ascii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n');
    });
    objects.push(() => {
      begin(5);
      const d = this.meta.created;
      const p = (n: number) => String(n).padStart(2, '0');
      const date = `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(
        d.getUTCMinutes(),
      )}${p(d.getUTCSeconds())}Z`;
      ascii(
        `<< /Title ${hexString(encodeWinAnsi(this.meta.title))} /Creator ${hexString(
          encodeWinAnsi(this.meta.creator),
        )} /Producer ${hexString(encodeWinAnsi(this.meta.creator))} /CreationDate (${date}) >>\nendobj\n`,
      );
    });
    imageNames.forEach((name, i) => {
      objects.push(() => {
        const { info, data } = this.imageData.get(name)!;
        begin(firstImage + i);
        const cs = info.components === 1 ? '/DeviceGray' : info.components === 4 ? '/DeviceCMYK' : '/DeviceRGB';
        const decode = info.components === 4 ? ' /Decode [1 0 1 0 1 0 1 0]' : '';
        ascii(
          `<< /Type /XObject /Subtype /Image /Width ${info.width} /Height ${info.height} /ColorSpace ${cs}${decode} /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.length} >>\nstream\n`,
        );
        push(data);
        ascii('\nendstream\nendobj\n');
      });
    });
    this.pages.forEach((page, i) => {
      objects.push(() => {
        begin(pageObj(i));
        const xobjects = [...page.images]
          .map(name => `/${name} ${firstImage + imageNames.indexOf(name)} 0 R`)
          .join(' ');
        ascii(
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.width} ${A4.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${
            xobjects ? ` /XObject << ${xobjects} >>` : ''
          } >> /Contents ${pageObj(i) + 1} 0 R >>\nendobj\n`,
        );
      });
      objects.push(() => {
        const content = utf8(page.ops.join('\n'));
        begin(pageObj(i) + 1);
        ascii(`<< /Length ${content.length} >>\nstream\n`);
        push(content);
        ascii('\nendstream\nendobj\n');
      });
    });
    for (const write of objects) {
      write();
    }
    const xref = length;
    ascii(`xref\n0 ${total + 1}\n0000000000 65535 f \n`);
    for (let n = 1; n <= total; n++) {
      ascii(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
    }
    ascii(`trailer\n<< /Size ${total + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return concat(chunks);
  }
}
