// Entries module: the only writer of titles/entries (docs/design/03, 04, 05; titles since Langkah 12).
import { tx, req } from './store.js';
import { AppError, ErrorCode } from './errors.js';
import {
  validateEntryInput, shouldReplaceTitle, compareDiary,
  filterEntries, paginate, averageRating, todayLocal,
  FORMAT_LABEL, watchModeFor,
} from './logic/rules.js';
import { computeStats } from './logic/stats.js';
import { candidates } from './logic/ranking.js';
import { normalizeTitle, TITLE_KINDS } from './logic/titles.js';

export const UNDO_WINDOW_MS = 6000; // UI shows 5 s (R6); 1 s slack

// In-memory copy of all data (≤ ~10 MB by design, docs/design/02). Loaded once, updated after each commit.
let cache = null;
// All entries in diary order, kept until the next write (filtering keeps the order: no sort per keystroke).
let sorted = null;
const listeners = new Set();

async function load() {
  if (cache) return cache;
  const [titles, entries] = await tx(['titles', 'entries'], 'readonly', async (s) =>
    Promise.all([req(s.titles.getAll()), req(s.entries.getAll())]));
  cache = {
    titles: new Map(titles.map(a => [a.id, a])),
    entries: new Map(entries.map(e => [e.id, e])),
  };
  return cache;
}

/** Drop the in-memory copy (after import or external change). */
export function invalidate() { cache = null; sorted = null; emit(); }

/** Subscribe to data changes. Returns an unsubscribe function. */
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { for (const fn of listeners) { try { fn(); } catch { /* listener errors must not break writes */ } } }

