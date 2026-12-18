import { closeSync, existsSync, openSync, readFileSync, writeFileSync, ftruncateSync } from 'node:fs';
import { MediaError, PICKER_TEMP_PREFIX } from '../src/media/mediaStore';
import { pathFromUri } from '../src/media/fileSystem';
import { toPickResult } from '../src/media/picker';
import { emptySite } from '../src/domain/sites';
import { REPORT_LIMITS } from '../src/domain/reports';
import { allFieldsTemplate, makeEnv, type TestEnv } from './helpers/env';

// The native picker is not used here; only the conversion of its answers is tested.
jest.mock('react-native-image-picker', () => ({ launchCamera: jest.fn(), launchImageLibrary: jest.fn() }));
import { makeJpeg, makeJpegWithExif } from './helpers/nodeFiles';

let env: TestEnv;
afterEach(() => env?.close());

/** Writes a file into the cache folder as react-native-image-picker does with a picked or captured image. */
function pickerTemp(data: Buffer, name = `${PICKER_TEMP_PREFIX}${Math.random().toString(36).slice(2)}.jpg`) {
  const path = `${env.files.cacheDir}/${name}`;
  writeFileSync(path, data);
  return { uri: `file://${path}`, path };
}

async function draft() {
  const site = await env.repo.createSite({ ...emptySite(), name: 'Depot' });
  const t = await env.repo.createTemplate(allFieldsTemplate());
  return env.repo.createReport({ templateId: t.id, siteId: site.id, title: 'Visit' });
}

