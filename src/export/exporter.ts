/**
 * Writes export files into the app's temporary export folder, from where they are shared through the system share
 * sheet. Nothing is written anywhere else; the export folder is emptied every time the app starts.
 */
import type { Repository } from '../db/repository';
import type { MediaStore } from '../media/mediaStore';
import { join, type FileSystemPort } from '../media/fileSystem';
import { buildExportDocument, EXPORT_CSV_NAME, EXPORT_JSON_NAME, photoPathInArchive, type ExportDocument } from './exportFormat';
import { buildCsv } from './csv';
import { buildReportPdf } from './reportPdf';
import { ZipWriter } from './zip';
import { concat, fromBase64, toBase64, utf8 } from './bytes';
import type { Translator } from '../i18n';
import { localTimestamp, utcTimestamp } from '../domain/time';
import { uuidv7 } from '../domain/ids';

export interface ExportFile {
  path: string;
  name: string;
  mimeType: string;
}

export class ExportError extends Error {
  constructor(
    public readonly code: 'notFound' | 'empty',
    message: string,
  ) {
    super(message);
    this.name = 'ExportError';
  }
}

/** A file name without characters that some systems refuse: "Kevät-tarkastus 3/4" -> "kevat-tarkastus-3-4". */
export function safeFileName(text: string): string {
  const map: Record<string, string> = { ä: 'a', å: 'a', ö: 'o', ü: 'u', é: 'e', è: 'e', ß: 'ss', š: 's', ž: 'z' };
  const s = text
    .toLowerCase()
    .replace(/[äåöüéèßšž]/g, c => map[c] ?? c)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return s || 'report';
}

const CHUNK = 512 * 1024;

export class Exporter {
  constructor(
    private readonly repo: Repository,
    private readonly media: MediaStore,
    private readonly fs: FileSystemPort,
    private readonly appVersion: string,
    private readonly now: () => Date = () => new Date(),
    private readonly newId: () => string = () => uuidv7(),
  ) {}

  async reportPdf(reportId: string, i18n: Translator): Promise<ExportFile> {
    const report = await this.repo.getReport(reportId);
    if (!report) {
      throw new ExportError('notFound', 'No such report');
    }
    const template = await this.repo.getTemplateVersion(report.templateId, report.templateVersion);
    if (!template) {
      throw new ExportError('notFound', 'No such template version');
    }
    const site = report.siteId ? await this.repo.getSite(report.siteId) : null;
    const photos = await this.repo.listPhotos(report.id);
    const now = this.now();
    const bytes = await buildReportPdf({
      report,
      template,
      site,
      photos,
      loadPhoto: async name => {
        const b64 = await this.media.readPhotoBase64(name);
        return b64 ? fromBase64(b64) : null;
      },
      i18n,
      appVersion: this.appVersion,
      generatedAt: localTimestamp(now),
      now,
    });
    await this.media.init();
    const name = `${safeFileName(report.title)}-${report.createdAt.slice(0, 10)}.pdf`;
    const path = join(this.media.exportsDir, name);
    await this.fs.writeBase64(path, toBase64(bytes));
    return { path, name, mimeType: 'application/pdf' };
  }

  /** The chosen report with its site, template and photos. */
  async reportArchive(reportId: string, i18n: Translator): Promise<ExportFile> {
    const report = await this.repo.getReport(reportId);
    if (!report) {
      throw new ExportError('notFound', 'No such report');
    }
    const snapshot = await this.repo.exportSnapshot({ includeExamples: true, reportIds: [reportId] });
    const name = `${safeFileName(report.title)}-${report.createdAt.slice(0, 10)}.zip`;
    return this.writeArchive(snapshot, 'reports', i18n, name);
  }

  /** Everything except example data. */
  async allArchive(i18n: Translator): Promise<ExportFile> {
    const snapshot = await this.repo.exportSnapshot({ includeExamples: false });
    if (!snapshot.sites.length && !snapshot.templates.length && !snapshot.reports.length) {
      throw new ExportError('empty', 'Nothing to export');
    }
    const name = `field-reporting-export-${localTimestamp(this.now()).slice(0, 10)}.zip`;
    return this.writeArchive(snapshot, 'all', i18n, name);
  }

  async buildDocument(
    snapshot: Awaited<ReturnType<Repository['exportSnapshot']>>,
    scope: 'all' | 'reports',
  ): Promise<ExportDocument> {
    return buildExportDocument(snapshot, {
      appVersion: this.appVersion,
      exportedAt: utcTimestamp(this.now()),
      exportId: this.newId(),
      installationId: await this.repo.installationId(),
      scope,
    });
  }

  private async writeArchive(
    snapshot: Awaited<ReturnType<Repository['exportSnapshot']>>,
    scope: 'all' | 'reports',
    i18n: Translator,
    name: string,
  ): Promise<ExportFile> {
    const doc = await this.buildDocument(snapshot, scope);
    await this.media.init();
    const path = join(this.media.exportsDir, name);
    await this.fs.writeBase64(path, '');
    let pending: Uint8Array[] = [];
    let pendingSize = 0;
    const flush = async () => {
      if (pendingSize > 0) {
        await this.fs.appendBase64(path, toBase64(concat(pending)));
        pending = [];
        pendingSize = 0;
      }
    };
    const zip = new ZipWriter(async chunk => {
      pending.push(chunk);
      pendingSize += chunk.length;
      if (pendingSize >= CHUNK) {
        await flush();
      }
    }, new Date(doc.exportedAt));
    await zip.add(EXPORT_JSON_NAME, utf8(`${JSON.stringify(doc, null, 2)}\n`));
    await zip.add(EXPORT_CSV_NAME, utf8(buildCsv(doc, i18n)));
    for (const photo of snapshot.photos) {
      const b64 = await this.media.readPhotoBase64(photo.fileName);
      if (b64) {
        await zip.add(photoPathInArchive(photo), fromBase64(b64));
      }
    }
    await zip.finish();
    await flush();
    return { path, name, mimeType: 'application/zip' };
  }
}
