/**
 * Timestamps. A report records local time with the UTC offset of the device at that moment
 * (RFC 3339, for example 2026-12-18T14:05:00+02:00) and the IANA time zone name, because the local time at the site
 * is the point. Export envelopes use UTC. These are the device clock's values: they are not proof of when anything
 * happened.
 */

function pad(n: number, width = 2): string {
  return String(Math.abs(Math.trunc(n))).padStart(width, '0');
}

/** RFC 3339 local time with offset, to the second, for the given instant in the device's current time zone. */
export function localTimestamp(date: Date = new Date()): string {
  const offsetMin = -date.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const off = Math.abs(offsetMin);
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.floor(off / 60))}:${pad(off % 60)}`
  );
}

/** RFC 3339 in UTC, to the second, for example 2026-12-18T12:05:00Z. */
export function utcTimestamp(date: Date = new Date()): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** The device's IANA time zone, or "UTC" when the platform does not tell. */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

const RFC3339_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

export interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** Minutes east of UTC. */
  offsetMinutes: number;
}

/** The local date and time as recorded, without converting it to the current time zone. */
export function parseTimestamp(value: string): WallClock | null {
  const m = RFC3339_RE.exec(value);
  if (!m) {
    return null;
  }
  const [, y, mo, d, h, mi, s, z] = m;
  let offsetMinutes = 0;
  if (z !== 'Z') {
    const sign = z[0] === '-' ? -1 : 1;
    offsetMinutes = sign * (Number(z.slice(1, 3)) * 60 + Number(z.slice(4, 6)));
  }
  const wall = {
    year: Number(y),
    month: Number(mo),
    day: Number(d),
    hour: Number(h),
    minute: Number(mi),
    second: Number(s),
    offsetMinutes,
  };
  if (wall.month < 1 || wall.month > 12 || wall.day < 1 || wall.day > 31 || wall.hour > 23 || wall.minute > 59) {
    return null;
  }
  return wall;
}

export function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && parseTimestamp(value) !== null;
}

/** Milliseconds since the epoch of an RFC 3339 timestamp, for sorting. */
export function timestampMs(value: string): number {
  const w = parseTimestamp(value);
  if (!w) {
    return NaN;
  }
  return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - w.offsetMinutes * 60_000;
}

/** The local calendar date of a timestamp, YYYY-MM-DD, as recorded. */
export function localDate(value: string): string {
  return value.slice(0, 10);
}

/** "+02:00" style offset of a timestamp. */
export function offsetLabel(value: string): string {
  const w = parseTimestamp(value);
  if (!w) {
    return '';
  }
  if (w.offsetMinutes === 0) {
    return '+00:00';
  }
  const sign = w.offsetMinutes > 0 ? '+' : '-';
  const off = Math.abs(w.offsetMinutes);
  return `${sign}${pad(Math.floor(off / 60))}:${pad(off % 60)}`;
}

/** A YYYY-MM-DD date that exists in the calendar. */
export function isIsoDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) {
    return false;
  }
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

/** The local date `days` days before the given local date (YYYY-MM-DD). */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
