// #/story/<entryId>: card preview, theme picker, Bagikan / Unduh (F8, F9, F14).
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import { ErrorCode } from '../errors.js';
import { render, toFile, THEMES } from '../storycard.js';
import { canShareFiles, shareFile, download } from '../share.js';
import { toast } from './ui.js';

const THEME_LABEL = { cover: 'Warna cover', dark: 'Gelap', light: 'Terang' };
const THEME_KEY = 'storyTheme';

function savedTheme() {
  try { const t = localStorage.getItem(THEME_KEY); return THEMES.includes(t) ? t : 'cover'; } catch { return 'cover'; }
}

export function storyView({ entryId }) {
  const body = h('div', { class: 'story' }, h('p', { class: 'msg' }, 'Memuat catatan…'));

  entries.get(entryId).then(entry => {
    let theme = savedTheme();
    let file = null;          // prepared ahead so Bagikan can call share() synchronously in the click
    let busy = 0;

    const frame = h('div', { class: 'story-frame', 'aria-busy': 'true' });
    const img = h('img', { class: 'story-img', alt: `Kartu Story ${entry.anime.title.romaji}`, width: 1080, height: 1920 });
    frame.append(img);
    const status = h('p', { class: 'msg', role: 'status' }, 'Membuat kartu…');

    const shareBtn = h('button', { class: 'btn btn-wide', type: 'button', disabled: true }, icon('share'), 'Bagikan');
    const dlBtn = h('button', { class: 'btn btn-ghost btn-wide', type: 'button', disabled: true }, 'Unduh PNG');

    const themes = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Tema kartu' },
      THEMES.map(t => h('label', null,
        h('input', { type: 'radio', name: 'card-theme', value: t, id: `t-${t}`, checked: t === theme }),
        h('span', null, THEME_LABEL[t]))));

    async function draw() {
      const my = ++busy;
      file = null; shareBtn.disabled = dlBtn.disabled = true;
      frame.setAttribute('aria-busy', 'true');
      status.textContent = 'Membuat kartu…';
      const t0 = performance.now();
      try {
        const cv = await render(entry, { theme });
        const f = await toFile(cv, entry);
        if (my !== busy) return;  // a newer theme was picked meanwhile
        file = f;
        if (img.src) URL.revokeObjectURL(img.src);
        img.src = URL.createObjectURL(f);
        const canShare = canShareFiles(f);
        shareBtn.hidden = !canShare;
        dlBtn.className = canShare ? 'btn btn-ghost btn-wide' : 'btn btn-wide';
        shareBtn.disabled = dlBtn.disabled = false;
        status.textContent = canShare
          ? 'Ketuk Bagikan, pilih Instagram, lalu Story.'
          : 'Browser ini tidak bisa membagikan gambar langsung. Unduh PNG, lalu unggah ke Instagram Story dari galeri.';
        performance.measure?.('storycard', { start: t0, end: performance.now() });
      } catch (err) {
        if (my !== busy) return;
        status.textContent = `Gagal membuat kartu: ${err.message}`;
      } finally {
        if (my === busy) frame.setAttribute('aria-busy', 'false');
      }
    }

    themes.addEventListener('change', ev => {
      theme = ev.target.value;
      try { localStorage.setItem(THEME_KEY, theme); } catch { /* private mode */ }
      draw();
    });

    shareBtn.addEventListener('click', () => {
      if (!file) return;
      shareFile(file, { title: entry.anime.title.romaji })   // no await before this call (user gesture)
        .then(() => toast('Kartu dibagikan.'))
        .catch(err => {
          if (err.code === ErrorCode.SHARE_CANCELLED) return;
          download(file);
          toast(err.message);
        });
    });
    dlBtn.addEventListener('click', () => { if (file) { download(file); toast(`Tersimpan: ${file.name}`); } });

    const notes = [];
    if (entry.spoiler && entry.review) notes.push('Review bertanda spoiler tidak ditampilkan di kartu.');
    else if (entry.review && entry.review.replace(/\s+/g, ' ').trim().length > 280) notes.push('Review dipotong menjadi 280 karakter di kartu.');

    mount(body,
      frame,
      h('div', { class: 'story-side' },
        h('fieldset', { class: 'field' }, h('legend', null, 'Tema'), themes),
        status,
        notes.map(n => h('p', { class: 'msg' }, n)),
        h('div', { class: 'editor-actions' }, shareBtn, dlBtn,
          h('a', { class: 'btn btn-ghost btn-wide', href: href('entryDetail', { entryId }) }, 'Kembali ke catatan'))));
    draw();

    new MutationObserver((_, obs) => {
      if (!body.isConnected) { if (img.src) URL.revokeObjectURL(img.src); busy++; obs.disconnect(); }
    }).observe(document.body, { childList: true, subtree: true });
  }).catch(err => mount(body, h('section', { class: 'empty' }, h('h2', null, 'Catatan tidak ditemukan'), h('p', null, err.message), h('a', { class: 'btn', href: href('diary') }, 'Ke Diary'))));

  return { title: 'Kartu Story', back: true, body };
}
