// Entry editor for new and existing entries (F2–F4, R1–R5; docs/implementation/step-04).
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import { loadTitle, refreshable } from '../sources.js';
import * as entries from '../entries.js';
import { logError } from '../errorlog.js';
import { ErrorCode } from '../errors.js';
import { REVIEW_MAX, SNAPSHOT_MAX_AGE_MS, todayLocal } from '../logic/rules.js';
import { cover } from './cover.js';
import { displayTitle, KIND_LABEL } from '../logic/titles.js';
import { ratingInput, toast, STATUS_LABEL, WATCH_MODE_LABEL } from './ui.js';

const FIELD_LABEL = { rating: 'Rating', status: 'Status', watchMode: 'Cara menonton', watchedOn: 'Tanggal', review: 'Review', liked: 'Suka', rewatch: 'Tonton ulang', spoiler: 'Spoiler' };

function workHeader(a) {
  const sub = a.title.english && a.title.english !== a.title.main ? a.title.english : a.title.native;
  return h('div', { class: 'editor-anime' },
    cover(a, { size: 'medium' }),
    h('div', null,
      h('h2', null, displayTitle(a)),
      sub && h('p', null, sub),
      h('p', null, [a.kind !== 'anime' && KIND_LABEL[a.kind], a.year, a.kind === 'anime' && a.format, a.episodes && `${a.episodes} eps`].filter(Boolean).join(' · '))));
}

