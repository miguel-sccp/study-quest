import { MIGRATIONS } from './schema';

export type SqlValue = string | number | null;
export type Row = Record<string, SqlValue>;
export interface Statement {
  sql: string;
  params?: SqlValue[];
}

/**
 * Minimal async SQL driver. Implementations: sql.js (browser/tests) and the
 * Tauri/rusqlite bridge (desktop). Statements in `batch` run in one transaction.
 */
export interface SqlDriver {
  execute(sql: string, params?: SqlValue[]): Promise<{ changes: number }>;
  select<T = Row>(sql: string, params?: SqlValue[]): Promise<T[]>;
  batch(statements: Statement[]): Promise<void>;
}

export async function migrate(db: SqlDriver): Promise<number> {
  await db.execute('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  const rows = await db.select<{ value: string }>("SELECT value FROM meta WHERE key = 'schema_version'");
  const current = rows[0] ? Number(rows[0].value) : 0;
  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    await db.batch([
      ...splitSql(m.sql),
      {
        sql: "INSERT INTO meta (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params: [String(m.version)],
      },
    ]);
  }
  return MIGRATIONS.at(-1)!.version;
}

/** Splits a migration script into statements (no semicolons inside our DDL literals). */
export function splitSql(script: string): Statement[] {
  return script
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((sql) => ({ sql }));
}
