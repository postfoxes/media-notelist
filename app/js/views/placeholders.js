// View registry. Remaining placeholders (story, settings) are replaced in steps 05–06
// (see docs/implementation/README.md).
import { h } from '../dom.js';
import { href } from '../router.js';
import { devtoolsSection } from './devtools.js';
import { searchView } from './search.js';
import { diaryView } from './diary.js';
import { newEntryView, editEntryView } from './editor.js';
import { entryDetailView, animeView } from './detail.js';

function empty(title, text, action) {
  return h('section', { class: 'empty' },
    h('h2', null, title),
    h('p', null, text),
    action && h('a', { class: 'btn', href: action.href }, action.label),
  );
}

export const views = {
  diary: () => diaryView(),
  search: () => ({
    title: 'Cari anime',
    body: searchView(),
  }),
  entryNew: newEntryView,
  entryDetail: entryDetailView,
  entryEdit: editEntryView,
  anime: animeView,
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
