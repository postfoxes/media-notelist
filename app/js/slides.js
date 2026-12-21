// TikTok carousel slides, 1080×1920 each (Langkah 06). Layout plan comes from logic/longreview.planSlides;
// this module only draws. Content stays clear of TikTok's top tabs, right-hand buttons and bottom caption.
import { wrapText, themeColors, cardFileName } from './logic/card.js';
import { formatRating } from './logic/rules.js';
import {
  SLIDE_W, SLIDE_H, TT_SAFE_TOP, TT_SAFE_BOTTOM, TT_SAFE_RIGHT, TT_PAD, TEXT_W, BODY_FONT, BODY_LINE,
  planSlides, slideFileName,
} from './logic/longreview.js';
import {
  font, spacing, fontsReady, loadCover, caps, byline, background, drawCover, heartPath, longDate, STATUS,
} from './storycard.js';
import { getAuthor } from './prefs.js';
import { displayTitle } from './logic/titles.js';

const RIGHT = SLIDE_W - TT_SAFE_RIGHT;      // right edge of text (TikTok buttons beyond)
const TOP = TT_SAFE_TOP + 70;              // header baseline
const ZONE_TOP = TOP + 70;                 // content starts here
const ZONE_BOTTOM = SLIDE_H - TT_SAFE_BOTTOM;

let canvas = null;
let measureCtx = null;

/** Width of body text at the body font (for planSlides). */
export function measureBody() {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  font(measureCtx, 400, BODY_FONT);
  return s => measureCtx.measureText(s).width;
}

/** Fonts loaded + body measure, for live line counters in the editor. */
export async function ready() {
  await fontsReady();
  return measureBody();
}

/** Plan slides for an entry's long review (fonts must be ready for exact wrapping). */
export async function plan(review) {
  await fontsReady();
  return planSlides(review, measureBody());
}

function header(ctx, c, slide, entry) {
  if (slide.kind === 'open') {
    const w = caps(ctx, 'CINESCOPE', TT_PAD, TOP, c.ink, 26);
    ctx.fillStyle = c.star; ctx.fillRect(TT_PAD + w + 14, TOP - 19, 10, 10);
  } else {
    // Anime title as a running head, clipped to fit next to the page number.
    font(ctx, 700, 24, true);
    const t = wrapText(displayTitle(entry.work).toUpperCase(), RIGHT - TT_PAD - 160, s => (spacing(ctx, 3.4), ctx.measureText(s).width), 1)[0];
    caps(ctx, t, TT_PAD, TOP, c.mute, 24);
  }
  caps(ctx, `${slide.index}/${slide.total}`, RIGHT, TOP, c.ink, 26, 'right');
}

function bigScore(ctx, c, rating, x, base, size) {
  font(ctx, 800, size, true); spacing(ctx, -size * 0.035); ctx.fillStyle = c.ink;
  const n = formatRating(rating);
  ctx.fillText(n, x - size * 0.03, base);
  const w = ctx.measureText(n).width;
  spacing(ctx, 0);
  return w + caps(ctx, '/10', x + w + 8, base, c.mute, Math.round(size * 0.22)) + 8;
}

function drawOpen(ctx, c, entry, review, bmp, author) {
  const a = entry.work;
  font(ctx, 800, 72, true);
  const title = wrapText(displayTitle(a), TEXT_W, s => ctx.measureText(s).width, 3);
  font(ctx, 600, 46);
  const hook = review.hook ? wrapText(review.hook, TEXT_W, s => ctx.measureText(s).width, 4) : [];
  const meta = [a.year, a.format, a.episodes && `${a.episodes} EPS`].filter(Boolean).join('  ·  ');
  const textH = title.length * 78 + (meta ? 56 : 0) + (author ? 46 : 0) + (entry.rating != null ? 190 : 0) + (hook.length ? 40 + hook.length * 62 : 0);
  const coverH = Math.max(300, Math.min(600, ZONE_BOTTOM - ZONE_TOP - 56 - textH));
  const coverW = Math.round(coverH / 1.42);
  let y = ZONE_TOP + Math.max(0, (ZONE_BOTTOM - ZONE_TOP - 56 - textH - coverH) * 0.4);
  drawCover(ctx, TT_PAD, y, coverW, coverH, bmp, a);
  y += coverH + 56;
  font(ctx, 800, 72, true); spacing(ctx, -1); ctx.fillStyle = c.ink;
  for (const l of title) { y += 66; ctx.fillText(l, TT_PAD, y); y += 12; }
  spacing(ctx, 0);
  if (meta) { y += 46; caps(ctx, meta, TT_PAD, y, c.mute, 24); y += 10; }
  if (author) { y += 46; byline(ctx, `ULASAN ${author}`, TT_PAD, y, TEXT_W, c.ink, 24, 'left'); }
  if (entry.rating != null) {
    y += 170;
    const w = bigScore(ctx, c, entry.rating, TT_PAD, y, 150);
    if (entry.liked) { heartPath(ctx, TT_PAD + w + 30, y - 80, 56); ctx.fillStyle = c.accent; ctx.fill(); }
    y += 20;
  }
  if (hook.length) {
    y += 40; font(ctx, 600, 46); ctx.fillStyle = c.ink;
    for (const l of hook) { y += 50; ctx.fillText(l, TT_PAD, y); y += 12; }
  }
}

