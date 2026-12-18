/**
 * The structured export: one JSON document with the versioned envelope of the JSP-IT interoperability standard 1.0.0
 * (format, formatVersion, app, appVersion, exportedAt), stored as export.json in a ZIP file next to the photos and a
 * CSV file. The format is documented in docs/export-format.md; change it only together with that document, and raise
 * EXPORT_FORMAT_VERSION only for an incompatible change.
 */
import type { Report, Observation, ReportLocation, FieldValues, ReportStatus } from '../domain/reports';
import type { Site } from '../domain/sites';
import type { Template, TemplateField, TemplateVersion } from '../domain/templates';
import type { Photo, PhotoSource } from '../domain/photos';
import { isTimestamp } from '../domain/time';
import { RESOURCE_ID_RE } from '../domain/ids';

export const APP_ID = 'field-reporting-mobile';
export const EXPORT_FORMAT = 'field-reporting-mobile-export';
export const EXPORT_FORMAT_VERSION = 1;
export const EXPORT_JSON_NAME = 'export.json';
export const EXPORT_CSV_NAME = 'reports.csv';
export const PHOTO_FOLDER = 'photos';

export const EVIDENCE_NOTICE =
  'Times and locations in this export were recorded by the device that made it. They are not proof of when or ' +
  'where anything happened, and nothing in this file is signed or certified.';

export interface ExportedPhoto {
  id: string;
  attachedTo: { kind: 'field' | 'observation'; id: string };
  position: number;
  /** Path of the image inside the ZIP file. */
  file: string;
  mediaType: 'image/jpeg';
  width: number;
  height: number;
  byteSize: number;
  sha256: string;
  caption: string;
  source: PhotoSource;
  createdAt: string;
}

export interface ExportedObservation extends Observation {
  photoIds: string[];
}

export interface ExportedReport {
  id: string;
  siteId: string | null;
  templateId: string;
  templateVersion: number;
  title: string;
  status: ReportStatus;
  values: FieldValues;
  observations: ExportedObservation[];
  location: ReportLocation | null;
  timeZone: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  version: number;
  duplicatedFrom: string | null;
  example?: true;
  photos: ExportedPhoto[];
}

export interface ExportedSite extends Omit<Site, 'example'> {
  example?: true;
}

export interface ExportedTemplate {
  id: string;
  currentVersion: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  example?: true;
  versions: { version: number; name: string; description: string; fields: TemplateField[]; createdAt: string }[];
}

export interface ExportDocument {
  format: typeof EXPORT_FORMAT;
  formatVersion: number;
  app: typeof APP_ID;
  appVersion: string;
  exportedAt: string;
  exportId: string;
  installationId: string;
  /** "all": everything except example data; "reports": the chosen reports with their sites and templates. */
  scope: 'all' | 'reports';
  notice: string;
  data: {
    sites: ExportedSite[];
    templates: ExportedTemplate[];
    reports: ExportedReport[];
  };
  counts: { sites: number; templates: number; reports: number; photos: number };
}

export interface ExportSnapshot {
  sites: Site[];
  templates: (Template & { versions: TemplateVersion[] })[];
  reports: Report[];
  photos: Photo[];
}

const byId = <T extends { id: string }>(a: T, b: T) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function photoPathInArchive(p: Pick<Photo, 'id'>): string {
  return `${PHOTO_FOLDER}/${p.id}.jpg`;
}

