// #/catatan/<id>/ulasan: long review editor (Langkah 06). Autosaves 800 ms after typing stops (R10).
// Two ways of writing: "Per bagian" (sections, split into slides automatically) and
// "Per slide" (each card is exactly one slide, with a line counter and a small preview).
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import * as longReviews from '../longreviews.js';
import { cover } from './cover.js';
import { logError } from '../errorlog.js';
import { ratingInput, toast } from './ui.js';
import { plan, ready, renderSlide } from '../slides.js';
import { displayTitle } from '../logic/titles.js';
import {
  HOOK_MAX, QUOTE_MAX_LONG, SECTION_TITLE_MAX, SECTION_BODY_MAX, SECTIONS_MAX, SLIDES_MAX, DEFAULT_TITLES,
  SLIDE_ITEMS_MAX, SLIDE_BODY_MAX, validateLongReview, slideFit, sectionsToSlides, isShareable, sectionHasContent,
} from '../logic/longreview.js';

const SAVE_DELAY = 800;
const MODE_LABEL = { sections: 'Per bagian', slides: 'Per slide' };
let seq = 0;
const newId = (p = 's') => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

function blankReview() {
  return {
    mode: 'sections', hook: '', pullQuote: '', theme: 'cover', slides: [],
    sections: DEFAULT_TITLES.map(title => ({ id: newId(), title, body: '', rating: null, spoiler: false })),
  };
}

