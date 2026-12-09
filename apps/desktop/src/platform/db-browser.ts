import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { SqlJsDriver } from '@sq/core';

/**
 * Browser storage: SQLite (sql.js/WASM) persisted as a file image in IndexedDB.
 * Writes are flushed shortly after each change and when the page is hidden/closed.
 * A previous image is kept as "backup" so a corrupt write can be recovered.
 */
const DB_NAME = 'study-quest';
const STORE = 'files';
const KEY = 'main.sqlite';

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function idbGet(db: IDBDatabase, key: string): Promise<Uint8Array | undefined> {
  return new Promise((resolve, reject) => {
    const r = db.transaction(STORE).objectStore(STORE).get(key);
    r.onsuccess = () => resolve(r.result as Uint8Array | undefined);
    r.onerror = () => reject(r.error);
  });
}
export async function openBrowserDb(): Promise<SqlJsDriver> {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  // One long-lived connection: the write transaction must start synchronously inside
  // `pagehide`, otherwise the page can unload before an async open finishes.
  const conn = await idb();
  let data = await idbGet(conn, KEY);
  let lastSaved = data;
  let driver: SqlJsDriver;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = (): Promise<void> => {
    clearTimeout(timer);
    timer = undefined;
    const image = driver.export();
    const prev = lastSaved;
    lastSaved = image;
    // Previous image and new image go in the same transaction (atomic). IndexedDB runs
    // readwrite transactions on the same store in creation order, so no chaining needed.
    return new Promise((resolve, reject) => {
      const tx = conn.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      if (prev) store.put(prev, KEY + '.bak');
      store.put(image, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };
  // Writes of one user action are coalesced (~50 ms) and then written right away: a
  // transaction started during `pagehide` is not guaranteed to finish, so the window
  // between an action and its durable save must stay short.
  const schedule = () => {
    if (!timer) timer = setTimeout(() => void flush().catch((e) => console.error('Falha ao salvar dados locais', e)), 50);
  };
  try {
    driver = await SqlJsDriver.create(SQL, data, schedule);
    const ok = await driver.select<{ integrity_check: string }>('PRAGMA integrity_check');
    if (ok[0]?.integrity_check !== 'ok') throw new Error('integrity');
  } catch {
    console.warn('Database image is corrupt; restoring the previous copy.');
    data = await idbGet(conn, KEY + '.bak');
    lastSaved = data;
    driver = await SqlJsDriver.create(SQL, data, schedule);
  }
  const flushIfPending = () => {
    if (timer) void flush();
  };
  addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushIfPending());
  addEventListener('pagehide', flushIfPending);
  (driver as SqlJsDriver & { flush: () => Promise<void> }).flush = flush;
  return driver;
}
