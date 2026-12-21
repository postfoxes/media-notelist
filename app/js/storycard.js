// Instagram Story card on a 1080×1920 canvas (F8, F14, N9; desain 05 B `storycard`, 06 B6, 08 S7).
// The background fills the whole card; content stays out of the 250 px top/bottom areas
// that Instagram covers with its own UI.
import {
  CARD_W, CARD_H, SAFE_TOP, SAFE_BOTTOM, THEMES,
  clipQuote, wrapText, themeColors, cardFileName,
} from './logic/card.js';
import { formatRating } from './logic/rules.js';
import { initials } from './views/cover.js';
import { getAuthor } from './prefs.js';
import { displayTitle } from './logic/titles.js';

const PAD = 88;
const QUOTE_LINES = 5;   // review lines on the card (user request)
const COVER_MIN = 260;   // smallest cover height before the text gives up lines
const INNER = CARD_W - PAD * 2;
const FAMILY = '"Archivo", system-ui, sans-serif';
const STATUS = { watching: 'LAGI NONTON', dropped: 'DROP' };
const longDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

let canvas = null;                    // one canvas, reused (06 B6)
const bitmaps = new Map();            // url -> ImageBitmap|null, last few only

export { THEMES };

/** Set font incl. width axis. `wide` = 125 % (expanded), else normal. */
function font(ctx, weight, size, wide = false) {
  if ('fontStretch' in ctx) ctx.fontStretch = wide ? 'expanded' : 'normal';
  ctx.font = `${weight} ${size}px ${FAMILY}`;
}
function spacing(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`; }

async function fontsReady() {
  if (!document.fonts?.load) return;
  await Promise.all([
    document.fonts.load(`expanded 800 80px ${FAMILY}`),
    document.fonts.load(`400 40px ${FAMILY}`),
    document.fonts.load(`600 40px ${FAMILY}`),
  ]).catch(() => {});
}

/** Cover via fetch (CORS) → ImageBitmap so the canvas is not tainted. null when it cannot be loaded. */
async function loadCover(url) {
  if (!url) return null;
  if (bitmaps.has(url)) return bitmaps.get(url);
  const get = async (cache) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache, signal: ctrl.signal });
      return res.ok ? await createImageBitmap(await res.blob()) : null;
    } finally { clearTimeout(timer); }
  };
  let bmp = null;
  // A copy cached earlier by a plain <img> (no CORS headers) makes the CORS fetch fail;
  // retry once bypassing the HTTP cache.
  try { bmp = await get('default'); } catch {
    try { bmp = await get('reload'); } catch { bmp = null; }
  }
  bitmaps.set(url, bmp);
  if (bitmaps.size > 4) bitmaps.delete(bitmaps.keys().next().value);
  return bmp;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function starPath(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.48 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx[i ? 'lineTo' : 'moveTo'](cx + rad * Math.cos(a), cy + rad * Math.sin(a));
  }
  ctx.closePath();
}

function heartPath(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x + s / 2, y + s * 0.92);
  ctx.bezierCurveTo(x - s * 0.15, y + s * 0.5, x + s * 0.05, y - s * 0.05, x + s / 2, y + s * 0.25);
  ctx.bezierCurveTo(x + s * 0.95, y - s * 0.05, x + s * 1.15, y + s * 0.5, x + s / 2, y + s * 0.92);
  ctx.closePath();
}

/** Small caps label (expanded, tracked). Returns its width. */
function caps(ctx, text, x, y, color, size = 26, align = 'left') {
  font(ctx, 700, size, true); spacing(ctx, size * 0.14);
  ctx.fillStyle = color; ctx.textAlign = align;
  ctx.fillText(text, x, y);
  const w = ctx.measureText(text).width;
  ctx.textAlign = 'left'; spacing(ctx, 0);
  return w;
}

/** Author name in caps, shortened with "…" to fit maxW. Returns the drawn width. */
function byline(ctx, name, x, y, maxW, color, size, align = 'right') {
  if (!name || maxW < 80) return 0;
  font(ctx, 700, size, true); spacing(ctx, size * 0.14);
  let t = name.toUpperCase();
  while (t.length > 1 && ctx.measureText(t).width > maxW) t = t.slice(0, -2).trimEnd() + '…';
  spacing(ctx, 0);
  return caps(ctx, t, x, y, color, size, align);
}

function background(ctx, c, theme, bmp, veil = 0.66) {
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  if (theme === 'cover' && bmp) {
    // Cheap cross-browser blur: shrink to a tiny canvas, then scale back up with smoothing.
    const tiny = document.createElement('canvas');
    tiny.width = 18; tiny.height = 24;
    tiny.getContext('2d').drawImage(bmp, 0, 0, 18, 24);
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tiny, -80, -80, CARD_W + 160, CARD_H + 160);
    ctx.globalAlpha = veil; ctx.fillStyle = c.bg; ctx.fillRect(0, 0, CARD_W, CARD_H);
    ctx.restore();
  }
}

function drawCover(ctx, x, y, w, h, bmp, anime) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 70; ctx.shadowOffsetY = 30;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = anime.cover?.color || '#4a5566'; ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, x, y, w, h, 8); ctx.clip();
  if (bmp) {
    const s = Math.max(w / bmp.width, h / bmp.height);   // object-fit: cover
    const dw = bmp.width * s, dh = bmp.height * s;
    ctx.drawImage(bmp, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(x, y, w, h);
    font(ctx, 800, Math.round(w * 0.28), true);
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(initials(anime.title.main), x + w / 2, y + h / 2);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
}

/** Lay out the text blocks; returns heights so the cover can take what is left. */
function layoutText(ctx, entry, { titleLines = 3, engLines = 2 } = {}) {
  const a = entry.work;
  const m = (w, s, wide) => (font(ctx, w, s, wide), str => ctx.measureText(str).width);

  let titleSize = 76;
  let title = wrapText(displayTitle(a), INNER, m(800, titleSize, true), titleLines);
  if (title.length >= 3 || title.at(-1).endsWith('…')) {
    titleSize = 58;
    title = wrapText(displayTitle(a), INNER, m(800, titleSize, true), titleLines);
  }
  const eng = engLines && a.title.english && a.title.english.toLowerCase() !== a.title.main.toLowerCase()
    ? wrapText(a.title.english, INNER, m(500, 36), engLines) : [];
  const meta = [a.year, a.format, a.episodes && `${a.episodes} EPS`].filter(Boolean).join('  ·  ');

  const review = entry.spoiler ? '' : clipQuote(entry.review);
  const quote = review ? wrapText(review, INNER - 40, m(400, 42), QUOTE_LINES) : [];

  const titleH = title.length * titleSize * 1.06;
  const engH = eng.length ? 14 + eng.length * 46 : 0;
  const metaH = meta ? 22 + 30 : 0;
  const hasBadges = entry.rating != null || entry.liked || entry.rewatch;
  const starsH = hasBadges ? 44 + (entry.rating != null ? 120 : 60) : 0;
  const quoteH = quote.length ? 52 + quote.length * 60 : entry.spoiler && entry.review ? 52 + 30 : 0;
  return { title, titleSize, eng, meta, quote, hasBadges, height: titleH + engH + metaH + starsH + quoteH };
}

/**
 * Draw the card for an entry (entry with `.work` title snapshot, as returned by entries.get).
 * @param {object} entry
 * @param {{ theme?: 'cover'|'dark'|'light' }} [opts]
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function render(entry, { theme = 'cover', author = getAuthor() } = {}) {
  if (!THEMES.includes(theme)) theme = 'cover';
  const a = entry.work;
  const [bmp] = await Promise.all([loadCover(a.cover?.large || a.cover?.medium), fontsReady()]);
  if (!canvas) { canvas = document.createElement('canvas'); canvas.width = CARD_W; canvas.height = CARD_H; }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, CARD_W, CARD_H);
  const c = themeColors(theme, a.cover?.color);
  background(ctx, c, theme, bmp);

  // Header line inside the screen.
  const headY = SAFE_TOP + 92;
  const markW = caps(ctx, 'CINESCOPE', PAD, headY, c.ink, 26);
  ctx.fillStyle = c.star; ctx.fillRect(PAD + markW + 14, headY - 19, 10, 10);
  if (STATUS[entry.status]) caps(ctx, STATUS[entry.status], CARD_W - PAD, headY, c.mute, 24, 'right');

  // Footer line inside the screen.
  const footY = CARD_H - SAFE_BOTTOM - 72;
  const [y, mo, d] = entry.watchedOn.split('-').map(Number);
  const dateW = caps(ctx, `DITONTON ${longDate.format(new Date(y, mo - 1, d)).toUpperCase()}`, PAD, footY, c.mute, 24);
  byline(ctx, author, CARD_W - PAD, footY, CARD_W - 2 * PAD - dateW - 40, c.ink, 24);

  // Middle: cover takes the space the text does not need.
  const top = headY + 64;
  const bottom = footY - 76;
  // The review always keeps its 5 lines; when space runs short the cover shrinks first,
  // then the English subtitle drops to 1 line, then the title to 2 lines.
  let L, coverH;
  for (const opts of [{}, { engLines: 1 }, { engLines: 1, titleLines: 2 }, { engLines: 0, titleLines: 2 }]) {
    L = layoutText(ctx, entry, opts);
    coverH = bottom - top - 60 - L.height;
    if (coverH >= COVER_MIN) break;
  }
  coverH = Math.max(COVER_MIN, Math.min(780, coverH));
  const coverW = Math.round(coverH / 1.42);
  const free = bottom - top - (coverH + 60 + L.height);
  let yy = top + Math.max(0, free * 0.5);
  drawCover(ctx, PAD, yy, coverW, coverH, bmp, a);
  yy += coverH + 60;

  font(ctx, 800, L.titleSize, true); spacing(ctx, -L.titleSize * 0.015);
  ctx.fillStyle = c.ink;
  for (const line of L.title) { yy += L.titleSize * 0.9; ctx.fillText(line, PAD, yy); yy += L.titleSize * 0.16; }
  spacing(ctx, 0);
  if (L.eng.length) {
    yy += 14; font(ctx, 500, 36); ctx.fillStyle = c.mute;
    for (const line of L.eng) { yy += 38; ctx.fillText(line, PAD, yy); yy += 8; }
  }
  if (L.meta) { yy += 22 + 26; caps(ctx, L.meta, PAD, yy, c.mute, 24); yy += 4; }

  if (L.hasBadges) {
    yy += 44;
    const rowH = entry.rating != null ? 120 : 60;
    const base = yy + rowH - 8;                 // baseline of the big score
    let x = PAD;
    if (entry.rating != null) {
      font(ctx, 800, 140, true); spacing(ctx, -5); ctx.fillStyle = c.ink;
      const n = formatRating(entry.rating);
      ctx.fillText(n, x - 4, base); x += ctx.measureText(n).width + 8;
      spacing(ctx, 0);
      x += caps(ctx, '/10', x, base, c.mute, 30) + 40;
    }
    const mid = entry.rating != null ? base - 44 : yy + 30;
    if (entry.liked) { heartPath(ctx, x, mid - 26, 54); ctx.fillStyle = c.accent; ctx.fill(); x += 54 + 30; }
    if (entry.rewatch) caps(ctx, 'TONTON ULANG', x, mid + 9, c.mute, 24);
    yy += rowH;
  }

  if (L.quote.length) {
    yy += 52;
    ctx.fillStyle = c.rule;
    ctx.fillRect(PAD, yy - 4, 6, L.quote.length * 60 - 8);
    font(ctx, 400, 42); ctx.fillStyle = c.ink;
    let qy = yy - 4;
    for (const line of L.quote) { qy += 44; ctx.fillText(line, PAD + 40, qy); qy += 16; }
  } else if (entry.spoiler && entry.review) {
    yy += 52 + 26;
    caps(ctx, 'REVIEW BERISI SPOILER', PAD, yy, c.mute, 24);
  }
  return canvas;
}

/** PNG File from the card canvas (canvas PNGs carry no EXIF/location — 08 S7). */
export function toFile(cv, entry) {
  return new Promise((resolve, reject) => {
    cv.toBlob(blob => blob
      ? resolve(new File([blob], cardFileName(displayTitle(entry.work), entry.watchedOn), { type: 'image/png' }))
      : reject(new Error('Gagal membuat gambar kartu.')), 'image/png');
  });
}

// Drawing helpers shared with the TikTok carousel (slides.js, Langkah 06).
export { font, spacing, fontsReady, loadCover, caps, byline, background, drawCover, heartPath, longDate, STATUS };
