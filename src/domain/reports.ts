/**
 * Reports. A report is written against one version of a template and stays a draft, saved on every change, until it
 * is completed. A completed report is locked: it can be read, exported, duplicated into a new draft or deleted, but
 * not changed.
 */
import { LIMITS, type TemplateField, type TemplateVersion, type Tone } from './templates';
import { compareDecimal, parseDecimal } from './numbers';

export type ReportStatus = 'draft' | 'completed';
export const REPORT_STATUSES: readonly ReportStatus[] = ['draft', 'completed'];

/** Values by field id: text and number fields hold strings, a choice holds an option id, a checkbox a boolean. */
export type FieldValue = string | boolean;
export type FieldValues = Record<string, FieldValue>;

export const OBSERVATION_STATUSES = ['ok', 'attention', 'fault', 'info'] as const;
export type ObservationStatus = (typeof OBSERVATION_STATUSES)[number];

export interface Observation {
  id: string;
  text: string;
  status: ObservationStatus;
  createdAt: string;
}

/** A location the user attached on purpose. Device positioning, not verified. */
export interface ReportLocation {
  latitude: number;
  longitude: number;
  /** Horizontal accuracy in metres, when known. */
  accuracyM: number | null;
  capturedAt: string;
}

export interface Report {
  id: string;
  siteId: string | null;
  templateId: string;
  templateVersion: number;
  title: string;
  status: ReportStatus;
  values: FieldValues;
  observations: Observation[];
  location: ReportLocation | null;
  example: boolean;
  duplicatedFrom: string | null;
  version: number;
  timeZone: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export const REPORT_LIMITS = {
  title: 150,
  observations: 100,
  observationText: 2000,
  photosPerReport: 200,
} as const;

export function observationTone(status: ObservationStatus): Tone {
  return status === 'info' ? 'neutral' : status;
}

export type ValueIssue =
  | 'required'
  | 'tooLong'
  | 'notANumber'
  | 'tooManyDecimals'
  | 'belowMin'
  | 'aboveMax'
  | 'unknownOption'
  | 'tooManyPhotos';

/** Checks one field's value. `photoCount` is the number of photos of a photo field. */
export function checkValue(field: TemplateField, value: FieldValue | undefined, photoCount = 0): ValueIssue | null {
  switch (field.type) {
    case 'text':
    case 'multiline': {
      const s = typeof value === 'string' ? value.trim() : '';
      if (!s) {
        return field.required ? 'required' : null;
      }
      return s.length > (field.type === 'text' ? LIMITS.text : LIMITS.multiline) ? 'tooLong' : null;
    }
    case 'checkbox':
      return field.required && value !== true ? 'required' : null;
    case 'choice': {
      if (typeof value !== 'string' || value === '') {
        return field.required ? 'required' : null;
      }
      return field.options.some(o => o.id === value) ? null : 'unknownOption';
    }
    case 'number': {
      if (typeof value !== 'string' || value.trim() === '') {
        return field.required ? 'required' : null;
      }
      const p = parseDecimal(value, field.decimals);
      if (!p.ok) {
        return p.reason === 'decimals' ? 'tooManyDecimals' : 'notANumber';
      }
      if (field.min !== undefined && compareDecimal(p.value, field.min) < 0) {
        return 'belowMin';
      }
      if (field.max !== undefined && compareDecimal(p.value, field.max) > 0) {
        return 'aboveMax';
      }
      return null;
    }
    case 'photos':
      if (photoCount > field.maxPhotos) {
        return 'tooManyPhotos';
      }
      return field.required && photoCount === 0 ? 'required' : null;
  }
}

export interface CompletionIssue {
  fieldId: string;
  issue: ValueIssue;
}

/** Everything that must be fixed before the report can be completed; empty when it can be. */
export function completionIssues(
  template: TemplateVersion,
  values: FieldValues,
  photoCounts: Record<string, number>,
): CompletionIssue[] {
  const out: CompletionIssue[] = [];
  for (const f of template.fields) {
    const issue = checkValue(f, values[f.id], photoCounts[f.id] ?? 0);
    if (issue) {
      out.push({ fieldId: f.id, issue });
    }
  }
  return out;
}

/** Number values are stored normalised ("12.5") once they are valid; other values as given. */
export function normaliseValue(field: TemplateField, value: FieldValue): FieldValue {
  if (field.type === 'number' && typeof value === 'string') {
    const p = parseDecimal(value, field.decimals);
    return p.ok ? p.value : value;
  }
  return value;
}

/**
 * The values to start a duplicate with on `target` (the newest version of the template): values of fields that still
 * exist with the same type, and choices whose option still exists. Photo fields start empty.
 */
export function carryValues(source: TemplateVersion, target: TemplateVersion, values: FieldValues): FieldValues {
  const out: FieldValues = {};
  for (const f of target.fields) {
    const old = source.fields.find(x => x.id === f.id);
    const v = values[f.id];
    if (!old || old.type !== f.type || v === undefined || f.type === 'photos') {
      continue;
    }
    if (f.type === 'choice' && !f.options.some(o => o.id === v)) {
      continue;
    }
    out[f.id] = v;
  }
  return out;
}

/** Lower-case text that the history search matches against. */
export function searchText(
  report: Pick<Report, 'title' | 'values' | 'observations'>,
  template: TemplateVersion,
  siteName: string,
): string {
  const parts: string[] = [report.title, siteName, template.name];
  for (const f of template.fields) {
    const v = report.values[f.id];
    if (typeof v === 'string' && v) {
      if (f.type === 'choice') {
        parts.push(f.options.find(o => o.id === v)?.label ?? '');
      } else {
        parts.push(v);
      }
    }
  }
  for (const o of report.observations) {
    parts.push(o.text);
  }
  return parts.join('\n').toLocaleLowerCase();
}

export function isValidLocation(l: ReportLocation): boolean {
  return (
    Number.isFinite(l.latitude) &&
    Number.isFinite(l.longitude) &&
    Math.abs(l.latitude) <= 90 &&
    Math.abs(l.longitude) <= 180
  );
}