describe('storing photos', () => {
  it('re-encodes without metadata, moves the file into private storage and removes the temporary copy', async () => {
    env = await makeEnv();
    const source = pickerTemp(makeJpegWithExif());
    expect(readFileSync(source.path).includes(Buffer.from('GPSLatitude'))).toBe(true);
    const stored = await env.media.importImage(source);
    const file = readFileSync(env.media.photoPath(stored.fileName));
    expect(file.includes(Buffer.from('Exif'))).toBe(false);
    expect(file.includes(Buffer.from('GPSLatitude'))).toBe(false);
    expect(stored).toMatchObject({ width: 32, height: 24, fileName: `${stored.id}.jpg` });
    expect(stored.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(existsSync(source.path)).toBe(false);
    expect(env.files.list()).toEqual([`documents/photos/${stored.fileName}`]);
  });

  it('scales large images down to the longest edge', async () => {
    env = await makeEnv({ limits: { maxEdgePx: 16 } });
    const stored = await env.media.importImage(pickerTemp(makeJpeg(64, 32)));
    expect([stored.width, stored.height]).toEqual([16, 8]);
  });

  it('refuses a source file over the size limit before reading it', async () => {
    env = await makeEnv();
    const source = pickerTemp(Buffer.alloc(0));
    // A sparse 60 MB file: larger than the 50 MB limit without writing 60 MB.
    const fd = openSync(source.path, 'r+');
    ftruncateSync(fd, 60 * 1024 * 1024);
    closeSync(fd);
    await expect(env.media.importImage(source)).rejects.toMatchObject({ code: 'sourceTooLarge' });
    expect(env.images.calls).toBe(0);
    expect(existsSync(source.path)).toBe(false);
  });

  it('refuses a processed image over the stored size limit and leaves nothing behind', async () => {
    env = await makeEnv({ limits: { maxStoredBytes: 100 } });
    await expect(env.media.importImage(pickerTemp(makeJpeg(200, 200)))).rejects.toBeInstanceOf(MediaError);
    expect(env.files.list().filter(p => p.endsWith('.jpg'))).toEqual([]);
  });

  it('reports unreadable images and never deletes a file outside the cache folder', async () => {
    env = await makeEnv();
    const outside = `${env.files.documentDir}/user-file.jpg`;
    writeFileSync(outside, 'not an image');
    await expect(env.media.importImage({ uri: `file://${outside}`, path: outside })).rejects.toMatchObject({
      code: 'processingFailed',
    });
    expect(existsSync(outside)).toBe(true);
  });

  it('reads picker results: cancel, permission refused, unavailable camera, file URIs', () => {
    expect(toPickResult({ didCancel: true })).toEqual({ status: 'cancelled' });
    expect(toPickResult({ errorCode: 'permission', errorMessage: 'denied' })).toEqual({
      status: 'error',
      code: 'permission',
      message: 'denied',
    });
    expect(toPickResult({ errorCode: 'camera_unavailable' })).toMatchObject({ code: 'cameraUnavailable' });
    expect(toPickResult({ assets: [{ uri: 'file:///data/cache/a%20b.jpg', fileSize: 10 }, {}] })).toEqual({
      status: 'ok',
      images: [{ uri: 'file:///data/cache/a%20b.jpg', path: '/data/cache/a b.jpg', byteSize: 10 }],
    });
    expect(pathFromUri('/plain/path.jpg')).toBe('/plain/path.jpg');
  });
});

describe('the report service', () => {
  it('adds photos to a field up to its limit and discards the rest', async () => {
    env = await makeEnv();
    const report = await draft();
    const images = [1, 2, 3, 4].map(() => pickerTemp(makeJpeg()));
    const result = await env.service.addPhotos(report.id, { kind: 'field', id: 'f-photos' }, images, 'camera');
    expect(result.added).toHaveLength(3);
    expect(result.failed).toEqual([{ code: 'limit' }]);
    expect(images.every(i => !existsSync(i.path))).toBe(true);
    const photos = await env.repo.listPhotos(report.id);
    expect(photos.map(p => p.source)).toEqual(['camera', 'camera', 'camera']);
    for (const p of photos) {
      expect(existsSync(env.media.photoPath(p.fileName))).toBe(true);
    }
  });

  it('keeps the good images when one of them fails', async () => {
    env = await makeEnv();
    const report = await draft();
    const images = [pickerTemp(makeJpeg()), pickerTemp(Buffer.from('broken')), pickerTemp(makeJpeg())];
    const result = await env.service.addPhotos(report.id, { kind: 'observation', id: 'o1' }, images, 'library');
    expect(result.added).toHaveLength(2);
    expect(result.failed).toEqual([{ code: 'processingFailed' }]);
  });

  it('refuses photos on a completed report and removes the temporary files', async () => {
    env = await makeEnv();
    const report = await draft();
    await env.repo.updateDraft(report.id, { values: { 'f-text': 'SN', 'f-state': 'o-ok' } });
    await env.repo.completeReport(report.id);
    const image = pickerTemp(makeJpeg());
    await expect(env.service.addPhotos(report.id, { kind: 'field', id: 'f-photos' }, [image], 'camera')).rejects.toMatchObject({
      code: 'locked',
    });
    expect(existsSync(image.path)).toBe(false);
  });

  it('removes the file when the database refuses the photo', async () => {
    env = await makeEnv();
    const report = await draft();
    const spy = jest.spyOn(env.repo, 'addPhoto').mockRejectedValueOnce(new Error('disk full'));
    const result = await env.service.addPhotos(report.id, { kind: 'field', id: 'f-photos' }, [pickerTemp(makeJpeg())], 'camera');
    spy.mockRestore();
    expect(result).toEqual({ added: [], failed: [{ code: 'other' }] });
    expect(env.files.list().filter(p => p.startsWith('documents/photos/'))).toEqual([]);
  });

  it('deletes photo files with their report, site, or everything', async () => {
    env = await makeEnv();
    const report = await draft();
    await env.service.addPhotos(report.id, { kind: 'field', id: 'f-photos' }, [pickerTemp(makeJpeg())], 'camera');
    const [photo] = await env.repo.listPhotos(report.id);
    await env.service.deletePhoto(photo.id);
    expect(existsSync(env.media.photoPath(photo.fileName))).toBe(false);

    await env.service.addPhotos(report.id, { kind: 'observation', id: 'o1' }, [pickerTemp(makeJpeg())], 'camera');
    await env.service.deleteReport(report.id);
    expect(env.files.list().filter(p => p.startsWith('documents/photos/'))).toEqual([]);

    const again = await draft();
    await env.service.addPhotos(again.id, { kind: 'field', id: 'f-photos' }, [pickerTemp(makeJpeg())], 'camera');
    await env.service.deleteEverything();
    expect(await env.repo.counts()).toEqual({ sites: 0, templates: 0, reports: 0, photos: 0 });
    expect(env.files.list()).toEqual([]);
  });

  it('holds at most the per-report photo limit', async () => {
    expect(REPORT_LIMITS.photosPerReport).toBe(200);
    env = await makeEnv();
    const report = await draft();
    for (let i = 0; i < REPORT_LIMITS.photosPerReport; i++) {
      await env.repo.addPhoto({
        id: `p${i}`,
        reportId: report.id,
        owner: { kind: 'observation', id: `o${i % 10}` },
        fileName: `p${i}.jpg`,
        width: 1,
        height: 1,
        byteSize: 1,
        sha256: '',
        caption: '',
        source: 'camera',
      });
    }
    const image = pickerTemp(makeJpeg());
    const result = await env.service.addPhotos(report.id, { kind: 'observation', id: 'new' }, [image], 'camera');
    expect(result).toEqual({ added: [], failed: [{ code: 'limit' }] });
    expect(existsSync(image.path)).toBe(false);
  });
});

describe('interrupted capture', () => {
  it('cleans up what an interrupted capture or export left behind at the next start', async () => {
    env = await makeEnv();
    const report = await draft();
    await env.service.addPhotos(report.id, { kind: 'field', id: 'f-photos' }, [pickerTemp(makeJpeg())], 'camera');
    const [kept] = await env.repo.listPhotos(report.id);
    // The system closed the app while the camera was open: a picker temp file, a half-processed staging file, a
    // photo moved into place whose database record was never written, and an export that was never shared.
    pickerTemp(makeJpeg());
    writeFileSync(`${env.media.stagingDir}/half.jpg`, 'x');
    writeFileSync(env.media.photoPath('0190a1b2-c3d4-7e5f-8a1b-2c3d4e5f6a7b.jpg'), makeJpeg());
    writeFileSync(`${env.media.exportsDir}/report.pdf`, 'x');
    writeFileSync(`${env.files.cacheDir}/unrelated.txt`, 'kept');

    const result = await env.service.startUp('en');
    expect(result).toEqual({ staging: 1, pickerTemps: 1, exports: 1, orphanPhotos: 1 });
    expect(env.files.list().sort()).toEqual(['cache/unrelated.txt', `documents/photos/${kept.fileName}`]);
  });

  it('creates the starter templates once, in the language of the first start', async () => {
    env = await makeEnv();
    await env.service.startUp('fi');
    await env.service.startUp('en');
    const names = (await env.repo.listTemplates()).map(t => t.current.name);
    expect(names).toEqual(['Huoltokäynti', 'Työmaatarkastus']);
  });
});
