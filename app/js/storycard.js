// Instagram Story card on a 1080×1920 canvas (F8, F14, N9; desain 05 B `storycard`, 06 B6, 08 S7).
// The background fills the whole card; content stays out of the 250 px top/bottom areas
// that Instagram covers with its own UI.
import {
  CARD_W, CARD_H, SAFE_TOP, SAFE_BOTTOM, THEMES,
  clipQuote, wrapText, wrapParts, themeColors, cardFileName, metaLine,
} from './logic/card.js';
import { formatRating } from './logic/rules.js';
import { initials } from './views/cover.js';
import { getAuthor } from './prefs.js';
import { displayTitle } from './logic/titles.js';

const PAD = 88;
const QUOTE_LINES = 5;   // up to here the cover stands above the title; a longer review uses the side layout
const QUOTE_LINES_LONG = 12;   // most review lines on the card (user request)
const QUOTE = { size: 42, line: 60 };
const QUOTE_SMALL = { size: 38, line: 54 };   // from 10 lines on, so 12 lines leave room for the cover
const COVER_SIDE_MAX = 480;   // cover height in the side layout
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

function background(ctx, c, theme, bmp, veil = 0.66, height = CARD_H) {
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, CARD_W, height);
  if (theme === 'cover' && bmp) {
    // Cheap cross-browser blur: shrink to a tiny canvas, then scale back up with smoothing.
    const tiny = document.createElement('canvas');
    tiny.width = 18; tiny.height = 24;
    tiny.getContext('2d').drawImage(bmp, 0, 0, 18, 24);
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tiny, -80, -80, CARD_W + 160, height + 160);
    ctx.globalAlpha = veil; ctx.fillStyle = c.bg; ctx.fillRect(0, 0, CARD_W, height);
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
function layoutText(ctx, entry, quote, { titleLines = 3, engLines = 2 } = {}) {
  const a = entry.work;
  const m = (w, s, wide) => (font(ctx, w, s, wide), str => ctx.measureText(str).width);

  let titleSize = 76;
  let title = wrapText(a.title.main, INNER, m(800, titleSize, true), titleLines);   // season is in the info line
  if (title.length >= 3 || title.at(-1).endsWith('…')) {
    titleSize = 58;
    title = wrapText(a.title.main, INNER, m(800, titleSize, true), titleLines);
  }
  const eng = engLines && a.title.english && a.title.english.toLowerCase() !== a.title.main.toLowerCase()
    ? wrapText(a.title.english, INNER, m(500, 36), engLines) : [];
  const meta = metaLine(a);

  const titleH = title.length * titleSize * 1.06;
  const engH = eng.length ? 14 + eng.length * 46 : 0;
  const metaH = meta ? 22 + 30 : 0;
  const hasBadges = entry.rating != null || entry.liked || entry.rewatch;
  const starsH = hasBadges ? 44 + (entry.rating != null ? 120 : 60) : 0;
  const quoteH = quote.length ? 52 + quote.length * QUOTE.line : entry.spoiler && entry.review ? 52 + 30 : 0;
  return { title, titleSize, eng, meta, hasBadges, height: titleH + engH + metaH + starsH + quoteH };
}

/** Review lines and their type size; no lines for a spoiler or an empty review. */
function layoutQuote(ctx, entry) {
  const review = entry.spoiler ? '' : clipQuote(entry.review);
  if (!review) return { lines: [], ...QUOTE };
  const wrap = (t, max) => { font(ctx, 400, t.size); return wrapText(review, INNER - 40, s => ctx.measureText(s).width, max); };
  const lines = wrap(QUOTE);
  if (lines.length <= 9) return { lines, ...QUOTE };
  return { lines: wrap(QUOTE_SMALL, QUOTE_LINES_LONG), ...QUOTE_SMALL };
}

/** The review with its rule on the left; `y` is the top of the block. */
function drawQuote(ctx, c, q, y) {
  ctx.fillStyle = c.rule;
  ctx.fillRect(PAD, y, 6, q.lines.length * q.line - 8);
  font(ctx, 400, q.size); ctx.fillStyle = c.ink;
  q.lines.forEach((line, i) => ctx.fillText(line, PAD + 40, y + i * q.line + q.size + 2));
}

