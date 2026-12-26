// Public blog (F17, Langkah 15): which data of an entry goes public, and the static pages made from it.
// Pure: no DOM, no network. Every value is escaped by esc() before it enters HTML; the pages carry no
// script at all and a CSP that allows none (the blog shares its origin with the app on github.io).
import { AppError, ErrorCode } from '../errors.js';
import { displayTitle, sourceLink } from './titles.js';
import { metaLine, cardFileName, clipQuote } from './card.js';
import { formatRating, isIsoDate, watchModeFor, RATING_MIN, RATING_MAX, REVIEW_MAX } from './rules.js';

export const BLOG_FORMAT = 'cinescope-blog';
export const BLOG_VERSION = 1;
/** Raise when the pages or the stylesheet change: the next publish then rewrites every page. */
export const TEMPLATE = 1;
export const DATA_FILE = 'reviews.json';
export const FONT_FILE = 'archivo.woff2';
export const BLOG_TITLE_MAX = 60;
export const POSTS_MAX = 5000;

const ID_RE = /^[A-Za-z0-9-]{1,64}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COVER_RE = /^https:\/\/(?:s4\.anilist\.co|image\.tmdb\.org)\/[^\s"'<>]{1,500}$/;
const LINK_RE = /^https:\/\/(?:anilist\.co|www\.themoviedb\.org)\/[^\s"'<>]{1,200}$/;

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

/** The public part of an entry. Nothing else of the diary is ever sent. */
export function postFromEntry(entry) {
  const w = entry.work;
  const cover = w.cover?.large || w.cover?.medium || null;
  return {
    id: entry.id,
    title: displayTitle(w),
    sub: w.title.english && w.title.english.toLowerCase() !== w.title.main.toLowerCase() ? w.title.english : null,
    meta: metaLine(w).replace(/\s+/g, ' '),
    cover: COVER_RE.test(cover || '') ? cover : null,
    link: sourceLink(w)?.url || null,
    rating: entry.rating ?? null,
    liked: Boolean(entry.liked),
    rewatch: Boolean(entry.rewatch),
    watchMode: watchModeFor(w, entry.watchMode),
    status: entry.status,
    watchedOn: entry.watchedOn,
    review: entry.review,
    spoiler: Boolean(entry.spoiler),
  };
}

/** Short fingerprint of what the user wrote, to tell whether the blog is behind the diary. */
export function postKey(p) {
  const s = JSON.stringify([p.title, p.rating, p.liked, p.rewatch, p.watchMode, p.status, p.watchedOn, p.review, p.spoiler]);
  let x = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return `${s.length.toString(36)}-${x.toString(36)}`;
}

/** Page name, kept for good once published so shared links keep working. */
export function slugFor(post) {
  let name = cardFileName(post.title).slice('cinescope-'.length, -'.png'.length);
  if (name.length >= 39) name = name.replace(/-[^-]*$/, '');   // cut off: drop the half word
  return `${name}-${post.id.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8)}`;
}

const text = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const stamp = v => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v.slice(0, 40) : null);

function cleanPost(r) {
  if (!r || typeof r !== 'object' || !ID_RE.test(r.id) || !SLUG_RE.test(r.slug) || r.slug.length > 80) return null;
  if (!text(r.title, 600) || !text(r.review, REVIEW_MAX) || !isIsoDate(r.watchedOn)) return null;
  const publishedAt = stamp(r.publishedAt);
  if (!publishedAt) return null;
  return {
    id: r.id, slug: r.slug, title: text(r.title, 600), sub: text(r.sub, 500), meta: text(r.meta, 200) || '',
    cover: COVER_RE.test(r.cover || '') ? r.cover : null,
    link: LINK_RE.test(r.link || '') ? r.link : null,
    rating: Number.isInteger(r.rating) && r.rating >= RATING_MIN && r.rating <= RATING_MAX ? r.rating : null,
    liked: r.liked === true, rewatch: r.rewatch === true,
    watchMode: ['binge', 'live'].includes(r.watchMode) ? r.watchMode : null,
    status: ['completed', 'watching', 'dropped'].includes(r.status) ? r.status : 'completed',
    watchedOn: r.watchedOn, review: text(r.review, REVIEW_MAX), spoiler: r.spoiler === true,
    publishedAt, updatedAt: stamp(r.updatedAt) || publishedAt,
  };
}

/**
 * Read reviews.json of an existing blog. A file that is not ours, is newer than this app, or has a post
 * that cannot be read stops the publish: writing on would silently drop what is there.
 * @throws {AppError} BLOG_REPO_UNUSABLE
 */
export function parseSite(json) {
  const bad = msg => new AppError(ErrorCode.BLOG_REPO_UNUSABLE, msg);
  let r;
  try { r = JSON.parse(json); } catch { throw bad('File reviews.json di repo blog rusak.'); }
  if (r?.format !== BLOG_FORMAT || !Array.isArray(r.posts)) throw bad('File reviews.json di repo ini bukan milik Cinescope.');
  if (!Number.isInteger(r.version) || r.version > BLOG_VERSION) throw bad('Blog ini dibuat versi app yang lebih baru. Perbarui app dulu.');
  const posts = r.posts.map(cleanPost);
  if (posts.includes(null) || new Set(posts.map(p => p.slug)).size !== posts.length) throw bad('Ada review di reviews.json yang tidak bisa dibaca. Blog tidak diubah.');
  return { template: r.template, title: text(r.title, BLOG_TITLE_MAX) || '', author: text(r.author, 60) || '', posts };
}

// A new repository may hold these; anything else means the repository is used for something.
const HARMLESS = /^(readme(\.md|\.txt)?|license(\.md|\.txt)?|\.gitignore|\.gitattributes|\.nojekyll|cname)$/i;

/** Names in the repository root that show it is not an empty or Cinescope blog repository. */
export function foreignFiles(names) {
  return names.includes(DATA_FILE) ? [] : names.filter(n => !HARMLESS.test(n));
}

/** Add or replace a post. The page name and the first publish date stay. */
export function withPost(site, post, now) {
  const old = site.posts.find(p => p.id === post.id);
  const next = { ...post, slug: old?.slug || slugFor(post), publishedAt: old?.publishedAt || now, updatedAt: now };
  const rest = site.posts.filter(p => p.id !== post.id);
  if (rest.length >= POSTS_MAX) throw new AppError(ErrorCode.VALIDATION_FAILED, `Blog menampung paling banyak ${POSTS_MAX} review.`);
  return { ...site, posts: [...rest, next].sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : a.publishedAt > b.publishedAt ? -1 : 0)) };
}