function drawSection(ctx, c, slide) {
  let y = ZONE_TOP;
  if (slide.heading) {
    if (slide.spoiler) { y += 30; caps(ctx, 'SPOILER', TT_PAD, y, c.accent, 24); y += 20; }
    font(ctx, 800, 64, true);
    const t = wrapText(slide.title || 'Ulasan', TEXT_W, s => ctx.measureText(s).width, 2);
    spacing(ctx, -1); ctx.fillStyle = c.ink;
    for (const l of t) { y += 60; ctx.fillText(l, TT_PAD, y); y += 12; }
    spacing(ctx, 0);
    if (slide.rating != null) { y += 74; bigScore(ctx, c, slide.rating, TT_PAD, y, 68); }
    y += 40;
  } else if (slide.own) {
    // A slide written by hand without a title: text starts where a continuation label would sit.
    if (slide.spoiler) caps(ctx, 'SPOILER', TT_PAD, y + 30, c.accent, 24);
    y += 60;
  } else {
    y += 30;
    caps(ctx, `${(slide.title || 'Ulasan').toUpperCase()} · LANJUTAN`, TT_PAD, y, c.mute, 24);
    y += 30;
  }
  if (!slide.lines.length) return;
  ctx.fillStyle = c.rule;
  const blocks = slide.lines.length * BODY_LINE;
  ctx.fillRect(TT_PAD, y + 8, 6, blocks - 14);
  font(ctx, 400, BODY_FONT); ctx.fillStyle = c.ink;
  for (const l of slide.lines) { y += BODY_LINE; if (l) ctx.fillText(l, TT_PAD + 36, y - 14); }
}

function drawQuote(ctx, c, slide) {
  font(ctx, 700, 66);
  const lines = wrapText(slide.text, TEXT_W - 20, s => ctx.measureText(s).width, 8);
  const h = 150 + lines.length * 84;
  let y = ZONE_TOP + Math.max(0, (ZONE_BOTTOM - ZONE_TOP - h) / 2);
  font(ctx, 800, 220, true); ctx.fillStyle = c.star;
  ctx.fillText('“', TT_PAD - 8, y + 170);
  y += 150;
  font(ctx, 700, 66); ctx.fillStyle = c.ink;
  for (const l of lines) { y += 72; ctx.fillText(l, TT_PAD, y); y += 12; }
}

function drawSpoiler(ctx, c) {
  let y = ZONE_TOP + (ZONE_BOTTOM - ZONE_TOP) / 2 - 200;
  font(ctx, 800, 150, true); spacing(ctx, -4); ctx.fillStyle = c.accent;
  ctx.fillText('SPOILER', TT_PAD - 6, y);
  spacing(ctx, 0);
  font(ctx, 600, 48); ctx.fillStyle = c.ink;
  y += 110; ctx.fillText('Slide berikutnya', TT_PAD, y);
  y += 62; ctx.fillText('berisi spoiler.', TT_PAD, y);
  y += 100; caps(ctx, 'BELUM NONTON? BERHENTI DI SINI', TT_PAD, y, c.mute, 24);
}

