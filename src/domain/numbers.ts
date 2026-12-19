/**
 * Number fields keep decimal strings with a dot ("12.5"), never binary floating point, as the interoperability
 * standard asks of exported values. People may type a decimal comma.
 */

export const MAX_DECIMALS = 6;
const MAX_DIGITS = 15;

export type NumberParse =
  | { ok: true; value: string }
  | { ok: false; reason: 'empty' | 'invalid' | 'decimals' | 'tooLong' };

/** Normalises "1 234,50" or "-0.5" to "1234.5" / "-0.5", checking the number of decimals. */
export function parseDecimal(input: string, maxDecimals: number = MAX_DECIMALS): NumberParse {
  const s = input.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (s === '') {
    return { ok: false, reason: 'empty' };
  }
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(s);
  if (!m) {
    return { ok: false, reason: 'invalid' };
  }
  const [, minus, intPart, fracRaw = ''] = m;
  const frac = fracRaw.replace(/0+$/, '');
  if (frac.length > maxDecimals) {
    return { ok: false, reason: 'decimals' };
  }
  const int = intPart.replace(/^0+(?=\d)/, '');
  if (int.length + frac.length > MAX_DIGITS) {
    return { ok: false, reason: 'tooLong' };
  }
  const isZero = /^0$/.test(int) && frac === '';
  const value = `${minus && !isZero ? '-' : ''}${int}${frac ? `.${frac}` : ''}`;
  return { ok: true, value };
}

/** Compares two normalised decimal strings: negative, zero or positive. */
export function compareDecimal(a: string, b: string): number {
  return Number(a) - Number(b);
}

/** Shows a normalised decimal string with the platform's number formatting for the language (CLDR). */
export function formatDecimal(value: string, language: string): string {
  const decimals = value.split('.')[1]?.length ?? 0;
  try {
    return new Intl.NumberFormat(language, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(Number(value));
  } catch {
    return language === 'fi' ? value.replace('.', ',') : value;
  }
}