/** Builds the document. The same data gives the same document apart from exportedAt and exportId. */
export function buildExportDocument(
  snapshot: ExportSnapshot,
  meta: { appVersion: string; exportedAt: string; exportId: string; installationId: string; scope: 'all' | 'reports' },
): ExportDocument {
  const photosByReport = new Map<string, Photo[]>();
  for (const p of snapshot.photos) {
    const list = photosByReport.get(p.reportId) ?? [];
    list.push(p);
    photosByReport.set(p.reportId, list);
  }
  const reports: ExportedReport[] = [...snapshot.reports].sort(byId).map(r => {
    const photos = (photosByReport.get(r.id) ?? [])
      .sort((a, b) =>
        a.owner.kind !== b.owner.kind
          ? a.owner.kind < b.owner.kind
            ? -1
            : 1
          : a.owner.id !== b.owner.id
            ? a.owner.id < b.owner.id
              ? -1
              : 1
            : a.position - b.position || byId(a, b),
      )
      .map(
        (p): ExportedPhoto => ({
          id: p.id,
          attachedTo: { kind: p.owner.kind, id: p.owner.id },
          position: p.position,
          file: photoPathInArchive(p),
          mediaType: 'image/jpeg',
          width: p.width,
          height: p.height,
          byteSize: p.byteSize,
          sha256: p.sha256,
          caption: p.caption,
          source: p.source,
          createdAt: p.createdAt,
        }),
      );
    const out: ExportedReport = {
      id: r.id,
      siteId: r.siteId,
      templateId: r.templateId,
      templateVersion: r.templateVersion,
      title: r.title,
      status: r.status,
      values: Object.fromEntries(Object.entries(r.values).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
      observations: r.observations.map(o => ({
        id: o.id,
        text: o.text,
        status: o.status,
        createdAt: o.createdAt,
        photoIds: photos.filter(p => p.attachedTo.kind === 'observation' && p.attachedTo.id === o.id).map(p => p.id),
      })),
      location: r.location,
      timeZone: r.timeZone,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      completedAt: r.completedAt,
      version: r.version,
      duplicatedFrom: r.duplicatedFrom,
      photos,
    };
    if (r.example) {
      out.example = true;
    }
    return out;
  });
  const sites: ExportedSite[] = [...snapshot.sites].sort(byId).map(({ example, ...s }) => ({
    ...s,
    ...(example ? { example: true as const } : {}),
  }));
  const templates: ExportedTemplate[] = [...snapshot.templates].sort(byId).map(t => ({
    id: t.id,
    currentVersion: t.currentVersion,
    archived: t.archived,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    ...(t.example ? { example: true as const } : {}),
    versions: [...t.versions]
      .sort((a, b) => a.version - b.version)
      .map(v => ({ version: v.version, name: v.name, description: v.description, fields: v.fields, createdAt: v.createdAt })),
  }));
  return {
    format: EXPORT_FORMAT,
    formatVersion: EXPORT_FORMAT_VERSION,
    app: APP_ID,
    appVersion: meta.appVersion,
    exportedAt: meta.exportedAt,
    exportId: meta.exportId,
    installationId: meta.installationId,
    scope: meta.scope,
    notice: EVIDENCE_NOTICE,
    data: { sites, templates, reports },
    counts: {
      sites: sites.length,
      templates: templates.length,
      reports: reports.length,
      photos: reports.reduce((n, r) => n + r.photos.length, 0),
    },
  };
}

export class ExportFormatError extends Error {
  constructor(
    public readonly code: 'notJson' | 'wrongFormat' | 'newerFormat' | 'invalid',
    message: string,
  ) {
    super(message);
    this.name = 'ExportFormatError';
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isId = (v: unknown) => typeof v === 'string' && RESOURCE_ID_RE.test(v);

/**
 * Reads an export document, as a future import or another program would: refuses other formats and newer format
 * versions, checks ids, references and timestamps, and ignores fields it does not know.
 */
export function parseExportDocument(text: string): ExportDocument {
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    throw new ExportFormatError('notJson', 'The file is not JSON');
  }
  if (!isObject(doc) || doc.format !== EXPORT_FORMAT) {
    throw new ExportFormatError('wrongFormat', 'Not a Field Reporting export');
  }
  if (typeof doc.formatVersion !== 'number' || !Number.isInteger(doc.formatVersion) || doc.formatVersion < 1) {
    throw new ExportFormatError('invalid', 'formatVersion must be a positive integer');
  }
  if (doc.formatVersion > EXPORT_FORMAT_VERSION) {
    throw new ExportFormatError(
      'newerFormat',
      `The export has format version ${doc.formatVersion}; this version reads up to ${EXPORT_FORMAT_VERSION}`,
    );
  }
  if (typeof doc.exportedAt !== 'string' || !/Z$/.test(doc.exportedAt) || !isTimestamp(doc.exportedAt)) {
    throw new ExportFormatError('invalid', 'exportedAt must be an RFC 3339 timestamp in UTC');
  }
  const data = doc.data;
  if (!isObject(data) || !Array.isArray(data.sites) || !Array.isArray(data.templates) || !Array.isArray(data.reports)) {
    throw new ExportFormatError('invalid', 'data must have sites, templates and reports');
  }
  const siteIds = new Set<string>();
  for (const s of data.sites) {
    if (!isObject(s) || !isId(s.id) || typeof s.name !== 'string') {
      throw new ExportFormatError('invalid', 'A site is not valid');
    }
    siteIds.add(s.id as string);
  }
  const versions = new Set<string>();
  for (const t of data.templates) {
    if (!isObject(t) || !isId(t.id) || !Array.isArray(t.versions) || t.versions.length === 0) {
      throw new ExportFormatError('invalid', 'A template is not valid');
    }
    for (const v of t.versions) {
      if (!isObject(v) || !Number.isInteger(v.version) || !Array.isArray(v.fields)) {
        throw new ExportFormatError('invalid', 'A template version is not valid');
      }
      versions.add(`${t.id}#${v.version}`);
    }
  }
  const photoIds = new Set<string>();
  for (const r of data.reports) {
    if (!isObject(r) || !isId(r.id) || typeof r.title !== 'string') {
      throw new ExportFormatError('invalid', 'A report is not valid');
    }
    if (r.siteId !== null && !siteIds.has(r.siteId as string)) {
      throw new ExportFormatError('invalid', `Report ${r.id} refers to a site that is not in the export`);
    }
    if (!versions.has(`${r.templateId}#${r.templateVersion}`)) {
      throw new ExportFormatError('invalid', `Report ${r.id} refers to a template version that is not in the export`);
    }
    if (r.status !== 'draft' && r.status !== 'completed') {
      throw new ExportFormatError('invalid', `Report ${r.id} has an unknown status`);
    }
    for (const key of ['createdAt', 'updatedAt'] as const) {
      if (!isTimestamp(r[key])) {
        throw new ExportFormatError('invalid', `Report ${r.id} has an invalid ${key}`);
      }
    }
    if (!Array.isArray(r.photos) || !Array.isArray(r.observations) || !isObject(r.values)) {
      throw new ExportFormatError('invalid', `Report ${r.id} is not complete`);
    }
    for (const p of r.photos) {
      if (!isObject(p) || !isId(p.id) || typeof p.file !== 'string' || !/^photos\/[A-Za-z0-9_.:-]+\.jpg$/.test(p.file)) {
        throw new ExportFormatError('invalid', `A photo of report ${r.id} is not valid`);
      }
      if (photoIds.has(p.id as string)) {
        throw new ExportFormatError('invalid', `Photo ${p.id} appears twice`);
      }
      photoIds.add(p.id as string);
    }
  }
  return doc as unknown as ExportDocument;
}
