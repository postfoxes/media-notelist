// Titles: one snapshot per anime, film or TV series season (F16, Langkah 12). Pure: no DOM, no IndexedDB.
// Key = source prefix + source id, so AniList and TMDB ids never collide (docs/implementation/step-12).
import { AppError, ErrorCode } from '../errors.js';

export const TITLE_KINDS = Object.freeze(['anime', 'film', 'series']);
export const KIND_LABEL = Object.freeze({ anime: 'Anime', film: 'Film', series: 'Series' });
export const SOURCES = Object.freeze(['anilist', 'tmdb', 'manual']);
export const TEXT_MAX = 500;

const ID_RES = [
  [/^anilist:([1-9]\d{0,8})$/, m => ({ source: 'anilist', kind: 'anime', sourceId: Number(m[1]), seasonNumber: null })],
  [/^tmdb-movie:([1-9]\d{0,8})$/, m => ({ source: 'tmdb', kind: 'film', sourceId: Number(m[1]), seasonNumber: null })],
  [/^tmdb-tv:([1-9]\d{0,8}):(\d{1,3})$/, m => ({ source: 'tmdb', kind: 'series', sourceId: Number(m[1]), seasonNumber: Number(m[2]) })],
  [/^manual:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/, () => ({ source: 'manual', kind: null, sourceId: null, seasonNumber: null })],
];

/** Pattern for a title id inside a route (keep in step with ID_RES). */
export const TITLE_ID_PATTERN = 'anilist:[1-9]\\d{0,8}|tmdb-movie:[1-9]\\d{0,8}|tmdb-tv:[1-9]\\d{0,8}:\\d{1,3}|manual:[0-9a-f-]{36}';

/**
 * What a title id says about its title, or null when it is not a valid id.
 * `kind` is null for manual titles (the snapshot carries it).
 */
export function parseTitleId(id) {
  if (typeof id !== 'string' || id.length > 60) return null;
  for (const [re, fn] of ID_RES) {
    const m = re.exec(id);
    if (m) return fn(m);
  }
  return null;
}

export const isTitleId = id => parseTitleId(id) !== null;

/** Title id of an AniList anime (also how v1–v4 animeIds map to v5). */
export const anilistId = n => `anilist:${n}`;

const str = (v, max = TEXT_MAX) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const int = v => (Number.isInteger(v) && v >= 0 && v < 1e9 ? v : null);
const hexColor = v => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : null);
const COVER_HOST = { anilist: /^https:\/\/s4\.anilist\.co\//, tmdb: /^https:\/\/image\.tmdb\.org\// };
const coverUrl = (v, source) => (typeof v === 'string' && v.length < 600 && COVER_HOST[source]?.test(v) ? v : null);

/**
 * Validate a title snapshot and copy only its known fields into new objects (S3: no prototype pollution).
 * Used for everything written to the `titles` store and read from backup files.
 * @throws {AppError} VALIDATION_FAILED with details.fields
 */
export function normalizeTitle(raw, now = Date.now()) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const t = r.title && typeof r.title === 'object' ? r.title : {};
  const c = r.cover && typeof r.cover === 'object' ? r.cover : {};
  const key = parseTitleId(r.id);
  const fields = {};
  if (!key) fields.id = 'kunci judul tidak valid';
  const kind = key?.kind ?? (TITLE_KINDS.includes(r.kind) ? r.kind : null);
  if (key && !kind) fields.kind = 'anime, film, atau series';
  if (key && key.kind && r.kind != null && r.kind !== key.kind) fields.kind = 'tidak cocok dengan kunci';
  const source = key?.source ?? null;
  const snap = {
    id: key ? r.id : null,
    kind,
    source,
    sourceId: key?.sourceId ?? null,
    title: { main: str(t.main), english: str(t.english), native: str(t.native) },
    seasonNumber: key?.source === 'tmdb' ? key.seasonNumber : (kind === 'series' ? int(r.seasonNumber) : null),
    year: int(r.year) && r.year >= 1870 && r.year <= 2200 ? r.year : null,
    season: ['WINTER', 'SPRING', 'SUMMER', 'FALL'].includes(r.season) ? r.season : null,
    format: str(r.format, 20),
    episodes: int(r.episodes),
    genres: Array.isArray(r.genres) ? r.genres.map(g => str(g, 40)).filter(Boolean).slice(0, 20) : [],
    cover: { medium: coverUrl(c.medium, source), large: coverUrl(c.large, source), color: hexColor(c.color) },
    fetchedAt: Number.isFinite(r.fetchedAt) ? r.fetchedAt : now,
  };
  if (!snap.title.main) fields.title = 'wajib judul';
  if (Object.keys(fields).length) throw new AppError(ErrorCode.VALIDATION_FAILED, 'Data judul tidak valid.', { fields });
  return snap;
}

/**
 * AniList media (already flattened: id, title {romaji, english, native}, year, season, format, episodes,
 * genres, cover {medium, large, color}) → title snapshot. Also converts v1–v4 anime snapshots (same shape).
 */
export function fromAniList(a, now = Date.now()) {
  const r = a && typeof a === 'object' ? a : {};
  const t = r.title && typeof r.title === 'object' ? r.title : {};
  return normalizeTitle({
    id: Number.isInteger(r.id) && r.id > 0 ? anilistId(r.id) : null,
    kind: 'anime',
    title: { main: t.romaji, english: t.english, native: t.native },
    year: r.year, season: r.season, format: r.format, episodes: r.episodes, genres: r.genres,
    cover: r.cover, fetchedAt: r.fetchedAt,
  }, now);
}

/** Name to show: the main title, plus the season for a TV series season ("Severance · Musim 2"). */
export function displayTitle(w) {
  const main = w?.title?.main || 'Tanpa judul';
  if (w?.kind === 'series' && Number.isInteger(w.seasonNumber)) return `${main} · ${w.seasonNumber === 0 ? 'Spesial' : `Musim ${w.seasonNumber}`}`;
  return main;
}

/** Where the title's data comes from, as a link for the title page, or null for manual titles. */
export function sourceLink(w) {
  const k = parseTitleId(w?.id);
  if (!k || k.source === 'manual') return null;
  if (k.source === 'anilist') return { label: 'AniList', url: `https://anilist.co/anime/${k.sourceId}` };
  if (k.kind === 'film') return { label: 'TMDB', url: `https://www.themoviedb.org/movie/${k.sourceId}` };
  return { label: 'TMDB', url: `https://www.themoviedb.org/tv/${k.sourceId}/season/${k.seasonNumber}` };
}
