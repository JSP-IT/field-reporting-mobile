import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import Ajv2020 from 'ajv/dist/2020';
import { unzipSync, strFromU8 } from 'fflate';
import {
  buildExportDocument,
  EVIDENCE_NOTICE,
  EXPORT_FORMAT,
  ExportFormatError,
  parseExportDocument,
  type ExportDocument,
} from '../src/export/exportFormat';
import { buildCsv, neutralise } from '../src/export/csv';
import { ExportError, safeFileName } from '../src/export/exporter';
import { ZipWriter } from '../src/export/zip';
import { crc32, fromBase64, toBase64, utf8 } from '../src/export/bytes';
import { encodeWinAnsi, jpegInfo, wrapText } from '../src/export/pdf';
import { translator } from '../src/i18n';
import { en } from '../src/i18n/en';
import { fi } from '../src/i18n/fi';
import { emptySite } from '../src/domain/sites';
import { allFieldsTemplate, makeEnv, type TestEnv } from './helpers/env';
import { makeJpeg } from './helpers/nodeFiles';
import { parsePdf } from './helpers/pdfText';

jest.mock('react-native-image-picker', () => ({ launchCamera: jest.fn(), launchImageLibrary: jest.fn() }));

const root = join(__dirname, '..');
const readJson = (path: string) => JSON.parse(readFileSync(join(root, path), 'utf8'));

const ajv = new Ajv2020({ allErrors: true, formats: { 'date-time': true, date: true, uri: true, email: true } });
ajv.addSchema(readJson('tests/interop/common.schema.json'), 'common.schema.json');
/** The export envelope of the JSP-IT interoperability standard 1.0.0 (a copy, see tests/interop). */
const validEnvelope = ajv.compile(readJson('tests/interop/export-document.schema.json'));
/** This app's own schema of the whole document, published in docs/. */
const validDocument = ajv.compile(readJson('docs/export-format.schema.json'));

let env: TestEnv;
afterEach(() => env?.close());

/** A site, a completed report with field and observation photos, a draft without a site, and example data. */
async function populate() {
  const site = await env.repo.createSite({
    ...emptySite(),
    name: 'Harbour Depot',
    customer: '=HYPERLINK("http://example.com")',
    address: 'Satamakatu 1, Helsinki',
  });
  const template = await env.repo.createTemplate(allFieldsTemplate());
  const report = await env.repo.createReport({ templateId: template.id, siteId: site.id, title: 'Pump P-3; "north"' });
  const picked = () => {
    const path = `${env.files.cacheDir}/rn_image_picker_lib_temp_${Math.random().toString(36).slice(2)}.jpg`;
    require('node:fs').writeFileSync(path, makeJpeg(40, 30));
    return { uri: `file://${path}`, path };
  };
  await env.service.addPhotos(report.id, { kind: 'field', id: 'f-photos' }, [picked(), picked()], 'camera');
  await env.service.addPhotos(report.id, { kind: 'observation', id: 'obs-1' }, [picked()], 'library');
  await env.repo.updateDraft(report.id, {
    values: { 'f-text': 'SN-77', 'f-state': 'o-bad', 'f-check': true, 'f-pressure': '4.5', 'f-notes': 'Line one\nLine two' },
    observations: [{ id: 'obs-1', text: 'Seal leaking, ÄÖÅ €', status: 'fault', createdAt: report.createdAt }],
    location: { latitude: 60.1699, longitude: 24.9384, accuracyM: 6, capturedAt: report.createdAt },
  });
  await env.repo.completeReport(report.id);
  const draft = await env.repo.createReport({ templateId: template.id, siteId: null, title: 'Unsorted', values: { 'f-pressure': '-2' } });
  const exampleSite = await env.repo.createSite({ ...emptySite(), name: 'Example' }, { example: true });
  await env.repo.createReport({ templateId: template.id, siteId: exampleSite.id, title: 'Example report', example: true });
  return { site, template, report: (await env.repo.getReport(report.id))!, draft };
}

