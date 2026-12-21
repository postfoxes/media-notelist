// Instagram Story card on a 1080×1920 canvas (F8, F14, N9; desain 05 B `storycard`, 06 B6, 08 S7).
import {
  CARD_W, CARD_H, SAFE_TOP, SAFE_BOTTOM, THEMES,
  clipQuote, wrapText, starFills, themeColors, cardFileName,
} from './logic/card.js';
import { initials } from './views/cover.js';

const PAD = 96;                       // side padding
const INNER = CARD_W - PAD * 2;
const DISPLAY = '"Zen Kaku Gothic New", "Inter", system-ui, sans-serif';
const TEXT = '"Inter", system-ui, sans-serif';
const STATUS = { watching: 'SEDANG DITONTON', dropped: 'DROP' };
const longDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

let canvas = null;                    // one canvas, reused (06 B6)
const bitmaps = new Map();            // url -> ImageBitmap|null, last few only

export { THEMES };

async function fontsReady() {
  if (!document.fonts?.load) return;
  await Promise.all([
    document.fonts.load(`700 80px ${DISPLAY}`),
    document.fonts.load(`400 40px ${TEXT}`),
    document.fonts.load(`600 40px ${TEXT}`),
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

function heartPath(ctx, x, y, s) { // top-left x,y; size s
  ctx.beginPath();
  ctx.moveTo(x + s / 2, y + s * 0.92);
  ctx.bezierCurveTo(x - s * 0.15, y + s * 0.5, x + s * 0.05, y - s * 0.05, x + s / 2, y + s * 0.25);
  ctx.bezierCurveTo(x + s * 0.95, y - s * 0.05, x + s * 1.15, y + s * 0.5, x + s / 2, y + s * 0.92);
  ctx.closePath();
}

function drawStars(ctx, x, cy, size, rating, c) {
  const fills = starFills(rating);
  const gap = size * 0.18;
  fills.forEach((f, i) => {
    const cx = x + i * (size + gap) + size / 2;
    starPath(ctx, cx, cy, size / 2);
    ctx.fillStyle = c.starOff; ctx.fill();
    if (f > 0) {
      ctx.save();
      starPath(ctx, cx, cy, size / 2); ctx.clip();
      ctx.fillStyle = c.star;
      ctx.fillRect(cx - size / 2, cy - size / 2, size * f, size);
      ctx.restore();
    }
  });
  return fills.length * (size + gap) - gap;
}

function pill(ctx, x, cy, text, c, { fill, ink }) {
  ctx.font = `600 30px ${TEXT}`;
  const w = ctx.measureText(text).width + 44;
  roundRect(ctx, x, cy - 27, w, 54, 27);
  ctx.fillStyle = fill; ctx.fill();
  ctx.fillStyle = ink; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 22, cy + 1);
  ctx.textBaseline = 'alphabetic';
  return w;
}

function background(ctx, c, theme, bmp) {
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  if (theme === 'cover' && bmp) {
    // Cheap cross-browser blur: shrink to a tiny canvas, then scale back up with smoothing.
    const tiny = document.createElement('canvas');
    tiny.width = 18; tiny.height = 32;
    const t = tiny.getContext('2d');
    t.drawImage(bmp, 0, 0, 18, 32);
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 0.9;
    ctx.drawImage(tiny, -60, -60, CARD_W + 120, CARD_H + 120);
    ctx.restore();
    ctx.globalAlpha = 0.62; ctx.fillStyle = c.bg; ctx.fillRect(0, 0, CARD_W, CARD_H); ctx.globalAlpha = 1;
  }
  const g = ctx.createRadialGradient(CARD_W / 2, 520, 80, CARD_W / 2, 520, 1100);
  g.addColorStop(0, theme === 'light' ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.06)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, CARD_W, CARD_H);
  const v = ctx.createLinearGradient(0, CARD_H * 0.55, 0, CARD_H);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, theme === 'light' ? 'rgba(120,90,160,0.10)' : 'rgba(0,0,0,0.35)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, CARD_W, CARD_H);
}

function drawCover(ctx, x, y, w, h, bmp, anime, c) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24;
  roundRect(ctx, x, y, w, h, 28);
  ctx.fillStyle = anime.cover?.color || '#5b4a8a'; ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, x, y, w, h, 28); ctx.clip();
  if (bmp) {
    const s = Math.max(w / bmp.width, h / bmp.height);   // object-fit: cover
    const dw = bmp.width * s, dh = bmp.height * s;
    ctx.drawImage(bmp, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#ffffff'; ctx.font = `700 ${Math.round(w * 0.3)}px ${DISPLAY}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(initials(anime.title.romaji), x + w / 2, y + h / 2);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2;
  roundRect(ctx, x + 1, y + 1, w - 2, h - 2, 27); ctx.stroke();
}

/** Lay out the text blocks; returns heights so the cover can take what is left. */
function layoutText(ctx, entry, quoteLines) {
  const a = entry.anime;
  const m = font => (ctx.font = font, s => ctx.measureText(s).width);

  let titleSize = 80;
  let title = wrapText(a.title.romaji, INNER, m(`700 ${titleSize}px ${DISPLAY}`), 3);
  if (title.length === 3 || title.at(-1).endsWith('…')) {
    titleSize = 64;
    title = wrapText(a.title.romaji, INNER, m(`700 ${titleSize}px ${DISPLAY}`), 3);
  }
  const eng = a.title.english && a.title.english.toLowerCase() !== a.title.romaji.toLowerCase()
    ? wrapText(a.title.english, INNER, m(`500 38px ${TEXT}`), 2) : [];
  const meta = [a.year, a.format, a.episodes && `${a.episodes} eps`].filter(Boolean).join('  ·  ');

  const review = entry.spoiler ? '' : clipQuote(entry.review);
  const quote = review ? wrapText(review, INNER - 80, m(`400 40px ${TEXT}`), quoteLines) : [];

  const titleH = title.length * titleSize * 1.14;
  const engH = eng.length ? 12 + eng.length * 48 : 0;
  const metaH = meta ? 18 + 40 : 0;
  const hasBadges = entry.rating != null || entry.liked || entry.rewatch;
  const starsH = hasBadges ? 40 + 80 : 0;
  const quoteH = quote.length ? 48 + 56 + quote.length * 58 + 40
    : entry.spoiler && entry.review ? 48 + 54 : 0;
  return { title, titleSize, eng, meta, quote, hasBadges, height: titleH + engH + metaH + starsH + quoteH };
}

/**
 * Draw the card for an entry (entry with `.anime` snapshot, as returned by entries.get).
 * @param {object} entry
 * @param {{ theme?: 'cover'|'dark'|'light' }} [opts]
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function render(entry, { theme = 'cover' } = {}) {
  if (!THEMES.includes(theme)) theme = 'cover';
  const a = entry.anime;
  const [bmp] = await Promise.all([loadCover(a.cover?.large || a.cover?.medium), fontsReady()]);
  if (!canvas) { canvas = document.createElement('canvas'); canvas.width = CARD_W; canvas.height = CARD_H; }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, CARD_W, CARD_H);
  const c = themeColors(theme, a.cover?.color);
  background(ctx, c, theme, bmp);

  // Header (inside the top safe line).
  const headY = SAFE_TOP + 20;
  ctx.fillStyle = c.accent;
  starPath(ctx, PAD + 18, headY - 11, 18); ctx.fill();
  ctx.fillStyle = c.ink; ctx.font = `700 30px ${TEXT}`;
  ctx.fillText('ANIME DIARY', PAD + 48, headY);
  if (STATUS[entry.status]) {
    ctx.font = `600 30px ${TEXT}`;
    const tw = ctx.measureText(STATUS[entry.status]).width + 44;
    pill(ctx, CARD_W - PAD - tw, headY - 10, STATUS[entry.status], c, { fill: c.panel, ink: c.ink });
  }

  // Footer (above the bottom safe line).
  const footY = CARD_H - SAFE_BOTTOM - 10;
  ctx.fillStyle = c.mute; ctx.font = `500 32px ${TEXT}`;
  const [y, mo, d] = entry.watchedOn.split('-').map(Number);
  ctx.fillText(`Ditonton ${longDate.format(new Date(y, mo - 1, d))}`, PAD, footY);

  // Middle: cover takes the space the text does not need.
  const top = headY + 60;
  const bottom = footY - 70;
  // Prefer a longer quote over a bigger cover, down to a 460 px cover and 3 quote lines.
  let L = layoutText(ctx, entry, 6);
  let coverH = bottom - top - 56 - L.height;
  for (let lines = 5; coverH < 460 && lines >= 3 && L.quote.length > lines; lines--) {
    L = layoutText(ctx, entry, lines);
    coverH = bottom - top - 56 - L.height;
  }
  coverH = Math.max(420, Math.min(860, coverH));
  const coverW = Math.round(coverH / 1.42);
  const free = bottom - top - (coverH + 56 + L.height);
  let yy = top + Math.max(0, free * 0.4);
  drawCover(ctx, (CARD_W - coverW) / 2, yy, coverW, coverH, bmp, a, c);
  yy += coverH + 56;

  ctx.fillStyle = c.ink; ctx.font = `700 ${L.titleSize}px ${DISPLAY}`;
  for (const line of L.title) { yy += L.titleSize * 0.92; ctx.fillText(line, PAD, yy); yy += L.titleSize * 0.22; }
  if (L.eng.length) {
    yy += 12; ctx.fillStyle = c.mute; ctx.font = `500 38px ${TEXT}`;
    for (const line of L.eng) { yy += 40; ctx.fillText(line, PAD, yy); yy += 8; }
  }
  if (L.meta) { yy += 18 + 32; ctx.fillStyle = c.mute; ctx.font = `500 32px ${TEXT}`; ctx.fillText(L.meta, PAD, yy); yy += 8; }

  if (L.hasBadges) {
    yy += 40;
    const cy = yy + 40;
    let x = PAD;
    if (entry.rating != null) {
      x += drawStars(ctx, x, cy, 72, entry.rating, c) + 20;
      ctx.fillStyle = c.ink; ctx.font = `700 44px ${TEXT}`; ctx.textBaseline = 'middle';
      const num = String(entry.rating / 2).replace('.', ',');
      ctx.fillText(num, x, cy + 2); x += ctx.measureText(num).width + 32;
      ctx.textBaseline = 'alphabetic';
    }
    if (entry.liked) { heartPath(ctx, x, cy - 30, 62); ctx.fillStyle = c.accent; ctx.fill(); x += 62 + 28; }
    if (entry.rewatch) pill(ctx, x, cy, '↻ Tonton ulang', c, { fill: c.panel, ink: c.ink });
    yy += 80;
  }

  if (L.quote.length) {
    yy += 48;
    const h = 56 + L.quote.length * 58 + 40 - 40;
    roundRect(ctx, PAD, yy, INNER, h + 40, 32);
    ctx.fillStyle = c.panel; ctx.fill();
    ctx.fillStyle = c.accent; ctx.font = `700 96px ${DISPLAY}`;
    ctx.fillText('“', PAD + 28, yy + 92);
    ctx.fillStyle = c.ink; ctx.font = `400 40px ${TEXT}`;
    let qy = yy + 56;
    for (const line of L.quote) { qy += 44; ctx.fillText(line, PAD + 80, qy); qy += 14; }
  } else if (entry.spoiler && entry.review) {
    yy += 48;
    pill(ctx, PAD, yy + 27, 'Review mengandung spoiler', c, { fill: c.panel, ink: c.mute });
  }
  return canvas;
}

/** PNG File from the card canvas (canvas PNGs carry no EXIF/location — 08 S7). */
export function toFile(cv, entry) {
  return new Promise((resolve, reject) => {
    cv.toBlob(blob => blob
      ? resolve(new File([blob], cardFileName(entry.anime.title.romaji, entry.watchedOn), { type: 'image/png' }))
      : reject(new Error('Gagal membuat gambar kartu.')), 'image/png');
  });
}