function form(work, initial, { isNew, entryId }) {
  const today = todayLocal();
  let freshWork = null; // R8: newer snapshot to store with the entry
  const rating = ratingInput({ value: initial.rating, id: 'f-rating' });

  const statusGroup = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Status' },
    Object.entries(STATUS_LABEL).map(([v, label]) => h('label', null,
      h('input', { type: 'radio', name: 'status', value: v, id: `f-status-${v}`, checked: initial.status === v }),
      h('span', null, label))));

  // Series only: binge or live as it aired. Optional, so "Tidak diisi" can undo a choice.
  const watchMode = work.kind === 'series'
    ? h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Cara menonton' },
      Object.entries({ '': 'Tidak diisi', ...WATCH_MODE_LABEL }).map(([v, label]) => h('label', null,
        h('input', { type: 'radio', name: 'watchMode', value: v, id: `f-watch-${v || 'none'}`, checked: (initial.watchMode || '') === v }),
        h('span', null, label))))
    : null;

  const date = h('input', { type: 'date', id: 'f-date', class: 'input', value: initial.watchedOn, max: today, required: true });
  const dupWarn = h('p', { class: 'msg msg-warn', hidden: true }, 'Sudah ada catatan judul ini di tanggal ini.');

  const liked = h('button', { type: 'button', id: 'f-liked', class: 'toggle-like', 'aria-pressed': String(initial.liked) }, icon('heart'), h('span', null, 'Suka'));
  liked.addEventListener('click', () => liked.setAttribute('aria-pressed', String(liked.getAttribute('aria-pressed') !== 'true')));

  const rewatch = h('input', { type: 'checkbox', id: 'f-rewatch', checked: initial.rewatch });
  const review = h('textarea', { id: 'f-review', class: 'input textarea', rows: 6, maxlength: REVIEW_MAX, placeholder: 'Tulis review' });
  review.value = initial.review;
  const counter = h('span', { class: 'counter' });
  const spoiler = h('input', { type: 'checkbox', id: 'f-spoiler', checked: initial.spoiler });
  const syncReview = () => {
    counter.textContent = `${review.value.length.toLocaleString('id-ID')} / ${REVIEW_MAX.toLocaleString('id-ID')}`;
    counter.hidden = review.value.length < REVIEW_MAX * 0.8;
    spoiler.disabled = review.value.trim() === '';
    if (spoiler.disabled) spoiler.checked = false;
  };
  review.addEventListener('input', syncReview);

  const checkDup = async () => {
    dupWarn.hidden = !(date.value && await entries.checkDuplicate(work.id, date.value, entryId));
  };
  date.addEventListener('change', checkDup);

  const errorBox = h('div', { role: 'alert' });
  const save = h('button', { class: 'btn btn-wide', type: 'submit' }, 'Simpan');

  const el = h('form', { class: 'editor', novalidate: true },
    workHeader(work),
    h('fieldset', { class: 'field' }, h('legend', null, 'Rating'), rating.el),
    h('fieldset', { class: 'field' }, h('legend', null, 'Status'), statusGroup),
    watchMode && h('fieldset', { class: 'field' }, h('legend', null, 'Cara menonton'), watchMode,
      h('p', { class: 'set-note' }, 'Binge = banyak episode sekaligus. Langsung = mengikuti saat tayang.')),
    h('div', { class: 'field' }, h('label', { for: 'f-date', class: 'field-label' }, 'Tanggal'), date, dupWarn),
    h('div', { class: 'field field-row' }, liked,
      h('label', { class: 'check' }, rewatch, h('span', null, icon('rewatch'), 'Tonton ulang'))),
    h('div', { class: 'field' },
      h('div', { class: 'field-head' }, h('label', { for: 'f-review', class: 'field-label' }, 'Review'), counter),
      review,
      h('label', { class: 'check' }, spoiler, h('span', null, 'Spoiler'))),
    errorBox,
    h('div', { class: 'editor-actions' },
      save,
      h('a', { class: 'btn btn-ghost btn-wide', href: isNew ? href('search') : href('entryDetail', { entryId }) }, 'Batal')),
  );

  el.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    mount(errorBox);
    save.disabled = true;
    const fields = {
      rating: rating.value,
      status: el.querySelector('input[name=status]:checked')?.value,
      watchMode: el.querySelector('input[name=watchMode]:checked')?.value || null,
      watchedOn: date.value,
      liked: liked.getAttribute('aria-pressed') === 'true',
      rewatch: rewatch.checked,
      review: review.value,
      spoiler: spoiler.checked,
    };
    try {
      const saved = isNew
        ? await entries.create(fields, freshWork || work)
        : await entries.update(entryId, fields, freshWork || undefined);
      toast('Tersimpan.');
      location.replace(href('entryDetail', { entryId: saved.id }));
    } catch (err) {
      if (err.code !== ErrorCode.VALIDATION_FAILED) logError(err, { where: 'entry.save' });
      save.disabled = false;
      const f = err.code === ErrorCode.VALIDATION_FAILED ? err.details?.fields || {} : {};
      mount(errorBox, h('p', { class: 'msg msg-error' }, err.message),
        Object.keys(f).length ? h('ul', { class: 'msg msg-error' }, Object.entries(f).map(([k, v]) => h('li', null, `${FIELD_LABEL[k] || k}: ${v}`))) : null);
    }
  });

  syncReview();
  checkDup();
  // R8: refresh a stale snapshot quietly when online.
  if (refreshable(work) && Date.now() - (work.fetchedAt || 0) > SNAPSHOT_MAX_AGE_MS) {
    loadTitle(work.id, { fresh: true }).then(a => { if (a.fetchedAt > work.fetchedAt) freshWork = a; }).catch(() => {});
  }
  return el;
}

/** #/catatan/baru/<titleId> */
export function newEntryView({ titleId }) {
  const body = h('div', null, h('p', { class: 'msg' }, 'Memuat…'));
  (async () => {
    let work = null;
    try {
      work = await loadTitle(titleId);   // from its source, else the stored copy (offline)
    } catch (err) {
      mount(body, h('p', { class: 'msg msg-error' }, err.message), h('a', { class: 'btn btn-ghost', href: href('search') }, 'Kembali ke Cari'));
      return;
    }
    const count = (await entries.countsByTitle()).get(titleId) || 0;
    mount(body, form(work, {
      rating: null, status: 'completed', watchMode: null, watchedOn: todayLocal(), liked: false,
      rewatch: count > 0, review: '', spoiler: false,
    }, { isNew: true }));
  })();
  return { title: 'Catatan baru', back: true, body };
}

/** #/catatan/<entryId>/ubah */
export function editEntryView({ entryId }) {
  const body = h('div', null, h('p', { class: 'msg' }, 'Memuat…'));
  entries.get(entryId)
    .then(e => mount(body, form(e.work, e, { isNew: false, entryId })))
    .catch(err => mount(body, h('p', { class: 'msg msg-error' }, err.message), h('a', { class: 'btn btn-ghost', href: href('diary') }, 'Ke Diary')));
  return { title: 'Ubah catatan', back: true, body };
}
