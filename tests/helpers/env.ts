/** A complete app back end for tests: database, repository, files, media store, service and exporter. */
import { migrate } from '../../src/db/migrations';
import { Repository, type Clock } from '../../src/db/repository';
import { MediaStore } from '../../src/media/mediaStore';
import { ReportService } from '../../src/services/reportService';
import { Exporter } from '../../src/export/exporter';
import { PHOTO_LIMITS } from '../../src/domain/photos';
import type { TemplateDraft } from '../../src/domain/templates';
import { openTestDatabase, type TestDatabase } from './nodeSqlite';
import { makeImageProcessor, makeTestFiles, type TestFiles } from './nodeFiles';

/** A clock that starts at a fixed instant and moves one second each time it is read. */
export function testClock(start = '2026-12-18T08:00:00Z'): Clock & { set(iso: string): void } {
  let ms = Date.parse(start);
  return {
    now: () => {
      const d = new Date(ms);
      ms += 1000;
      return d;
    },
    timeZone: () => 'Europe/Helsinki',
    set: iso => {
      ms = Date.parse(iso);
    },
  };
}

export interface TestEnv {
  db: TestDatabase;
  repo: Repository;
  files: TestFiles;
  media: MediaStore;
  service: ReportService;
  exporter: Exporter;
  clock: ReturnType<typeof testClock>;
  images: ReturnType<typeof makeImageProcessor>;
  close(): void;
}

export async function makeEnv(
  opts: { dbPath?: string; files?: TestFiles; limits?: Partial<Record<keyof typeof PHOTO_LIMITS, number>> } = {},
): Promise<TestEnv> {
  const db = openTestDatabase(opts.dbPath);
  await migrate(db);
  const clock = testClock();
  const repo = new Repository(db, clock);
  const files = opts.files ?? makeTestFiles();
  const images = makeImageProcessor();
  const media = new MediaStore(files, images, undefined, { ...PHOTO_LIMITS, ...opts.limits });
  await media.init();
  const service = new ReportService(repo, media);
  const exporter = new Exporter(repo, media, files, '0.1.0', () => new Date('2026-12-18T12:00:00Z'));
  return {
    db,
    repo,
    files,
    media,
    service,
    exporter,
    clock,
    images,
    close: () => {
      if (db.raw.isOpen) {
        db.close();
      }
      if (!opts.files) {
        files.remove();
      }
    },
  };
}

/** A template with one field of every type. */
export function allFieldsTemplate(name = 'Pump service'): TemplateDraft {
  return {
    name,
    description: 'Every field type',
    fields: [
      { id: 'f-text', type: 'text', label: 'Serial number', required: true },
      { id: 'f-notes', type: 'multiline', label: 'Notes', required: false },
      {
        id: 'f-state',
        type: 'choice',
        label: 'Condition',
        required: true,
        options: [
          { id: 'o-ok', label: 'OK', tone: 'ok' },
          { id: 'o-bad', label: 'Fault', tone: 'fault' },
        ],
      },
      { id: 'f-check', type: 'checkbox', label: 'Seals checked', required: false },
      { id: 'f-pressure', type: 'number', label: 'Pressure', required: false, unit: 'bar', min: '0', max: '16', decimals: 1 },
      { id: 'f-photos', type: 'photos', label: 'Photos', required: false, maxPhotos: 3 },
    ],
  };
}
