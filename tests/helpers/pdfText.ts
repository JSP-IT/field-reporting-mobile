/** Reads back what the app's PDF writer wrote: pages, images and the text of each page. */

const WIN_ANSI_HIGH: Record<number, string> = {
  0x80: '€', 0x82: '‚', 0x84: '„', 0x85: '…', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—',
};

function decodeHex(hex: string): string {
  let s = '';
  for (let i = 0; i < hex.length; i += 2) {
    const b = parseInt(hex.slice(i, i + 2), 16);
    s += WIN_ANSI_HIGH[b] ?? String.fromCharCode(b);
  }
  return s;
}

export interface ParsedPdf {
  text: string;
  pages: string[][];
  imageCount: number;
  xrefOk: boolean;
}

export function parsePdf(bytes: Uint8Array): ParsedPdf {
  const latin = Buffer.from(bytes).toString('latin1');
  const streams = [...latin.matchAll(/<< \/Length (\d+) >>\nstream\n/g)].map(m => {
    const start = (m.index ?? 0) + m[0].length;
    return latin.slice(start, start + Number(m[1]));
  });
  const pages = streams.map(s => [...s.matchAll(/<([0-9a-f]*)> Tj/g)].map(m => decodeHex(m[1])));
  const startxref = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(latin)?.[1]);
  const xref = latin.slice(startxref);
  const offsets = [...xref.matchAll(/^(\d{10}) 00000 n $/gm)].map(m => Number(m[1]));
  const xrefOk =
    xref.startsWith('xref\n') && offsets.every((o, i) => latin.startsWith(`${i + 1} 0 obj\n`, o)) && offsets.length > 0;
  return {
    text: pages.flat().join('\n'),
    pages,
    imageCount: (latin.match(/\/Subtype \/Image/g) ?? []).length,
    xrefOk,
  };
}
