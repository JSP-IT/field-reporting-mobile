/**
 * Identifiers. Records get UUID version 7 ids (RFC 9562): random, never reused, and sortable by creation time. Field
 * and option ids inside a template are shorter random ids. Ids are opaque: nothing parses them.
 */

export type RandomSource = (bytes: Uint8Array) => Uint8Array;

/** Secure random bytes: Web Crypto in tests and on the JavaScript side of the app (polyfilled in index.js). */
export const cryptoRandom: RandomSource = bytes => {
  const c = (globalThis as { crypto?: { getRandomValues?: (b: Uint8Array) => Uint8Array } }).crypto;
  if (!c?.getRandomValues) {
    throw new Error('No secure random source is available');
  }
  return c.getRandomValues(bytes);
};

const HEX: string[] = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

/** A UUID version 7: 48 bits of Unix time in milliseconds, then random bits, with the version and variant set. */
export function uuidv7(nowMs: number = Date.now(), random: RandomSource = cryptoRandom): string {
  const b = random(new Uint8Array(16));
  let ms = Math.floor(nowMs);
  for (let i = 5; i >= 0; i--) {
    b[i] = ms % 256;
    ms = Math.floor(ms / 256);
  }
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, x => HEX[x]);
  return `${h.slice(0, 4).join('')}-${h.slice(4, 6).join('')}-${h.slice(6, 8).join('')}-${h
    .slice(8, 10)
    .join('')}-${h.slice(10, 16).join('')}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

/** A short random id for fields and options inside a template, for example "f-k3m9x2qa7d". */
export function shortId(prefix: string, random: RandomSource = cryptoRandom): string {
  const b = random(new Uint8Array(10));
  let s = '';
  for (const x of b) {
    s += ALPHABET[x % ALPHABET.length];
  }
  return `${prefix}-${s}`;
}

/** The resource id format of the JSP-IT interoperability standard 1.0.0. */
export const RESOURCE_ID_RE = /^[A-Za-z0-9_.:-]{1,80}$/;
