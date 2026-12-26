// Public blog (F17, Langkah 15 and 16): which data of the diary goes public, and the two data files it goes into.
// Cinescope only sends data; the blog app makes the pages and owns everything outside cinescope/.
// The format is the contract in the blog app's docs/kontrak-data-cinescope.md. Pure: no DOM, no network.
import { AppError, ErrorCode } from '../errors.js';
import { displayTitle, sourceLink, parseTitleId, TITLE_KINDS } from './titles.js';
import { metaLine, cardFileName } from './card.js';
import { rankingFileName, KINDS, LIST_TITLE_MAX, LIST_MAX } from './ranking.js';
import { isIsoDate, watchModeFor, RATING_MIN, RATING_MAX, REVIEW_MAX, STATUSES, WATCH_MODES } from './rules.js';

/** The only two files Cinescope writes. `key` is the array that holds the records. */
export const REVIEWS = Object.freeze({ path: 'cinescope/reviews.json', format: 'cinescope-blog', version: 2, key: 'posts', max: 5000 });
export const LISTS = Object.freeze({ path: 'cinescope/lists.json', format: 'cinescope-lists', version: 1, key: 'lists', max: 500 });
/** Written by the blog app only; read here to recognise the repository. */
export const SITE_FILE = 'blog/site.json';

const ID_RE = /^[A-Za-z0-9-]{1,64}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COVER_RE = /^https:\/\/(?:s4\.anilist\.co|image\.tmdb\.org)\/[^\s"'<>\\]{1,500}$/;
const LINK_RE = /^https:\/\/(?:anilist\.co|www\.themoviedb\.org)\/[^\s"'<>\\]{1,200}$/;
const STAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;

/** "owner/name" or a github.com address → { owner, name }, or null. */
export function parseRepo(text) {
  const s = String(text ?? '').trim().replace(/^https:\/\/github\.com\//i, '').replace(/\/+$/, '').replace(/\.git$/i, '');
  const m = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})$/.exec(s);
  return m && !/^\.+$/.test(m[2]) ? { owner: m[1], name: m[2] } : null;
}

/** Address of the repository's GitHub Pages site, ending in "/". */
export function siteUrl({ owner, name }) {
  const host = `${owner.toLowerCase()}.github.io`;
  return name.toLowerCase() === host ? `https://${host}/` : `https://${host}/${name}/`;
}

/** Fine-grained tokens only: they can be limited to the blog repository. */
export const isGithubToken = t => /^github_pat_[A-Za-z0-9_]{20,250}$/.test(String(t ?? '').trim());

/** Name and noreply address for commits, so GitHub never falls back to the account's real address. Null when unusable. */
export function identityOf(user) {
  if (!Number.isInteger(user?.id) || user.id < 1 || !/^[A-Za-z0-9_-]{1,64}$/.test(user.login ?? '')) return null;
  return { name: user.login, email: `${user.id}+${user.login}@users.noreply.github.com` };
}

// ---------- from the diary to public data ----------

/** Text as the blog accepts it: no control characters, no outer spaces, at most `max` characters. */
const clean = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max).trim();

/** The public part of a title snapshot. */
function publicTitle(w) {
  const { main, english } = w.title;
  const cover = w.cover?.large || w.cover?.medium || '';
  return {
    titleId: w.id,
    kind: w.kind,
    title: clean(displayTitle(w), 600),
    sub: (english && english.toLowerCase() !== main.toLowerCase() && clean(english, 500)) || null,
    meta: clean(metaLine(w).replace(/\s+/g, ' '), 200),
    cover: COVER_RE.test(cover) ? cover : null,
    link: sourceLink(w)?.url || null,
  };
}

/** The public part of an entry. Nothing else of the diary is ever sent. */
export const postFromEntry = entry => ({
  id: entry.id,
  ...publicTitle(entry.work),
  rating: entry.rating ?? null,
  liked: Boolean(entry.liked),
  rewatch: Boolean(entry.rewatch),
  watchMode: watchModeFor(entry.work, entry.watchMode),
  status: entry.status,
  watchedOn: entry.watchedOn,
  review: clean(entry.review, REVIEW_MAX),
  spoiler: Boolean(entry.spoiler),
});