function moveBtns(i, n, move, remove, what) {
  return [
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Naikkan', disabled: i === 0, onclick: () => move(-1) }, icon('up')),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Turunkan', disabled: i === n - 1, onclick: () => move(1) }, icon('down')),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Hapus ${what}`, onclick: remove }, icon('trash')),
  ];
}

export function longReviewView({ entryId }) {
  const body = h('div', { class: 'lr' }, h('p', { class: 'msg' }, 'Memuat…'));

  Promise.all([entries.get(entryId), longReviews.get(entryId), ready()]).then(([entry, stored, measure]) => {
    const state = stored ? structuredClone(stored) : blankReview();
    state.mode ||= 'sections';
    state.slides ||= [];
    let timer = null;
    let saving = Promise.resolve();
    let dirty = false;
    const thumbs = new Map();     // own slide id -> { canvas, counter }

    const status = h('p', { class: 'lr-status', role: 'status' });
    const slideInfo = h('span', { class: 'lr-count' });
    const list = h('div', { class: 'lr-sections' });
    const addBtn = h('button', { class: 'link-btn', type: 'button' });

    const hook = h('input', { id: 'lr-hook', class: 'input', maxlength: HOOK_MAX, placeholder: 'Satu kalimat yang bikin orang lanjut menggeser', value: state.hook });
    const quote = h('textarea', { id: 'lr-quote', class: 'input textarea', rows: 2, maxlength: QUOTE_MAX_LONG, placeholder: 'Kalimat favoritmu, jadi slide besar' });
    quote.value = state.pullQuote;

    const modes = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Cara menulis' },
      Object.entries(MODE_LABEL).map(([v, label]) => h('label', null,
        h('input', { type: 'radio', name: 'lr-mode', value: v, id: `lr-mode-${v}`, checked: state.mode === v }),
        h('span', null, label))));

    // Previews share one slide canvas, so plan refreshes run one after another.
    let planChain = Promise.resolve();
    const refreshPlan = () => (planChain = planChain.then(doRefreshPlan, doRefreshPlan));

    /** Slide count, overflow notice and own-slide previews from the current plan. */
    async function doRefreshPlan() {
      const review = validateLongReview(state);
      const planned = await plan(review);
      const over = planned.filter(s => s.overflow).length;
      slideInfo.textContent = planned.length > SLIDES_MAX ? `${planned.length} slide · maks ${SLIDES_MAX}`
        : over ? `${planned.length} slide · ${over} kepenuhan` : `${planned.length} slide`;
      slideInfo.classList.toggle('is-over', !isShareable(planned));
      if (state.mode !== 'slides') return;
      for (const p of planned) {
        const t = p.itemId && thumbs.get(p.itemId);
        if (!t || !t.canvas.isConnected) continue;
        const cv = await renderSlide(p, entry, review);
        const ctx = t.canvas.getContext('2d');
        ctx.clearRect(0, 0, t.canvas.width, t.canvas.height);
        ctx.drawImage(cv, 0, 0, t.canvas.width, t.canvas.height);
        t.canvas.setAttribute('aria-label', `Pratinjau slide ${p.index} dari ${p.total}`);
      }
    }

    async function save() {
      timer = null;
      if (!dirty) return;
      dirty = false;
      status.textContent = 'Menyimpan…';
      saving = saving.then(async () => {
        try {
          await longReviews.save(entryId, state);
          status.textContent = 'Tersimpan';
          status.classList.remove('msg-error');
          await refreshPlan();
        } catch (err) {
          logError(err, { where: 'longreview.save' });
          status.textContent = `Belum tersimpan: ${err.message}`;
          status.classList.add('msg-error');
          dirty = true;
        }
      });
      return saving;
    }
    const schedule = () => { dirty = true; status.textContent = ''; clearTimeout(timer); timer = setTimeout(save, SAVE_DELAY); };
    const flush = () => { clearTimeout(timer); return save(); };

    hook.addEventListener('input', () => { state.hook = hook.value; schedule(); });
    quote.addEventListener('input', () => { state.pullQuote = quote.value; schedule(); });

    // ---------- Per bagian ----------
    function sectionEl(s, i) {
      const title = h('input', { class: 'input lr-title', maxlength: SECTION_TITLE_MAX, value: s.title, placeholder: 'Judul bagian', 'aria-label': `Judul bagian ${i + 1}`, list: 'lr-titles' });
      title.addEventListener('input', () => { s.title = title.value; schedule(); });
      const text = h('textarea', { class: 'input textarea lr-body', rows: 7, maxlength: SECTION_BODY_MAX, placeholder: 'Tulis di sini. Pisahkan paragraf dengan baris kosong.', 'aria-label': `Isi bagian ${s.title || i + 1}` });
      text.value = s.body;
      text.addEventListener('input', () => { s.body = text.value; schedule(); });
      const rating = ratingInput({ value: s.rating, id: `lr-r-${s.id}`, onChange: v => { s.rating = v; schedule(); } });
      const spoiler = h('input', { type: 'checkbox', checked: s.spoiler });
      spoiler.addEventListener('change', () => { s.spoiler = spoiler.checked; schedule(); });
      const { move, remove } = listOps(state.sections, i, 'Bagian dihapus.');
      return h('section', { class: 'lr-section', 'aria-label': s.title || `Bagian ${i + 1}` },
        h('div', { class: 'lr-section-head' },
          h('span', { class: 'lr-num' }, String(i + 1).padStart(2, '0')),
          title, moveBtns(i, state.sections.length, move, remove, 'bagian')),
        text,
        h('details', { class: 'lr-aspect', open: s.rating != null }, h('summary', null, 'Rating aspek'), rating.el),
        h('label', { class: 'check' }, spoiler, h('span', null, 'Spoiler')));
    }

    // ---------- Per slide ----------
    function ownSlideEl(s, i) {
      const canvas = h('canvas', { class: 'lr-thumb', width: 216, height: 384, role: 'img', 'aria-label': 'Pratinjau slide' });
      const counter = h('span', { class: 'lr-lines', 'aria-live': 'polite' });
      thumbs.set(s.id, { canvas, counter });
      const countLines = () => {
        const fit = slideFit({ title: s.title.trim(), body: s.body }, measure);
        counter.textContent = fit.over ? `${fit.used}/${fit.capacity} baris · kelebihan ${fit.over}` : `${fit.used}/${fit.capacity} baris`;
        counter.classList.toggle('is-over', fit.over > 0);
      };
      const title = h('input', { class: 'input lr-title', maxlength: SECTION_TITLE_MAX, value: s.title, placeholder: 'Judul (opsional)', 'aria-label': `Judul slide ${i + 1}` });
      title.addEventListener('input', () => { s.title = title.value; countLines(); schedule(); });
      const text = h('textarea', { class: 'input textarea lr-body', rows: 8, maxlength: SLIDE_BODY_MAX, placeholder: 'Isi slide ini. Pisahkan paragraf dengan baris kosong.', 'aria-label': `Isi slide ${i + 1}` });
      text.value = s.body;
      text.addEventListener('input', () => { s.body = text.value; countLines(); schedule(); });
      const spoiler = h('input', { type: 'checkbox', checked: s.spoiler });
      spoiler.addEventListener('change', () => { s.spoiler = spoiler.checked; schedule(); });
      const { move, remove } = listOps(state.slides, i, 'Slide dihapus.');
      countLines();
      return h('section', { class: 'lr-section lr-own', 'aria-label': `Slide ${i + 1}` },
        h('div', { class: 'lr-section-head' },
          h('span', { class: 'lr-num' }, String(i + 1).padStart(2, '0')),
          title, moveBtns(i, state.slides.length, move, remove, 'slide')),
        h('div', { class: 'lr-own-body' },
          h('div', { class: 'lr-own-text' }, text,
            h('div', { class: 'lr-own-meta' }, h('label', { class: 'check' }, spoiler, h('span', null, 'Spoiler')), counter)),
          canvas));
    }

    function listOps(arr, i, removedMsg) {
      return {
        move: (d) => {
          const j = i + d;
          if (j < 0 || j >= arr.length) return;
          [arr[i], arr[j]] = [arr[j], arr[i]];
          renderList(); schedule();
        },
        remove: () => {
          const [gone] = arr.splice(i, 1);
          renderList(); schedule();
          toast(removedMsg, { actionLabel: 'Urungkan', onAction: () => { arr.splice(Math.min(i, arr.length), 0, gone); renderList(); schedule(); } });
        },
      };
    }

    function renderList() {
      thumbs.clear();
      const own = state.mode === 'slides';
      mount(list, own ? state.slides.map(ownSlideEl) : state.sections.map(sectionEl));
      mount(addBtn, icon('plus'), own ? 'Tambah slide' : 'Tambah bagian');
      addBtn.disabled = own ? state.slides.length >= SLIDE_ITEMS_MAX : state.sections.length >= SECTIONS_MAX;
      refreshPlan().catch(() => {});
    }
    addBtn.addEventListener('click', () => {
      const own = state.mode === 'slides';
      if (own && state.slides.length < SLIDE_ITEMS_MAX) state.slides.push({ id: newId('p'), title: '', body: '', spoiler: false });
      else if (!own && state.sections.length < SECTIONS_MAX) state.sections.push({ id: newId(), title: '', body: '', rating: null, spoiler: false });
      else return;
      renderList(); schedule();
      list.lastElementChild?.querySelector(own ? '.lr-body' : '.lr-title')?.focus();
    });

    modes.addEventListener('change', ev => {
      state.mode = ev.target.value;
      if (state.mode === 'slides' && !state.slides.length) {
        const filled = state.sections.filter(s => s.body.trim() || s.rating != null);
        if (filled.length) {
          state.slides = sectionsToSlides(validateLongReview(state).sections.filter(sectionHasContent), measure, () => newId('p'));
          toast(`Tulisan per bagian dibagi jadi ${state.slides.length} slide. Versi per bagian tetap tersimpan.`, { duration: 7000 });
        } else {
          state.slides = [{ id: newId('p'), title: '', body: '', spoiler: false }];
        }
      }
      renderList(); schedule();
    });

    const toSlides = h('a', { class: 'btn btn-wide', href: href('slides', { entryId }) }, icon('slides'), 'Lihat slide');
    toSlides.addEventListener('click', async (ev) => {
      if (!dirty && !timer) return;
      ev.preventDefault();
      await flush();
      location.hash = href('slides', { entryId });
    });

    const a = entry.work;
    mount(body,
      h('div', { class: 'lr-anime' },
        cover(a, { size: 'medium', className: 'cover cover-sm' }),
        h('div', null, h('h2', null, displayTitle(a)), h('p', { class: 'muted' }, 'Ulasan panjang · carousel TikTok'))),
      h('fieldset', { class: 'field' }, h('legend', null, 'Cara menulis'), modes),
      h('datalist', { id: 'lr-titles' }, DEFAULT_TITLES.map(t => h('option', { value: t }))),
      h('div', { class: 'field' }, h('label', { for: 'lr-hook', class: 'field-label' }, 'Pembuka'), hook),
      list,
      addBtn,
      h('div', { class: 'field' }, h('label', { for: 'lr-quote', class: 'field-label' }, 'Kutipan'), quote),
      h('div', { class: 'lr-foot' }, status, slideInfo),
      h('div', { class: 'editor-actions' }, toSlides));
    renderList();

    // Save what is pending when the user leaves the view or the page.
    const onHide = () => { if (dirty) flush(); };
    window.addEventListener('pagehide', onHide);
    new MutationObserver((_, obs) => {
      if (!body.isConnected) { onHide(); window.removeEventListener('pagehide', onHide); obs.disconnect(); }
    }).observe(document.body, { childList: true, subtree: true });
  }).catch(err => mount(body, h('section', { class: 'empty' }, h('h2', null, 'Catatan tidak ada'), h('p', null, err.message), h('a', { class: 'btn', href: href('diary') }, 'Ke Diary'))));

  return { title: 'Ulasan panjang', back: true, body };
}