// An entry as views use it: the stored record plus its title snapshot as `work`.
const view = (c, e) => ({ ...e, work: c.titles.get(e.titleId) });
const newId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : fallbackUuid());
function fallbackUuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const x = [...b].map(v => v.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

/**
 * Create an entry for a title. Writes title snapshot + entry in one transaction (Q6).
 * @param {object} input EntryInput (rating, status, watchedOn, liked, review, spoiler, rewatch?, watchMode? for series)
 * @param {object} workRaw title snapshot (from AniList, TMDB or the manual form)
 */
export async function create(input, workRaw) {
  const work = normalizeTitle(workRaw);
  const fields = validateEntryInput({
    status: 'completed', watchedOn: todayLocal(), liked: false, review: '', spoiler: false, rating: null,
    ...input, titleId: work.id,
  });
  const c = await load();
  const now = Date.now();
  const entry = await tx(['titles', 'entries'], 'readwrite', async (s) => {
    const existing = await req(s.entries.index('byTitle').count(work.id));
    const stored = await req(s.titles.get(work.id));
    if (shouldReplaceTitle(stored, work, now)) await req(s.titles.put(work));
    const e = {
      id: newId(),
      titleId: work.id,
      rating: fields.rating,
      status: fields.status,
      watchMode: watchModeFor(work, fields.watchMode),
      watchedOn: fields.watchedOn,
      liked: fields.liked,
      rewatch: fields.rewatch ?? existing > 0, // R2
      review: fields.review,
      spoiler: fields.spoiler,
      createdAt: now,
      updatedAt: now,
    };
    await req(s.entries.add(e));
    return { e, work: shouldReplaceTitle(stored, work, now) ? work : stored };
  });
  c.titles.set(work.id, entry.work);
  staged.delete(work.id);
  c.entries.set(entry.e.id, entry.e);
  sorted = null;
  emit();
  return view(c, entry.e);
}

/** Update user-editable fields of an entry. Optionally refresh its title snapshot. */
export async function update(id, patch, workRaw) {
  const fields = validateEntryInput(patch, { partial: true });
  delete fields.titleId; // an entry never moves to another title
  const work = workRaw ? normalizeTitle(workRaw) : null;
  const c = await load();
  const saved = await tx(['titles', 'entries'], 'readwrite', async (s) => {
    const cur = await req(s.entries.get(id));
    if (!cur) throw new AppError(ErrorCode.ENTRY_NOT_FOUND, undefined, { id });
    const next = { ...cur, ...fields, updatedAt: Date.now() };
    if (next.review === '') next.spoiler = false;
    next.watchMode = watchModeFor(c.titles.get(cur.titleId), next.watchMode);
    await req(s.entries.put(next));
    let a = null;
    if (work && work.id === cur.titleId) {
      const stored = await req(s.titles.get(work.id));
      if (shouldReplaceTitle(stored, work)) { await req(s.titles.put(work)); a = work; }
    }
    return { next, a };
  });
  c.entries.set(id, saved.next);
  sorted = null;
  if (saved.a) c.titles.set(saved.a.id, saved.a);
  emit();
  return view(c, saved.next);
}

/**
 * Delete an entry. If it was the title's last entry, the title snapshot is removed too (R7),
 * unless a list still shows it. Cached credits of a removed title go with it (Langkah 14).
 * @returns {Promise<{ undo: () => Promise<object>, expiresAt: number }>} undo restores both (R6)
 */
export async function remove(id) {
  const c = await load();
  const removed = await tx(['titles', 'entries', 'longReviews', 'rankings', 'credits'], 'readwrite', async (s) => {
    const cur = await req(s.entries.get(id));
    if (!cur) throw new AppError(ErrorCode.ENTRY_NOT_FOUND, undefined, { id });
    await req(s.entries.delete(id));
    // R9: the entry's long review goes with it (and comes back on undo).
    const longReview = (await req(s.longReviews.get(id))) || null;
    if (longReview) await req(s.longReviews.delete(id));
    const left = await req(s.entries.index('byTitle').count(cur.titleId));
    let work = null;
    // R7: the snapshot goes with the last entry, unless a list still shows the title.
    const listed = left === 0 && (await req(s.rankings.getAll())).some(r => r.items.includes(cur.titleId));
    if (left === 0 && !listed) {
      work = await req(s.titles.get(cur.titleId));
      await req(s.titles.delete(cur.titleId));
      await req(s.credits.delete(cur.titleId));
    }
    return { cur, work, longReview };
  });
  c.entries.delete(id);
  sorted = null;
  if (removed.work) c.titles.delete(removed.work.id);
  emit();

  const expiresAt = Date.now() + UNDO_WINDOW_MS;
  let used = false;
  return {
    expiresAt,
    undo: async () => {
      if (used || Date.now() > expiresAt) throw new AppError(ErrorCode.ENTRY_NOT_FOUND, 'Waktu untuk mengurungkan sudah habis.');
      used = true;
      await tx(['titles', 'entries', 'longReviews'], 'readwrite', async (s) => {
        if (removed.work) await req(s.titles.put(removed.work));
        await req(s.entries.put(removed.cur));
        if (removed.longReview) await req(s.longReviews.put(removed.longReview));
      });
      if (removed.work) c.titles.set(removed.work.id, removed.work);
      c.entries.set(id, removed.cur);
      sorted = null;
      emit();
      return view(c, removed.cur);
    },
  };
}

/** One entry with its title. */
export async function get(id) {
  const c = await load();
  const e = c.entries.get(id);
  if (!e) throw new AppError(ErrorCode.ENTRY_NOT_FOUND, undefined, { id });
  return view(c, e);
}

/** Diary page: newest first, filtered (Q1, Q4). */
export async function listDiary({ page = 1, limit = 100, filter = {} } = {}) {
  const c = await load();
  sorted ||= [...c.entries.values()].sort(compareDiary);
  const items = filterEntries(sorted, c.titles, filter);
  const p = paginate(items, page, limit);
  return { ...p, items: p.items.map(e => view(c, e)) };
}

/** All entries of one title plus average rating (Q2). */
export async function listByTitle(titleId) {
  const c = await load();
  const work = c.titles.get(titleId);
  if (!work) throw new AppError(ErrorCode.TITLE_NOT_FOUND, undefined, { titleId });
  const entries = [...c.entries.values()].filter(e => e.titleId === titleId).sort(compareDiary);
  return { work, entries, avgRating: averageRating(entries) };
}

/** True if an entry for this title already exists on this date (R3: warning only). */
export async function checkDuplicate(titleId, watchedOn, exceptId) {
  const c = await load();
  for (const e of c.entries.values()) {
    if (e.titleId === titleId && e.watchedOn === watchedOn && e.id !== exceptId) return true;
  }
  return false;
}

/** Stored title snapshot, a manual title not saved yet, or null (lets the editor work offline). */
export async function getTitle(titleId) {
  const c = await load();
  return c.titles.get(titleId) || staged.get(titleId) || null;
}

// Manual titles filled in but not yet saved with an entry. Kept in memory only, so a form that is
// abandoned leaves nothing behind (R7: a title exists in the store only while an entry or list uses it).
const staged = new Map();

/** New key for a manual title (Langkah 13). */
export const manualTitleId = () => `manual:${newId()}`;

/** Hold a manual title for the entry form. Returns the validated snapshot. */
export function stageTitle(raw) {
  const work = normalizeTitle({ ...raw, fetchedAt: Date.now() });
  if (work.source !== 'manual') throw new AppError(ErrorCode.VALIDATION_FAILED, 'Hanya judul manual.', { fields: { id: 'bukan judul manual' } });
  staged.set(work.id, work);
  return work;
}

/**
 * Change a manual title that is already in the collection (AniList and TMDB titles follow their source).
 * @returns {Promise<object>} the saved snapshot
 */
export async function updateTitle(titleId, raw) {
  const work = normalizeTitle({ ...raw, id: titleId, fetchedAt: Date.now() });
  if (work.source !== 'manual') throw new AppError(ErrorCode.VALIDATION_FAILED, 'Judul dari AniList atau TMDB tidak bisa diubah.', { fields: { id: 'bukan judul manual' } });
  const c = await load();
  await tx(['titles'], 'readwrite', async (s) => {
    if (!await req(s.titles.get(titleId))) throw new AppError(ErrorCode.TITLE_NOT_FOUND, undefined, { titleId });
    await req(s.titles.put(work));
  });
  c.titles.set(titleId, work);
  staged.delete(titleId);
  emit();
  return work;
}

/** Number of entries per titleId (search results show "sudah dicatat"). */
export async function countsByTitle() {
  const c = await load();
  const m = new Map();
  for (const e of c.entries.values()) m.set(e.titleId, (m.get(e.titleId) || 0) + 1);
  return m;
}

/** Years that have entries, newest first (diary year filter). */
export async function watchedYears() {
  const c = await load();
  return [...new Set([...c.entries.values()].map(e => Number(e.watchedOn.slice(0, 4))))].sort((a, b) => b - a);
}

/** Formats of anime that have entries, in FORMAT_LABEL order, unknown formats last (diary format filter). */
export async function watchedFormats() {
  const c = await load();
  const present = new Set();
  for (const e of c.entries.values()) {
    const w = c.titles.get(e.titleId);
    if (w?.kind === 'anime' && w.format) present.add(w.format);
  }
  const order = Object.keys(FORMAT_LABEL);
  return [...present].sort((a, b) => ((order.indexOf(a) + 1) || 99) - ((order.indexOf(b) + 1) || 99) || (a < b ? -1 : 1));
}

/** Collection statistics, optionally for one watch year (F13, desain 05 stats()). */
export async function stats({ year = null, kind = null } = {}) {
  const c = await load();
  return computeStats([...c.entries.values()], c.titles, { year, kind });
}

/** Kinds that have entries, in TITLE_KINDS order (diary and stats kind filters). */
export async function watchedKinds() {
  const c = await load();
  const present = new Set();
  for (const e of c.entries.values()) { const k = c.titles.get(e.titleId)?.kind; if (k) present.add(k); }
  return TITLE_KINDS.filter(k => present.has(k));
}

/** Titles in the collection for a list, latest rating first (Langkah 11). */
export async function rankCandidates() {
  const c = await load();
  return candidates([...c.entries.values()]).map(x => ({ ...x, work: c.titles.get(x.titleId) || null })).filter(x => x.work);
}

/** Counts for the settings/health view. */
export async function counts() {
  const c = await load();
  return { titles: c.titles.size, entries: c.entries.size };
}
