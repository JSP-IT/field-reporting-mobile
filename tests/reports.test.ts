import {
  carryValues,
  checkValue,
  completionIssues,
  isValidLocation,
  normaliseValue,
  observationTone,
  searchText,
} from '../src/domain/reports';
import type { TemplateField, TemplateVersion } from '../src/domain/templates';
import { allFieldsTemplate } from './helpers/env';

const version = (n = 1): TemplateVersion => ({
  templateId: 't',
  version: n,
  createdAt: '2026-12-18T10:00:00+02:00',
  ...allFieldsTemplate(),
});
const field = (id: string): TemplateField => version().fields.find(f => f.id === id)!;

describe('field values', () => {
  it('checks required text, choices and checkboxes', () => {
    expect(checkValue(field('f-text'), '  ')).toBe('required');
    expect(checkValue(field('f-text'), 'SN-1')).toBeNull();
    expect(checkValue(field('f-text'), 'x'.repeat(501))).toBe('tooLong');
    expect(checkValue(field('f-state'), undefined)).toBe('required');
    expect(checkValue(field('f-state'), 'o-gone')).toBe('unknownOption');
    expect(checkValue({ id: 'c', type: 'checkbox', label: 'Agree', required: true }, false)).toBe('required');
    expect(checkValue(field('f-check'), false)).toBeNull();
  });

  it('checks numbers against decimals and limits', () => {
    const f = field('f-pressure');
    expect(checkValue(f, '')).toBeNull();
    expect(checkValue(f, '4,5')).toBeNull();
    expect(checkValue(f, '4.55')).toBe('tooManyDecimals');
    expect(checkValue(f, '-1')).toBe('belowMin');
    expect(checkValue(f, '16.1')).toBe('aboveMax');
    expect(checkValue(f, 'high')).toBe('notANumber');
    expect(normaliseValue(f, '4,50')).toBe('4.5');
    expect(normaliseValue(f, 'high')).toBe('high');
  });

  it('checks photo counts', () => {
    const f: TemplateField = { id: 'p', type: 'photos', label: 'Photos', required: true, maxPhotos: 2 };
    expect(checkValue(f, undefined, 0)).toBe('required');
    expect(checkValue(f, undefined, 2)).toBeNull();
    expect(checkValue(f, undefined, 3)).toBe('tooManyPhotos');
  });

  it('lists every issue that blocks completion', () => {
    expect(completionIssues(version(), { 'f-pressure': '99' }, {})).toEqual([
      { fieldId: 'f-text', issue: 'required' },
      { fieldId: 'f-state', issue: 'required' },
      { fieldId: 'f-pressure', issue: 'aboveMax' },
    ]);
    expect(completionIssues(version(), { 'f-text': 'SN-1', 'f-state': 'o-ok' }, {})).toEqual([]);
  });
});

describe('duplicating', () => {
  it('carries values of fields that still exist with the same type, and choices that still exist', () => {
    const from = version(1);
    const to: TemplateVersion = {
      ...version(2),
      fields: [
        { id: 'f-text', type: 'text', label: 'Serial', required: true },
        { id: 'f-notes', type: 'number', label: 'Now a number', required: false, decimals: 0 },
        {
          id: 'f-state',
          type: 'choice',
          label: 'Condition',
          required: true,
          options: [{ id: 'o-ok', label: 'OK', tone: 'ok' }, { id: 'o-new', label: 'New', tone: 'neutral' }],
        },
        { id: 'f-photos', type: 'photos', label: 'Photos', required: false, maxPhotos: 3 },
      ],
    };
    expect(carryValues(from, to, { 'f-text': 'SN-1', 'f-notes': 'text', 'f-state': 'o-ok', 'f-check': true })).toEqual({
      'f-text': 'SN-1',
      'f-state': 'o-ok',
    });
    expect(carryValues(from, to, { 'f-state': 'o-bad' })).toEqual({});
  });
});

describe('search text and locations', () => {
  it('holds the title, site, template, answers with choice labels, and observations in lower case', () => {
    const text = searchText(
      {
        title: 'Pump P-3',
        values: { 'f-text': 'SN-77', 'f-state': 'o-bad' },
        observations: [{ id: 'o1', text: 'Leaking SEAL', status: 'fault', createdAt: '2026-12-18T10:00:00+02:00' }],
      },
      version(),
      'Harbour Depot',
    );
    for (const word of ['pump p-3', 'harbour depot', 'pump service', 'sn-77', 'fault', 'leaking seal']) {
      expect(text).toContain(word);
    }
  });

  it('accepts only real coordinates', () => {
    const base = { accuracyM: 5, capturedAt: '2026-12-18T10:00:00+02:00' };
    expect(isValidLocation({ ...base, latitude: 60.17, longitude: 24.94 })).toBe(true);
    expect(isValidLocation({ ...base, latitude: 91, longitude: 0 })).toBe(false);
    expect(isValidLocation({ ...base, latitude: NaN, longitude: 0 })).toBe(false);
  });

  it('shows observation statuses with the matching tone', () => {
    expect(observationTone('info')).toBe('neutral');
    expect(observationTone('fault')).toBe('fault');
  });
});
