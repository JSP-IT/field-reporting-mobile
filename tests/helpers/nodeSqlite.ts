/** The SqlDatabase interface over Node.js's built-in SQLite, so the app's migrations and queries run in the tests. */
import { DatabaseSync } from 'node:sqlite';
import type { SqlDatabase, SqlExecutor, SqlResult, SqlValue } from '../../src/db/sql';

export interface TestDatabase extends SqlDatabase {
  close(): void;
  /** Runs SQL directly (for setting up broken or old databases). */
  raw: DatabaseSync;
}

export function openTestDatabase(path = ':memory:'): TestDatabase {
  const db = new DatabaseSync(path);
  let queue: Promise<unknown> = Promise.resolve();

  const run = async (sql: string, params: SqlValue[] = []): Promise<SqlResult> => {
    const stmt = db.prepare(sql);
    if (stmt.columns().length > 0) {
      const rows = stmt.all(...params) as Record<string, unknown>[];
      return { rows: rows.map(r => ({ ...r })), rowsAffected: 0 };
    }
    const r = stmt.run(...params);
    return { rows: [], rowsAffected: Number(r.changes) };
  };

  // Like op-sqlite, statements outside a transaction wait for a running transaction to finish.
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = queue.then(fn, fn);
    queue = next.catch(() => undefined);
    return next;
  };

  return {
    raw: db,
    execute: (sql, params) => serial(() => run(sql, params)),
    transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      return serial(async () => {
        db.exec('BEGIN');
        try {
          const result = await fn({ execute: run });
          db.exec('COMMIT');
          return result;
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
      });
    },
    close: () => db.close(),
  };
}
