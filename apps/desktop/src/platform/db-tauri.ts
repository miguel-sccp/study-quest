import { invoke } from '@tauri-apps/api/core';
import type { Row, SqlDriver, SqlValue, Statement } from '@sq/core';

/** Desktop storage: native SQLite (rusqlite) in the app data folder, via Tauri commands. */
export class TauriDriver implements SqlDriver {
  async execute(sql: string, params: SqlValue[] = []) {
    const changes = await invoke<number>('db_execute', { sql, params });
    return { changes };
  }
  select<T = Row>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    return invoke<T[]>('db_select', { sql, params });
  }
  async batch(statements: Statement[]) {
    await invoke('db_batch', { statements: statements.map((s) => ({ sql: s.sql, params: s.params ?? [] })) });
  }
}
