// Shared UI pieces: rating score (display + input), toast with undo, confirm dialog, date formatting.
import { h, icon, mount } from '../dom.js';
import { formatRating, RATING_MIN, RATING_MAX } from '../logic/rules.js';

// ---------- Rating (score 1,0–10,0, stored as tenths) ----------

/** Read-only score, e.g. "6,1". Empty span when unrated. */
export function score(rating, { size = 'sm' } = {}) {
  if (rating == null) return h('span', { class: `score score-${size} score-none` }, 'Tanpa rating');
  return h('span', { class: `score score-${size}`, 'aria-label': `Rating ${formatRating(rating)} dari 10` }, formatRating(rating));
}

/**
 * Rating input: big number, slider for the rough value, − / + for 0,1 steps, Hapus to clear.
 * The slider is a native range (arrow keys step 0,1, PageUp/PageDown 1,0 in most browsers).
 * @param {{ value: number|null, onChange?: (v: number|null) => void, id?: string }} opts
 */
export function ratingInput({ value = null, onChange, id }) {
  let current = value;
  const big = h('output', { class: 'rating-big', for: id, 'aria-live': 'polite' });
  const range = h('input', { type: 'range', id, class: 'rating-range', min: RATING_MIN, max: RATING_MAX, step: 1, 'aria-label': 'Rating' });
  const minus = h('button', { type: 'button', class: 'rating-step', 'aria-label': 'Kurangi 0,1' }, '−');
  const plus = h('button', { type: 'button', class: 'rating-step', 'aria-label': 'Tambah 0,1' }, '+');
  const clear = h('button', { class: 'link-btn', type: 'button', 'aria-label': 'Hapus rating' }, 'Hapus');
  const box = h('div', { class: 'rating-field' },
    h('div', { class: 'rating-head' }, big, h('span', { class: 'rating-of' }, '/10'), clear),
    h('div', { class: 'rating-row' }, minus, range, plus));

  const set = (v, emit = true) => {
    current = v == null ? null : Math.max(RATING_MIN, Math.min(RATING_MAX, Math.round(v)));
    box.classList.toggle('is-empty', current == null);
    big.textContent = formatRating(current);
    range.value = String(current ?? 70);
    range.setAttribute('aria-valuetext', current == null ? 'Tanpa rating' : `${formatRating(current)} dari 10`);
    range.style.setProperty('--fill', `${(((current ?? RATING_MIN) - RATING_MIN) / (RATING_MAX - RATING_MIN)) * 100}%`);
    clear.hidden = current == null;
    minus.disabled = current === RATING_MIN;
    plus.disabled = current === RATING_MAX;
    if (emit) onChange?.(current);
  };
  range.addEventListener('input', () => set(Number(range.value)));
  minus.addEventListener('click', () => set(current == null ? 70 : current - 1));
  plus.addEventListener('click', () => set(current == null ? 70 : current + 1));
  clear.addEventListener('click', () => set(null));
  set(value, false);
  return { el: box, get value() { return current; } };
}

// ---------- Toast ----------

let toastEl = null;
let toastTimer = null;

/** Show a short message, optionally with an action (e.g. Urungkan). */
export function toast(message, { actionLabel, onAction, duration = 5000 } = {}) {
  if (!toastEl) {
    toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(toastEl);
  }
  clearTimeout(toastTimer);
  const action = actionLabel && h('button', { class: 'toast-action', type: 'button', onclick: async () => {
    hide();
    try { await onAction?.(); } catch (err) { toast(err.message); }
  } }, actionLabel);
  mount(toastEl, h('span', null, message), action);
  toastEl.classList.add('show');
  function hide() { toastEl.classList.remove('show'); }
  toastTimer = setTimeout(hide, duration);
}

// ---------- Confirm dialog ----------

/** In-page confirm (window.confirm is avoided so the look matches and it works in installed PWAs). */
export function confirmDialog({ title, text, confirmLabel = 'Ya', cancelLabel = 'Batal', danger = false }) {
  return new Promise(resolve => {
    const dlg = h('dialog', { class: 'dialog' },
      h('h2', null, title),
      text && h('p', null, text),
      h('div', { class: 'dialog-actions' },
        h('button', { class: 'btn btn-ghost', type: 'button', value: 'cancel', onclick: () => dlg.close('cancel') }, cancelLabel),
        h('button', { class: danger ? 'btn btn-danger' : 'btn', type: 'button', onclick: () => dlg.close('ok') }, confirmLabel),
      ));
    dlg.addEventListener('close', () => { resolve(dlg.returnValue === 'ok'); dlg.remove(); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

// ---------- Dates ----------

const dateFmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const monthFmt = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' });
const parse = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };

export const formatDate = iso => dateFmt.format(parse(iso));
export const formatMonth = ym => monthFmt.format(parse(`${ym}-01`));

export const STATUS_LABEL = { completed: 'Selesai', watching: 'Lagi nonton', dropped: 'Drop' };
export const WATCH_MODE_LABEL = { binge: 'Binge', live: 'Langsung' };

/** Filled heart, labelled for screen readers. */
export const heart = () => h('span', { class: 'heart', role: 'img', 'aria-label': 'Disukai' }, icon('heart'));
