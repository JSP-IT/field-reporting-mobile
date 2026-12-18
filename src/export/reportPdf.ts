/**
 * The PDF of one report, for reading and printing (the structured export is the way to move the data). Always light:
 * black text on white, whatever the app's theme. Every page says that times and the location come from the device
 * and are not proof of anything.
 */
import { A4, PdfDocument, PdfPage, wrapText, type ImageRef, type Rgb } from './pdf';
import type { Translator } from '../i18n';
import type { Report } from '../domain/reports';
import type { Site } from '../domain/sites';
import type { TemplateVersion } from '../domain/templates';
import type { Photo } from '../domain/photos';
import { offsetLabel } from '../domain/time';
import { formatCoordinates } from '../location/location';
import { fieldValueText } from './csv';

const MARGIN = 50;
const CONTENT_W = A4.width - 2 * MARGIN;
const FOOTER_H = 46;
const BOTTOM = A4.height - MARGIN - FOOTER_H;
const TEXT: Rgb = [20, 24, 31];
const MUTED: Rgb = [74, 83, 97];
const RULE: Rgb = [201, 208, 218];
const BAND: Rgb = [238, 241, 245];
const TONE_COLOURS: Record<string, Rgb> = {
  ok: [30, 107, 52],
  attention: [138, 83, 0],
  fault: [179, 38, 30],
  neutral: [74, 83, 97],
  info: [74, 83, 97],
};

export interface ReportPdfInput {
  report: Report;
  template: TemplateVersion;
  site: Site | null;
  photos: Photo[];
  loadPhoto(fileName: string): Promise<Uint8Array | null>;
  i18n: Translator;
  appVersion: string;
  generatedAt: string;
  now: Date;
}

class Layout {
  page!: PdfPage;
  y = 0;
  constructor(private readonly doc: PdfDocument) {
    this.newPage();
  }
  newPage() {
    this.page = this.doc.addPage();
    this.y = MARGIN;
  }
  ensure(height: number) {
    if (this.y + height > BOTTOM) {
      this.newPage();
    }
  }
  lines(text: string, size: number, opts: { bold?: boolean; color?: Rgb; indent?: number } = {}) {
    const indent = opts.indent ?? 0;
    for (const line of wrapText(text, size, CONTENT_W - indent, opts.bold)) {
      this.ensure(size * 1.35);
      this.page.text(MARGIN + indent, this.y, line, size, { bold: opts.bold, color: opts.color ?? TEXT });
      this.y += size * 1.35;
    }
  }
  heading(text: string) {
    this.ensure(40);
    this.y += 10;
    this.page.rect(MARGIN, this.y, CONTENT_W, 22, BAND);
    this.page.text(MARGIN + 8, this.y + 5, text, 12, { bold: true, color: TEXT });
    this.y += 30;
  }
  pair(label: string, value: string) {
    const labelW = 130;
    const valueLines = wrapText(value || '-', 10, CONTENT_W - labelW);
    this.ensure(valueLines.length * 13.5 + 2);
    this.page.text(MARGIN, this.y, label, 9, { bold: true, color: MUTED });
    for (const line of valueLines) {
      this.page.text(MARGIN + labelW, this.y, line, 10, { color: TEXT });
      this.y += 13.5;
    }
    this.y += 2;
  }
  rule() {
    this.page.line(MARGIN, this.y, MARGIN + CONTENT_W, this.y, RULE);
    this.y += 6;
  }
}

