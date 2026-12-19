/**
 * The small SQL interface the repository needs. The app implements it with op-sqlite; the tests implement it with
 * Node.js's built-in SQLite, so the same migrations and queries run in both.
 */
export type SqlValue = string | number | null;

export interface SqlResult {
  rows: Record<string, unknown>[];
  rowsAffected: number;
}

export interface SqlExecutor {
  execute(sql: string, params?: SqlValue[]): Promise<SqlResult>;
}

export interface SqlDatabase extends SqlExecutor {
  /** Runs `fn` in one transaction: everything or nothing is written. */
  transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T>;
}
