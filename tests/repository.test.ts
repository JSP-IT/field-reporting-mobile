import { RepositoryError } from '../src/db/repository';
import { isUuid } from '../src/domain/ids';
import { emptySite } from '../src/domain/sites';
import { allFieldsTemplate, makeEnv, type TestEnv } from './helpers/env';

let env: TestEnv;
beforeEach(async () => {
  env = await makeEnv();
});
afterEach(() => env.close());

const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(RepositoryError);
    return (e as RepositoryError).code;
  }
  throw new Error('expected a RepositoryError');
};

async function setUp() {
  const site = await env.repo.createSite({ ...emptySite(), name: 'Harbour Depot', customer: 'Example Logistics Oy' });
  const template = await env.repo.createTemplate(allFieldsTemplate());
  const report = await env.repo.createReport({ templateId: template.id, siteId: site.id, title: 'Pump P-3' });
  return { site, template, report };
}

describe('sites', () => {
  it('creates, changes and lists sites with stable UUIDs and growing versions', async () => {
    const site = await env.repo.createSite({ ...emptySite(), name: '  Harbour Depot ' });
    expect(isUuid(site.id)).toBe(true);
    expect(site).toMatchObject({ name: 'Harbour Depot', version: 1, example: false });
    expect(site.createdAt).toMatch(/^2026-12-18T10:00:0\d\+02:00$/);
    const changed = await env.repo.updateSite(site.id, { ...emptySite(), name: 'Harbour Depot 2' });
    expect(changed).toMatchObject({ id: site.id, name: 'Harbour Depot 2', version: 2 });
    expect((await env.repo.listSites()).map(s => s.reportCount)).toEqual([0]);
  });

  it('refuses invalid sites and unknown ids', async () => {
    expect(await code(env.repo.createSite(emptySite()))).toBe('invalid');
    expect(await code(env.repo.updateSite('nope', { ...emptySite(), name: 'X' }))).toBe('notFound');
    expect(await code(env.repo.deleteSite('nope'))).toBe('notFound');
  });

  it('deletes a site with its reports and returns their photo files', async () => {
    const { site, report } = await setUp();
    await env.repo.addPhoto({
      id: 'p1',
      reportId: report.id,
      owner: { kind: 'field', id: 'f-photos' },
      fileName: 'p1.jpg',
      width: 1,
      height: 1,
      byteSize: 10,
      sha256: 'a'.repeat(64),
      caption: '',
      source: 'camera',
    });
    expect(await env.repo.deleteSite(site.id)).toEqual(['p1.jpg']);
    expect(await env.repo.getReport(report.id)).toBeNull();
    expect(await env.repo.counts()).toEqual({ sites: 0, templates: 1, reports: 0, photos: 0 });
  });
});

describe('templates', () => {
  it('keeps old versions for the reports that use them', async () => {
    const { template, report } = await setUp();
    const draft = { ...allFieldsTemplate(), fields: allFieldsTemplate().fields.slice(1) };
    const saved = await env.repo.saveTemplate(template.id, draft);
    expect(saved.currentVersion).toBe(2);
    expect((await env.repo.listTemplateVersions(template.id)).map(v => v.version)).toEqual([1, 2]);
    expect((await env.repo.getReport(report.id))!.templateVersion).toBe(1);
    // Saving the same content again creates no version.
    expect((await env.repo.saveTemplate(template.id, draft)).currentVersion).toBe(2);
    const second = await env.repo.createReport({ templateId: template.id, siteId: null, title: '' });
    expect(second).toMatchObject({ templateVersion: 2, title: 'Pump service', siteId: null });
  });

  it('refuses to delete a template in use, but archives it', async () => {
    const { template } = await setUp();
    expect(await code(env.repo.deleteTemplate(template.id))).toBe('inUse');
    await env.repo.setTemplateArchived(template.id, true);
    expect(await env.repo.listTemplates()).toEqual([]);
    expect((await env.repo.listTemplates({ includeArchived: true }))[0]).toMatchObject({ archived: true, reportCount: 1 });
  });

  it('deletes an unused template with its versions', async () => {
    const t = await env.repo.createTemplate(allFieldsTemplate('Unused'));
    await env.repo.deleteTemplate(t.id);
    expect(await env.repo.getTemplate(t.id)).toBeNull();
    expect(await env.repo.listTemplateVersions(t.id)).toEqual([]);
  });

  it('refuses an invalid template', async () => {
    expect(await code(env.repo.createTemplate({ name: '', description: '', fields: [] }))).toBe('invalid');
  });
});

