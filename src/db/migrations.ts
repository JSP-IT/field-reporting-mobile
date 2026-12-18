/**
 * Database migrations. The schema version is SQLite's `user_version`. Each migration runs in its own transaction
 * together with the version change, so an interrupted upgrade leaves the previous version intact. Released
 * migrations are never edited; a change is a new migration with the next number.
 */
import type { SqlDatabase } from './sql';

export interface Migration {
  version: number;
  description: string;
  statements: string[];
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    description: 'Sites, versioned templates, reports, photos and settings',
    statements: [
      `CREATE TABLE settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      )`,
      `CREATE TABLE sites (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        customer TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        contact_name TEXT NOT NULL DEFAULT '',
        contact_phone TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        example INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE templates (
        id TEXT PRIMARY KEY NOT NULL,
        current_version INTEGER NOT NULL,
        archived INTEGER NOT NULL DEFAULT 0,
        example INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE template_versions (
        template_id TEXT NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
        version INTEGER NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        fields TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (template_id, version)
      )`,
      `CREATE TABLE reports (
        id TEXT PRIMARY KEY NOT NULL,
        site_id TEXT REFERENCES sites(id) ON DELETE RESTRICT,
        template_id TEXT NOT NULL,
        template_version INTEGER NOT NULL,
        title TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('draft', 'completed')),
        values_json TEXT NOT NULL DEFAULT '{}',
        observations_json TEXT NOT NULL DEFAULT '[]',
        location_json TEXT,
        search_text TEXT NOT NULL DEFAULT '',
        example INTEGER NOT NULL DEFAULT 0,
        duplicated_from TEXT,
        version INTEGER NOT NULL DEFAULT 1,
        time_zone TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        updated_ms INTEGER NOT NULL,
        completed_at TEXT,
        FOREIGN KEY (template_id, template_version) REFERENCES template_versions(template_id, version)
      )`,
      'CREATE INDEX reports_updated ON reports(updated_ms)',
      'CREATE INDEX reports_site ON reports(site_id)',
      'CREATE INDEX reports_template ON reports(template_id)',
      `CREATE TABLE photos (
        id TEXT PRIMARY KEY NOT NULL,
        report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
        owner_kind TEXT NOT NULL CHECK (owner_kind IN ('field', 'observation')),
        owner_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        file_name TEXT NOT NULL,
        width INTEGER NOT NULL,
        height INTEGER NOT NULL,
        byte_size INTEGER NOT NULL,
        sha256 TEXT NOT NULL,
        caption TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      'CREATE INDEX photos_report ON photos(report_id, owner_kind, owner_id, position)',
    ],
  },
];

export const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

export async function schemaVersion(db: SqlDatabase): Promise<number> {
  const r = await db.execute('PRAGMA user_version');
  return Number(r.rows[0]?.user_version ?? 0);
}

/**
 * Brings the database to the newest schema. Refuses a database written by a newer version of the app, so that an
 * older app never damages data it does not understand.
 */
export async function migrate(db: SqlDatabase, migrations: Migration[] = MIGRATIONS): Promise<number> {
  await db.execute('PRAGMA foreign_keys = ON');
  const current = await schemaVersion(db);
  const newest = migrations[migrations.length - 1]?.version ?? 0;
  if (current > newest) {
    throw new Error(`The database has schema version ${current}, newer than this app's ${newest}`);
  }
  for (const m of migrations) {
    if (m.version <= current) {
      continue;
    }
    await db.transaction(async tx => {
      for (const s of m.statements) {
        await tx.execute(s);
      }
      // PRAGMA does not accept bound parameters; the version is an integer from this file.
      await tx.execute(`PRAGMA user_version = ${Math.trunc(m.version)}`);
    });
  }
  return schemaVersion(db);
}
