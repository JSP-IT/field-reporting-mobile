import { needsNewVersion, newField, normaliseTemplate, validateTemplate, type TemplateDraft } from '../src/domain/templates';
import { starterTemplates } from '../src/demo/starterTemplates';
import { allFieldsTemplate } from './helpers/env';

const codes = (t: TemplateDraft) => validateTemplate(t).map(i => i.code);

describe('template validation', () => {
  it('accepts a template with every field type', () => {
    expect(validateTemplate(allFieldsTemplate())).toEqual([]);
  });

  it('accepts the starter templates in both languages', () => {
    for (const lang of ['fi', 'en'] as const) {
      for (const t of starterTemplates(lang)) {
        expect(validateTemplate(t)).toEqual([]);
      }
    }
  });

  it('requires a name and at least one field', () => {
    expect(codes({ name: ' ', description: '', fields: [] })).toEqual(['nameRequired', 'noFields']);
    expect(codes({ ...allFieldsTemplate(), name: 'x'.repeat(101) })).toEqual(['nameTooLong']);
  });

  it('refuses duplicate and malformed field ids', () => {
    const t = allFieldsTemplate();
    t.fields[1] = { ...t.fields[1], id: 'f-text' };
    t.fields[3] = { ...t.fields[3], id: 'has space' };
    expect(validateTemplate(t)).toEqual([
      { code: 'duplicateFieldId', fieldId: 'f-text' },
      { code: 'invalidFieldId', fieldId: 'has space' },
    ]);
  });

  it('checks choices, numbers and photo fields', () => {
    const t: TemplateDraft = {
      name: 'Broken',
      description: '',
      fields: [
        { id: 'c1', type: 'choice', label: 'One option', required: false, options: [{ id: 'a', label: 'A', tone: 'ok' }] },
        {
          id: 'c2',
          type: 'choice',
          label: 'Same option twice',
          required: false,
          options: [
            { id: 'a', label: 'A', tone: 'ok' },
            { id: 'a', label: 'B', tone: 'fault' },
          ],
        },
        { id: 'n1', type: 'number', label: 'Min above max', required: false, min: '10', max: '2', decimals: 0 },
        { id: 'n2', type: 'number', label: 'Bad limit', required: false, min: 'ten', decimals: 0 },
        { id: 'n3', type: 'number', label: 'Bad decimals', required: false, decimals: 9 },
        { id: 'p1', type: 'photos', label: 'Too many photos', required: false, maxPhotos: 31 },
        { id: 'l1', type: 'text', label: '', required: false },
      ],
    };
    expect(validateTemplate(t)).toEqual([
      { code: 'tooFewOptions', fieldId: 'c1' },
      { code: 'duplicateOption', fieldId: 'c2' },
      { code: 'minAboveMax', fieldId: 'n1' },
      { code: 'invalidNumberLimit', fieldId: 'n2' },
      { code: 'invalidDecimals', fieldId: 'n3' },
      { code: 'invalidMaxPhotos', fieldId: 'p1' },
      { code: 'labelRequired', fieldId: 'l1' },
    ]);
  });

  it('refuses an unknown field type, as a damaged import would have', () => {
    const t = allFieldsTemplate();
    (t.fields[0] as { type: string }).type = 'signature';
    expect(codes(t)).toEqual(['unknownType']);
  });
});

describe('template versions', () => {
  it('normalises so that equal templates compare equal', () => {
    const a = allFieldsTemplate();
    const b = normaliseTemplate({
      ...a,
      name: ` ${a.name} `,
      fields: a.fields.map(f => (f.type === 'number' ? { ...f, min: '0.0', max: '16,0', unit: ' bar ', help: '  ' } : f)),
    });
    expect(needsNewVersion(normaliseTemplate(a), b)).toBe(false);
  });

  it('needs a new version when a label, option or limit changes', () => {
    const a = normaliseTemplate(allFieldsTemplate());
    const relabel = { ...a, fields: a.fields.map(f => (f.id === 'f-text' ? { ...f, label: 'Serial' } : f)) };
    expect(needsNewVersion(a, relabel)).toBe(true);
    expect(needsNewVersion(a, { ...a, description: 'Changed' })).toBe(true);
  });

  it('creates empty fields that the editor fills in', () => {
    let n = 0;
    const next = () => `o-${++n}`;
    expect(newField('choice', 'f-1', next)).toMatchObject({ type: 'choice', options: [{ id: 'o-1' }, { id: 'o-2' }] });
    expect(newField('number', 'f-2', next)).toMatchObject({ type: 'number', decimals: 2 });
    expect(newField('photos', 'f-3', next)).toMatchObject({ type: 'photos', maxPhotos: 10 });
    // A new field has no label yet, so the template cannot be saved until it gets one.
    expect(codes({ name: 'T', description: '', fields: [newField('text', 'f-4', next)] })).toEqual(['labelRequired']);
  });
});
