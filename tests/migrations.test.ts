import { migrate, MIGRATIONS, SCHEMA_VERSION, schemaVersion, type Migration } from '../src/db/migrations';
import { openTestDatabase } from './helpers/nodeSqlite';

const tables = (db: ReturnType<typeof openTestDatabase>) =>
  (db.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map(
    r => r.name,
  );

describe('migrations', () => {
  it('creates the schema on a new database', async () => {
    const db = openTestDatabase();
    expect(await migrate(db)).toBe(SCHEMA_VERSION);
    expect(tables(db)).toEqual(
      expect.arrayContaining(['photos', 'reports', 'settings', 'sites', 'template_versions', 'templates']),
    );
    db.close();
  });

  it('numbers the migrations 1, 2, 3 ... without gaps', () => {
    expect(MIGRATIONS.map(m => m.version)).toEqual(MIGRATIONS.map((_, i) => i + 1));
  });

  it('does nothing the second time', async () => {
    const db = openTestDatabase();
    await migrate(db);
    db.raw.exec("INSERT INTO settings (key, value) VALUES ('k', 'v')");
    expect(await migrate(db)).toBe(SCHEMA_VERSION);
    expect(db.raw.prepare('SELECT value FROM settings WHERE key = ?').get('k')).toEqual({ value: 'v' });
    db.close();
  });

  it('runs only the newer migrations on an older database, and keeps its data', async () => {
    const db = openTestDatabase();
    const v1: Migration = { version: 1, description: 'test', statements: ['CREATE TABLE things (id TEXT PRIMARY KEY)'] };
    const v2: Migration = { version: 2, description: 'test', statements: ["ALTER TABLE things ADD COLUMN name TEXT NOT NULL DEFAULT ''"] };
    await migrate(db, [v1]);
    db.raw.exec("INSERT INTO things (id) VALUES ('a')");
    expect(await migrate(db, [v1, v2])).toBe(2);
    expect(db.raw.prepare('SELECT id, name FROM things').all()).toEqual([{ id: 'a', name: '' }]);
    db.close();
  });

  it('leaves the database unchanged when a migration fails part way', async () => {
    const db = openTestDatabase();
    const v1: Migration = { version: 1, description: 'test', statements: ['CREATE TABLE a (id TEXT)'] };
    const broken: Migration = { version: 2, description: 'test', statements: ['CREATE TABLE b (id TEXT)', 'NOT SQL AT ALL'] };
    await migrate(db, [v1]);
    await expect(migrate(db, [v1, broken])).rejects.toThrow();
    expect(await schemaVersion(db)).toBe(1);
    expect(tables(db)).toEqual(['a']);
    db.close();
  });

  it('refuses a database from a newer version of the app', async () => {
    const db = openTestDatabase();
    await migrate(db);
    db.raw.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`);
    await expect(migrate(db)).rejects.toThrow(/newer than this app/);
    db.close();
  });

  it('enforces foreign keys: a photo needs its report', async () => {
    const db = openTestDatabase();
    await migrate(db);
    expect(() =>
      db.raw.exec(
        `INSERT INTO photos (id, report_id, owner_kind, owner_id, position, file_name, width, height, byte_size, sha256,
           caption, source, created_at) VALUES ('p', 'missing', 'field', 'f', 0, 'p.jpg', 1, 1, 1, '', '', 'camera', '')`,
      ),
    ).toThrow(/FOREIGN KEY/);
    db.close();
  });
});
