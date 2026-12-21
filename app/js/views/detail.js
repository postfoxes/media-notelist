// Entry detail (#/catatan/<id>) and anime page (#/anime/<id>) — F6, R6.
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import { ratingToStars } from '../logic/rules.js';
import { cover } from './cover.js';
import { stars, toast, confirmDialog, formatDate, STATUS_LABEL } from './ui.js';

const anilistUrl = id => `https://anilist.co/anime/${encodeURIComponent(id)}`;

function hero(a) {
  const sub = a.title.english && a.title.english !== a.title.romaji ? a.title.english : null;
  const hero = h('div', { class: 'hero' },
    cover(a, { size: 'large', className: 'cover cover-lg' }),
    h('div', { class: 'hero-text' },
      h('h2', null, a.title.romaji),
      sub && h('p', { class: 'result-sub' }, sub),
      a.title.native && h('p', { class: 'result-sub' }, a.title.native),
      h('p', { class: 'result-meta' }, [a.year, a.format, a.episodes && `${a.episodes} eps`].filter(Boolean).join(' · ')),
      a.genres.length ? h('p', { class: 'chips' }, a.genres.map(g => h('span', { class: 'chip' }, g))) : null,
      h('a', { class: 'link-ext', href: anilistUrl(a.id), target: '_blank', rel: 'noopener noreferrer' }, 'Lihat di AniList ', icon('external'))));
  if (a.cover.color) hero.style.setProperty('--tint', a.cover.color);
  return hero;
}

function reviewBlock(e) {
  if (!e.review) return h('p', { class: 'msg' }, 'Tanpa review.');
  const text = h('p', { class: 'review-text' }, e.review);
  if (!e.spoiler) return h('div', { class: 'review' }, text);
  text.classList.add('blurred');
  const reveal = h('button', { class: 'btn btn-ghost btn-small', type: 'button' }, 'Tampilkan spoiler');
  reveal.addEventListener('click', () => { text.classList.remove('blurred'); reveal.remove(); });
  return h('div', { class: 'review' }, h('p', { class: 'badge badge-warn' }, 'Mengandung spoiler'), text, reveal);
}

/** Delete with confirm, then toast with Urungkan (R6). */
async function deleteEntry(e) {
  const ok = await confirmDialog({
    title: 'Hapus catatan?',
    text: `Catatan ${e.anime.title.romaji} (${formatDate(e.watchedOn)}) akan dihapus. Kamu bisa mengurungkannya selama 5 detik.`,
    confirmLabel: 'Hapus', danger: true,
  });
  if (!ok) return;
  const { undo } = await entries.remove(e.id);
  location.replace(href('diary'));
  toast('Catatan dihapus.', {
    actionLabel: 'Urungkan',
    onAction: async () => { const back = await undo(); toast('Catatan dikembalikan.'); location.hash = href('entryDetail', { entryId: back.id }); },
  });
}

export function entryDetailView({ entryId }) {
  const body = h('div', null, h('p', { class: 'msg' }, 'Memuat catatan…'));
  entries.get(entryId).then(e => {
    const facts = h('dl', { class: 'facts' },
      h('div', null, h('dt', null, 'Rating'), h('dd', null, e.rating == null ? 'Tanpa rating' : [stars(e.rating, { size: 'md' }), h('span', { class: 'rating-num' }, String(ratingToStars(e.rating)).replace('.', ','))])),
      h('div', null, h('dt', null, 'Ditonton'), h('dd', null, formatDate(e.watchedOn))),
      h('div', null, h('dt', null, 'Status'), h('dd', null, STATUS_LABEL[e.status])),
      h('div', { class: 'facts-flags' },
        e.liked ? h('span', { class: 'flag flag-like' }, icon('heart'), 'Disukai') : null,
        e.rewatch ? h('span', { class: 'flag' }, icon('rewatch'), 'Tonton ulang') : null));
    mount(body,
      hero(e.anime),
      facts,
      h('section', { class: 'section' }, h('h3', null, 'Review'), reviewBlock(e)),
      h('div', { class: 'actions' },
        h('a', { class: 'btn', href: href('story', { entryId: e.id }) }, icon('share'), 'Kartu Story'),
        h('a', { class: 'btn btn-ghost', href: href('entryEdit', { entryId: e.id }) }, icon('edit'), 'Ubah'),
        h('button', { class: 'btn btn-ghost btn-danger-text', type: 'button', onclick: () => deleteEntry(e).catch(err => toast(err.message)) }, icon('trash'), 'Hapus')),
      h('a', { class: 'link-row', href: href('anime', { animeId: e.animeId }) }, 'Semua catatan anime ini →'),
    );
  }).catch(err => mount(body, h('section', { class: 'empty' }, h('h2', null, 'Catatan tidak ditemukan'), h('p', null, err.message), h('a', { class: 'btn', href: href('diary') }, 'Ke Diary'))));
  return { title: 'Catatan', back: true, body };
}

export function animeView({ animeId }) {
  const body = h('div', null, h('p', { class: 'msg' }, 'Memuat…'));
  entries.listByAnime(animeId).then(({ anime, entries: list, avgRating }) => {
    mount(body,
      hero(anime),
      h('dl', { class: 'facts' },
        h('div', null, h('dt', null, 'Rata-rata'), h('dd', null, avgRating == null ? 'Belum ada rating' : [stars(Math.round(avgRating), { size: 'md' }), h('span', { class: 'rating-num' }, String(Math.round(avgRating * 5) / 10).replace('.', ','))])),
        h('div', null, h('dt', null, 'Catatan'), h('dd', null, `${list.length}×`))),
      h('a', { class: 'btn', href: href('entryNew', { animeId }) }, icon('plus'), 'Catat lagi'),
      h('ul', { class: 'entry-list' }, list.map(e => h('li', null,
        h('a', { class: 'entry-row', href: href('entryDetail', { entryId: e.id }) },
          h('span', { class: 'entry-date' }, formatDate(e.watchedOn)),
          stars(e.rating),
          e.liked ? h('span', { class: 'flag-like' }, icon('heart')) : null,
          e.rewatch ? icon('rewatch') : null,
          h('span', { class: 'entry-status' }, STATUS_LABEL[e.status]))))),
    );
  }).catch(err => mount(body, h('section', { class: 'empty' }, h('h2', null, 'Belum ada catatan'), h('p', null, err.message), h('a', { class: 'btn', href: href('entryNew', { animeId }) }, 'Catat anime ini'))));
  return { title: 'Anime', back: true, body };
}
