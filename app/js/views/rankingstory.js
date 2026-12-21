// #/list/<id>/story: list card preview, theme, Bagikan / Unduh (F12 + F8).
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as rankings from '../rankings.js';
import * as entries from '../entries.js';
import { ErrorCode } from '../errors.js';
import { render, toFile, THEMES } from '../rankingcard.js';
import { canShareFiles, shareFile, download } from '../share.js';
import { toast } from './ui.js';

const THEME_LABEL = { cover: 'Warna cover', dark: 'Gelap', light: 'Terang' };
const THEME_KEY = 'rankingTheme';

function savedTheme() {
  try { const t = localStorage.getItem(THEME_KEY); return THEMES.includes(t) ? t : 'cover'; } catch { return 'cover'; }
}

export function rankingStoryView({ rankingId }) {
  const body = h('div', { class: 'story' }, h('p', { class: 'msg' }, 'Memuat list…'));

  Promise.all([rankings.get(rankingId), entries.rankCandidates()]).then(async ([ranking, can]) => {
    const rating = new Map(can.map(c => [c.animeId, c.rating]));
    const places = (await Promise.all(ranking.items.map(async id => ({ anime: await entries.getAnime(id), rating: rating.get(id) ?? null }))))
      .filter(p => p.anime);
    if (!places.length) throw new Error('List ini belum berisi anime.');
    let theme = savedTheme();
    let file = null;
    let busy = 0;

    const frame = h('div', { class: 'story-frame', 'aria-busy': 'true' });
    const img = h('img', { class: 'story-img', alt: `Kartu Story ${ranking.title}`, width: 1080, height: 1920 });
    frame.append(img);
    const status = h('p', { class: 'msg', role: 'status' });
    const shareBtn = h('button', { class: 'btn btn-wide', type: 'button', disabled: true }, icon('share'), 'Bagikan');
    const dlBtn = h('button', { class: 'btn btn-ghost btn-wide', type: 'button', disabled: true }, 'Unduh PNG');
    const themes = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Tema kartu' },
      THEMES.map(t => h('label', null,
        h('input', { type: 'radio', name: 'rk-theme', value: t, checked: t === theme }),
        h('span', null, THEME_LABEL[t]))));

    async function draw() {
      const my = ++busy;
      file = null; shareBtn.disabled = dlBtn.disabled = true;
      frame.setAttribute('aria-busy', 'true');
      status.textContent = '';
      try {
        const f = await toFile(await render(ranking, places, { theme }), ranking);
        if (my !== busy) return;
        file = f;
        if (img.src) URL.revokeObjectURL(img.src);
        img.src = URL.createObjectURL(f);
        const canShare = canShareFiles(f);
        shareBtn.hidden = !canShare;
        dlBtn.className = canShare ? 'btn btn-ghost btn-wide' : 'btn btn-wide';
        shareBtn.disabled = dlBtn.disabled = false;
        status.textContent = canShare ? '' : 'Unduh, lalu unggah dari galeri ke Instagram Story.';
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
      shareFile(file, { title: ranking.title })   // no await before this call (user gesture)
        .then(() => toast('Dibagikan.'))
        .catch(err => { if (err.code === ErrorCode.SHARE_CANCELLED) return; download(file); toast(err.message); });
    });
    dlBtn.addEventListener('click', () => { if (file) { download(file); toast('Diunduh.'); } });

    mount(body, frame, h('div', { class: 'story-side' },
      h('fieldset', { class: 'field' }, h('legend', null, 'Tema'), themes),
      status,
      h('div', { class: 'editor-actions' }, shareBtn, dlBtn)));
    draw();
    new MutationObserver((_, obs) => {
      if (!body.isConnected) { if (img.src) URL.revokeObjectURL(img.src); busy++; obs.disconnect(); }
    }).observe(document.body, { childList: true, subtree: true });
  }).catch(err => mount(body, h('section', { class: 'empty' },
    h('h2', null, 'Kartu belum bisa dibuat'), h('p', null, err.message),
    h('a', { class: 'btn', href: href('ranking', { rankingId }) }, 'Ke list'))));

  return { title: 'Kartu list', back: true, body };
}
