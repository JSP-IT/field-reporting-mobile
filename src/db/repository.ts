/**
 * The repository: every read and write of sites, templates, reports, photos and settings goes through here. It knows
 * nothing about files or the user interface; deleting the image files of deleted photos is the media store's job,
 * so delete methods return the file names they released.
 */
import type { SqlDatabase, SqlExecutor, SqlValue } from './sql';
import { localTimestamp, deviceTimeZone } from '../domain/time';
import { uuidv7 } from '../domain/ids';
import {
  normaliseTemplate,
  needsNewVersion,
  validateTemplate,
  type Template,
  type TemplateDraft,
  type TemplateField,
  type TemplateVersion,
} from '../domain/templates';
import {
  carryValues,
  completionIssues,
  isValidLocation,
  searchText,
  REPORT_LIMITS,
  type CompletionIssue,
  type FieldValues,
  type Observation,
  type Report,
  type ReportLocation,
  type ReportStatus,
} from '../domain/reports';
import { normaliseSite, validateSite, type Site, type SiteDraft } from '../domain/sites';
import type { Photo, PhotoOwner, PhotoSource } from '../domain/photos';

export interface Clock {
  now(): Date;
  timeZone(): string;
}

export const systemClock: Clock = { now: () => new Date(), timeZone: deviceTimeZone };

export class RepositoryError extends Error {
  constructor(
    public readonly code:
      | 'notFound'
      | 'invalid'
      | 'locked'
      | 'inUse'
      | 'limit'
      | 'notCompletable',
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'RepositoryError';
  }
}

export interface ReportFilter {
  /** Words that must all appear in the title, site, template name, values or observations. */
  text?: string;
  siteId?: string;
  templateId?: string;
  status?: ReportStatus;
  /** Local dates, YYYY-MM-DD, inclusive, compared with the date the report was created. */
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

export interface ReportSummary {
  id: string;
  title: string;
  status: ReportStatus;
  siteId: string | null;
  siteName: string | null;
  templateId: string;
  templateName: string;
  templateVersion: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  photoCount: number;
  example: boolean;
}

export interface ReportPatch {
  title?: string;
  siteId?: string | null;
  values?: FieldValues;
  observations?: Observation[];
  location?: ReportLocation | null;
}

type Row = Record<string, unknown>;

const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
const num = (v: unknown): number => Number(v);
const bool = (v: unknown): boolean => Number(v) === 1;

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, m => `\\${m}`);
}

export class Repository {
  constructor(
    private readonly db: SqlDatabase,
    private readonly clock: Clock = systemClock,
    private readonly newId: () => string = () => uuidv7(),
  ) {}

  private nowLocal(): string {
    return localTimestamp(this.clock.now());
  }

  // ---------------------------------------------------------------- settings

  async getSetting(key: string): Promise<string | null> {
    const r = await this.db.execute('SELECT value FROM settings WHERE key = ?', [key]);
    return r.rows.length ? str(r.rows[0].value) : null;
  }

