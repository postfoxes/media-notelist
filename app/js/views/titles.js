// Langkah 13: choose a TV season (#/series/<showId>) and fill in or change a manual title
// (#/judul/baru/<jenis>, #/judul/manual:<uuid>/ubah).
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import { tmdb } from '../tmdb.js';
import * as entries from '../entries.js';
import { cover } from './cover.js';
import { toast } from './ui.js';
import { KIND_LABEL, TITLE_KINDS } from '../logic/titles.js';

/** Seasons of one show, newest numbering order with specials last; each opens the entry form. */
export function showView({ showId }) {
  const body = h('div', null, h('p', { class: 'msg' }, 'Memuat musim…'));
  Promise.all([tmdb.getShow(showId), entries.countsByTitle()]).then(([show, logged]) => {
    const rows = show.seasons.map(s => {
      const titleId = `tmdb-tv:${show.showId}:${s.seasonNumber}`;
      const n = logged.get(titleId) || 0;
      const label = s.seasonNumber === 0 ? 'Spesial' : `Musim ${s.seasonNumber}`;
      return h('li', null,
        h('a', { class: 'result', href: href('entryNew', { titleId }) },
          cover({ title: { main: label }, cover: s.cover.medium ? s.cover : show.cover }),
          h('div', { class: 'result-text' },
            h('strong', { class: 'result-title' }, label),
            // TMDB's own "Season 2" / "Specials" repeats the label; a real season name is worth showing.
            s.name && !/^(season \d+|specials)$/i.test(s.name) ? h('span', { class: 'result-sub' }, s.name) : null,
            h('span', { class: 'result-meta' }, [s.year, s.episodes != null ? `${s.episodes} eps` : null].filter(Boolean).join(' · ')),
            n ? h('span', { class: 'tag' }, `Dicatat ${n}×`) : null)));
    });
    mount(body,
      h('div', { class: 'hero' },
        cover({ title: { main: show.name }, cover: show.cover }, { size: 'large', className: 'cover cover-lg' }),
        h('div', { class: 'hero-text' },
          h('h2', null, show.name),
          show.native ? h('p', null, show.native) : null,
          h('p', null, ['Series', show.year, ...show.genres.slice(0, 3)].filter(Boolean).join(' · ')),
          h('a', { class: 'link-btn', href: `https://www.themoviedb.org/tv/${show.showId}`, target: '_blank', rel: 'noopener noreferrer' }, 'TMDB', icon('external')))),
      h('p', { class: 'set-note' }, 'Series dinilai per musim. Pilih musim yang kamu tonton.'),
      rows.length ? h('ul', { class: 'results' }, rows) : h('p', { class: 'msg' }, 'TMDB belum punya daftar musim untuk series ini.'),
      h('p', { class: 'search-manual' }, 'Musimnya tidak ada? ', h('a', { class: 'link-btn', href: href('manualNew', { kind: 'series' }) }, icon('plus'), 'Isi manual')));
  }).catch(err => mount(body,
    h('p', { class: 'msg msg-error' }, err.message),
    h('a', { class: 'btn btn-ghost', href: href('search') }, 'Kembali ke Cari')));
  return { title: 'Pilih musim', back: true, body };
}

const thisYear = () => new Date().getFullYear();

/** Form fields → title snapshot fields (validated again by normalizeTitle). */
function readForm(f) {
  const num = el => (el.value.trim() === '' ? null : Number(el.value));
  const kind = f.querySelector('input[name="m-kind"]:checked')?.value;
  return {
    kind,
    title: { main: f.querySelector('#m-title').value, english: f.querySelector('#m-other').value, native: null },
    year: num(f.querySelector('#m-year')),
    seasonNumber: kind === 'series' ? num(f.querySelector('#m-season')) : null,
    episodes: num(f.querySelector('#m-episodes')),
    genres: f.querySelector('#m-genres').value.split(',').map(s => s.trim()).filter(Boolean),
  };
}

function check(raw) {
  const errors = [];
  if (!raw.title.main.trim()) errors.push('Isi judul.');
  if (raw.year != null && !(Number.isInteger(raw.year) && raw.year >= 1870 && raw.year <= thisYear() + 5)) errors.push(`Tahun antara 1870 dan ${thisYear() + 5}.`);
  if (raw.kind === 'series' && !(Number.isInteger(raw.seasonNumber) && raw.seasonNumber >= 0 && raw.seasonNumber <= 999)) errors.push('Musim berupa angka 0–999 (0 = spesial).');
  if (raw.episodes != null && !(Number.isInteger(raw.episodes) && raw.episodes >= 0 && raw.episodes <= 100000)) errors.push('Episode berupa angka.');
  return errors;
}

