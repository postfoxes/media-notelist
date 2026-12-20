// Temporary views for step 01. Each is replaced by a real view in later steps
// (see docs/implementation/README.md).
import { h } from '../dom.js';
import { href } from '../router.js';
import { devtoolsSection } from './devtools.js';

function empty(title, text, action) {
  return h('section', { class: 'empty' },
    h('h2', null, title),
    h('p', null, text),
    action && h('a', { class: 'btn', href: action.href }, action.label),
  );
}

export const views = {
  diary: () => ({
    title: 'Diary',
    body: empty('Belum ada catatan',
      'Anime yang kamu tonton akan muncul di sini, dikelompokkan per bulan.',
      { href: href('search'), label: 'Cari anime pertama' }),
  }),
  search: () => ({
    title: 'Cari anime',
    body: empty('Pencarian AniList', 'Kolom pencarian hadir di langkah 03.'),
  }),
  entryNew: ({ animeId }) => ({
    title: 'Catatan baru', back: true,
    body: empty('Editor catatan', `Editor untuk anime AniList #${animeId} hadir di langkah 04.`),
  }),
  entryDetail: ({ entryId }) => ({
    title: 'Catatan', back: true,
    body: empty('Detail catatan', `Catatan ${entryId} akan tampil di langkah 04.`),
  }),
  entryEdit: ({ entryId }) => ({
    title: 'Ubah catatan', back: true,
    body: empty('Editor catatan', `Mengubah catatan ${entryId} hadir di langkah 04.`),
  }),
  anime: ({ animeId }) => ({
    title: 'Anime', back: true,
    body: empty('Semua catatan anime', `Halaman anime AniList #${animeId} hadir di langkah 04.`),
  }),
  story: ({ entryId }) => ({
    title: 'Kartu Story', back: true,
    body: empty('Kartu Instagram Story', `Kartu untuk catatan ${entryId} hadir di langkah 05.`),
  }),
  settings: () => ({
    title: 'Pengaturan',
    body: h('div', null,
      empty('Backup & kesehatan', 'Ekspor/impor dan info penyimpanan hadir di langkah 06.'),
      devtoolsSection()),
  }),
};