  async setSetting(key: string, value: string): Promise<void> {
    await this.db.execute(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value],
    );
  }

  /** Created once, kept for the life of the installation (and deleted with "Delete all data"). */
  async installationId(): Promise<string> {
    const existing = await this.getSetting('installationId');
    if (existing) {
      return existing;
    }
    const id = this.newId();
    await this.setSetting('installationId', id);
    return id;
  }

  // ---------------------------------------------------------------- sites

  private siteFromRow(r: Row): Site {
    return {
      id: str(r.id),
      name: str(r.name),
      customer: str(r.customer),
      address: str(r.address),
      contactName: str(r.contact_name),
      contactPhone: str(r.contact_phone),
      notes: str(r.notes),
      example: bool(r.example),
      version: num(r.version),
      createdAt: str(r.created_at),
      updatedAt: str(r.updated_at),
    };
  }

  async listSites(): Promise<(Site & { reportCount: number })[]> {
    const r = await this.db.execute(
      `SELECT s.*, (SELECT COUNT(*) FROM reports WHERE site_id = s.id) AS report_count
       FROM sites s ORDER BY s.name COLLATE NOCASE, s.id`,
    );
    return r.rows.map(row => ({ ...this.siteFromRow(row), reportCount: num(row.report_count) }));
  }

  async getSite(id: string): Promise<Site | null> {
    const r = await this.db.execute('SELECT * FROM sites WHERE id = ?', [id]);
    return r.rows.length ? this.siteFromRow(r.rows[0]) : null;
  }

  async createSite(draft: SiteDraft, opts: { example?: boolean; id?: string } = {}): Promise<Site> {
    const issues = validateSite(draft);
    if (issues.length) {
      throw new RepositoryError('invalid', 'The site is not valid', issues);
    }
    const s = normaliseSite(draft);
    const id = opts.id ?? this.newId();
    const now = this.nowLocal();
    await this.db.execute(
      `INSERT INTO sites (id, name, customer, address, contact_name, contact_phone, notes, example, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [id, s.name, s.customer, s.address, s.contactName, s.contactPhone, s.notes, opts.example ? 1 : 0, now, now],
    );
    return (await this.getSite(id))!;
  }

  async updateSite(id: string, draft: SiteDraft): Promise<Site> {
    const issues = validateSite(draft);
    if (issues.length) {
      throw new RepositoryError('invalid', 'The site is not valid', issues);
    }
    const s = normaliseSite(draft);
    const r = await this.db.execute(
      `UPDATE sites SET name = ?, customer = ?, address = ?, contact_name = ?, contact_phone = ?, notes = ?,
         version = version + 1, updated_at = ? WHERE id = ?`,
      [s.name, s.customer, s.address, s.contactName, s.contactPhone, s.notes, this.nowLocal(), id],
    );
    if (r.rowsAffected === 0) {
      throw new RepositoryError('notFound', 'No such site');
    }
    // The site name is part of the reports' search text.
    await this.refreshSearchText({ siteId: id });
    return (await this.getSite(id))!;
  }

  /** Deletes the site and all of its reports. Returns the photo files that are no longer needed. */
  async deleteSite(id: string): Promise<string[]> {
    return this.db.transaction(async tx => {
      const files = await tx.execute(
        'SELECT p.file_name FROM photos p JOIN reports r ON r.id = p.report_id WHERE r.site_id = ?',
        [id],
      );
      await tx.execute('DELETE FROM photos WHERE report_id IN (SELECT id FROM reports WHERE site_id = ?)', [id]);
      await tx.execute('DELETE FROM reports WHERE site_id = ?', [id]);
      const r = await tx.execute('DELETE FROM sites WHERE id = ?', [id]);
      if (r.rowsAffected === 0) {
        throw new RepositoryError('notFound', 'No such site');
      }
      return files.rows.map(x => str(x.file_name));
    });
  }

  // ---------------------------------------------------------------- templates

  private versionFromRow(r: Row): TemplateVersion {
    return {
      templateId: str(r.template_id),
      version: num(r.version),
      name: str(r.name),
      description: str(r.description),
      fields: JSON.parse(str(r.fields)) as TemplateField[],
      createdAt: str(r.created_at),
    };
  }

  async listTemplates(opts: { includeArchived?: boolean } = {}): Promise<(Template & { reportCount: number })[]> {
    const r = await this.db.execute(
      `SELECT t.id, t.current_version, t.archived, t.example, t.created_at AS t_created, t.updated_at AS t_updated,
         v.template_id, v.version, v.name, v.description, v.fields, v.created_at,
         (SELECT COUNT(*) FROM reports WHERE template_id = t.id) AS report_count
       FROM templates t JOIN template_versions v ON v.template_id = t.id AND v.version = t.current_version
       ${opts.includeArchived ? '' : 'WHERE t.archived = 0'}
       ORDER BY v.name COLLATE NOCASE, t.id`,
    );
    return r.rows.map(row => ({
      id: str(row.id),
      currentVersion: num(row.current_version),
      archived: bool(row.archived),
      example: bool(row.example),
      createdAt: str(row.t_created),
      updatedAt: str(row.t_updated),
      current: this.versionFromRow(row),
      reportCount: num(row.report_count),
    }));
  }

  async getTemplate(id: string): Promise<Template | null> {
    const all = await this.listTemplates({ includeArchived: true });
    return all.find(t => t.id === id) ?? null;
  }

  async getTemplateVersion(id: string, version: number): Promise<TemplateVersion | null> {
    const r = await this.db.execute('SELECT * FROM template_versions WHERE template_id = ? AND version = ?', [
      id,
      version,
    ]);
    return r.rows.length ? this.versionFromRow(r.rows[0]) : null;
  }

  async listTemplateVersions(id: string): Promise<TemplateVersion[]> {
    const r = await this.db.execute('SELECT * FROM template_versions WHERE template_id = ? ORDER BY version', [id]);
    return r.rows.map(row => this.versionFromRow(row));
  }

  async createTemplate(draft: TemplateDraft, opts: { example?: boolean; id?: string } = {}): Promise<Template> {
    const t = normaliseTemplate(draft);
    const issues = validateTemplate(t);
    if (issues.length) {
      throw new RepositoryError('invalid', 'The template is not valid', issues);
    }
    const id = opts.id ?? this.newId();
    const now = this.nowLocal();
    await this.db.transaction(async tx => {
      await tx.execute(
        'INSERT INTO templates (id, current_version, archived, example, created_at, updated_at) VALUES (?, 1, 0, ?, ?, ?)',
        [id, opts.example ? 1 : 0, now, now],
      );
      await tx.execute(
        'INSERT INTO template_versions (template_id, version, name, description, fields, created_at) VALUES (?, 1, ?, ?, ?, ?)',
        [id, t.name, t.description, JSON.stringify(t.fields), now],
      );
    });
    return (await this.getTemplate(id))!;
  }

  /**
   * Saves a template. When anything changed, a new version is created and becomes current; reports written with
   * older versions keep them.
   */
  async saveTemplate(id: string, draft: TemplateDraft): Promise<Template> {
    const t = normaliseTemplate(draft);
    const issues = validateTemplate(t);
    if (issues.length) {
      throw new RepositoryError('invalid', 'The template is not valid', issues);
    }
    const existing = await this.getTemplate(id);
    if (!existing) {
      throw new RepositoryError('notFound', 'No such template');
    }
    if (!needsNewVersion(existing.current, t)) {
      return existing;
    }
    const next = existing.currentVersion + 1;
    const now = this.nowLocal();
    await this.db.transaction(async tx => {
      await tx.execute(
        'INSERT INTO template_versions (template_id, version, name, description, fields, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [id, next, t.name, t.description, JSON.stringify(t.fields), now],
      );
      await tx.execute('UPDATE templates SET current_version = ?, updated_at = ? WHERE id = ?', [next, now, id]);
    });
    return (await this.getTemplate(id))!;
  }

  async setTemplateArchived(id: string, archived: boolean): Promise<void> {
    const r = await this.db.execute('UPDATE templates SET archived = ?, updated_at = ? WHERE id = ?', [
      archived ? 1 : 0,
      this.nowLocal(),
      id,
    ]);
    if (r.rowsAffected === 0) {
      throw new RepositoryError('notFound', 'No such template');
    }
  }

  /** Deletes a template with all its versions. Refused while any report uses it: archive it instead. */
  async deleteTemplate(id: string): Promise<void> {
    await this.db.transaction(async tx => {
      const used = await tx.execute('SELECT COUNT(*) AS n FROM reports WHERE template_id = ?', [id]);
      if (num(used.rows[0].n) > 0) {
        throw new RepositoryError('inUse', 'Reports use this template');
      }
      await tx.execute('DELETE FROM template_versions WHERE template_id = ?', [id]);
      const r = await tx.execute('DELETE FROM templates WHERE id = ?', [id]);
      if (r.rowsAffected === 0) {
        throw new RepositoryError('notFound', 'No such template');
      }
    });
  }

  // ---------------------------------------------------------------- reports

  private reportFromRow(r: Row): Report {
    return {
      id: str(r.id),
      siteId: r.site_id === null || r.site_id === undefined ? null : str(r.site_id),
      templateId: str(r.template_id),
      templateVersion: num(r.template_version),
      title: str(r.title),
      status: str(r.status) as ReportStatus,
      values: JSON.parse(str(r.values_json) || '{}') as FieldValues,
      observations: JSON.parse(str(r.observations_json) || '[]') as Observation[],
      location: r.location_json ? (JSON.parse(str(r.location_json)) as ReportLocation) : null,
      example: bool(r.example),
      duplicatedFrom: r.duplicated_from ? str(r.duplicated_from) : null,
      version: num(r.version),
      timeZone: str(r.time_zone),
      createdAt: str(r.created_at),
      updatedAt: str(r.updated_at),
      completedAt: r.completed_at ? str(r.completed_at) : null,
    };
  }

  async getReport(id: string): Promise<Report | null> {
    const r = await this.db.execute('SELECT * FROM reports WHERE id = ?', [id]);
    return r.rows.length ? this.reportFromRow(r.rows[0]) : null;
  }

  private async requireReport(id: string, ex: SqlExecutor = this.db): Promise<Report> {
    const r = await ex.execute('SELECT * FROM reports WHERE id = ?', [id]);
    if (!r.rows.length) {
      throw new RepositoryError('notFound', 'No such report');
    }
    return this.reportFromRow(r.rows[0]);
  }

  private async siteName(siteId: string | null, ex: SqlExecutor = this.db): Promise<string> {
    if (!siteId) {
      return '';
    }
    const r = await ex.execute('SELECT name FROM sites WHERE id = ?', [siteId]);
    if (!r.rows.length) {
      throw new RepositoryError('notFound', 'No such site');
    }
    return str(r.rows[0].name);
  }

  async createReport(input: {
    templateId: string;
    siteId: string | null;
    title: string;
    values?: FieldValues;
    observations?: Observation[];
    example?: boolean;
    duplicatedFrom?: string | null;
    templateVersion?: number;
    id?: string;
  }): Promise<Report> {
    const template = await this.getTemplate(input.templateId);
    if (!template) {
      throw new RepositoryError('notFound', 'No such template');
    }
    const version = input.templateVersion
      ? await this.getTemplateVersion(input.templateId, input.templateVersion)
      : template.current;
    if (!version) {
      throw new RepositoryError('notFound', 'No such template version');
    }
    const title = input.title.trim().slice(0, REPORT_LIMITS.title) || version.name;
    const siteName = await this.siteName(input.siteId);
    const id = input.id ?? this.newId();
    const now = this.clock.now();
    const nowLocal = localTimestamp(now);
    const values = input.values ?? {};
    const observations = input.observations ?? [];
    await this.db.execute(
      `INSERT INTO reports (id, site_id, template_id, template_version, title, status, values_json, observations_json,
         location_json, search_text, example, duplicated_from, version, time_zone, created_at, updated_at, updated_ms)
       VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, NULL, ?, ?, ?, 1, ?, ?, ?, ?)`,
      [
        id,
        input.siteId,
        input.templateId,
        version.version,
        title,
        JSON.stringify(values),
        JSON.stringify(observations),
        searchText({ title, values, observations }, version, siteName),
        input.example ? 1 : 0,
        input.duplicatedFrom ?? null,
        this.clock.timeZone(),
        nowLocal,
        nowLocal,
        now.getTime(),
      ],
    );
    return (await this.getReport(id))!;
  }

  /** Saves changes to a draft. Completed reports are locked. */
  async updateDraft(id: string, patch: ReportPatch): Promise<Report> {
    return this.db.transaction(async tx => {
      const current = await this.requireReport(id, tx);
      if (current.status !== 'draft') {
        throw new RepositoryError('locked', 'A completed report cannot be changed');
      }
      const next: Report = { ...current, ...patch };
      if (patch.title !== undefined) {
        next.title = patch.title.slice(0, REPORT_LIMITS.title);
      }
      if (next.observations.length > REPORT_LIMITS.observations) {
        throw new RepositoryError('limit', 'Too many observations');
      }
      for (const o of next.observations) {
        if (o.text.length > REPORT_LIMITS.observationText) {
          throw new RepositoryError('invalid', 'Observation text is too long');
        }
      }
      if (next.location && !isValidLocation(next.location)) {
        throw new RepositoryError('invalid', 'The location is not valid');
      }
      const version = await this.getTemplateVersionTx(tx, next.templateId, next.templateVersion);
      const siteName = await this.siteName(next.siteId, tx);
      const now = this.clock.now();
      await tx.execute(
        `UPDATE reports SET title = ?, site_id = ?, values_json = ?, observations_json = ?, location_json = ?,
           search_text = ?, version = version + 1, updated_at = ?, updated_ms = ? WHERE id = ?`,
        [
          next.title,
          next.siteId,
          JSON.stringify(next.values),
          JSON.stringify(next.observations),
          next.location ? JSON.stringify(next.location) : null,
          searchText(next, version, siteName),
          localTimestamp(now),
          now.getTime(),
          id,
        ],
      );
      return this.requireReport(id, tx);
    });
  }

  private async getTemplateVersionTx(tx: SqlExecutor, id: string, version: number): Promise<TemplateVersion> {
    const r = await tx.execute('SELECT * FROM template_versions WHERE template_id = ? AND version = ?', [id, version]);
    if (!r.rows.length) {
      throw new RepositoryError('notFound', 'No such template version');
    }
    return this.versionFromRow(r.rows[0]);
  }

  async photoCounts(reportId: string, ex: SqlExecutor = this.db): Promise<Record<string, number>> {
    const r = await ex.execute(
      `SELECT owner_id, COUNT(*) AS n FROM photos WHERE report_id = ? AND owner_kind = 'field' GROUP BY owner_id`,
      [reportId],
    );
    const out: Record<string, number> = {};
    for (const row of r.rows) {
      out[str(row.owner_id)] = num(row.n);
    }
    return out;
  }

  /** What would stop the report from being completed now. */
  async completionIssues(id: string): Promise<CompletionIssue[]> {
    const report = await this.requireReport(id);
    const version = await this.getTemplateVersionTx(this.db, report.templateId, report.templateVersion);
    return completionIssues(version, report.values, await this.photoCounts(id));
  }

  /** Locks the report. Refused while required fields are missing or values are invalid. */
  async completeReport(id: string): Promise<Report> {
    return this.db.transaction(async tx => {
      const report = await this.requireReport(id, tx);
      if (report.status === 'completed') {
        return report;
      }
      const version = await this.getTemplateVersionTx(tx, report.templateId, report.templateVersion);
      const issues = completionIssues(version, report.values, await this.photoCounts(id, tx));
      if (issues.length) {
        throw new RepositoryError('notCompletable', 'The report has missing or invalid values', issues);
      }
      const now = this.clock.now();
      const local = localTimestamp(now);
      await tx.execute(
        `UPDATE reports SET status = 'completed', completed_at = ?, version = version + 1, updated_at = ?, updated_ms = ?
         WHERE id = ?`,
        [local, local, now.getTime(), id],
      );
      return this.requireReport(id, tx);
    });
  }

  /**
   * A new draft that starts from a report: the same site, title and template (its newest version), the values of
   * fields that still exist, and the observations' texts. Photos and the location are not copied: they belong to
   * the original visit.
   */
  async duplicateReport(id: string, titleSuffix = ''): Promise<Report> {
    const source = await this.requireReport(id);
    const template = await this.getTemplate(source.templateId);
    if (!template) {
      throw new RepositoryError('notFound', 'No such template');
    }
    const from = await this.getTemplateVersionTx(this.db, source.templateId, source.templateVersion);
    const created = localTimestamp(this.clock.now());
    return this.createReport({
      templateId: source.templateId,
      templateVersion: template.currentVersion,
      siteId: source.siteId,
      title: `${source.title}${titleSuffix}`,
      values: carryValues(from, template.current, source.values),
      observations: source.observations.map(o => ({ ...o, id: this.newId(), createdAt: created })),
      duplicatedFrom: source.id,
    });
  }

  /** Deletes a report and its photo records. Returns the photo files that are no longer needed. */
  async deleteReport(id: string): Promise<string[]> {
    return this.db.transaction(async tx => {
      const files = await tx.execute('SELECT file_name FROM photos WHERE report_id = ?', [id]);
      await tx.execute('DELETE FROM photos WHERE report_id = ?', [id]);
      const r = await tx.execute('DELETE FROM reports WHERE id = ?', [id]);
      if (r.rowsAffected === 0) {
        throw new RepositoryError('notFound', 'No such report');
      }
      return files.rows.map(x => str(x.file_name));
    });
  }

  async searchReports(filter: ReportFilter = {}): Promise<ReportSummary[]> {
    const where: string[] = [];
    const params: SqlValue[] = [];
    const words = (filter.text ?? '').toLocaleLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
    for (const w of words) {
      where.push("r.search_text LIKE ? ESCAPE '\\'");
      params.push(`%${escapeLike(w)}%`);
    }
    if (filter.siteId) {
      where.push('r.site_id = ?');
      params.push(filter.siteId);
    }
    if (filter.templateId) {
      where.push('r.template_id = ?');
      params.push(filter.templateId);
    }
    if (filter.status) {
      where.push('r.status = ?');
      params.push(filter.status);
    }
    if (filter.from) {
      where.push('substr(r.created_at, 1, 10) >= ?');
      params.push(filter.from);
    }
    if (filter.to) {
      where.push('substr(r.created_at, 1, 10) <= ?');
      params.push(filter.to);
    }
    params.push(Math.min(Math.max(filter.limit ?? 200, 1), 1000), Math.max(filter.offset ?? 0, 0));
    const r = await this.db.execute(
      `SELECT r.id, r.title, r.status, r.site_id, s.name AS site_name, r.template_id, v.name AS template_name,
         r.template_version, r.created_at, r.updated_at, r.completed_at, r.example,
         (SELECT COUNT(*) FROM photos p WHERE p.report_id = r.id) AS photo_count
       FROM reports r
       LEFT JOIN sites s ON s.id = r.site_id
       JOIN template_versions v ON v.template_id = r.template_id AND v.version = r.template_version
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY r.updated_ms DESC, r.id DESC
       LIMIT ? OFFSET ?`,
      params,
    );
    return r.rows.map(row => ({
      id: str(row.id),
      title: str(row.title),
      status: str(row.status) as ReportStatus,
      siteId: row.site_id ? str(row.site_id) : null,
      siteName: row.site_name ? str(row.site_name) : null,
      templateId: str(row.template_id),
      templateName: str(row.template_name),
      templateVersion: num(row.template_version),
      createdAt: str(row.created_at),
      updatedAt: str(row.updated_at),
      completedAt: row.completed_at ? str(row.completed_at) : null,
      photoCount: num(row.photo_count),
      example: bool(row.example),
    }));
  }

  private async refreshSearchText(scope: { siteId: string }): Promise<void> {
    const r = await this.db.execute('SELECT * FROM reports WHERE site_id = ?', [scope.siteId]);
    const name = await this.siteName(scope.siteId);
    for (const row of r.rows) {
      const report = this.reportFromRow(row);
      const version = await this.getTemplateVersionTx(this.db, report.templateId, report.templateVersion);
      await this.db.execute('UPDATE reports SET search_text = ? WHERE id = ?', [
        searchText(report, version, name),
        report.id,
      ]);
    }
  }

  // ---------------------------------------------------------------- photos

  private photoFromRow(r: Row): Photo {
    return {
      id: str(r.id),
      reportId: str(r.report_id),
      owner: { kind: str(r.owner_kind) as PhotoOwner['kind'], id: str(r.owner_id) },
      position: num(r.position),
      fileName: str(r.file_name),
      width: num(r.width),
      height: num(r.height),
      byteSize: num(r.byte_size),
      sha256: str(r.sha256),
      caption: str(r.caption),
      source: str(r.source) as PhotoSource,
      createdAt: str(r.created_at),
    };
  }

  async listPhotos(reportId: string): Promise<Photo[]> {
    const r = await this.db.execute(
      'SELECT * FROM photos WHERE report_id = ? ORDER BY owner_kind, owner_id, position, id',
      [reportId],
    );
    return r.rows.map(row => this.photoFromRow(row));
  }

  /** How many more photos the owner may take, or a RepositoryError when the report is locked or full. */
  async photoRoom(reportId: string, owner: PhotoOwner): Promise<number> {
    const report = await this.requireReport(reportId);
    if (report.status !== 'draft') {
      throw new RepositoryError('locked', 'A completed report cannot be changed');
    }
    const total = await this.db.execute('SELECT COUNT(*) AS n FROM photos WHERE report_id = ?', [reportId]);
    const left = REPORT_LIMITS.photosPerReport - num(total.rows[0].n);
    if (owner.kind === 'observation') {
      return Math.max(0, left);
    }
    const version = await this.getTemplateVersionTx(this.db, report.templateId, report.templateVersion);
    const field = version.fields.find(f => f.id === owner.id);
    if (!field || field.type !== 'photos') {
      throw new RepositoryError('invalid', 'Not a photo field');
    }
    const counts = await this.photoCounts(reportId);
    return Math.max(0, Math.min(left, field.maxPhotos - (counts[owner.id] ?? 0)));
  }

  async addPhoto(input: Omit<Photo, 'position' | 'createdAt'> & { createdAt?: string }): Promise<Photo> {
    const room = await this.photoRoom(input.reportId, input.owner);
    if (room <= 0) {
      throw new RepositoryError('limit', 'No more photos fit here');
    }
    await this.db.transaction(async tx => {
      const pos = await tx.execute(
        'SELECT COALESCE(MAX(position), -1) + 1 AS p FROM photos WHERE report_id = ? AND owner_kind = ? AND owner_id = ?',
        [input.reportId, input.owner.kind, input.owner.id],
      );
      await tx.execute(
        `INSERT INTO photos (id, report_id, owner_kind, owner_id, position, file_name, width, height, byte_size, sha256,
           caption, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.id,
          input.reportId,
          input.owner.kind,
          input.owner.id,
          num(pos.rows[0].p),
          input.fileName,
          input.width,
          input.height,
          input.byteSize,
          input.sha256,
          input.caption,
          input.source,
          input.createdAt ?? this.nowLocal(),
        ],
      );
      await this.touchReport(tx, input.reportId);
    });
    const r = await this.db.execute('SELECT * FROM photos WHERE id = ?', [input.id]);
    return this.photoFromRow(r.rows[0]);
  }

  private async touchReport(tx: SqlExecutor, reportId: string): Promise<void> {
    const now = this.clock.now();
    await tx.execute('UPDATE reports SET version = version + 1, updated_at = ?, updated_ms = ? WHERE id = ?', [
      localTimestamp(now),
      now.getTime(),
      reportId,
    ]);
  }

  /** Deletes a photo of a draft. Returns its file name. */
  async deletePhoto(id: string): Promise<string> {
    return this.db.transaction(async tx => {
      const r = await tx.execute(
        'SELECT p.file_name, p.report_id, r.status FROM photos p JOIN reports r ON r.id = p.report_id WHERE p.id = ?',
        [id],
      );
      if (!r.rows.length) {
        throw new RepositoryError('notFound', 'No such photo');
      }
      if (str(r.rows[0].status) !== 'draft') {
        throw new RepositoryError('locked', 'A completed report cannot be changed');
      }
      await tx.execute('DELETE FROM photos WHERE id = ?', [id]);
      await this.touchReport(tx, str(r.rows[0].report_id));
      return str(r.rows[0].file_name);
    });
  }

  /** Deletes the photos of one observation of a draft (when the observation is removed). */
  async deleteObservationPhotos(reportId: string, observationId: string): Promise<string[]> {
    return this.db.transaction(async tx => {
      const report = await this.requireReport(reportId, tx);
      if (report.status !== 'draft') {
        throw new RepositoryError('locked', 'A completed report cannot be changed');
      }
      const r = await tx.execute(
        "SELECT file_name FROM photos WHERE report_id = ? AND owner_kind = 'observation' AND owner_id = ?",
        [reportId, observationId],
      );
      await tx.execute("DELETE FROM photos WHERE report_id = ? AND owner_kind = 'observation' AND owner_id = ?", [
        reportId,
        observationId,
      ]);
      return r.rows.map(x => str(x.file_name));
    });
  }

  async setPhotoCaption(id: string, caption: string): Promise<void> {
    await this.db.transaction(async tx => {
      const r = await tx.execute(
        'SELECT r.status, r.id FROM photos p JOIN reports r ON r.id = p.report_id WHERE p.id = ?',
        [id],
      );
      if (!r.rows.length) {
        throw new RepositoryError('notFound', 'No such photo');
      }
      if (str(r.rows[0].status) !== 'draft') {
        throw new RepositoryError('locked', 'A completed report cannot be changed');
      }
      await tx.execute('UPDATE photos SET caption = ? WHERE id = ?', [caption.trim().slice(0, 300), id]);
      await this.touchReport(tx, str(r.rows[0].id));
    });
  }

  /** Every photo file name the database refers to, for finding files left behind by an interrupted capture. */
  async allPhotoFileNames(): Promise<Set<string>> {
    const r = await this.db.execute('SELECT file_name FROM photos');
    return new Set(r.rows.map(x => str(x.file_name)));
  }

  // ---------------------------------------------------------------- example data and everything

  async hasExampleData(): Promise<boolean> {
    const r = await this.db.execute(
      `SELECT (SELECT COUNT(*) FROM sites WHERE example = 1) + (SELECT COUNT(*) FROM reports WHERE example = 1)
         + (SELECT COUNT(*) FROM templates WHERE example = 1) AS n`,
    );
    return num(r.rows[0].n) > 0;
  }

  /**
   * Removes the example records. Sites and templates that the user has since used for their own reports are kept,
   * as ordinary records. Returns the photo files that are no longer needed.
   */
  async deleteExampleData(): Promise<string[]> {
    return this.db.transaction(async tx => {
      const files = await tx.execute(
        'SELECT p.file_name FROM photos p JOIN reports r ON r.id = p.report_id WHERE r.example = 1',
      );
      await tx.execute('DELETE FROM photos WHERE report_id IN (SELECT id FROM reports WHERE example = 1)');
      await tx.execute('DELETE FROM reports WHERE example = 1');
      await tx.execute('DELETE FROM sites WHERE example = 1 AND id NOT IN (SELECT site_id FROM reports WHERE site_id IS NOT NULL)');
      await tx.execute('UPDATE sites SET example = 0 WHERE example = 1');
      await tx.execute(
        'DELETE FROM template_versions WHERE template_id IN (SELECT id FROM templates WHERE example = 1 AND id NOT IN (SELECT template_id FROM reports))',
      );
      await tx.execute('DELETE FROM templates WHERE example = 1 AND id NOT IN (SELECT template_id FROM reports)');
      await tx.execute('UPDATE templates SET example = 0 WHERE example = 1');
      return files.rows.map(x => str(x.file_name));
    });
  }

  /** Deletes every record and setting, including the installation id. */
  async deleteEverything(): Promise<void> {
    await this.db.transaction(async tx => {
      for (const table of ['photos', 'reports', 'template_versions', 'templates', 'sites', 'settings']) {
        await tx.execute(`DELETE FROM ${table}`);
      }
    });
  }

  async counts(): Promise<{ sites: number; templates: number; reports: number; photos: number }> {
    const r = await this.db.execute(
      `SELECT (SELECT COUNT(*) FROM sites) AS sites, (SELECT COUNT(*) FROM templates) AS templates,
         (SELECT COUNT(*) FROM reports) AS reports, (SELECT COUNT(*) FROM photos) AS photos`,
    );
    const row = r.rows[0];
    return { sites: num(row.sites), templates: num(row.templates), reports: num(row.reports), photos: num(row.photos) };
  }

  /** Everything for a full export, in a stable order. */
  async exportSnapshot(opts: { includeExamples: boolean; reportIds?: string[] }): Promise<{
    sites: Site[];
    templates: (Template & { versions: TemplateVersion[] })[];
    reports: Report[];
    photos: Photo[];
  }> {
    const ex = opts.includeExamples ? '' : ' WHERE example = 0';
    let reports = (await this.db.execute(`SELECT * FROM reports${ex} ORDER BY id`)).rows.map(r =>
      this.reportFromRow(r),
    );
    if (opts.reportIds) {
      const wanted = new Set(opts.reportIds);
      reports = reports.filter(r => wanted.has(r.id));
    }
    const reportIds = new Set(reports.map(r => r.id));
    // An example site or template that one of the user's own reports uses is exported with it, so that every
    // reference in the export resolves.
    const usedSites = new Set(reports.map(r => r.siteId));
    const usedTemplates = new Set(reports.map(r => r.templateId));
    let sites = (await this.db.execute('SELECT * FROM sites ORDER BY id')).rows
      .map(r => this.siteFromRow(r))
      .filter(s => opts.includeExamples || !s.example || usedSites.has(s.id));
    let templates = (await this.listTemplates({ includeArchived: true })).filter(
      t => opts.includeExamples || !t.example || usedTemplates.has(t.id),
    );
    if (opts.reportIds) {
      sites = sites.filter(s => usedSites.has(s.id));
      templates = templates.filter(t => usedTemplates.has(t.id));
    }
    templates.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const withVersions = [];
    for (const t of templates) {
      const rest: Template & { reportCount?: number } = { ...t };
      delete rest.reportCount;
      withVersions.push({ ...rest, versions: await this.listTemplateVersions(t.id) });
    }
    const photos = (await this.db.execute('SELECT * FROM photos ORDER BY report_id, owner_kind, owner_id, position, id'))
      .rows.map(r => this.photoFromRow(r))
      .filter(p => reportIds.has(p.reportId));
    return { sites, templates: withVersions, reports, photos };
  }
}
