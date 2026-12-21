// Backup module (Langkah 07; desain 05 B `backup`, 07 "Strategi backup & pemulihan").
// exportAll / inspect / importAll over all data stores, plus the meta values the settings
// page and the backup reminder need (lastBackupAt, persistRequested).
import { tx, req, SCHEMA_VERSION } from './store.js';
import { AppError, ErrorCode } from './errors.js';
import * as entries from './entries.js';
import { APP_VERSION } from '../version.js';
import { buildBackup, backupFileName, parseBackup, planMerge, MAX_FILE_BYTES } from './logic/backup.js';

// What a backup file holds. Cached credits (Langkah 14) are left out: they can be fetched again.
const DATA_STORES = ['titles', 'entries', 'longReviews', 'rankings'];

// ---------- meta ----------

export async function getMeta(key) {
  const rec = await tx(['meta'], 'readonly', s => req(s.meta.get(key)));
  return rec ? rec.value : null;
}
export async function setMeta(key, value) {
  await tx(['meta'], 'readwrite', s => req(s.meta.put({ key, value })));
}

// ---------- export ----------

/**
 * Build the backup file from all stores, read in one readonly transaction (Q7).
 * Does not mark the backup as done: call markBackedUp() once the file was shared or saved.
 * @returns {Promise<File>}
 */
export async function exportAll() {
  const data = await tx(DATA_STORES, 'readonly', async s => {
    const [titles, list, longReviews, rankings] = await Promise.all(DATA_STORES.map(n => req(s[n].getAll())));
    return { titles, entries: list, longReviews, rankings };
  });
  const json = JSON.stringify(buildBackup(data, { schemaVersion: SCHEMA_VERSION, appVersion: APP_VERSION }), null, 1);
  return new File([json], backupFileName(), { type: 'application/json' });
}

export async function markBackedUp(at = Date.now()) {
  await setMeta('lastBackupAt', at);
  entries.invalidate();   // listeners (reminder banner) re-check
}

// ---------- import ----------

async function readFile(file) {
  if (!file || typeof file.text !== 'function') throw new AppError(ErrorCode.IMPORT_INVALID_FILE);
  if (file.size > MAX_FILE_BYTES) throw new AppError(ErrorCode.IMPORT_INVALID_FILE, 'File terlalu besar (maks 50 MB).');
  return parseBackup(await file.text(), { schemaVersion: SCHEMA_VERSION });
}

async function existing(s) {
  const [ids, titles, longIds, rankingIds] = await Promise.all([
    req(s.entries.getAllKeys()), req(s.titles.getAll()), req(s.longReviews.getAllKeys()), req(s.rankings.getAllKeys()),
  ]);
  return {
    entryIds: new Set(ids), titleById: new Map(titles.map(a => [a.id, a])),
    longReviewIds: new Set(longIds), rankingIds: new Set(rankingIds),
  };
}

/**
 * Preview before anything is written (K12).
 * @returns {Promise<{ schemaVersion, appVersion, exportedAt, counts: { titles, entries, longReviews, rankings }, newEntries, skipped }>}
 */
export async function inspect(file) {
  const parsed = await readFile(file);
  const ex = await tx(DATA_STORES, 'readonly', existing);
  return {
    schemaVersion: parsed.schemaVersion,
    appVersion: parsed.appVersion,
    exportedAt: parsed.exportedAt,
    counts: { titles: parsed.titles.length, entries: parsed.entries.length, longReviews: parsed.longReviews.length, rankings: parsed.rankings.length },
    newEntries: parsed.entries.filter(e => !ex.entryIds.has(e.id)).length,
    stored: ex.entryIds.size,
    skipped: parsed.skipped,
  };
}

/**
 * Write a backup file into the database, in one transaction.
 * merge (default): keep what is stored, add what is new. replace: clear the data stores first.
 * @returns {Promise<{ added: number, skipped: number, replaced: number, longReviews: number, rankings: number }>}
 */
export async function importAll(file, { mode = 'merge' } = {}) {
  if (mode !== 'merge' && mode !== 'replace') throw new AppError(ErrorCode.VALIDATION_FAILED, undefined, { fields: { mode: 'merge atau replace' } });
  const parsed = await readFile(file);
  const result = await tx([...DATA_STORES, 'credits'], 'readwrite', async s => {
    if (mode === 'replace') {
      const replaced = await req(s.entries.count());
      await Promise.all([...DATA_STORES, 'credits'].map(n => req(s[n].clear())));
      await Promise.all([
        ...parsed.titles.map(a => req(s.titles.put(a))),
        ...parsed.entries.map(e => req(s.entries.put(e))),
        ...parsed.longReviews.map(r => req(s.longReviews.put(r))),
        ...parsed.rankings.map(r => req(s.rankings.put(r))),
      ]);
      return { added: parsed.entries.length, skipped: parsed.skipped.length, replaced, longReviews: parsed.longReviews.length, rankings: parsed.rankings.length };
    }
    const plan = planMerge(await existing(s), parsed);
    await Promise.all([
      ...plan.titles.map(a => req(s.titles.put(a))),
      ...plan.entries.map(e => req(s.entries.add(e))),
      ...plan.longReviews.map(r => req(s.longReviews.put(r))),
      ...plan.rankings.map(r => req(s.rankings.add(r))),
    ]);
    return { added: plan.entries.length, skipped: parsed.skipped.length + plan.skippedExisting, replaced: 0, longReviews: plan.longReviews.length, rankings: plan.rankings.length };
  });
  entries.invalidate();
  return result;
}

// ---------- storage health ----------

/** Ask the browser to keep our data (K1a). Remembers that it asked. */
export async function requestPersist() {
  const granted = Boolean(await navigator.storage?.persist?.().catch(() => false));
  await setMeta('persistRequested', true);
  return granted;
}

/** Once there is at least one entry, ask for persistent storage once (desain 07 K1). */
export async function ensurePersistOnce() {
  if (!navigator.storage?.persist) return;
  if (await navigator.storage.persisted?.()) return;
  if (await getMeta('persistRequested')) return;
  if ((await entries.counts()).entries < 1) return;
  await requestPersist();
}

export async function health() {
  const [c, [longReviews, rankings], lastBackupAt, estimate, persisted] = await Promise.all([
    entries.counts(),
    tx(['longReviews', 'rankings'], 'readonly', s => Promise.all([req(s.longReviews.count()), req(s.rankings.count())])),
    getMeta('lastBackupAt'),
    navigator.storage?.estimate?.().catch(() => null) ?? null,
    navigator.storage?.persisted?.().catch(() => null) ?? null,
  ]);
  return {
    appVersion: APP_VERSION, schemaVersion: SCHEMA_VERSION,
    entries: c.entries, titles: c.titles, longReviews, rankings,
    lastBackupAt, persisted,
    usage: estimate?.usage ?? null, quota: estimate?.quota ?? null,
  };
}