describe('bytes, ZIP and PDF primitives', () => {
  it('encodes base64, UTF-8 and CRC-32 like Node.js does', () => {
    const data = utf8('Kenttäraportointi € 🙂');
    expect(Buffer.from(data).toString('utf8')).toBe('Kenttäraportointi € 🙂');
    expect(toBase64(data)).toBe(Buffer.from(data).toString('base64'));
    expect(Array.from(fromBase64(toBase64(data)))).toEqual(Array.from(data));
    expect(crc32(utf8('123456789'))).toBe(0xcbf43926);
  });

  it('writes a ZIP that another implementation reads, with UTF-8 names', async () => {
    const chunks: Uint8Array[] = [];
    const zip = new ZipWriter(async c => {
      chunks.push(c);
    }, new Date('2026-12-18T12:00:00Z'));
    await zip.add('export.json', utf8('{"a":1}'));
    await zip.add('photos/kuva-ä.jpg', makeJpeg());
    await zip.finish();
    const files = unzipSync(Buffer.concat(chunks));
    expect(Object.keys(files)).toEqual(['export.json', 'photos/kuva-ä.jpg']);
    expect(strFromU8(files['export.json'])).toBe('{"a":1}');
    expect(Buffer.from(files['photos/kuva-ä.jpg']).equals(makeJpeg())).toBe(true);
  });

  it('refuses unsafe names in an archive', async () => {
    const zip = new ZipWriter(async () => undefined, new Date());
    for (const bad of ['../evil', '/abs', 'a\\b', '']) {
      await expect(zip.add(bad, utf8('x'))).rejects.toThrow();
    }
  });

  it('reads JPEG sizes, wraps text and encodes WinAnsi', () => {
    expect(jpegInfo(makeJpeg(40, 30))).toEqual({ width: 40, height: 30, components: 3 });
    expect(jpegInfo(utf8('not a jpeg'))).toBeNull();
    const lines = wrapText('word '.repeat(60).trim(), 10, 200);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe('word '.repeat(60).trim());
    expect(encodeWinAnsi('Ä€')).toEqual([0xc4, 0x80]);
  });

  it('protects CSV cells from spreadsheet formulas and makes safe file names', () => {
    expect(neutralise('=1+1')).toBe("'=1+1");
    expect(neutralise('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(neutralise('Normal')).toBe('Normal');
    expect(safeFileName('Kevät-tarkastus 3/4 ÅÖ')).toBe('kevat-tarkastus-3-4-ao');
    expect(safeFileName('///')).toBe('report');
  });
});

describe('export document', () => {
  it('follows the interoperability envelope and this app\'s schema, and leaves out example data', async () => {
    env = await makeEnv();
    const { report, draft } = await populate();
    const file = await env.exporter.allArchive(translator('en'));
    const files = unzipSync(readFileSync(file.path));
    const doc = JSON.parse(strFromU8(files['export.json'])) as ExportDocument;

    expect(validEnvelope(doc)).toBe(true);
    expect(validDocument(doc)).toBe(true);
    expect(validDocument.errors ?? null).toBeNull();
    expect(doc).toMatchObject({
      format: EXPORT_FORMAT,
      formatVersion: 1,
      app: 'field-reporting-mobile',
      appVersion: '0.1.0',
      exportedAt: '2026-12-18T12:00:00Z',
      scope: 'all',
      notice: EVIDENCE_NOTICE,
      installationId: await env.repo.installationId(),
      counts: { sites: 1, templates: 1, reports: 2, photos: 3 },
    });
    expect(doc.data.reports.map(r => r.id).sort()).toEqual([report.id, draft.id].sort());
    expect(JSON.stringify(doc)).not.toContain('Example');

    const exported = doc.data.reports.find(r => r.id === report.id)!;
    expect(exported.observations[0].photoIds).toHaveLength(1);
    expect(exported.values).toEqual({ 'f-check': true, 'f-notes': 'Line one\nLine two', 'f-pressure': '4.5', 'f-state': 'o-bad', 'f-text': 'SN-77' });
    for (const p of exported.photos) {
      const data = files[p.file];
      expect(data).toBeDefined();
      expect(createHash('sha256').update(data).digest('hex')).toBe(p.sha256);
      expect(data.length).toBe(p.byteSize);
    }
    expect(Object.keys(files).sort()).toEqual(['export.json', 'reports.csv', ...exported.photos.map(p => p.file)].sort());
  });

  it('gives the same document for the same data apart from exportedAt and exportId', async () => {
    env = await makeEnv();
    await populate();
    const snapshot = await env.repo.exportSnapshot({ includeExamples: false });
    const meta = { appVersion: '0.1.0', installationId: 'install-1', scope: 'all' as const };
    const a = buildExportDocument(snapshot, { ...meta, exportedAt: '2026-12-18T12:00:00Z', exportId: 'a' });
    const reversed = { ...snapshot, reports: [...snapshot.reports].reverse(), photos: [...snapshot.photos].reverse() };
    const b = buildExportDocument(reversed, { ...meta, exportedAt: '2026-12-19T12:00:00Z', exportId: 'b' });
    expect({ ...b, exportedAt: a.exportedAt, exportId: a.exportId }).toEqual(a);
    expect(parseExportDocument(JSON.stringify(a))).toEqual(a);
  });

  it('exports one report with its site, template and photos, also an example report', async () => {
    env = await makeEnv();
    const { report } = await populate();
    const file = await env.exporter.reportArchive(report.id, translator('fi'));
    expect(file.name).toBe(`pump-p-3-north-${report.createdAt.slice(0, 10)}.zip`);
    const doc = JSON.parse(strFromU8(unzipSync(readFileSync(file.path))['export.json']));
    expect(validDocument(doc)).toBe(true);
    expect(doc.scope).toBe('reports');
    expect(doc.counts).toEqual({ sites: 1, templates: 1, reports: 1, photos: 3 });
  });

  it('includes an example site that one of the user\'s own reports uses, so that references resolve', async () => {
    env = await makeEnv();
    const exampleSite = await env.repo.createSite({ ...emptySite(), name: 'Example site' }, { example: true });
    const template = await env.repo.createTemplate(allFieldsTemplate(), { example: true });
    await env.repo.createReport({ templateId: template.id, siteId: exampleSite.id, title: 'Mine' });
    const doc = await env.exporter.buildDocument(await env.repo.exportSnapshot({ includeExamples: false }), 'all');
    expect(doc.counts).toEqual({ sites: 1, templates: 1, reports: 1, photos: 0 });
    expect(doc.data.sites[0].example).toBe(true);
    expect(() => parseExportDocument(JSON.stringify(doc))).not.toThrow();
  });

  it('refuses an export with nothing in it', async () => {
    env = await makeEnv();
    await expect(env.exporter.allArchive(translator('en'))).rejects.toBeInstanceOf(ExportError);
  });

  describe('reading', () => {
    let doc: ExportDocument;
    beforeEach(async () => {
      env = await makeEnv();
      await populate();
      doc = await env.exporter.buildDocument(await env.repo.exportSnapshot({ includeExamples: false }), 'all');
    });
    const refused = (change: (d: ExportDocument & Record<string, unknown>) => void) => {
      const copy = JSON.parse(JSON.stringify(doc));
      change(copy);
      try {
        parseExportDocument(JSON.stringify(copy));
      } catch (e) {
        expect(e).toBeInstanceOf(ExportFormatError);
        return (e as ExportFormatError).code;
      }
      return 'accepted';
    };

    it('refuses a newer format version and other formats', () => {
      expect(refused(d => (d.formatVersion = 2))).toBe('newerFormat');
      expect(refused(d => ((d as { format: string }).format = 'other-app-export'))).toBe('wrongFormat');
      expect(() => parseExportDocument('{')).toThrow(ExportFormatError);
    });

    it('refuses broken references, ids and timestamps', () => {
      expect(refused(d => (d.data.reports[0].siteId = 'missing-site'))).toBe('invalid');
      expect(refused(d => (d.data.reports[0].templateVersion = 99))).toBe('invalid');
      expect(refused(d => (d.data.reports[0].id = 'has spaces'))).toBe('invalid');
      expect(refused(d => (d.data.reports[0].createdAt = 'yesterday'))).toBe('invalid');
      expect(refused(d => (d.exportedAt = '2026-12-18T14:00:00+02:00'))).toBe('invalid');
      expect(refused(d => (d.data.reports[0].photos[0].file = '../escape.jpg'))).toBe('invalid');
      expect(
        refused(d => {
          const first = d.data.reports.find(r => r.photos.length)!;
          first.photos.push(first.photos[0]);
        }),
      ).toBe('invalid');
    });

    it('ignores fields it does not know', () => {
      expect(refused(d => (d.futureField = { anything: true }))).toBe('accepted');
    });
  });
});

describe('CSV', () => {
  it('writes UTF-8 with a byte order mark, CRLF and the language\'s separators', async () => {
    env = await makeEnv();
    const { report } = await populate();
    const doc = await env.exporter.buildDocument(await env.repo.exportSnapshot({ includeExamples: false }), 'all');

    const english = buildCsv(doc, translator('en'));
    expect(english.charCodeAt(0)).toBe(0xfeff);
    expect(english.slice(1).split('\r\n')[0]).toBe(
      'Report id,Title,Status,Site,Customer,Template,Template version,Created,Completed,Latitude,Longitude,Type,Item,Value,Photos',
    );
    expect(english).toContain(`${report.id},"Pump P-3; ""north""",Completed,Harbour Depot,"'=HYPERLINK(""http://example.com"")"`);
    expect(english).toContain('60.169900,24.938400');
    expect(english).toContain('Pressure,4.5 bar,0');
    expect(english).toContain('"Line one\nLine two"');
    expect(english).toContain('Observation,Fault,"Seal leaking, ÄÖÅ €",1');
    expect(english).toMatch(/Pressure,-2 bar,0/);

    const finnish = buildCsv(doc, translator('fi'));
    expect(finnish).toContain('60,169900;24,938400');
    expect(finnish).toContain('Pressure;4,5 bar;0');
    expect(finnish).toContain('"Pump P-3; ""north""";Valmis');
    expect(finnish.split('\r\n')[0].split(';')).toHaveLength(15);
  });
});

describe('PDF', () => {
  it('writes a readable PDF with the answers, photos and the notice on every page', async () => {
    env = await makeEnv();
    const { report } = await populate();
    const file = await env.exporter.reportPdf(report.id, translator('en'));
    expect(file).toMatchObject({ mimeType: 'application/pdf', name: `pump-p-3-north-${report.createdAt.slice(0, 10)}.pdf` });
    const bytes = readFileSync(file.path);
    expect(bytes.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4');
    const pdf = parsePdf(bytes);
    expect(pdf.xrefOk).toBe(true);
    expect(pdf.imageCount).toBe(3);
    for (const text of ['Pump P-3; "north"', 'Harbour Depot', 'SN-77', 'Fault', '4.5 bar', 'Seal leaking, ÄÖÅ €', '60.169900, 24.938400']) {
      expect(pdf.text).toContain(text);
    }
    for (const page of pdf.pages) {
      expect(page.join(' ').replace(/\s+/g, ' ')).toContain(en['report.evidenceNotice']);
    }
  });

  it('writes Finnish dates and labels, and survives a missing photo file', async () => {
    env = await makeEnv();
    const { report } = await populate();
    const [photo] = await env.repo.listPhotos(report.id);
    require('node:fs').unlinkSync(env.media.photoPath(photo.fileName));
    const pdf = parsePdf(readFileSync((await env.exporter.reportPdf(report.id, translator('fi'))).path));
    expect(pdf.imageCount).toBe(2);
    expect(pdf.text).toContain('klo');
    for (const page of pdf.pages) {
      expect(page.join(' ').replace(/\s+/g, ' ')).toContain(fi['report.evidenceNotice']);
    }
  });

  it('breaks long reports over several pages', async () => {
    env = await makeEnv();
    const t = await env.repo.createTemplate(allFieldsTemplate());
    const r = await env.repo.createReport({ templateId: t.id, siteId: null, title: 'Long' });
    await env.repo.updateDraft(r.id, {
      observations: Array.from({ length: 60 }, (_, i) => ({
        id: `o${i}`,
        text: `Observation ${i} `.repeat(12),
        status: 'info' as const,
        createdAt: r.createdAt,
      })),
    });
    const pdf = parsePdf(readFileSync((await env.exporter.reportPdf(r.id, translator('en'))).path));
    expect(pdf.pages.length).toBeGreaterThan(2);
    expect(pdf.xrefOk).toBe(true);
  });
});
