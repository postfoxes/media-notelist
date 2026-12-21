// IndexedDB wrapper for database "cinescope" (docs/design/04-database-design.md).
import { AppError, ErrorCode } from './errors.js';
import { animeToTitle, entryToV5, rankingToV5 } from './logic/migrate.js';

export const DB_NAME = 'cinescope';
export const SCHEMA_VERSION = 5;

/**
 * Ordered migrations. Index i upgrades version i → i+1 and runs inside the versionchange
 * transaction, so a failure aborts the whole upgrade (K3).
 */
export const MIGRATIONS = [
  // v0 → v1
  (db) => {
    db.createObjectStore('anime', { keyPath: 'id' });
    const entries = db.createObjectStore('entries', { keyPath: 'id' });
    entries.createIndex('byWatched', ['watchedOn', 'createdAt']);
    entries.createIndex('byAnime', 'animeId');
    db.createObjectStore('meta', { keyPath: 'key' });
  },
  // v1 → v2: rating moves from half-star units 1–10 to tenths 10–100 (3,5★ = 7 → 7,0 = 70).
  (db, txn) => {
    const store = txn.objectStore('entries');
    store.openCursor().onsuccess = (ev) => {
      const cur = ev.target.result;
      if (!cur) return;
      const e = cur.value;
      if (Number.isInteger(e.rating) && e.rating >= 1 && e.rating <= 10) cur.update({ ...e, rating: e.rating * 10 });
      cur.continue();
    };
  },
  // v2 → v3: long reviews (TikTok carousel), one per entry, kept out of the diary cache (Langkah 06).
  (db) => {
    db.createObjectStore('longReviews', { keyPath: 'entryId' });
  },
  // v3 → v4: rankings ala Podiums (Langkah 11). Adds an empty store; existing data is untouched.
  (db) => {
    db.createObjectStore('rankings', { keyPath: 'id' });
  },
  // v4 → v5: anime → titles keyed "anilist:<id>" so films and TV series seasons fit in (Langkah 12).
  // Entries and lists switch from animeId (number) to titleId (string). Empty store for credits (Langkah 14).
  // Everything runs in the versionchange transaction: one failure aborts the whole upgrade.
  (db, txn) => {
    const titles = db.createObjectStore('titles', { keyPath: 'id' });
    db.createObjectStore('credits', { keyPath: 'titleId' });
    const entries = txn.objectStore('entries');
    entries.deleteIndex('byAnime');
    entries.createIndex('byTitle', 'titleId');
    const fail = (err) => { try { txn.abort(); } catch { /* already aborting */ } throw err; };
    txn.objectStore('anime').getAll().onsuccess = (ev) => {
      try {
        for (const a of ev.target.result) titles.put(animeToTitle(a));
        db.deleteObjectStore('anime');
      } catch (err) { fail(err); }
    };
    entries.openCursor().onsuccess = (ev) => {
      const cur = ev.target.result;
      if (!cur) return;
      cur.update(entryToV5(cur.value));
      cur.continue();
    };
    txn.objectStore('rankings').openCursor().onsuccess = (ev) => {
      const cur = ev.target.result;
      if (!cur) return;
      cur.update(rankingToV5(cur.value));
      cur.continue();
    };
  },
];

let dbPromise = null;

/** Open (and upgrade) the database once per page. */
export function openDB({ name = DB_NAME, version = SCHEMA_VERSION } = {}) {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new AppError(ErrorCode.STORAGE_FAILED, undefined, { cause: 'indexedDB tidak tersedia' }));
      return;
    }
    let req;
    try {
      req = indexedDB.open(name, version);
    } catch (e) {
      reject(new AppError(ErrorCode.STORAGE_FAILED, undefined, { cause: String(e) }));
      return;
    }
    req.onupgradeneeded = (ev) => {
      const db = req.result;
      for (let v = ev.oldVersion; v < version; v++) MIGRATIONS[v](db, req.transaction);
    };
    req.onsuccess = () => {
      const db = req.result;
      // Another tab opened a newer version: close so it can upgrade; reload picks up new code.
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => reject(new AppError(ErrorCode.STORAGE_FAILED, undefined, { cause: String(req.error) }));
    req.onblocked = () => reject(new AppError(ErrorCode.STORAGE_FAILED, 'Tutup tab Cinescope lain lalu muat ulang.', { cause: 'blocked' }));
  });
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}

/** Promise for a single IDBRequest. */
export function req(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/**
 * Run fn inside one transaction; resolves with fn's result after the transaction commits.
 * If fn throws or a request fails, the whole transaction is aborted (atomic writes, Q6).
 * @template T
 * @param {string[]} stores
 * @param {'readonly'|'readwrite'} mode
 * @param {(stores: Record<string, IDBObjectStore>, tx: IDBTransaction) => Promise<T>|T} fn
 * @returns {Promise<T>}
 */
export async function tx(stores, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    let t;
    try {
      t = db.transaction(stores, mode);
    } catch (e) {
      reject(new AppError(ErrorCode.STORAGE_FAILED, undefined, { cause: String(e) }));
      return;
    }
    const map = Object.fromEntries(stores.map(s => [s, t.objectStore(s)]));
    let result;
    let failed = null;
    t.oncomplete = () => (failed ? reject(failed) : resolve(result));
    t.onabort = () => reject(failed || new AppError(ErrorCode.STORAGE_FAILED, undefined, { cause: String(t.error) }));
    t.onerror = (ev) => ev.preventDefault(); // handled by onabort
    Promise.resolve()
      .then(() => fn(map, t))
      .then(r => { result = r; })
      .catch(err => {
        failed = err;
        try { t.abort(); } catch { /* already finished */ }
      });
  });
}

/** Close and forget the connection (used by tests and before deleting the database). */
export async function closeDB() {
  if (!dbPromise) return;
  const db = await dbPromise.catch(() => null);
  db?.close();
  dbPromise = null;
}