function drawClose(ctx, c, slide, entry, author) {
  const a = entry.work;
  let y = ZONE_TOP + 30;
  caps(ctx, 'NILAI AKHIR', TT_PAD, y, c.mute, 24);
  font(ctx, 800, 60, true);
  const title = wrapText(displayTitle(a), TEXT_W, s => ctx.measureText(s).width, 2);
  spacing(ctx, -1); ctx.fillStyle = c.ink;
  y += 20;
  for (const l of title) { y += 58; ctx.fillText(l, TT_PAD, y); y += 10; }
  spacing(ctx, 0);
  if (entry.rating != null) {
    y += 210;
    const w = bigScore(ctx, c, entry.rating, TT_PAD, y, 200);
    if (entry.liked) { heartPath(ctx, TT_PAD + w + 30, y - 110, 64); ctx.fillStyle = c.accent; ctx.fill(); }
  } else {
    y += 80; caps(ctx, 'TANPA RATING', TT_PAD, y, c.mute, 30);
  }
  y += 40;
  // All aspects stay; rows get tighter (86 → 56 px) to leave room for the date and author lines.
  const rows = slide.aspects.slice(0, 8);
  if (rows.length) {
    const room = ZONE_BOTTOM - (author ? 130 : 90) - y;
    const rowH = Math.max(56, Math.min(86, Math.floor(room / rows.length)));
    const small = rowH < 76;
    for (const r of rows) {
      ctx.fillStyle = c.rule; ctx.globalAlpha = 0.35; ctx.fillRect(TT_PAD, y, TEXT_W, 2); ctx.globalAlpha = 1;
      y += rowH - 24;
      font(ctx, 500, small ? 34 : 40); ctx.fillStyle = c.ink;
      const name = wrapText(r.title, TEXT_W - 200, s => ctx.measureText(s).width, 1)[0];
      ctx.fillText(name, TT_PAD, y);
      font(ctx, 800, small ? 38 : 44, true); ctx.textAlign = 'right';
      ctx.fillText(formatRating(r.rating), RIGHT, y);
      ctx.textAlign = 'left';
      y += 24;
    }
  }
  const [yy, mo, d] = entry.watchedOn.split('-').map(Number);
  const status = STATUS[entry.status] ? `  ·  ${STATUS[entry.status]}` : '';
  caps(ctx, `DITONTON ${longDate.format(new Date(yy, mo - 1, d)).toUpperCase()}${status}`, TT_PAD, ZONE_BOTTOM - 40, c.mute, 22);
  if (author) byline(ctx, `ULASAN ${author}`, TT_PAD, ZONE_BOTTOM - 84, TEXT_W, c.ink, 24, 'left');
}

/**
 * Draw one slide. Returns the shared canvas (copy it before drawing the next slide).
 * @param {object} slide from planSlides
 * @param {object} entry entry with `.work`
 * @param {object} review normalized long review
 * @param {{ theme?: string }} [opts]
 */
export async function renderSlide(slide, entry, review, { theme = review.theme || 'cover', author = getAuthor() } = {}) {
  const a = entry.work;
  const [bmp] = await Promise.all([loadCover(a.cover?.large || a.cover?.medium), fontsReady()]);
  if (!canvas) { canvas = document.createElement('canvas'); canvas.width = SLIDE_W; canvas.height = SLIDE_H; }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, SLIDE_W, SLIDE_H);
  const c = themeColors(theme, a.cover?.color);
  background(ctx, c, theme, bmp, 0.86);   // text-heavy slides need a darker veil than the Story card
  header(ctx, c, slide, entry);
  if (slide.kind === 'open') drawOpen(ctx, c, entry, review, bmp, author);
  else if (slide.kind === 'section') drawSection(ctx, c, slide);
  else if (slide.kind === 'quote') drawQuote(ctx, c, slide);
  else if (slide.kind === 'spoiler') drawSpoiler(ctx, c);
  else drawClose(ctx, c, slide, entry, author);
  return canvas;
}

/** PNG blob of the shared canvas. */
export function toBlob(cv) {
  return new Promise((resolve, reject) => cv.toBlob(b => (b ? resolve(b) : reject(new Error('Gagal membuat gambar slide.'))), 'image/png'));
}

/** Render every slide to PNG Files, named in carousel order. `onSlide(file, i, total)` fires as each is ready. */
export async function renderAll(slides, entry, review, { theme, onSlide, isCancelled } = {}) {
  const base = cardFileName(displayTitle(entry.work), entry.watchedOn);
  const files = [];
  for (const s of slides) {
    if (isCancelled?.()) return null;
    const blob = await toBlob(await renderSlide(s, entry, review, { theme }));
    files.push(new File([blob], slideFileName(base, s.index), { type: 'image/png' }));
    onSlide?.(files.at(-1), files.length - 1, slides.length);
  }
  return files;
}