function manualForm(initial, { onSubmit, submitLabel, cancelHref }) {
  const kinds = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Jenis' },
    TITLE_KINDS.map(k => h('label', null,
      h('input', { type: 'radio', name: 'm-kind', value: k, id: `m-kind-${k}`, checked: initial.kind === k }),
      h('span', null, KIND_LABEL[k]))));
  const input = (id, attrs, value) => { const el = h('input', { id, class: 'input', autocomplete: 'off', ...attrs }); el.value = value ?? ''; return el; };
  const title = input('m-title', { maxlength: 200, required: true }, initial.title?.main);
  const other = input('m-other', { maxlength: 200 }, initial.title?.english);
  const year = input('m-year', { type: 'number', inputmode: 'numeric', min: 1870, max: thisYear() + 5, placeholder: String(thisYear()) }, initial.year);
  const season = input('m-season', { type: 'number', inputmode: 'numeric', min: 0, max: 999 }, initial.seasonNumber ?? 1);
  const episodes = input('m-episodes', { type: 'number', inputmode: 'numeric', min: 0 }, initial.episodes);
  const genres = input('m-genres', { maxlength: 300, placeholder: 'Drama, Comedy' }, (initial.genres || []).join(', '));
  const seasonField = h('div', { class: 'field' }, h('label', { for: 'm-season', class: 'field-label' }, 'Musim'), season,
    h('p', { class: 'set-note' }, 'Series dinilai per musim. 0 untuk spesial.'));
  const errorBox = h('div', { role: 'alert' });
  const save = h('button', { class: 'btn btn-wide', type: 'submit' }, submitLabel);
  const form = h('form', { class: 'editor', novalidate: true },
    h('fieldset', { class: 'field' }, h('legend', null, 'Jenis'), kinds),
    h('div', { class: 'field' }, h('label', { for: 'm-title', class: 'field-label' }, 'Judul'), title),
    h('div', { class: 'field' }, h('label', { for: 'm-other', class: 'field-label' }, 'Judul lain (opsional)'), other),
    seasonField,
    h('div', { class: 'field field-row' },
      h('div', { class: 'field' }, h('label', { for: 'm-year', class: 'field-label' }, 'Tahun (opsional)'), year),
      h('div', { class: 'field' }, h('label', { for: 'm-episodes', class: 'field-label' }, 'Episode (opsional)'), episodes)),
    h('div', { class: 'field' }, h('label', { for: 'm-genres', class: 'field-label' }, 'Genre (opsional, pisahkan dengan koma)'), genres),
    h('p', { class: 'set-note' }, 'Judul manual memakai sampul huruf. Bisa diubah lagi dari halaman judulnya.'),
    errorBox,
    h('div', { class: 'editor-actions' }, save, h('a', { class: 'btn btn-ghost btn-wide', href: cancelHref }, 'Batal')));
  const syncKind = () => { seasonField.hidden = form.querySelector('input[name="m-kind"]:checked')?.value !== 'series'; };
  kinds.addEventListener('change', syncKind);
  syncKind();
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const raw = readForm(form);
    const errors = check(raw);
    if (errors.length) { mount(errorBox, h('p', { class: 'msg msg-error' }, errors.join(' '))); return; }
    save.disabled = true;
    try { await onSubmit(raw); } catch (err) {
      mount(errorBox, h('p', { class: 'msg msg-error' }, err.message));
    } finally { save.disabled = false; }
  });
  requestAnimationFrame(() => title.focus());
  return form;
}

/** #/judul/baru/<jenis>: the title is held in memory and saved with its first entry. */
export function manualNewView({ kind }) {
  const body = manualForm({ kind }, {
    submitLabel: 'Lanjut ke catatan',
    cancelHref: href('search'),
    onSubmit: async raw => {
      const work = entries.stageTitle({ ...raw, id: entries.manualTitleId() });
      location.hash = href('entryNew', { titleId: work.id });
    },
  });
  return { title: 'Isi manual', back: true, body };
}

/** #/judul/manual:<uuid>/ubah */
export function titleEditView({ titleId }) {
  const body = h('div', null, h('p', { class: 'msg' }, 'Memuat…'));
  entries.getTitle(titleId).then(work => {
    if (!work) throw new Error('Judul tidak ditemukan. Mungkin sudah dihapus.');
    mount(body, manualForm(work, {
      submitLabel: 'Simpan',
      cancelHref: href('title', { titleId }),
      onSubmit: async raw => {
        await entries.updateTitle(titleId, raw);
        toast('Judul disimpan.');
        location.replace(href('title', { titleId }));
      },
    }));
  }).catch(err => mount(body, h('p', { class: 'msg msg-error' }, err.message), h('a', { class: 'btn btn-ghost', href: href('diary') }, 'Ke Diary')));
  return { title: 'Ubah judul', back: true, body };
}