export const withoutPost = (site, id) => ({ ...site, posts: site.posts.filter(p => p.id !== id) });

/**
 * Files to write and delete to go from `before` (null = no blog yet) to `after`.
 * @returns {{ write: { path: string, content: string }[], remove: string[] }}
 */
export function planFiles(before, after, base) {
  const full = !before || before.template !== TEMPLATE || before.title !== after.title || before.author !== after.author;
  const old = new Map((before?.posts || []).map(p => [p.id, p]));
  const same = p => JSON.stringify(cleanPost(p));   // one key order, whatever the source
  const keep = new Set(after.posts.map(p => p.slug));
  const write = [
    { path: DATA_FILE, content: `${JSON.stringify({ format: BLOG_FORMAT, version: BLOG_VERSION, template: TEMPLATE, title: after.title, author: after.author, posts: after.posts }, null, 1)}\n` },
    { path: 'index.html', content: indexPage(after, base) },
  ];
  if (full) write.push({ path: 'style.css', content: CSS }, { path: '.nojekyll', content: '\n' });
  for (const p of after.posts) {
    if (full || same(old.get(p.id)) !== same(p)) write.push({ path: `r/${p.slug}/index.html`, content: postPage(p, after, base) });
  }
  return { write, remove: (before?.posts || []).filter(p => !keep.has(p.slug)).map(p => `r/${p.slug}/index.html`) };
}

