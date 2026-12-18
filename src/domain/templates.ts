/**
 * Report templates. A template has a stable id and numbered versions. Saving changed fields creates a new version;
 * old versions are kept, so every report keeps showing the fields it was written with. Field ids stay the same from
 * one version to the next, so values can be carried over when a report is duplicated onto a newer version.
 */
import { compareDecimal, parseDecimal, MAX_DECIMALS } from './numbers';
import { RESOURCE_ID_RE } from './ids';

export const FIELD_TYPES = ['text', 'multiline', 'choice', 'checkbox', 'number', 'photos'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

/** How a choice is shown: a tone gives a status option an icon and a colour, always with its text. */
export const TONES = ['ok', 'attention', 'fault', 'neutral'] as const;
export type Tone = (typeof TONES)[number];

export interface ChoiceOption {
  id: string;
  label: string;
  tone: Tone;
}

interface FieldBase {
  id: string;
  label: string;
  required: boolean;
  /** A short hint shown under the label. */
  help?: string;
}

export interface TextField extends FieldBase {
  type: 'text' | 'multiline';
}
export interface ChoiceField extends FieldBase {
  type: 'choice';
  options: ChoiceOption[];
}
export interface CheckboxField extends FieldBase {
  type: 'checkbox';
}
export interface NumberField extends FieldBase {
  type: 'number';
  unit?: string;
  /** Decimal strings with a dot. */
  min?: string;
  max?: string;
  decimals: number;
}
export interface PhotosField extends FieldBase {
  type: 'photos';
  maxPhotos: number;
}

export type TemplateField = TextField | ChoiceField | CheckboxField | NumberField | PhotosField;

export interface TemplateVersion {
  templateId: string;
  version: number;
  name: string;
  description: string;
  fields: TemplateField[];
  createdAt: string;
}

export interface Template {
  id: string;
  currentVersion: number;
  archived: boolean;
  example: boolean;
  createdAt: string;
  updatedAt: string;
  /** The current version's content. */
  current: TemplateVersion;
}

export const LIMITS = {
  templateName: 100,
  templateDescription: 1000,
  fields: 60,
  fieldLabel: 200,
  fieldHelp: 300,
  options: 20,
  optionLabel: 80,
  unit: 20,
  maxPhotosPerField: 30,
  text: 500,
  multiline: 5000,
} as const;

export type TemplateIssue =
  | { code: 'nameRequired' }
  | { code: 'nameTooLong' }
  | { code: 'descriptionTooLong' }
  | { code: 'noFields' }
  | { code: 'tooManyFields' }
  | { code: 'duplicateFieldId'; fieldId: string }
  | { code: 'invalidFieldId'; fieldId: string }
  | { code: 'labelRequired'; fieldId: string }
  | { code: 'labelTooLong'; fieldId: string }
  | { code: 'unknownType'; fieldId: string }
  | { code: 'tooFewOptions'; fieldId: string }
  | { code: 'tooManyOptions'; fieldId: string }
  | { code: 'optionLabelRequired'; fieldId: string }
  | { code: 'duplicateOption'; fieldId: string }
  | { code: 'invalidNumberLimit'; fieldId: string }
  | { code: 'minAboveMax'; fieldId: string }
  | { code: 'invalidDecimals'; fieldId: string }
  | { code: 'invalidMaxPhotos'; fieldId: string };

export interface TemplateDraft {
  name: string;
  description: string;
  fields: TemplateField[];
}

/** Checks a template before it is saved. An empty list means it is valid. */
export function validateTemplate(t: TemplateDraft): TemplateIssue[] {
  const issues: TemplateIssue[] = [];
  const name = t.name.trim();
  if (!name) {
    issues.push({ code: 'nameRequired' });
  } else if (name.length > LIMITS.templateName) {
    issues.push({ code: 'nameTooLong' });
  }
  if (t.description.length > LIMITS.templateDescription) {
    issues.push({ code: 'descriptionTooLong' });
  }
  if (t.fields.length === 0) {
    issues.push({ code: 'noFields' });
  }
  if (t.fields.length > LIMITS.fields) {
    issues.push({ code: 'tooManyFields' });
  }
  const ids = new Set<string>();
  for (const f of t.fields) {
    if (!RESOURCE_ID_RE.test(f.id)) {
      issues.push({ code: 'invalidFieldId', fieldId: f.id });
    }
    if (ids.has(f.id)) {
      issues.push({ code: 'duplicateFieldId', fieldId: f.id });
    }
    ids.add(f.id);
    const label = f.label.trim();
    if (!label) {
      issues.push({ code: 'labelRequired', fieldId: f.id });
    } else if (label.length > LIMITS.fieldLabel) {
      issues.push({ code: 'labelTooLong', fieldId: f.id });
    }
    if (!(FIELD_TYPES as readonly string[]).includes(f.type)) {
      issues.push({ code: 'unknownType', fieldId: f.id });
      continue;
    }
    if (f.type === 'choice') {
      if (f.options.length < 2) {
        issues.push({ code: 'tooFewOptions', fieldId: f.id });
      }
      if (f.options.length > LIMITS.options) {
        issues.push({ code: 'tooManyOptions', fieldId: f.id });
      }
      const optionIds = new Set<string>();
      for (const o of f.options) {
        if (!o.label.trim() || o.label.trim().length > LIMITS.optionLabel) {
          issues.push({ code: 'optionLabelRequired', fieldId: f.id });
          break;
        }
        if (optionIds.has(o.id) || !RESOURCE_ID_RE.test(o.id)) {
          issues.push({ code: 'duplicateOption', fieldId: f.id });
          break;
        }
        optionIds.add(o.id);
      }
    }
    if (f.type === 'number') {
      if (!Number.isInteger(f.decimals) || f.decimals < 0 || f.decimals > MAX_DECIMALS) {
        issues.push({ code: 'invalidDecimals', fieldId: f.id });
      }
      const min = f.min === undefined ? undefined : parseDecimal(f.min);
      const max = f.max === undefined ? undefined : parseDecimal(f.max);
      if ((min && !min.ok) || (max && !max.ok)) {
        issues.push({ code: 'invalidNumberLimit', fieldId: f.id });
      } else if (min?.ok && max?.ok && compareDecimal(min.value, max.value) > 0) {
        issues.push({ code: 'minAboveMax', fieldId: f.id });
      }
    }
    if (f.type === 'photos') {
      if (!Number.isInteger(f.maxPhotos) || f.maxPhotos < 1 || f.maxPhotos > LIMITS.maxPhotosPerField) {
        issues.push({ code: 'invalidMaxPhotos', fieldId: f.id });
      }
    }
  }
  return issues;
}

/** Whether saving `next` over `current` changes anything that reports depend on, and so needs a new version. */
export function needsNewVersion(current: TemplateDraft, next: TemplateDraft): boolean {
  return (
    current.name !== next.name ||
    current.description !== next.description ||
    JSON.stringify(current.fields) !== JSON.stringify(next.fields)
  );
}

/** Removes empty optional properties and trims texts, so that equal templates serialise equally. */
export function normaliseTemplate(t: TemplateDraft): TemplateDraft {
  return {
    name: t.name.trim(),
    description: t.description.trim(),
    fields: t.fields.map(normaliseField),
  };
}

function normaliseField(f: TemplateField): TemplateField {
  const base = { id: f.id, label: f.label.trim(), required: !!f.required } as FieldBase;
  if (f.help?.trim()) {
    base.help = f.help.trim();
  }
  switch (f.type) {
    case 'text':
    case 'multiline':
    case 'checkbox':
      return { ...base, type: f.type };
    case 'choice':
      return {
        ...base,
        type: 'choice',
        options: f.options.map(o => ({ id: o.id, label: o.label.trim(), tone: o.tone })),
      };
    case 'number': {
      const out: NumberField = { ...base, type: 'number', decimals: f.decimals };
      if (f.unit?.trim()) {
        out.unit = f.unit.trim();
      }
      const min = f.min?.trim() ? parseDecimal(f.min) : undefined;
      const max = f.max?.trim() ? parseDecimal(f.max) : undefined;
      if (min) {
        out.min = min.ok ? min.value : f.min;
      }
      if (max) {
        out.max = max.ok ? max.value : f.max;
      }
      return out;
    }
    case 'photos':
      return { ...base, type: 'photos', maxPhotos: f.maxPhotos };
  }
}

/** A new, empty field of the given type. */
export function newField(type: FieldType, id: string, optionIds: () => string): TemplateField {
  const base = { id, label: '', required: false };
  switch (type) {
    case 'text':
    case 'multiline':
    case 'checkbox':
      return { ...base, type };
    case 'choice':
      return {
        ...base,
        type: 'choice',
        options: [
          { id: optionIds(), label: '', tone: 'neutral' },
          { id: optionIds(), label: '', tone: 'neutral' },
        ],
      };
    case 'number':
      return { ...base, type: 'number', decimals: 2 };
    case 'photos':
      return { ...base, type: 'photos', maxPhotos: 10 };
  }
}
