// "Pemain & kru" under the entry and title pages (Langkah 14). Text only through h()/textContent.
import { h, mount } from '../dom.js';
import { href } from '../router.js';
import * as credits from '../credits.js';
import { logError } from '../errorlog.js';
import { initials } from './cover.js';
import { crewGroups, isEmpty, CAST_PREVIEW } from '../logic/credits.js';

/** Round portrait, or the person's initials when there is no photo or it fails to load. */
function face(url, name, className = 'face') {
  const box = h('span', { class: className, 'aria-hidden': 'true' });
  const fallback = () => box.replaceChildren(h('span', { class: 'face-initials' }, initials(name)));
  if (!url) { fallback(); return box; }
  const img = h('img', { src: url, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', width: 64, height: 64 });
  img.addEventListener('error', fallback, { once: true });
  box.append(img);
  return box;
}

function person(p) {
  return h('li', { class: 'cast-card' },
    face(p.photo, p.name),
    h('span', { class: 'cast-name' }, p.name),
    p.role ? h('span', { class: 'cast-role' }, p.role) : null,
    p.voice ? h('span', { class: 'cast-voice' }, face(p.voice.photo, p.voice.name, 'face face-sm'), h('span', null, p.voice.name)) : null);
}

function castBlock(cast, anime) {
  if (!cast.length) return null;
  const listEl = h('ul', { class: 'cast-row', 'aria-label': anime ? 'Karakter' : 'Pemain' });
  const showAll = all => mount(listEl, ...(all ? cast : cast.slice(0, CAST_PREVIEW)).map(person));
  showAll(false);
  let more = null;
  if (cast.length > CAST_PREVIEW) {
    more = h('button', { class: 'link-btn', type: 'button', 'aria-expanded': 'false' }, `Lihat semua (${cast.length})`);
    more.addEventListener('click', () => {
      const open = more.getAttribute('aria-expanded') !== 'true';
      listEl.classList.toggle('is-grid', open);
      more.setAttribute('aria-expanded', String(open));
      more.textContent = open ? 'Tampilkan lebih sedikit' : `Lihat semua (${cast.length})`;
      showAll(open);
    });
  }
  return h('div', { class: 'cast' },
    h('h3', { class: 'credits-sub' }, anime ? 'Karakter & pengisi suara' : 'Pemain'),
    listEl, more);
}

function crewBlock(rec) {
  const rows = [
    ...(rec.studios?.length ? [{ job: 'Studio', names: rec.studios }] : []),
    ...crewGroups(rec.crew),
  ];
  if (!rows.length) return null;
  return h('div', { class: 'crew' },
    h('h3', { class: 'credits-sub' }, 'Kru'),
    h('dl', { class: 'crew-list' }, rows.map(r => h('div', { class: 'crew-row' }, h('dt', null, r.job), h('dd', null, r.names.join(', '))))));
}

function filled(rec) {
  if (isEmpty(rec)) return [h('p', { class: 'msg' }, 'Belum ada data pemain dan kru untuk judul ini.')];
  return [
    castBlock(rec.cast || [], rec.source === 'anilist'),
    crewBlock(rec),
    h('p', { class: 'credits-source' }, rec.source === 'anilist' ? 'Data dari AniList.' : 'Data dari TMDB.'),
  ];
}

/**
 * The section, filled in when the data arrives. Manual titles get nothing.
 * @param {object} work title snapshot
 */
export function creditsSection(work) {
  if (!work || work.source === 'manual') return null;
  const body = h('div', { class: 'credits-body', 'aria-live': 'polite' }, h('p', { class: 'msg' }, 'Memuat pemain dan kru…'));
  const section = h('section', { class: 'credits', 'aria-label': 'Pemain dan kru' },
    h('h2', { class: 'set-title' }, 'Pemain & kru'), body);
  const show = r => {
    if (r.state === 'ok') return mount(body, ...filled(r.data));
    if (r.state === 'offline') return mount(body, h('p', { class: 'msg' }, 'Pemain dan kru tampil saat online.'));
    if (r.state === 'noToken') {
      return mount(body, h('p', { class: 'msg' }, 'Pemain dan kru film dan series butuh token TMDB. ',
        h('a', { href: href('settings') }, 'Isi di Pengaturan')));
    }
    if (r.state === 'error') {
      const retry = h('button', { class: 'btn btn-ghost btn-small', type: 'button' }, 'Coba lagi');
      retry.addEventListener('click', () => { mount(body, h('p', { class: 'msg' }, 'Memuat pemain dan kru…')); run(); });
      return mount(body, h('p', { class: 'msg msg-error' }, r.error?.message || 'Pemain dan kru gagal dimuat.', retry));
    }
    return section.remove();
  };
  const run = () => credits.load(work.id, { onUpdate: data => show({ state: 'ok', data }) })
    .then(show)
    .catch(err => { logError(err, { where: 'credits.load' }); show({ state: 'error', error: err }); });
  run();
  return section;
}
