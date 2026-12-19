import { isUuid, RESOURCE_ID_RE, shortId, uuidv7 } from '../src/domain/ids';
import {
  addDays,
  isIsoDate,
  isTimestamp,
  localTimestamp,
  offsetLabel,
  parseTimestamp,
  timestampMs,
  utcTimestamp,
} from '../src/domain/time';
import { compareDecimal, formatDecimal, parseDecimal } from '../src/domain/numbers';
import { emptySite, normaliseSite, sortSites, validateSite } from '../src/domain/sites';

describe('ids', () => {
  it('creates UUID version 7 ids that sort by time and match the resource id format', () => {
    const a = uuidv7(1_700_000_000_000);
    const b = uuidv7(1_700_000_000_001);
    expect(isUuid(a)).toBe(true);
    expect(a[14]).toBe('7');
    expect('89ab').toContain(a[19]);
    expect(a < b).toBe(true);
    expect(RESOURCE_ID_RE.test(a)).toBe(true);
  });

  it('never repeats', () => {
    const ids = new Set(Array.from({ length: 2000 }, () => uuidv7()));
    expect(ids.size).toBe(2000);
  });

  it('makes short ids for template fields and options', () => {
    const id = shortId('f');
    expect(id).toMatch(/^f-[a-z2-9]{10}$/);
    expect(RESOURCE_ID_RE.test(id)).toBe(true);
  });

  it('rejects ids that are not UUIDs', () => {
    expect(isUuid('not-a-uuid')).toBe(false);
    expect(isUuid(42)).toBe(false);
    expect(isUuid('0190a1b2-c3d4-7e5f-8a1b-2C3D4E5F6A7B')).toBe(false);
  });
});

describe('time', () => {
  it('records local time with the offset of the moment (Helsinki winter and summer)', () => {
    expect(localTimestamp(new Date('2026-12-18T12:05:09Z'))).toBe('2026-12-18T14:05:09+02:00');
    expect(localTimestamp(new Date('2026-07-01T09:00:00Z'))).toBe('2026-07-01T12:00:00+03:00');
  });

  it('writes UTC timestamps for export envelopes', () => {
    expect(utcTimestamp(new Date('2026-12-18T12:05:09.123Z'))).toBe('2026-12-18T12:05:09Z');
  });

  it('parses the recorded wall clock without converting it', () => {
    expect(parseTimestamp('2026-12-18T14:05:00+02:00')).toEqual({
      year: 2026,
      month: 12,
      day: 18,
      hour: 14,
      minute: 5,
      second: 0,
      offsetMinutes: 120,
    });
    expect(offsetLabel('2026-12-18T14:05:00-03:30')).toBe('-03:30');
    expect(offsetLabel('2026-12-18T14:05:00Z')).toBe('+00:00');
    expect(timestampMs('2026-12-18T14:05:00+02:00')).toBe(Date.parse('2026-12-18T12:05:00Z'));
  });

  it('refuses malformed timestamps and dates', () => {
    for (const bad of ['2026-12-18', '2026-13-01T00:00:00Z', '2026-12-18T14:05:00', 'yesterday', '']) {
      expect(isTimestamp(bad)).toBe(false);
    }
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });
});

describe('numbers', () => {
  it('normalises decimal input, also with a decimal comma and spaces', () => {
    expect(parseDecimal('1 234,50')).toEqual({ ok: true, value: '1234.5' });
    expect(parseDecimal('-0.0')).toEqual({ ok: true, value: '0' });
    expect(parseDecimal('007')).toEqual({ ok: true, value: '7' });
    expect(parseDecimal('1.25', 1)).toEqual({ ok: false, reason: 'decimals' });
    expect(parseDecimal('1.20', 1)).toEqual({ ok: true, value: '1.2' });
    expect(parseDecimal('abc')).toEqual({ ok: false, reason: 'invalid' });
    expect(parseDecimal('1e5')).toEqual({ ok: false, reason: 'invalid' });
    expect(parseDecimal('')).toEqual({ ok: false, reason: 'empty' });
    expect(parseDecimal('1234567890123456')).toEqual({ ok: false, reason: 'tooLong' });
  });

  it('compares and formats decimal strings', () => {
    expect(compareDecimal('2.5', '10')).toBeLessThan(0);
    expect(formatDecimal('1234.5', 'fi').replace(/\s/g, ' ')).toBe('1 234,5');
    expect(formatDecimal('1234.5', 'en')).toBe('1,234.5');
  });
});

describe('sites', () => {
  it('requires a name and checks the phone number', () => {
    expect(validateSite(emptySite())).toEqual([{ field: 'name', code: 'required' }]);
    expect(validateSite({ ...emptySite(), name: 'Depot', contactPhone: '+358 40 123 4567' })).toEqual([]);
    expect(validateSite({ ...emptySite(), name: 'Depot', contactPhone: 'call me' })).toEqual([
      { field: 'contactPhone', code: 'invalidPhone' },
    ]);
    expect(validateSite({ ...emptySite(), name: 'x'.repeat(201) }).map(i => i.code)).toContain('tooLong');
  });

  it('trims texts', () => {
    expect(normaliseSite({ ...emptySite(), name: '  Depot  ', notes: ' gate code at reception ' })).toMatchObject({
      name: 'Depot',
      notes: 'gate code at reception',
    });
  });

  it('sorts Å, Ä and Ö after Z in Finnish', () => {
    const names = ['Örninkatu', 'Aitta', 'Zeta', 'Äijälä'].map(name => ({ name }));
    expect(sortSites(names, 'fi').map(s => s.name)).toEqual(['Aitta', 'Zeta', 'Äijälä', 'Örninkatu']);
  });
});