// ---------- pages ----------

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const longDate = iso => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const STATUS = { watching: 'Lagi ditonton', dropped: 'Tidak dilanjutkan' };
const MODE = { binge: 'Binge', live: 'Mengikuti saat tayang' };
const SPOILER = 'Review ini berisi spoiler.';

const CSP = "default-src 'none'; img-src https://s4.anilist.co https://image.tmdb.org; style-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'";

function page({ root, title, description, url, image, type, body }) {
  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
${image ? `<meta property="og:image" content="${esc(image)}">\n` : ''}<link rel="stylesheet" href="${root}style.css">
</head>
<body>
${body}
</body>
</html>
`;
}

const bar = (site, root, heading) => {
  const link = `<a href="${root || './'}">${esc(site.title)}</a>`;
  return `<header class="bar">${heading ? `<h1>${link}</h1>` : `<p>${link}</p>`}</header>`;
};
const foot = '<footer><p>Dibuat dengan Cinescope. Gambar dan data judul dari <a href="https://anilist.co">AniList</a> dan <a href="https://www.themoviedb.org">TMDB</a>. This product uses the TMDB API but is not endorsed or certified by TMDB.</p></footer>';
const coverHtml = p => (p.cover
  ? `<img class="cover" src="${esc(p.cover)}" alt="" width="230" height="326" loading="lazy">`
  : `<span class="cover blank" aria-hidden="true">${esc(p.title.slice(0, 1))}</span>`);
const scoreHtml = p => (p.rating == null ? '' : `<span class="score"><b>${formatRating(p.rating)}</b><small>/10</small></span>`)
  + (p.liked ? '<span class="heart" role="img" aria-label="Disukai">♥</span>' : '');
const facts = p => [STATUS[p.status], p.rewatch && 'Tonton ulang', MODE[p.watchMode], `Ditonton ${longDate(p.watchedOn)}`].filter(Boolean).join(' · ');

function paragraphs(review) {
  return review.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean)
    .map(s => `<p>${esc(s).replace(/\n/g, '<br>')}</p>`).join('\n');
}

export function indexPage(site, base) {
  const n = site.posts.length;
  const items = site.posts.map(p => `<li><a href="r/${p.slug}/">
${coverHtml(p)}
<div>
<h2>${esc(p.title)}</h2>
<p class="meta">${esc(p.meta)}</p>
<p class="verdict">${scoreHtml(p)}</p>
<p class="excerpt">${esc(p.spoiler ? SPOILER : clipQuote(p.review, 220))}</p>
</div>
</a></li>`).join('\n');
  return page({
    root: '', title: site.title, type: 'website', url: base, image: site.posts.find(p => p.cover)?.cover,
    description: `${n} review film, series, dan anime${site.author ? ` oleh ${site.author}` : ''}.`,
    body: `${bar(site, '', true)}
<main>
<p class="lead">${site.author ? `Oleh ${esc(site.author)} · ` : ''}${n} review</p>
${n ? `<ul class="posts">\n${items}\n</ul>` : '<p>Belum ada review.</p>'}
</main>
${foot}`,
  });
}

export function postPage(p, site, base) {
  const text = paragraphs(p.review);
  return page({
    root: '../../', type: 'article', url: `${base}r/${p.slug}/`, image: p.cover,
    title: `${p.title}${p.rating == null ? '' : ` · ${formatRating(p.rating)}/10`}`,
    description: p.spoiler ? SPOILER : clipQuote(p.review, 180),
    body: `${bar(site, '../../', false)}
<main>
<article>
<div class="hero">
${coverHtml(p)}
<div>
<h1>${esc(p.title)}</h1>
${p.sub ? `<p class="sub">${esc(p.sub)}</p>\n` : ''}<p class="meta">${esc(p.meta)}</p>
<p class="verdict big">${scoreHtml(p)}</p>
</div>
</div>
<p class="facts">${esc(facts(p))}</p>
${p.spoiler ? `<details class="review"><summary>${SPOILER} Buka</summary>\n${text}\n</details>` : `<div class="review">\n${text}\n</div>`}
<p class="facts">${site.author ? `Ditulis ${esc(site.author)}. ` : ''}${p.link ? `<a href="${esc(p.link)}">Tentang judul ini</a>` : ''}</p>
</article>
<p><a class="back" href="../../">← Semua review</a></p>
</main>
${foot}`,
  });
}

export const CSS = `@font-face { font-family: "Archivo"; src: url("${FONT_FILE}") format("woff2"); font-weight: 400 900; font-stretch: 100% 125%; font-display: swap; }
:root { color-scheme: light dark; --screen: light-dark(#e4e6e8, #1b1d20); --ink: light-dark(#131417, #eceef0); --mute: light-dark(#565b63, #9aa0a8); --rule: light-dark(#c3c7cc, #33363b); --field: light-dark(#d6d9dc, #26292d); --lamp: #f2b33d; --curtain: light-dark(#b3261e, #e5483e); }
* { box-sizing: border-box; min-width: 0; }
body { margin: 0; background: var(--screen); color: var(--ink); font: 400 17px/1.6 "Archivo", system-ui, sans-serif; overflow-wrap: anywhere; }
a { color: inherit; }
:focus-visible { outline: 2px solid var(--lamp); outline-offset: 3px; }
.bar { background: #0c0d0f; color: #e9eaec; padding: 18px 20px; }
.bar h1, .bar p { margin: 0 auto; max-width: 720px; font-stretch: 125%; font-weight: 800; font-size: 18px; line-height: 1.3; }
.bar a { text-decoration: none; }
main { max-width: 760px; margin: 0 auto; padding: 28px 20px 40px; }
h1, h2 { margin: 0; font-stretch: 125%; font-weight: 800; line-height: 1.12; text-wrap: balance; }
.lead, .facts, .meta, .sub { color: var(--mute); }
.lead { margin: 0 0 20px; }
.posts { list-style: none; margin: 0; padding: 0; border-top: 2px solid var(--ink); }
.posts li { border-bottom: 1px solid var(--rule); }
.posts a { display: grid; grid-template-columns: 92px 1fr; gap: 18px; padding: 20px 0; text-decoration: none; }
.posts h2 { font-size: 20px; }
.posts a:hover h2 { text-decoration: underline; text-underline-offset: 3px; }
.posts p { margin: 6px 0 0; }
.cover { display: block; width: 100%; height: auto; aspect-ratio: 230 / 326; object-fit: cover; border-radius: 4px; background: var(--field); }
.blank { display: grid; place-items: center; font-stretch: 125%; font-weight: 800; font-size: 34px; color: var(--mute); }
.meta { font-size: 13px; }
.excerpt { font-size: 16px; line-height: 1.5; }
.verdict { display: flex; align-items: baseline; gap: 10px; }
.verdict:empty { display: none; }
.score b { font-stretch: 125%; font-weight: 800; font-size: 22px; letter-spacing: -0.02em; }
.score small { color: var(--mute); font-size: 13px; margin-left: 3px; }
.heart { color: var(--curtain); font-size: 20px; line-height: 1; }
.hero { display: grid; grid-template-columns: clamp(96px, 28vw, 200px) 1fr; gap: clamp(16px, 4vw, 24px); align-items: end; padding-bottom: 20px; border-bottom: 2px solid var(--ink); }
.hero h1 { font-size: clamp(20px, 5.2vw, 38px); }
.hero p { margin: 8px 0 0; }
.big .score b { font-size: clamp(40px, 11vw, 64px); line-height: 1; }
.big .heart { font-size: 30px; }
.facts { font-size: 14px; }
.review { margin: 24px 0; font-size: 18px; max-width: 62ch; }
.review p { margin: 0 0 1em; }
summary { cursor: pointer; padding: 12px 16px; margin-bottom: 16px; background: var(--field); border-radius: 4px; font-weight: 600; font-size: 16px; }
.back { font-weight: 600; }
footer { max-width: 760px; margin: 0 auto; padding: 20px; border-top: 1px solid var(--rule); color: var(--mute); font-size: 13px; }
`;
