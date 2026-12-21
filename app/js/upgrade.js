// Before a schema migration that rewrites data (v4 → v5, Langkah 12; desain 07 K3): look at the stored
// database without upgrading it, and offer a backup of it as it is. Nothing here opens the database at
// the new version: store.openDB() does that after the user chooses Lanjutkan.
import { DB_NAME, SCHEMA_VERSION } from './store.js';
import { BACKUP_FORMAT, localIso, backupFileName } from './logic/backup.js';
import { APP_VERSION } from '../version.js';

/** First schema version whose migration rewrites stored records (not only adds stores). */
export const REWRITING_FROM = 5;

/** Open the existing database at its own version. Resolves null when there is none (never creates one). */
function openCurrent(name = DB_NAME) {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { resolve(null); return; }
    const r = indexedDB.open(name);
    let fresh = false;
    r.onupgradeneeded = (ev) => {
      // No database yet: abort so opening without a version does not create an empty v1.
      if (ev.oldVersion === 0) { fresh = true; r.transaction.abort(); }
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = (ev) => { if (fresh) { ev.preventDefault(); resolve(null); } else reject(r.error); };
    r.onblocked = () => resolve(null);
  });
}

const readAll = (db, names) => new Promise((resolve, reject) => {
  const t = db.transaction(names, 'readonly');
  const out = {};
  for (const n of names) t.objectStore(n).getAll().onsuccess = ev => { out[n] = ev.target.result; };
  t.oncomplete = () => resolve(out);
  t.onerror = () => reject(t.error);
});

/**
 * Is a rewriting migration about to run on stored entries?
 * @returns {Promise<{ from: number, entries: number } | null>}
 */
export async function pendingUpgrade() {
  const db = await openCurrent().catch(() => null);
  if (!db) return null;
  try {
    const from = db.version;
    if (from >= SCHEMA_VERSION || SCHEMA_VERSION < REWRITING_FROM) return null;
    if (!db.objectStoreNames.contains('entries')) return null;
    const entries = await new Promise((resolve, reject) => {
      const c = db.transaction(['entries'], 'readonly').objectStore('entries').count();
      c.onsuccess = () => resolve(c.result); c.onerror = () => reject(c.error);
    });
    return entries > 0 ? { from, entries } : null;
  } finally {
    db.close();
  }
}

/**
 * Backup file of the database as it is now (its own schema version), importable by this app version.
 * @returns {Promise<File>}
 */
export async function exportBeforeUpgrade() {
  const db = await openCurrent();
  if (!db) throw new Error('Database tidak ditemukan.');
  try {
    const names = ['anime', 'entries', 'longReviews', 'rankings'].filter(n => db.objectStoreNames.contains(n));
    const data = await readAll(db, names);
    const file = {
      format: BACKUP_FORMAT,
      schemaVersion: db.version,
      appVersion: APP_VERSION,
      exportedAt: localIso(),
      data: { anime: data.anime || [], entries: data.entries || [], longReviews: data.longReviews || [], rankings: data.rankings || [] },
    };
    return new File([JSON.stringify(file, null, 1)], backupFileName().replace('.json', `-sebelum-v${SCHEMA_VERSION}.json`), { type: 'application/json' });
  } finally {
    db.close();
  }
}
