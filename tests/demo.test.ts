import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadExampleData } from '../src/demo/demoData';
import { SAMPLE_IMAGES } from '../src/demo/sampleImages';
import { jpegInfo } from '../src/export/pdf';
import { fromBase64 } from '../src/export/bytes';
import { validateTemplate } from '../src/domain/templates';
import { allFieldsTemplate, makeEnv, type TestEnv } from './helpers/env';
import { makeJpeg, makeTestFiles } from './helpers/nodeFiles';

jest.mock('react-native-image-picker', () => ({ launchCamera: jest.fn(), launchImageLibrary: jest.fn() }));

let env: TestEnv;
afterEach(() => env?.close());

const now = new Date('2026-12-18T10:00:00Z');
const setClock = () => (d: Date | null) => env.clock.set((d ?? now).toISOString());

describe('example data', () => {
  it('has generated sample images that are real JPEGs', () => {
    expect(Object.keys(SAMPLE_IMAGES).length).toBeGreaterThanOrEqual(4);
    for (const b64 of Object.values(SAMPLE_IMAGES)) {
      const bytes = fromBase64(b64);
      expect(jpegInfo(bytes)).not.toBeNull();
      // No EXIF (APP1) segment, so no camera data or GPS position.
      expect(Buffer.from(bytes).includes(Buffer.from([0xff, 0xe1]))).toBe(false);
    }
  });

  it.each(['en', 'fi'] as const)('puts photos in the photo fields of several reports (%s)', async lang => {
    env = await makeEnv();
    await loadExampleData(env.service, lang, now, setClock());
    const withFieldPhotos = [];
    for (const r of await env.repo.searchReports()) {
      const photos = await env.repo.listPhotos(r.id);
      if (photos.some(p => p.owner.kind === 'field')) {
        withFieldPhotos.push(r);
      }
    }
    expect(withFieldPhotos.length).toBeGreaterThanOrEqual(3);
    expect(withFieldPhotos.filter(r => r.status === 'completed').length).toBeGreaterThanOrEqual(2);
  });

  it('loads sites, templates, drafts and completed reports with photos in Finnish', async () => {
    env = await makeEnv();
    await loadExampleData(env.service, 'fi', now, setClock());
    const counts = await env.repo.counts();
    expect(counts).toMatchObject({ sites: 3, templates: 3, reports: 5 });
    expect(counts.photos).toBeGreaterThan(3);
    const reports = await env.repo.searchReports();
    expect(reports.filter(r => r.status === 'completed')).toHaveLength(3);
    expect(reports.every(r => r.example)).toBe(true);
    for (const t of await env.repo.listTemplates()) {
      expect(validateTemplate(t.current)).toEqual([]);
    }
    // Example times are in the past, spread over the last two weeks.
    expect(reports.every(r => r.createdAt < '2026-12-18T13:00')).toBe(true);
    expect(new Set(reports.map(r => r.createdAt.slice(0, 10))).size).toBeGreaterThan(2);
    expect(JSON.stringify(await env.repo.exportSnapshot({ includeExamples: true }))).toMatch(/[äö]/);
  });

  it('uses invented names and example.com addresses only', async () => {
    env = await makeEnv();
    await loadExampleData(env.service, 'en', now, setClock());
    const text = JSON.stringify(await env.repo.exportSnapshot({ includeExamples: true }));
    for (const email of text.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) ?? []) {
      expect(email).toMatch(/@example\.(com|org|net)$/);
    }
  });

  it('is removed again without touching the user\'s own reports', async () => {
    env = await makeEnv();
    const t = await env.repo.createTemplate(allFieldsTemplate());
    const own = await env.repo.createReport({ templateId: t.id, siteId: null, title: 'Mine' });
    await loadExampleData(env.service, 'en', now, setClock());
    await env.service.deleteExampleData();
    expect((await env.repo.searchReports()).map(r => r.id)).toEqual([own.id]);
    expect(await env.repo.counts()).toEqual({ sites: 0, templates: 1, reports: 1, photos: 0 });
    expect(env.files.list().filter(p => p.startsWith('documents/photos/'))).toEqual([]);
  });
});

describe('restarting the app', () => {
  it('keeps drafts, photos and settings in the database file, and cleans only leftovers', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'frm-restart-'));
    const files = makeTestFiles();
    try {
      const dbPath = join(dir, 'field-reporting.sqlite');
      env = await makeEnv({ dbPath, files });
      await env.service.startUp('en');
      const [template] = await env.repo.listTemplates();
      const draft = await env.repo.createReport({ templateId: template.id, siteId: null, title: 'Half done' });
      await env.repo.updateDraft(draft.id, {
        values: { 'f-notes': 'Typed before the phone rang' },
        observations: [{ id: 'o1', text: 'Door code changed', status: 'info', createdAt: draft.createdAt }],
      });
      const picked = `${files.cacheDir}/rn_image_picker_lib_temp_1.jpg`;
      writeFileSync(picked, makeJpeg());
      await env.service.addPhotos(draft.id, { kind: 'field', id: 'f-photos' }, [{ uri: `file://${picked}`, path: picked }], 'camera');
      await env.repo.setSetting('language', 'fi');
      const installation = await env.repo.installationId();
      // The app is killed while the camera is open again.
      writeFileSync(`${files.cacheDir}/rn_image_picker_lib_temp_2.jpg`, makeJpeg());
      env.close();

      env = await makeEnv({ dbPath, files });
      const cleanup = await env.service.startUp('fi');
      expect(cleanup.pickerTemps).toBe(1);
      expect(cleanup.orphanPhotos).toBe(0);
      const again = (await env.repo.getReport(draft.id))!;
      expect(again).toMatchObject({ status: 'draft', values: { 'f-notes': 'Typed before the phone rang' } });
      expect(again.observations.map(o => o.text)).toEqual(['Door code changed']);
      const photos = await env.repo.listPhotos(draft.id);
      expect(photos).toHaveLength(1);
      expect(existsSync(env.media.photoPath(photos[0].fileName))).toBe(true);
      expect(await env.repo.getSetting('language')).toBe('fi');
      expect(await env.repo.installationId()).toBe(installation);
      // The starter templates are not created twice.
      expect(await env.repo.listTemplates()).toHaveLength(2);
    } finally {
      env.close();
      files.remove();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
