// Shared UI pieces: star rating (display + input), toast with undo, confirm dialog, date formatting.
import { h, icon, mount } from '../dom.js';
import { ratingToStars } from '../logic/rules.js';

// ---------- Stars ----------

function starCell(fill) { // fill: 0, 0.5 or 1
  const cell = h('span', { class: 'star' }, icon('star'));
  if (fill > 0) {
    const fg = h('span', { class: 'star-fill' }, icon('star'));
    fg.style.width = `${fill * 100}%`;
    cell.append(fg);
  }
  return cell;
}

/** Read-only stars for a 1–10 rating (half stars). */
export function stars(rating, { size = 'sm' } = {}) {
  const label = rating == null ? 'Tanpa rating' : `${String(ratingToStars(rating)).replace('.', ',')} dari 5 bintang`;
  const box = h('span', { class: `stars stars-${size}`, role: 'img', 'aria-label': label });
  if (rating == null) return box;
  for (let i = 1; i <= 5; i++) box.append(starCell(Math.max(0, Math.min(1, (rating - (i - 1) * 2) / 2))));
  return box;
}

/**
 * Star input: tap left/right half of a star for half/full, arrow keys ±½, Delete clears.
 * @param {{ value: number|null, onChange: (v: number|null) => void, id?: string }} opts
 */
export function starInput({ value = null, onChange, id }) {
  let current = value;
  const row = h('div', {
    class: 'star-input', id, role: 'slider', tabindex: 0,
    'aria-label': 'Rating', 'aria-valuemin': 0, 'aria-valuemax': 10,
  });
  const text = h('span', { class: 'star-input-text', 'aria-hidden': 'true' });
  const clear = h('button', { class: 'link-btn', type: 'button', 'aria-label': 'Hapus rating' }, 'Hapus');
  const cells = Array.from({ length: 5 }, () => h('span', { class: 'star star-lg' }, icon('star'), h('span', { class: 'star-fill' }, icon('star'))));
  row.append(...cells);

  const set = (v, emit = true) => {
    current = v == null ? null : Math.max(1, Math.min(10, v));
    cells.forEach((c, i) => {
      const fill = current == null ? 0 : Math.max(0, Math.min(1, (current - i * 2) / 2));
      c.lastChild.style.width = `${fill * 100}%`;
    });
    const label = current == null ? 'Tanpa rating' : `${String(current / 2).replace('.', ',')} bintang`;
    text.textContent = current == null ? '' : String(current / 2).replace('.', ',');
    row.setAttribute('aria-valuenow', current ?? 0);
    row.setAttribute('aria-valuetext', label);
    clear.hidden = current == null;
    if (emit) onChange?.(current);
  };
  const fromPointer = (ev) => {
    const cell = ev.target.closest('.star');
    if (!cell) return null;
    const i = cells.indexOf(cell);
    const r = cell.getBoundingClientRect();
    return i * 2 + (ev.clientX - r.left < r.width / 2 ? 1 : 2);
  };
  row.addEventListener('click', ev => { const v = fromPointer(ev); if (v) set(v === current ? null : v); });
  row.addEventListener('keydown', ev => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key];
    if (step) { ev.preventDefault(); set(current == null ? (step > 0 ? 1 : null) : (current + step < 1 ? null : current + step)); }
    else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); set(null); }
    else if (ev.key === 'Home') { ev.preventDefault(); set(1); }
    else if (ev.key === 'End') { ev.preventDefault(); set(10); }
  });
  clear.addEventListener('click', () => set(null));
  set(value, false);
  return { el: h('div', { class: 'star-field' }, row, text, clear), get value() { return current; } };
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

/** Filled heart, labelled for screen readers. */
export const heart = () => h('span', { class: 'heart', role: 'img', 'aria-label': 'Disukai' }, icon('heart'));
