import { open, type DB } from '@op-engineering/op-sqlite';
import type { SqlDatabase, SqlExecutor, SqlResult, SqlValue } from './sql';

export const DATABASE_NAME = 'field-reporting.sqlite';

function wrap(execute: (sql: string, params?: SqlValue[]) => Promise<{ rows?: unknown[]; rowsAffected?: number }>) {
  return async (sql: string, params: SqlValue[] = []): Promise<SqlResult> => {
    const r = await execute(sql, params);
    return { rows: (r.rows ?? []) as Record<string, unknown>[], rowsAffected: r.rowsAffected ?? 0 };
  };
}

/** The app's database in its private storage (Android: the app's databases folder; iOS: its Library folder). */
export function openDatabase(): SqlDatabase {
  const db: DB = open({ name: DATABASE_NAME });
  const execute = wrap((sql, params) => db.execute(sql, params));
  return {
    execute,
    async transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      let result: T | undefined;
      await db.transaction(async tx => {
        result = await fn({ execute: wrap((sql, params) => tx.execute(sql, params)) });
      });
      return result as T;
    },
  };
}