/**
 * The public part of a list. Ratings may come from entries whose review is private, so with `showRatings`
 * off the items carry no `rating` field at all: the file is public, hiding it on the page would not do.
 * @param {{ id: string, title: string, kind: string, items: string[] }} list
 * @param {Map<string, object>} titleById
 * @param {Map<string, number|null>} ratingById
 */
export function listFromRanking(list, titleById, ratingById, showRatings = false) {
  const show = showRatings === true;
  return {
    id: list.id,
    title: clean(list.title, LIST_TITLE_MAX),
    kind: list.kind,
    showRatings: show,
    items: list.items.map(id => {
      const work = titleById.get(id);
      if (!work) throw new AppError(ErrorCode.TITLE_NOT_FOUND, undefined, { titleId: id });
      return show ? { ...publicTitle(work), rating: ratingById.get(id) ?? null } : publicTitle(work);
    }),
  };
}

/** How many ratings in a list come from an entry whose review is not on the blog. */
export function privateRatings(items, sourceById, isPublished) {
  return items.filter(id => { const c = sourceById.get(id); return c?.rating != null && !isPublished(c.entryId); }).length;
}

function hash(value) {
  const s = JSON.stringify(value);
  let x = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return `${s.length.toString(36)}-${x.toString(36)}`;
}

/** Short fingerprints of what the user decided, to tell whether the blog is behind the app. */
export const postKey = p => hash([p.title, p.kind, p.rating, p.liked, p.rewatch, p.watchMode, p.status, p.watchedOn, p.review, p.spoiler]);
export const listKey = l => hash([l.title, l.kind, l.showRatings, l.items.map(x => [x.titleId, x.title, x.kind, l.showRatings ? x.rating : null])]);

// ---------- the data files ----------

const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v, max, empty = false) => typeof v === 'string' && v.length <= max && (empty || clean(v, max) !== '');
const isRating = v => v === null || (Number.isInteger(v) && v >= RATING_MIN && v <= RATING_MAX);
const isStamp = v => typeof v === 'string' && STAMP_RE.test(v) && !Number.isNaN(Date.parse(v));
const matches = (re, v) => typeof v === 'string' && re.test(v);
const isBool = v => typeof v === 'boolean';
const unique = (items, key) => new Set(items.map(x => x[key])).size === items.length;

function isPublicTitle(r) {
  const key = parseTitleId(r.titleId);
  return Boolean(key) && TITLE_KINDS.includes(r.kind) && (!key.kind || key.kind === r.kind)
    && isText(r.title, 600) && (r.sub === null || isText(r.sub, 500)) && isText(r.meta, 200, true)
    && (r.cover === null || matches(COVER_RE, r.cover)) && (r.link === null || matches(LINK_RE, r.link));
}
const isRecord = r => isObject(r) && matches(ID_RE, r.id) && matches(SLUG_RE, r.slug) && r.slug.length <= 80
  && isStamp(r.publishedAt) && isStamp(r.updatedAt);
const isPost = r => isRecord(r) && isPublicTitle(r) && isRating(r.rating) && isBool(r.liked) && isBool(r.rewatch) && isBool(r.spoiler)
  && (r.watchMode === null || WATCH_MODES.includes(r.watchMode)) && STATUSES.includes(r.status) && isIsoDate(r.watchedOn) && isText(r.review, REVIEW_MAX);
const isList = r => isRecord(r) && isText(r.title, LIST_TITLE_MAX) && KINDS.includes(r.kind) && isBool(r.showRatings)
  && Array.isArray(r.items) && r.items.length >= 1 && r.items.length <= LIST_MAX
  && r.items.every(x => isObject(x) && isPublicTitle(x) && (r.showRatings ? isRating(x.rating) : !Object.hasOwn(x, 'rating')))
  && unique(r.items, 'titleId');

/** Does the blog accept these records? One bad record makes it refuse the whole file. */
function accepted(type, records) {
  return records.length <= type.max && records.every(type === REVIEWS ? isPost : isList) && unique(records, 'id') && unique(records, 'slug');
}

