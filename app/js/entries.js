// Entries module: the only writer of anime/entries (docs/design/03, 04, 05).
import { tx, req } from './store.js';
import { AppError, ErrorCode } from './errors.js';
import {
  validateEntryInput, normalizeAnime, shouldReplaceAnime, compareDiary,
  filterEntries, paginate, averageRating, todayLocal,
  FORMAT_LABEL,
} from './logic/rules.js';
import { computeStats } from './logic/stats.js';
import { candidates } from './logic/ranking.js';

export const UNDO_WINDOW_MS = 6000; // UI shows 5 s (R6); 1 s slack

// In-memory copy of all data (≤ ~10 MB by design, docs/design/02). Loaded once, updated after each commit.
let cache = null;
// All entries in diary order, kept until the next write (filtering keeps the order: no sort per keystroke).
let sorted = null;
const listeners = new Set();

async function load() {
  if (cache) return cache;
  const [anime, entries] = await tx(['anime', 'entries'], 'readonly', async (s) =>
    Promise.all([req(s.anime.getAll()), req(s.entries.getAll())]));
  cache = {
    anime: new Map(anime.map(a => [a.id, a])),
    entries: new Map(entries.map(e => [e.id, e])),
  };
  return cache;
}

/** Drop the in-memory copy (after import or external change). */
export function invalidate() { cache = null; sorted = null; emit(); }

/** Subscribe to data changes. Returns an unsubscribe function. */
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { for (const fn of listeners) { try { fn(); } catch { /* listener errors must not break writes */ } } }

const view = (c, e) => ({ ...e, anime: c.anime.get(e.animeId) });
const newId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : fallbackUuid());
function fallbackUuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const x = [...b].map(v => v.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

/**
 * Create an entry for an anime. Writes anime snapshot + entry in one transaction (Q6).
 * @param {object} input EntryInput (rating, status, watchedOn, liked, review, spoiler, rewatch?)
 * @param {object} animeRaw AnimeSnapshot (from AniList)
 */
export async function create(input, animeRaw) {
  const anime = normalizeAnime(animeRaw);
  const fields = validateEntryInput({
    status: 'completed', watchedOn: todayLocal(), liked: false, review: '', spoiler: false, rating: null,
    ...input, animeId: anime.id,
  });
  const c = await load();
  const now = Date.now();
  const entry = await tx(['anime', 'entries'], 'readwrite', async (s) => {
    const existing = await req(s.entries.index('byAnime').count(anime.id));
    const stored = await req(s.anime.get(anime.id));
    if (shouldReplaceAnime(stored, anime, now)) await req(s.anime.put(anime));
    const e = {
      id: newId(),
      animeId: anime.id,
      rating: fields.rating,
      status: fields.status,
      watchedOn: fields.watchedOn,
      liked: fields.liked,
      rewatch: fields.rewatch ?? existing > 0, // R2
      review: fields.review,
      spoiler: fields.spoiler,
      createdAt: now,
      updatedAt: now,
    };
    await req(s.entries.add(e));
    return { e, anime: shouldReplaceAnime(stored, anime, now) ? anime : stored };
  });
  c.anime.set(anime.id, entry.anime);
  c.entries.set(entry.e.id, entry.e);
  sorted = null;
  emit();
  return view(c, entry.e);
}

/** Update user-editable fields of an entry. Optionally refresh its anime snapshot. */
export async function update(id, patch, animeRaw) {
  const fields = validateEntryInput(patch, { partial: true });
  delete fields.animeId; // an entry never moves to another anime
  const anime = animeRaw ? normalizeAnime(animeRaw) : null;
  const c = await load();
  const saved = await tx(['anime', 'entries'], 'readwrite', async (s) => {
    const cur = await req(s.entries.get(id));
    if (!cur) throw new AppError(ErrorCode.ENTRY_NOT_FOUND, undefined, { id });
    const next = { ...cur, ...fields, updatedAt: Date.now() };
    if (next.review === '') next.spoiler = false;
    await req(s.entries.put(next));
    let a = null;
    if (anime && anime.id === cur.animeId) {
      const stored = await req(s.anime.get(anime.id));
      if (shouldReplaceAnime(stored, anime)) { await req(s.anime.put(anime)); a = anime; }
    }
    return { next, a };
  });
  c.entries.set(id, saved.next);
  sorted = null;
  if (saved.a) c.anime.set(saved.a.id, saved.a);
  emit();
  return view(c, saved.next);
}

/**
 * Delete an entry. If it was the anime's last entry, the anime snapshot is removed too (R7).
 * @returns {Promise<{ undo: () => Promise<object>, expiresAt: number }>} undo restores both (R6)
 */
export async function remove(id) {
  const c = await load();
  const removed = await tx(['anime', 'entries', 'longReviews', 'rankings'], 'readwrite', async (s) => {
    const cur = await req(s.entries.get(id));
    if (!cur) throw new AppError(ErrorCode.ENTRY_NOT_FOUND, undefined, { id });
    await req(s.entries.delete(id));
    // R9: the entry's long review goes with it (and comes back on undo).
    const longReview = (await req(s.longReviews.get(id))) || null;
    if (longReview) await req(s.longReviews.delete(id));
    const left = await req(s.entries.index('byAnime').count(cur.animeId));
    let anime = null;
    // R7: the snapshot goes with the last entry, unless a ranking still shows the anime.
    const ranked = left === 0 && (await req(s.rankings.getAll())).some(r => r.items.includes(cur.animeId));
    if (left === 0 && !ranked) {
      anime = await req(s.anime.get(cur.animeId));
      await req(s.anime.delete(cur.animeId));
    }
    return { cur, anime, longReview };
  });
  c.entries.delete(id);
  sorted = null;
  if (removed.anime) c.anime.delete(removed.anime.id);
  emit();

  const expiresAt = Date.now() + UNDO_WINDOW_MS;
  let used = false;
  return {
    expiresAt,
    undo: async () => {
      if (used || Date.now() > expiresAt) throw new AppError(ErrorCode.ENTRY_NOT_FOUND, 'Waktu untuk mengurungkan sudah habis.');
      used = true;
      await tx(['anime', 'entries', 'longReviews'], 'readwrite', async (s) => {
        if (removed.anime) await req(s.anime.put(removed.anime));
        await req(s.entries.put(removed.cur));
        if (removed.longReview) await req(s.longReviews.put(removed.longReview));
      });
      if (removed.anime) c.anime.set(removed.anime.id, removed.anime);
      c.entries.set(id, removed.cur);
      sorted = null;
      emit();
      return view(c, removed.cur);
    },
  };
}

/** One entry with its anime. */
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
  const items = filterEntries(sorted, c.anime, filter);
  const p = paginate(items, page, limit);
  return { ...p, items: p.items.map(e => view(c, e)) };
}