export async function buildReportPdf(input: ReportPdfInput): Promise<Uint8Array> {
  const { report, template, site, photos, i18n } = input;
  const t = i18n.t;
  const doc = new PdfDocument({ title: report.title, creator: `${t('app.name')} ${input.appVersion}`, created: input.now });
  const L = new Layout(doc);

  // Title block.
  L.page.text(MARGIN, L.y, t('app.name'), 9, { color: MUTED });
  L.y += 16;
  L.lines(report.title, 18, { bold: true });
  const statusText = t(report.status === 'completed' ? 'status.completed' : 'status.draft');
  L.lines(`${t('pdf.status')}: ${statusText}`, 10, { color: MUTED });
  L.y += 4;
  L.rule();

  // Details.
  L.heading(t('report.details'));
  L.pair(t('report.site'), site ? site.name : t('reports.noSite'));
  if (site?.customer) {
    L.pair(t('sites.customer'), site.customer);
  }
  if (site?.address) {
    L.pair(t('sites.address'), site.address);
  }
  L.pair(t('report.template'), t('report.templateVersion', { name: template.name, version: template.version }));
  const when = (ts: string) => `${i18n.dateTime(ts)} (UTC${offsetLabel(ts)})`;
  L.pair(t('report.created'), when(report.createdAt));
  if (report.completedAt) {
    L.pair(t('report.completed'), when(report.completedAt));
  }
  L.pair(t('report.timeZone'), report.timeZone);
  if (report.location) {
    const coords = formatCoordinates(report.location);
    const value =
      report.location.accuracyM !== null
        ? t('report.locationValue', { coordinates: coords, accuracy: report.location.accuracyM })
        : t('report.locationValueNoAccuracy', { coordinates: coords });
    L.pair(t('report.location'), `${value}, ${t('report.locationCaptured', { time: when(report.location.capturedAt) })}`);
  }

  const photoRefs = new Map<string, ImageRef | null>();
  const refFor = async (p: Photo) => {
    if (!photoRefs.has(p.id)) {
      const bytes = await input.loadPhoto(p.fileName);
      photoRefs.set(p.id, bytes ? doc.addJpeg(bytes) : null);
    }
    return photoRefs.get(p.id) ?? null;
  };

  const drawPhotos = async (list: Photo[]) => {
    const gap = 12;
    const cellW = (CONTENT_W - gap) / 2;
    const maxH = 200;
    for (let i = 0; i < list.length; i += 2) {
      const row = list.slice(i, i + 2);
      const sizes = await Promise.all(
        row.map(async p => {
          const ref = await refFor(p);
          if (!ref) {
            return { p, ref, w: cellW, h: 20 };
          }
          const scale = Math.min(cellW / ref.info.width, maxH / ref.info.height);
          return { p, ref, w: ref.info.width * scale, h: ref.info.height * scale };
        }),
      );
      const captionH = row.some(p => p.caption) ? 26 : 0;
      const rowH = Math.max(...sizes.map(s => s.h)) + captionH + 10;
      L.ensure(rowH);
      sizes.forEach((s, col) => {
        const x = MARGIN + col * (cellW + gap);
        if (s.ref) {
          L.page.image(s.ref, x, L.y, s.w, s.h);
        } else {
          L.page.text(x, L.y + 4, t('pdf.photoMissing'), 9, { color: MUTED });
        }
        if (s.p.caption) {
          wrapText(s.p.caption, 8.5, cellW)
            .slice(0, 2)
            .forEach((line, k) => L.page.text(x, L.y + s.h + 4 + k * 11, line, 8.5, { color: MUTED }));
        }
      });
      L.y += rowH;
    }
  };

  // Fields.
  L.heading(t('report.fields'));
  for (const f of template.fields) {
    L.ensure(30);
    L.lines(f.label, 10, { bold: true });
    if (f.type === 'photos') {
      const list = photos.filter(p => p.owner.kind === 'field' && p.owner.id === f.id);
      if (list.length === 0) {
        L.lines(t('photos.none'), 10, { color: MUTED, indent: 10 });
      } else {
        await drawPhotos(list);
      }
    } else {
      const value = fieldValueText(f, report.values[f.id], i18n);
      if (f.type === 'choice' && value) {
        const option = f.options.find(o => o.id === report.values[f.id]);
        const tone = option ? t(`tone.${option.tone}`) : '';
        const colour = option ? TONE_COLOURS[option.tone] : TEXT;
        L.lines(option && option.tone !== 'neutral' && tone !== value ? `${value} (${tone})` : value, 10, {
          color: colour,
          indent: 10,
        });
      } else {
        L.lines(value || t('field.notAnswered'), 10, { color: value ? TEXT : MUTED, indent: 10 });
      }
    }
    L.y += 4;
  }

  // Observations.
  L.heading(t('report.observations'));
  if (report.observations.length === 0) {
    L.lines(t('report.noObservations'), 10, { color: MUTED });
  }
  for (const o of report.observations) {
    L.ensure(30);
    L.lines(t(`observation.${o.status}`), 10, { bold: true, color: TONE_COLOURS[o.status] });
    L.lines(o.text || '-', 10, { indent: 10 });
    const list = photos.filter(p => p.owner.kind === 'observation' && p.owner.id === o.id);
    if (list.length) {
      await drawPhotos(list);
    }
    L.y += 6;
  }

  // Footers, now that the number of pages is known.
  const pages = doc.pages.length;
  const notice = wrapText(t('report.evidenceNotice'), 7.5, CONTENT_W);
  doc.pages.forEach((page, i) => {
    const top = A4.height - MARGIN - FOOTER_H + 8;
    page.line(MARGIN, top, MARGIN + CONTENT_W, top, RULE);
    notice.slice(0, 2).forEach((line, k) => page.text(MARGIN, top + 6 + k * 10, line, 7.5, { color: MUTED }));
    const meta = `${t('pdf.generated', { version: input.appVersion, time: i18n.dateTime(input.generatedAt) })} · ${t(
      'pdf.reportId',
      { id: report.id, version: report.version },
    )}`;
    wrapText(meta, 7, CONTENT_W - 70)
      .slice(0, 2)
      .forEach((line, k) => page.text(MARGIN, top + 28 + k * 9, line, 7, { color: MUTED }));
    page.text(MARGIN + CONTENT_W - 60, top + 28, t('pdf.page', { page: i + 1, pages }), 7.5, { color: MUTED });
  });

  return doc.toBytes();
}