const unusable = msg => new AppError(ErrorCode.BLOG_REPO_UNUSABLE, msg);

/**
 * Read one of our files; null (no file yet) gives an empty one. A file that is not ours, is newer than this app,
 * or has a record that cannot be read stops the action: writing on would silently drop what is there.
 * Records are kept as they are, including fields this version does not know.
 * @throws {AppError} BLOG_REPO_UNUSABLE
 */
export function parseData(type, json) {
  if (json == null) return { format: type.format, version: type.version, [type.key]: [] };
  let r;
  try { r = JSON.parse(json); } catch { throw unusable(`File ${type.path} di repo blog rusak. Blog tidak diubah.`); }
  if (r?.format !== type.format || !Array.isArray(r[type.key])) throw unusable(`File ${type.path} di repo ini bukan milik Cinescope.`);
  if (Number.isInteger(r.version) && r.version > type.version) throw unusable('Blog ini dibuat versi app yang lebih baru. Perbarui app dulu.');
  if (r.version !== type.version || !accepted(type, r[type.key])) throw unusable(`Ada data di ${type.path} yang tidak bisa dibaca. Blog tidak diubah.`);
  return r;
}

/** Text of a data file. Checked first with the rules of the blog, so nothing it would refuse is ever sent. */
export function serializeData(type, data) {
  if (!accepted(type, data[type.key])) throw new AppError(ErrorCode.VALIDATION_FAILED, 'Data ini tidak bisa diterbitkan. Blog tidak diubah.');
  return `${JSON.stringify(data, null, 1)}\n`;
}

/**
 * Read blog/site.json, which shows that the blog app prepared this repository.
 * @returns {{ title: string, author: string, hidden: { reviews: Set<string>, lists: Set<string> } }}
 * @throws {AppError} BLOG_REPO_UNUSABLE
 */
export function parseSite(json) {
  let r = null;
  try { r = JSON.parse(json); } catch { /* same answer as a missing file */ }
  if (r?.format !== 'blog-site') throw unusable('Repo ini belum disiapkan oleh app blog.');
  const hidden = type => new Set((Array.isArray(r.hidden) ? r.hidden : []).filter(x => x?.type === type && typeof x.id === 'string').map(x => x.id));
  return { title: clean(r.title, 60), author: clean(r.author, 40), hidden: { reviews: hidden('review'), lists: hidden('list') } };
}

/** Page name, kept for good once published so shared links keep working. */
export function slugFor(type, record, taken = new Set()) {
  let name = type === LISTS ? rankingFileName(record.title).slice('cinescope-list-'.length, -'.png'.length) : cardFileName(record.title).slice('cinescope-'.length, -'.png'.length);
  if (name.length >= 39) name = name.replace(/-[^-]*$/, '');   // cut off: drop the half word
  const id = record.id.toLowerCase().replace(/[^a-z0-9]/g, '');
  const short = `${name}-${id.slice(0, 8)}`;
  return taken.has(short) ? `${name}-${id.slice(0, 32)}` : short;
}

/** Add or replace a record. The page name, the first publish date and unknown fields stay. */
export function withRecord(type, data, record, now) {
  const all = data[type.key];
  const old = all.find(x => x.id === record.id);
  const rest = all.filter(x => x.id !== record.id);
  if (rest.length >= type.max) throw new AppError(ErrorCode.VALIDATION_FAILED, `Blog menampung paling banyak ${type.max} ${type === LISTS ? 'List' : 'review'}.`);
  const next = {
    ...old, ...record,
    slug: old?.slug || slugFor(type, record, new Set(rest.map(x => x.slug))),
    publishedAt: old?.publishedAt || now, updatedAt: now,
  };
  if (type === LISTS && old) {
    const before = new Map(old.items.map(x => [x.titleId, x]));
    next.items = record.items.map(x => {
      const { rating, ...kept } = before.get(x.titleId) || {};   // a rating sent earlier never comes along by itself
      return { ...kept, ...x };
    });
  }
  return { ...data, [type.key]: [next, ...rest] };
}

export const withoutRecord = (type, data, id) => ({ ...data, [type.key]: data[type.key].filter(x => x.id !== id) });