/** All entries of one anime plus average rating (Q2). */
export async function listByAnime(animeId) {
  const c = await load();
  const anime = c.anime.get(animeId);
  if (!anime) throw new AppError(ErrorCode.ANIME_NOT_FOUND, undefined, { animeId });
  const entries = [...c.entries.values()].filter(e => e.animeId === animeId).sort(compareDiary);
  return { anime, entries, avgRating: averageRating(entries) };
}

/** True if an entry for this anime already exists on this date (R3: warning only). */
export async function checkDuplicate(animeId, watchedOn, exceptId) {
  const c = await load();
  for (const e of c.entries.values()) {
    if (e.animeId === animeId && e.watchedOn === watchedOn && e.id !== exceptId) return true;
  }
  return false;
}

/** Stored anime snapshot, or null (lets the editor work offline for anime already in the diary). */
export async function getAnime(animeId) {
  const c = await load();
  return c.anime.get(animeId) || null;
}

/** Number of entries per animeId (search results show "sudah dicatat"). */
export async function countsByAnime() {
  const c = await load();
  const m = new Map();
  for (const e of c.entries.values()) m.set(e.animeId, (m.get(e.animeId) || 0) + 1);
  return m;
}

/** Years that have entries, newest first (diary year filter). */
export async function watchedYears() {
  const c = await load();
  return [...new Set([...c.entries.values()].map(e => Number(e.watchedOn.slice(0, 4))))].sort((a, b) => b - a);
}

/** Media formats of anime that have entries, in FORMAT_LABEL order, unknown formats last (diary format filter). */
export async function watchedFormats() {
  const c = await load();
  const present = new Set();
  for (const e of c.entries.values()) { const f = c.anime.get(e.animeId)?.format; if (f) present.add(f); }
  const order = Object.keys(FORMAT_LABEL);
  return [...present].sort((a, b) => ((order.indexOf(a) + 1) || 99) - ((order.indexOf(b) + 1) || 99) || (a < b ? -1 : 1));
}

/** Collection statistics, optionally for one watch year (F13, desain 05 stats()). */
export async function stats({ year = null } = {}) {
  const c = await load();
  return computeStats([...c.entries.values()], c.anime, { year });
}

/** Anime in the collection for a ranking, latest rating first (Langkah 11). */
export async function rankCandidates() {
  const c = await load();
  return candidates([...c.entries.values()]).map(x => ({ ...x, anime: c.anime.get(x.animeId) || null })).filter(x => x.anime);
}

/** Counts for the settings/health view. */
export async function counts() {
  const c = await load();
  return { anime: c.anime.size, entries: c.entries.size };
}