describe('reports', () => {
  it('saves drafts and counts versions', async () => {
    const { report } = await setUp();
    expect(report).toMatchObject({ status: 'draft', version: 1, timeZone: 'Europe/Helsinki', completedAt: null });
    const next = await env.repo.updateDraft(report.id, {
      values: { 'f-text': 'SN-77', 'f-state': 'o-ok' },
      observations: [{ id: 'o1', text: 'Seal worn', status: 'attention', createdAt: report.createdAt }],
      location: { latitude: 60.1699, longitude: 24.9384, accuracyM: 8, capturedAt: report.createdAt },
    });
    expect(next.version).toBe(2);
    expect(next.updatedAt > report.updatedAt).toBe(true);
    expect(next.location).toMatchObject({ latitude: 60.1699 });
  });

  it('refuses to complete with missing values, then completes and locks the report', async () => {
    const { report } = await setUp();
    expect(await env.repo.completionIssues(report.id)).toEqual([
      { fieldId: 'f-text', issue: 'required' },
      { fieldId: 'f-state', issue: 'required' },
    ]);
    expect(await code(env.repo.completeReport(report.id))).toBe('notCompletable');
    await env.repo.updateDraft(report.id, { values: { 'f-text': 'SN-77', 'f-state': 'o-ok' } });
    const done = await env.repo.completeReport(report.id);
    expect(done.status).toBe('completed');
    expect(done.completedAt).toMatch(/\+02:00$/);
    expect(await code(env.repo.updateDraft(report.id, { title: 'Changed' }))).toBe('locked');
    expect(await code(env.repo.photoRoom(report.id, { kind: 'field', id: 'f-photos' }))).toBe('locked');
    // Completing again changes nothing.
    expect((await env.repo.completeReport(report.id)).version).toBe(done.version);
  });

  it('refuses too many observations, too long texts and impossible locations', async () => {
    const { report } = await setUp();
    const obs = (n: number, text = 'x') =>
      Array.from({ length: n }, (_, i) => ({ id: `o${i}`, text, status: 'info' as const, createdAt: report.createdAt }));
    expect(await code(env.repo.updateDraft(report.id, { observations: obs(101) }))).toBe('limit');
    expect(await code(env.repo.updateDraft(report.id, { observations: obs(1, 'x'.repeat(2001)) }))).toBe('invalid');
    expect(
      await code(
        env.repo.updateDraft(report.id, {
          location: { latitude: 100, longitude: 0, accuracyM: null, capturedAt: report.createdAt },
        }),
      ),
    ).toBe('invalid');
    expect((await env.repo.getReport(report.id))!.version).toBe(1);
  });

  it('duplicates a completed report into a new draft on the newest template version, without photos or location', async () => {
    const { template, report } = await setUp();
    await env.repo.updateDraft(report.id, {
      values: { 'f-text': 'SN-77', 'f-state': 'o-ok', 'f-pressure': '4.5' },
      observations: [{ id: 'o1', text: 'Seal worn', status: 'attention', createdAt: report.createdAt }],
      location: { latitude: 60.1, longitude: 24.9, accuracyM: 5, capturedAt: report.createdAt },
    });
    await env.repo.completeReport(report.id);
    const fields = allFieldsTemplate().fields.filter(f => f.id !== 'f-pressure');
    await env.repo.saveTemplate(template.id, { ...allFieldsTemplate(), fields });
    const copy = await env.repo.duplicateReport(report.id, ' (copy)');
    expect(copy).toMatchObject({
      status: 'draft',
      title: 'Pump P-3 (copy)',
      templateVersion: 2,
      duplicatedFrom: report.id,
      location: null,
      values: { 'f-text': 'SN-77', 'f-state': 'o-ok' },
    });
    expect(copy.id).not.toBe(report.id);
    expect(copy.observations).toHaveLength(1);
    expect(copy.observations[0].id).not.toBe('o1');
    expect(await env.repo.listPhotos(copy.id)).toEqual([]);
  });

  it('searches by text, site, template, status and date', async () => {
    const { site, template, report } = await setUp();
    await env.repo.updateDraft(report.id, { values: { 'f-text': 'SN-77', 'f-state': 'o-bad' } });
    const other = await env.repo.createTemplate(allFieldsTemplate('Fire extinguishers'));
    env.clock.set('2026-11-02T08:00:00Z');
    const older = await env.repo.createReport({ templateId: other.id, siteId: null, title: 'Office 100% check_list' });
    const ids = async (f: Parameters<typeof env.repo.searchReports>[0]) =>
      (await env.repo.searchReports(f)).map(r => r.id);

    expect(await ids({})).toEqual([report.id, older.id]);
    expect(await ids({ text: 'harbour sn-77' })).toEqual([report.id]);
    expect(await ids({ text: 'FAULT' })).toEqual([report.id]);
    expect(await ids({ text: 'harbour nothing' })).toEqual([]);
    // LIKE wildcards in the search are taken literally.
    expect(await ids({ text: '100%' })).toEqual([older.id]);
    expect(await ids({ text: '_' })).toEqual([older.id]);
    expect(await ids({ siteId: site.id })).toEqual([report.id]);
    expect(await ids({ templateId: template.id })).toEqual([report.id]);
    expect(await ids({ status: 'completed' })).toEqual([]);
    expect(await ids({ from: '2026-11-01', to: '2026-11-30' })).toEqual([older.id]);
    expect(await ids({ from: '2026-12-18' })).toEqual([report.id]);
    const [summary] = await env.repo.searchReports({ siteId: site.id });
    expect(summary).toMatchObject({ siteName: 'Harbour Depot', templateName: 'Pump service', photoCount: 0 });
  });

  it('finds reports by a renamed site', async () => {
    const { site, report } = await setUp();
    await env.repo.updateSite(site.id, { ...emptySite(), name: 'North Quay' });
    expect((await env.repo.searchReports({ text: 'north quay' })).map(r => r.id)).toEqual([report.id]);
  });

  it('deletes a report and returns its photo files', async () => {
    const { report } = await setUp();
    expect(await env.repo.deleteReport(report.id)).toEqual([]);
    expect(await code(env.repo.deleteReport(report.id))).toBe('notFound');
  });
});

