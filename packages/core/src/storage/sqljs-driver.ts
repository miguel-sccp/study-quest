import type { Database, SqlJsStatic } from 'sql.js';
import type { Row, SqlDriver, SqlValue, Statement } from './db';

/**
 * sql.js (SQLite compiled to WASM) driver, used in the browser build and in tests.
 * `onWrite` is called after every committed write so callers can persist the file.
 */
export class SqlJsDriver implements SqlDriver {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    readonly db: Database,
    private readonly onWrite?: () => void,
  ) {
    db.exec('PRAGMA foreign_keys = ON;');
  }

  static async create(SQL: SqlJsStatic, data?: Uint8Array, onWrite?: () => void): Promise<SqlJsDriver> {
    return new SqlJsDriver(data ? new SQL.Database(data) : new SQL.Database(), onWrite);
  }

  /** Serializes calls so a batch is never interleaved with another statement. */
  private run<T>(fn: () => T): Promise<T> {
    const p = this.queue.then(fn);
    this.queue = p.catch(() => undefined);
    return p;
  }

  execute(sql: string, params: SqlValue[] = []) {
    return this.run(() => {
      this.db.run(sql, params);
      const changes = this.db.getRowsModified();
      this.onWrite?.();
      return { changes };
    });
  }

  select<T = Row>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    return this.run(() => {
      const stmt = this.db.prepare(sql);
      try {
        stmt.bind(params);
        const out: T[] = [];
        while (stmt.step()) out.push(stmt.getAsObject() as T);
        return out;
      } finally {
        stmt.free();
      }
    });
  }

  batch(statements: Statement[]) {
    return this.run(() => {
      this.db.run('BEGIN');
      try {
        for (const s of statements) this.db.run(s.sql, s.params ?? []);
        this.db.run('COMMIT');
      } catch (e) {
        this.db.run('ROLLBACK');
        throw e;
      }
      this.onWrite?.();
    });
  }

  /** Note: sql.js re-opens the database on export, resetting pragmas — re-apply them. */
  export(): Uint8Array {
    const data = this.db.export();
    this.db.exec('PRAGMA foreign_keys = ON;');
    return data;
  }
}
