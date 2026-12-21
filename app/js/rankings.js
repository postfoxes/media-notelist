// Lists module (F12, Langkah 11): the only writer of store `rankings` (one record per list).
// Anime snapshots stay while a list uses them, even without entries (R7).
import { tx, req } from './store.js';
import { AppError, ErrorCode } from './errors.js';
import { validateRanking, removedIds, normalizeKind, DEFAULT_TITLE, KINDS } from './logic/ranking.js';
import * as entries from './entries.js';

const listeners = new Set();
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const emit = () => { for (const fn of listeners) { try { fn(); } catch { /* a view's problem */ } } };

// Records saved by 1.2.0 carry kind 'podium' / 'top'; they read as ranked lists.
const norm = r => ({ ...r, kind: normalizeKind(r.kind) });

/** All lists, most recently changed first. */
export async function list() {
  const all = await tx(['rankings'], 'readonly', s => req(s.rankings.getAll()));
  return all.map(norm).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function get(id) {
  const r = await tx(['rankings'], 'readonly', s => req(s.rankings.get(id)));
  if (!r) throw new AppError(ErrorCode.RANKING_NOT_FOUND, undefined, { id });
  return norm(r);
}

/** New empty list. */
export async function create({ kind = 'ranked', title } = {}) {
  const data = validateRanking({ kind, title: title?.trim() ? title : DEFAULT_TITLE[kind] ?? 'List', items: [] });
  const now = Date.now();
  const rec = { id: crypto.randomUUID(), ...data, createdAt: now, updatedAt: now };
  await tx(['rankings'], 'readwrite', s => req(s.rankings.add(rec)));
  emit();
  return rec;
}

/** Delete title snapshots (and their cached credits) that no entry and no list uses any more (R7). Runs inside `s`. */
async function dropOrphans(s, ids) {
  if (!ids.length) return [];
  const rankings = await req(s.rankings.getAll());
  const ranked = new Set(rankings.flatMap(r => r.items));
  const dropped = [];
  for (const id of ids) {
    if (ranked.has(id)) continue;
    if ((await req(s.entries.index('byTitle').count(id))) > 0) continue;
    await req(s.titles.delete(id));
    await req(s.credits.delete(id));
    dropped.push(id);
  }
  return dropped;
}

/**
 * Save title / kind / items (autosave). Every titleId must have a stored snapshot.
 * @returns {Promise<object>} the stored ranking
 */
export async function save(id, patch) {
  let dropped = [];
  const rec = await tx(['rankings', 'titles', 'entries', 'credits'], 'readwrite', async s => {
    const cur = await req(s.rankings.get(id));
    if (!cur) throw new AppError(ErrorCode.RANKING_NOT_FOUND, undefined, { id });
    const data = validateRanking({ title: patch.title ?? cur.title, kind: patch.kind ?? cur.kind, items: patch.items ?? cur.items });
    for (const titleId of data.items) {
      if (!(await req(s.titles.get(titleId)))) throw new AppError(ErrorCode.TITLE_NOT_FOUND, undefined, { titleId });
    }
    const next = { ...cur, ...data, updatedAt: Date.now() };
    await req(s.rankings.put(next));
    dropped = await dropOrphans(s, removedIds(cur.items, data.items));
    return next;
  });
  if (dropped.length) entries.invalidate();
  emit();
  return rec;
}

/** Delete a ranking; returns undo (R6 style, same window as entries). */
export async function remove(id) {
  let dropped = [];
  const removed = await tx(['rankings', 'titles', 'entries', 'credits'], 'readwrite', async s => {
    const cur = await req(s.rankings.get(id));
    if (!cur) throw new AppError(ErrorCode.RANKING_NOT_FOUND, undefined, { id });
    const snapshots = await Promise.all(cur.items.map(a => req(s.titles.get(a))));
    await req(s.rankings.delete(id));
    dropped = await dropOrphans(s, cur.items);
    return { cur, titles: snapshots.filter(a => a && dropped.includes(a.id)) };
  });
  if (dropped.length) entries.invalidate();
  emit();
  const expiresAt = Date.now() + entries.UNDO_WINDOW_MS;
  let used = false;
  return {
    expiresAt,
    undo: async () => {
      if (used || Date.now() > expiresAt) throw new AppError(ErrorCode.RANKING_NOT_FOUND, 'Waktu untuk mengurungkan sudah habis.');
      used = true;
      await tx(['rankings', 'titles'], 'readwrite', async s => {
        for (const a of removed.titles) await req(s.titles.put(a));
        await req(s.rankings.put(removed.cur));
      });
      if (removed.titles.length) entries.invalidate();
      emit();
      return removed.cur;
    },
  };
}

export { KINDS };