/** Title, info and score next to the cover, for the side layout. Picks the largest title that fits `maxH`. */
function layoutSide(ctx, entry, w, maxH) {
  const a = entry.work;
  const m = (wt, s, wide) => (font(ctx, wt, s, wide), str => ctx.measureText(str).width);
  font(ctx, 700, 24, true); spacing(ctx, 24 * 0.14);
  const meta = wrapParts([...metaLine(a).split('  ·  '), entry.rewatch && 'TONTON ULANG'], w, s => ctx.measureText(s).width);
  spacing(ctx, 0);
  const hasEng = a.title.english && a.title.english.toLowerCase() !== a.title.main.toLowerCase();
  const metaH = meta.length ? 18 + meta.length * 36 : 0;
  const scoreH = entry.rating != null ? 122 : entry.liked ? 84 : 0;
  let L;
  for (const [size, titleLines, engLines] of [[60, 3, 2], [60, 3, 1], [50, 4, 1], [42, 4, 1], [42, 4, 0], [36, 5, 0], [36, 3, 0]]) {
    const measure = m(800, size, true);
    const title = wrapText(a.title.main, w, measure, titleLines);
    const whole = !title.at(-1).endsWith('…') && a.title.main.split(/\s+/).every(x => measure(x) <= w);
    const eng = hasEng && engLines ? wrapText(a.title.english, w, m(500, 32), engLines) : [];
    const height = title.length * size * 1.06 + (eng.length ? 10 + eng.length * 40 : 0) + metaH + scoreH;
    L = { title, size, eng, meta, height };
    if (whole && height <= maxH) break;
  }
  return L;
}

/** Long review: small cover with title, info and score beside it, the review below over the full width. */
function drawSideLayout(ctx, c, entry, q, bmp, top, bottom) {
  const quoteH = q.lines.length * q.line - 8;
  const coverH = Math.min(COVER_SIDE_MAX, bottom - top - 56 - quoteH);
  const coverW = Math.round(coverH / 1.42);
  const y0 = top + (bottom - top - coverH - 56 - quoteH) / 2;
  drawCover(ctx, PAD, y0, coverW, coverH, bmp, entry.work);

  const x = PAD + coverW + 44;
  const L = layoutSide(ctx, entry, CARD_W - PAD - x, coverH);
  let y = y0 + Math.max(0, coverH - L.height);   // sits on the cover's bottom edge
  font(ctx, 800, L.size, true); ctx.fillStyle = c.ink;
  for (const line of L.title) { ctx.fillText(line, x, y + L.size * 0.9); y += L.size * 1.06; }
  if (L.eng.length) {
    y += 10; font(ctx, 500, 32); ctx.fillStyle = c.mute;
    for (const line of L.eng) { ctx.fillText(line, x, y + 32); y += 40; }
  }
  if (L.meta.length) {
    y += 18;
    for (const line of L.meta) { caps(ctx, line, x, y + 26, c.mute, 24); y += 36; }
  }
  const base = y0 + coverH - 2;
  let bx = x;
  if (entry.rating != null) {
    font(ctx, 800, 112, true); spacing(ctx, -4); ctx.fillStyle = c.ink;
    const n = formatRating(entry.rating);
    ctx.fillText(n, bx - 3, base); bx += ctx.measureText(n).width + 6;
    spacing(ctx, 0);
    bx += caps(ctx, '/10', bx, base, c.mute, 26) + 28;
  }
  if (entry.liked) { heartPath(ctx, bx, base - (entry.rating != null ? 64 : 50), 50); ctx.fillStyle = c.accent; ctx.fill(); }

  drawQuote(ctx, c, q, y0 + coverH + 56);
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
  const q = layoutQuote(ctx, entry);
  if (q.lines.length > QUOTE_LINES) {
    drawSideLayout(ctx, c, entry, q, bmp, top, bottom);
    return canvas;
  }
  // The review always keeps its lines (up to 5 here); when space runs short the cover shrinks first,
  // then the English subtitle drops to 1 line, then the title to 2 lines.
  let L, coverH;
  for (const opts of [{}, { engLines: 1 }, { engLines: 1, titleLines: 2 }, { engLines: 0, titleLines: 2 }]) {
    L = layoutText(ctx, entry, q.lines, opts);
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

  if (q.lines.length) {
    drawQuote(ctx, c, q, yy + 48);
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
