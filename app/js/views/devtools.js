// TEMPORARY developer panel for step 02 (docs/implementation/step-02-data-layer.md).
// Lets the user verify the data layer before real screens exist. Removed in step 06.
import { h, mount } from '../dom.js';
import * as entries from '../entries.js';
import { ratingToStars } from '../logic/rules.js';

// Real AniList metadata so later steps can reuse these samples.
const SAMPLES = [
  { id: 154587, title: { romaji: 'Sousou no Frieren', english: 'Frieren: Beyond Journey’s End', native: '葬送のフリーレン' }, year: 2023, season: 'FALL', format: 'TV', episodes: 28, genres: ['Adventure', 'Drama', 'Fantasy'], cover: { medium: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx154587-qQTzQnEJJ3oB.jpg', large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-qQTzQnEJJ3oB.jpg', color: '#bbf1a1' } },
  { id: 16498, title: { romaji: 'Shingeki no Kyojin', english: 'Attack on Titan', native: '進撃の巨人' }, year: 2013, season: 'SPRING', format: 'TV', episodes: 25, genres: ['Action', 'Drama', 'Fantasy', 'Mystery'], cover: { medium: null, large: null, color: '#e4a15d' } },
  { id: 1535, title: { romaji: 'Death Note', english: 'Death Note', native: 'デスノート' }, year: 2006, season: 'FALL', format: 'TV', episodes: 37, genres: ['Mystery', 'Psychological', 'Supernatural', 'Thriller'], cover: { medium: null, large: null, color: '#e45d5d' } },
];
const REVIEWS = ['', 'Pelan tapi menghangatkan hati.', 'Plot twist di episode akhir bikin merinding!', 'Animasinya juara, ceritanya agak lambat di tengah.'];

const pick = arr => arr[Math.floor(Math.random() * arr.length)];

export function devtoolsSection() {
  const status = h('p', { class: 'dev-status', role: 'status' });
  const list = h('ol', { class: 'dev-list' });
  const count = h('p', { class: 'dev-count' });

  async function refresh() {
    try {
      const c = await entries.counts();
      count.textContent = `${c.entries} catatan · ${c.anime} anime tersimpan di IndexedDB`;
      const page = await entries.listDiary({ limit: 5 });
      mount(list, page.items.map(e => h('li', null,
        h('b', null, e.anime?.title.romaji || `#${e.animeId}`),
        ` — ${e.watchedOn} · ${e.rating == null ? 'tanpa rating' : `${ratingToStars(e.rating)}★`} · ${e.status}`,
        e.rewatch ? ' · tonton ulang' : '',
        e.review ? ` · “${e.review}”` : '',
      )));
    } catch (err) {
      status.textContent = `Error ${err.code || ''}: ${err.message}`;
    }
  }

  async function addSample() {
    try {
      const anime = { ...pick(SAMPLES), fetchedAt: Date.now() };
      const review = pick(REVIEWS);
      const e = await entries.create({
        rating: Math.random() < 0.15 ? null : 1 + Math.floor(Math.random() * 10),
        status: pick(['completed', 'completed', 'watching', 'dropped']),
        liked: Math.random() < 0.4,
        review, spoiler: review !== '' && Math.random() < 0.3,
      }, anime);
      status.textContent = `Ditambahkan: ${e.anime.title.romaji}${e.rewatch ? ' (otomatis ditandai tonton ulang)' : ''}.`;
    } catch (err) {
      status.textContent = `Error ${err.code || ''}: ${err.message}`;
    }
  }

  async function removeLatest() {
    try {
      const { items } = await entries.listDiary({ limit: 1 });
      if (!items.length) { status.textContent = 'Belum ada catatan untuk dihapus.'; return; }
      const { undo } = await entries.remove(items[0].id);
      const undoBtn = h('button', { class: 'btn btn-small', type: 'button', onclick: async () => {
        try { await undo(); status.textContent = 'Penghapusan diurungkan.'; } catch (err) { status.textContent = err.message; }
      } }, 'Urungkan');
      mount(status, `Dihapus: ${items[0].anime?.title.romaji}. `, undoBtn);
      setTimeout(() => undoBtn.remove(), 5000);
    } catch (err) {
      status.textContent = `Error ${err.code || ''}: ${err.message}`;
    }
  }

  async function tryInvalid() {
    try {
      await entries.create({ rating: 11, status: 'selesai', watchedOn: '2999-01-01' }, SAMPLES[0]);
      status.textContent = 'Seharusnya ditolak, tapi tersimpan (BUG).';
    } catch (err) {
      status.textContent = `Ditolak dengan benar: ${err.code} — ${Object.entries(err.details?.fields || {}).map(([k, v]) => `${k} ${v}`).join('; ')}`;
    }
  }

  const unsubscribe = entries.onChange(refresh);
  const section = h('section', { class: 'dev' },
    h('h2', null, 'Alat pengembang (sementara)'),
    h('p', { class: 'dev-note' }, 'Untuk menguji penyimpanan data di Langkah 02. Bagian ini dihapus di Langkah 06.'),
    count,
    h('div', { class: 'dev-actions' },
      h('button', { class: 'btn', type: 'button', id: 'dev-add', onclick: addSample }, 'Tambah catatan contoh'),
      h('button', { class: 'btn btn-ghost', type: 'button', id: 'dev-remove', onclick: removeLatest }, 'Hapus catatan terbaru'),
      h('button', { class: 'btn btn-ghost', type: 'button', id: 'dev-invalid', onclick: tryInvalid }, 'Coba isian tidak valid'),
    ),
    status,
    h('h3', null, '5 catatan terbaru (urut tanggal tonton)'),
    list,
  );
  // Stop listening once the section leaves the page.
  new MutationObserver((_, obs) => { if (!section.isConnected) { unsubscribe(); obs.disconnect(); } })
    .observe(document.body, { childList: true, subtree: true });
  refresh();
  return section;
}