describe('photos', () => {
  const photo = (reportId: string, id: string, owner = { kind: 'field' as const, id: 'f-photos' }) => ({
    id,
    reportId,
    owner,
    fileName: `${id}.jpg`,
    width: 4,
    height: 3,
    byteSize: 100,
    sha256: 'b'.repeat(64),
    caption: '',
    source: 'library' as const,
  });

  it('keeps the order and the per-field limit', async () => {
    const { report } = await setUp();
    for (const id of ['a', 'b', 'c']) {
      await env.repo.addPhoto(photo(report.id, id));
    }
    expect((await env.repo.listPhotos(report.id)).map(p => [p.id, p.position])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
    ]);
    expect(await env.repo.photoRoom(report.id, { kind: 'field', id: 'f-photos' })).toBe(0);
    expect(await code(env.repo.addPhoto(photo(report.id, 'd')))).toBe('limit');
    expect(await code(env.repo.photoRoom(report.id, { kind: 'field', id: 'f-text' }))).toBe('invalid');
  });

  it('deletes photos of an observation, sets captions, and refuses changes once completed', async () => {
    const { report } = await setUp();
    await env.repo.addPhoto(photo(report.id, 'x', { kind: 'observation', id: 'o1' } as never));
    await env.repo.addPhoto(photo(report.id, 'y'));
    await env.repo.setPhotoCaption('y', '  Gauge  ');
    expect((await env.repo.listPhotos(report.id)).find(p => p.id === 'y')!.caption).toBe('Gauge');
    expect(await env.repo.deleteObservationPhotos(report.id, 'o1')).toEqual(['x.jpg']);
    await env.repo.updateDraft(report.id, { values: { 'f-text': 'SN', 'f-state': 'o-ok' } });
    await env.repo.completeReport(report.id);
    expect(await code(env.repo.deletePhoto('y'))).toBe('locked');
    expect(await code(env.repo.setPhotoCaption('y', 'New'))).toBe('locked');
    expect(await env.repo.allPhotoFileNames()).toEqual(new Set(['y.jpg']));
  });
});

describe('settings and everything', () => {
  it('keeps one installation id until everything is deleted', async () => {
    const id = await env.repo.installationId();
    expect(isUuid(id)).toBe(true);
    expect(await env.repo.installationId()).toBe(id);
    await setUp();
    await env.repo.deleteEverything();
    expect(await env.repo.counts()).toEqual({ sites: 0, templates: 0, reports: 0, photos: 0 });
    expect(await env.repo.installationId()).not.toBe(id);
  });

  it('removes example data but keeps example sites and templates that own reports use', async () => {
    const site = await env.repo.createSite({ ...emptySite(), name: 'Example site' }, { example: true });
    const unusedSite = await env.repo.createSite({ ...emptySite(), name: 'Unused example' }, { example: true });
    const template = await env.repo.createTemplate(allFieldsTemplate('Example template'), { example: true });
    await env.repo.createReport({ templateId: template.id, siteId: site.id, title: 'Example', example: true });
    const own = await env.repo.createReport({ templateId: template.id, siteId: site.id, title: 'Mine' });
    expect(await env.repo.hasExampleData()).toBe(true);
    await env.repo.deleteExampleData();
    expect(await env.repo.hasExampleData()).toBe(false);
    expect((await env.repo.searchReports()).map(r => r.id)).toEqual([own.id]);
    expect(await env.repo.getSite(unusedSite.id)).toBeNull();
    expect(await env.repo.getSite(site.id)).toMatchObject({ example: false });
    expect(await env.repo.getTemplate(template.id)).toMatchObject({ example: false });
  });
});
