// Entry detail (#/catatan/<id>) and anime page (#/anime/<id>) — F6, R6.
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import * as longReviews from '../longreviews.js';
import { cover } from './cover.js';
import { score, heart, toast, confirmDialog, formatDate, STATUS_LABEL } from './ui.js';

const anilistUrl = id => `https://anilist.co/anime/${encodeURIComponent(id)}`;

/**
 * Clamp the title so the text column is never taller than the cover; the full title shows on hover
 * (title attribute) only when it was cut.
 */
function fitHeroTitle(heroEl, coverEl, textEl, titleEl, full) {
  const fit = () => {
    if (!heroEl.isConnected) return;
    titleEl.style.removeProperty('-webkit-line-clamp');
    titleEl.classList.remove('is-clamped');
    const lineH = parseFloat(getComputedStyle(titleEl).lineHeight) || 34;
    const room = coverEl.offsetHeight - (textEl.offsetHeight - titleEl.offsetHeight);
    const lines = Math.max(1, Math.floor((room + 1) / lineH));
    const cut = titleEl.scrollHeight > lines * lineH + 1;
    if (cut) {
      titleEl.classList.add('is-clamped');
      titleEl.style.setProperty('-webkit-line-clamp', String(lines));
      titleEl.title = full;
      titleEl.tabIndex = 0;   // keyboard users can focus it to read the tooltip
    } else {
      titleEl.removeAttribute('title');
      titleEl.removeAttribute('tabindex');
    }
  };
  let lastW = -1;   // refit on width changes only; clamping changes the height and must not loop
  new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width);
    if (w !== lastW) { lastW = w; fit(); }
  }).observe(heroEl);
  coverEl.querySelector?.('img')?.addEventListener('load', fit);
}

function hero(a) {
  const sub = a.title.english && a.title.english.toLowerCase() !== a.title.romaji.toLowerCase() ? a.title.english : null;
  const coverEl = cover(a, { size: 'large', className: 'cover cover-lg' });
  const titleEl = h('h2', null, a.title.romaji);
  const textEl = h('div', { class: 'hero-text' },
    titleEl,
    sub && h('p', null, sub),
    h('p', null, [a.year, a.format, a.episodes && `${a.episodes} eps`, ...a.genres.slice(0, 3)].filter(Boolean).join(' · ')),
    h('a', { class: 'link-btn', href: anilistUrl(a.id), target: '_blank', rel: 'noopener noreferrer' }, 'AniList', icon('external')));
  const heroEl = h('div', { class: 'hero' }, coverEl, textEl);
  fitHeroTitle(heroEl, coverEl, textEl, titleEl, a.title.romaji);
  return heroEl;
}

function reviewBlock(e) {
  if (!e.review) return null;
  const text = h('p', { class: 'review-text' }, e.review);
  if (!e.spoiler) return h('div', { class: 'review' }, text);
  text.classList.add('blurred');
  text.setAttribute('aria-hidden', 'true');
  const reveal = h('button', { class: 'btn btn-ghost btn-small', type: 'button' }, 'Buka spoiler');
  reveal.addEventListener('click', () => { text.classList.remove('blurred'); text.removeAttribute('aria-hidden'); reveal.remove(); });
  return h('div', { class: 'review' }, reveal, text);
}

/** Delete with confirm, then toast with Urungkan (R6). */
async function deleteEntry(e) {
  if (!await confirmDialog({ title: 'Hapus catatan ini?', confirmLabel: 'Hapus', danger: true })) return;
  const { undo } = await entries.remove(e.id);
  location.replace(href('diary'));
  toast('Dihapus.', {
    actionLabel: 'Urungkan',
    onAction: async () => { const back = await undo(); location.hash = href('entryDetail', { entryId: back.id }); },
  });
}

const notFound = (err, action) => h('section', { class: 'empty' }, h('h2', null, 'Catatan tidak ada'), h('p', null, err.message), action);

export function entryDetailView({ entryId }) {
  const body = h('div', null);
  Promise.all([entries.get(entryId), longReviews.has(entryId).catch(() => false)]).then(([e, hasLong]) => {
    mount(body,
      hero(e.anime),
      h('div', { class: 'verdict' },
        score(e.rating, { size: 'lg' }),
        e.liked ? heart() : null,
        e.rewatch ? h('span', { title: 'Tonton ulang', role: 'img', 'aria-label': 'Tonton ulang' }, icon('rewatch')) : null,
        e.status !== 'completed' ? h('span', { class: 'tag' }, STATUS_LABEL[e.status]) : null,
        h('span', { class: 'when' }, formatDate(e.watchedOn))),
      reviewBlock(e),
      h('div', { class: 'actions' },
        h('a', { class: 'btn', href: href('story', { entryId: e.id }) }, icon('share'), 'Kartu Story'),
        h('a', { class: 'btn btn-ghost', href: href('longReview', { entryId: e.id }) }, icon('slides'), hasLong ? 'Lanjut menulis' : 'Ulasan panjang'),
        h('a', { class: 'link-btn', href: href('entryEdit', { entryId: e.id }) }, icon('edit'), 'Ubah'),
        h('button', { class: 'link-btn link-danger', type: 'button', onclick: () => deleteEntry(e).catch(err => toast(err.message)) }, icon('trash'), 'Hapus'),
        h('a', { class: 'link-btn', href: href('anime', { animeId: e.animeId }) }, 'Semua catatan')),
    );
  }).catch(err => mount(body, notFound(err, h('a', { class: 'btn', href: href('diary') }, 'Ke Diary'))));
  return { title: 'Catatan', back: true, body };
}

export function animeView({ animeId }) {
  const body = h('div', null);
  entries.listByAnime(animeId).then(({ anime, entries: list, avgRating }) => {
    mount(body,
      hero(anime),
      h('div', { class: 'verdict' },
        score(avgRating, { size: 'lg' }), avgRating != null ? h('span', { class: 'tag' }, 'rata-rata') : null,
        h('span', { class: 'when' }, `${list.length}× dicatat`)),
      h('ul', { class: 'entry-list' }, list.map(e => h('li', null,
        h('a', { class: 'entry-row', href: href('entryDetail', { entryId: e.id }) },
          h('span', { class: 'entry-date' }, formatDate(e.watchedOn)),
          score(e.rating),
          e.liked ? heart() : null,
          e.rewatch ? icon('rewatch') : null,
          e.status !== 'completed' ? h('span', { class: 'tag' }, STATUS_LABEL[e.status]) : null)))),
      h('div', { class: 'actions' }, h('a', { class: 'btn', href: href('entryNew', { animeId }) }, icon('plus'), 'Catat lagi')),
    );
  }).catch(err => mount(body, notFound(err, h('a', { class: 'btn', href: href('entryNew', { animeId }) }, 'Catat anime ini'))));
  return { title: 'Anime', back: true, body };
}
