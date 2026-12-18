/**
 * The CSV file for spreadsheets: one row per field value and per observation of each report, so that reports of
 * different templates fit in one table. UTF-8 with a byte order mark, CRLF line ends and RFC 4180 quoting; Finnish
 * uses semicolons and decimal commas, English commas and decimal points. Ids are written as they are.
 */
import type { ExportDocument } from './exportFormat';
import type { Translator } from '../i18n';
import { formatDecimal } from '../domain/numbers';
import type { TemplateField } from '../domain/templates';
import type { FieldValue, ObservationStatus } from '../domain/reports';

function quote(value: string, separator: string): string {
  if (value.includes('"') || value.includes(separator) || /[\r\n]/.test(value) || value !== value.trim()) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Text that a spreadsheet would run as a formula gets an apostrophe in front. */
export function neutralise(text: string): string {
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

export function fieldValueText(field: TemplateField, value: FieldValue | undefined, i18n: Translator): string {
  if (value === undefined || value === '') {
    return '';
  }
  switch (field.type) {
    case 'checkbox':
      return value === true ? i18n.t('field.checked') : i18n.t('field.unchecked');
    case 'choice':
      return field.options.find(o => o.id === value)?.label ?? String(value);
    case 'number': {
      const s = String(value);
      const shown = /^-?\d+(\.\d+)?$/.test(s) ? formatDecimal(s, i18n.language) : s;
      return field.unit ? `${shown} ${field.unit}` : shown;
    }
    default:
      return String(value);
  }
}

export function buildCsv(doc: ExportDocument, i18n: Translator): string {
  const sep = i18n.language === 'fi' ? ';' : ',';
  const t = i18n.t;
  const header = [
    t('csv.reportId'),
    t('csv.title'),
    t('csv.status'),
    t('csv.site'),
    t('csv.customer'),
    t('csv.template'),
    t('csv.templateVersion'),
    t('csv.createdAt'),
    t('csv.completedAt'),
    t('csv.latitude'),
    t('csv.longitude'),
    t('csv.itemType'),
    t('csv.item'),
    t('csv.value'),
    t('csv.photos'),
  ];
  const rows: string[][] = [header];
  const sites = new Map(doc.data.sites.map(s => [s.id, s]));
  const versions = new Map(
    doc.data.templates.flatMap(tpl => tpl.versions.map(v => [`${tpl.id}#${v.version}`, v] as const)),
  );
  const coordinate = (n: number | undefined) => (n === undefined ? '' : formatDecimal(n.toFixed(6), i18n.language));
  for (const r of doc.data.reports) {
    const site = r.siteId ? sites.get(r.siteId) : undefined;
    const version = versions.get(`${r.templateId}#${r.templateVersion}`);
    const common = [
      r.id,
      neutralise(r.title),
      t(r.status === 'completed' ? 'status.completed' : 'status.draft'),
      neutralise(site?.name ?? ''),
      neutralise(site?.customer ?? ''),
      neutralise(version?.name ?? ''),
      String(r.templateVersion),
      r.createdAt,
      r.completedAt ?? '',
      coordinate(r.location?.latitude),
      coordinate(r.location?.longitude),
    ];
    for (const f of version?.fields ?? []) {
      const photos = r.photos.filter(p => p.attachedTo.kind === 'field' && p.attachedTo.id === f.id).length;
      const value = f.type === 'photos' ? '' : fieldValueText(f, r.values[f.id], i18n);
      rows.push([
        ...common,
        t('csv.type.field'),
        neutralise(f.label),
        // A valid number may start with a minus sign; anything else is neutralised like text.
        f.type === 'number' && /^-?\d+(\.\d+)?$/.test(String(r.values[f.id])) ? value : neutralise(value),
        String(photos),
      ]);
    }
    for (const o of r.observations) {
      const status = t(`observation.${o.status as ObservationStatus}`);
      rows.push([...common, t('csv.type.observation'), status, neutralise(o.text), String(o.photoIds.length)]);
    }
  }
  return `\ufeff${rows.map(row => row.map(v => quote(v, sep)).join(sep)).join('\r\n')}\r\n`;
}
