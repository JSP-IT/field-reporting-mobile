/**
 * Languages. The app follows the device language (Finnish when it is Finnish, otherwise English) unless the user
 * chooses one in Settings. Dates and numbers are formatted with the platform's locale data (Intl).
 */
import { en, type TranslationKey } from './en';
import { fi } from './fi';
import { parseTimestamp } from '../domain/time';

export type Language = 'en' | 'fi';
export type LanguageSetting = Language | 'system';
export const LANGUAGES: Language[] = ['fi', 'en'];

const TABLES: Record<Language, Record<TranslationKey, string>> = { en, fi };

export function detectLanguage(locale?: string): Language {
  let tag = locale;
  if (!tag) {
    try {
      tag = Intl.DateTimeFormat().resolvedOptions().locale;
    } catch {
      tag = 'en';
    }
  }
  return tag.toLowerCase().startsWith('fi') ? 'fi' : 'en';
}

export function resolveLanguage(setting: LanguageSetting, locale?: string): Language {
  return setting === 'system' ? detectLanguage(locale) : setting;
}

export type Params = Record<string, string | number>;

export function interpolate(text: string, params?: Params): string {
  if (!params) {
    return text;
  }
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
}

export interface Translator {
  language: Language;
  t(key: TranslationKey, params?: Params): string;
  /** Picks the ".one" or ".other" form by `count`. */
  tn(base: string, count: number, params?: Params): string;
  /** A recorded local time as it was at the site, in the language's style, e.g. "18.12.2026 klo 14.05". */
  dateTime(timestamp: string): string;
  date(timestamp: string): string;
  number(value: number, decimals?: number): string;
}

export function translator(language: Language): Translator {
  const table = TABLES[language];
  const locale = language === 'fi' ? 'fi-FI' : 'en-GB';
  const wallDate = (timestamp: string): Date | null => {
    const w = parseTimestamp(timestamp);
    return w ? new Date(Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second)) : null;
  };
  const format = (d: Date, options: Intl.DateTimeFormatOptions, fallback: string) => {
    try {
      return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(d);
    } catch {
      return fallback;
    }
  };
  return {
    language,
    t: (key, params) => interpolate(table[key] ?? en[key] ?? key, params),
    tn: (base, count, params) => {
      const key = `${base}.${count === 1 ? 'one' : 'other'}` as TranslationKey;
      return interpolate(table[key] ?? key, { count, ...params });
    },
    dateTime: timestamp => {
      const d = wallDate(timestamp);
      if (!d) {
        return timestamp;
      }
      const day = format(d, { day: 'numeric', month: 'numeric', year: 'numeric' }, timestamp.slice(0, 10));
      const time = format(d, { hour: '2-digit', minute: '2-digit', hour12: false }, timestamp.slice(11, 16));
      return language === 'fi' ? `${day} klo ${time}` : `${day} ${time}`;
    },
    date: timestamp => {
      const d = wallDate(timestamp);
      return d ? format(d, { day: 'numeric', month: 'numeric', year: 'numeric' }, timestamp.slice(0, 10)) : timestamp;
    },
    number: (value, decimals = 0) => {
      try {
        return new Intl.NumberFormat(locale, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        }).format(value);
      } catch {
        return value.toFixed(decimals);
      }
    },
  };
}

export type { TranslationKey };
