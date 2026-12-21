// Pure helpers for the long review / TikTok carousel (Langkah 06): validation and slide planning.
// No DOM, so it runs under `node --test`.
import { AppError, ErrorCode } from '../errors.js';
import { RATING_MIN, RATING_MAX } from './rules.js';
import { wrapText } from './card.js';

export const HOOK_MAX = 140;
export const QUOTE_MAX_LONG = 160;
export const SECTION_TITLE_MAX = 40;
export const SECTION_BODY_MAX = 3000;
export const SECTIONS_MAX = 8;
export const TOTAL_MAX = 12000;
export const SLIDES_MAX = 20;
export const SLIDE_ITEMS_MAX = 16;      // own slides in "per slide" mode (20 minus opening, quote, warning, closing)
export const SLIDE_BODY_MAX = 1500;
export const MODES = ['sections', 'slides'];
export const DEFAULT_TITLES = ['Cerita', 'Karakter', 'Animasi', 'Musik', 'Kesimpulan'];

// Slide geometry (1080×1920). TikTok covers the top tabs, the right-hand buttons and the caption at the bottom.
export const SLIDE_W = 1080;
export const SLIDE_H = 1920;
export const TT_SAFE_TOP = 220;
export const TT_SAFE_BOTTOM = 500;
export const TT_SAFE_RIGHT = 160;
export const TT_PAD = 88;
export const TEXT_W = SLIDE_W - TT_PAD - TT_SAFE_RIGHT; // 832 px
export const BODY_FONT = 40;
export const BODY_LINE = 58;
export const LINES_PER_SLIDE = 17;     // body lines on a continuation slide
export const LINES_WITH_HEADING = 14;  // body lines on a section's first slide (heading takes the rest)

const str = v => (typeof v === 'string' ? v : v == null ? '' : null);

/**
 * Validate and normalize a long review.
 * Two ways of writing: `mode: 'sections'` (Cerita, Animasi, …; split into slides automatically) or
 * `mode: 'slides'` (each item is exactly one slide). Both lists are kept, so switching loses nothing.
 * @param {Record<string, any>} input { mode, hook, sections[], slides[], pullQuote, theme }
 * @returns {{ mode: string, hook: string, sections: object[], slides: object[], pullQuote: string, theme: string }}
 * @throws {AppError} VALIDATION_FAILED with details.fields
 */
export function validateLongReview(input) {
  const src = input || {};
  const fields = {};
  const hook = str(src.hook);
  if (hook == null) fields.hook = 'harus teks';
  else if (hook.length > HOOK_MAX) fields.hook = `maksimal ${HOOK_MAX} karakter`;
  const pullQuote = str(src.pullQuote);
  if (pullQuote == null) fields.pullQuote = 'harus teks';
  else if (pullQuote.length > QUOTE_MAX_LONG) fields.pullQuote = `maksimal ${QUOTE_MAX_LONG} karakter`;
  const theme = ['cover', 'dark', 'light'].includes(src.theme) ? src.theme : 'cover';
  const mode = MODES.includes(src.mode) ? src.mode : 'sections';

  const list = Array.isArray(src.sections) ? src.sections : null;
  if (!list) fields.sections = 'harus daftar bagian';
  else if (list.length > SECTIONS_MAX) fields.sections = `maksimal ${SECTIONS_MAX} bagian`;
  const sections = [];
  const base = (hook || '').length + (pullQuote || '').length;
  let total = 0;
  (list || []).slice(0, SECTIONS_MAX).forEach((s, i) => {
    const title = str(s?.title); const body = str(s?.body);
    if (title == null || title.length > SECTION_TITLE_MAX) fields[`sections.${i}.title`] = `maksimal ${SECTION_TITLE_MAX} karakter`;
    if (body == null || body.length > SECTION_BODY_MAX) fields[`sections.${i}.body`] = `maksimal ${SECTION_BODY_MAX} karakter`;
    let rating = s?.rating ?? null;
    if (rating != null && !(Number.isInteger(rating) && rating >= RATING_MIN && rating <= RATING_MAX)) {
      fields[`sections.${i}.rating`] = 'harus kosong atau 1,0–10,0';
      rating = null;
    }
    total += (title || '').length + (body || '').length;
    sections.push({
      id: typeof s?.id === 'string' && s.id ? s.id.slice(0, 40) : `s${i + 1}`,
      title: (title || '').trim(), body: (body || '').replace(/\r\n?/g, '\n').trim(),
      rating, spoiler: s?.spoiler === true,
    });
  });

  const items = src.slides == null ? [] : Array.isArray(src.slides) ? src.slides : null;
  if (!items) fields.slides = 'harus daftar slide';
  else if (items.length > SLIDE_ITEMS_MAX) fields.slides = `maksimal ${SLIDE_ITEMS_MAX} slide`;
  const slides = [];
  let slideTotal = 0;
  (items || []).slice(0, SLIDE_ITEMS_MAX).forEach((s, i) => {
    const title = str(s?.title); const body = str(s?.body);
    if (title == null || title.length > SECTION_TITLE_MAX) fields[`slides.${i}.title`] = `maksimal ${SECTION_TITLE_MAX} karakter`;
    if (body == null || body.length > SLIDE_BODY_MAX) fields[`slides.${i}.body`] = `maksimal ${SLIDE_BODY_MAX} karakter`;
    slideTotal += (title || '').length + (body || '').length;
    slides.push({
      id: typeof s?.id === 'string' && s.id ? s.id.slice(0, 40) : `p${i + 1}`,
      title: (title || '').trim(), body: (body || '').replace(/\r\n?/g, '\n').trim(), spoiler: s?.spoiler === true,
    });
  });
  if (base + (mode === 'slides' ? slideTotal : total) > TOTAL_MAX) fields.total = `maksimal ${TOTAL_MAX} karakter seluruhnya`;
  if (Object.keys(fields).length) throw new AppError(ErrorCode.VALIDATION_FAILED, undefined, { fields });
  return { mode, hook: hook.trim(), sections, slides, pullQuote: pullQuote.trim(), theme };
}

/** A section with neither text nor rating adds nothing to the slides. */
export const sectionHasContent = s => Boolean(s.body.trim() || s.rating != null);

/** True when the review has nothing worth keeping (R10: such a review is deleted). */
export function isEmptyLongReview(r) {
  if (!r) return true;
  return !r.hook?.trim() && !r.pullQuote?.trim()
    && !(r.sections || []).some(s => s.body?.trim() || s.rating != null)
    && !(r.slides || []).some(s => s.body?.trim() || s.title?.trim());
}

/**
 * Split a body into wrapped lines; paragraphs (blank-line separated) are kept apart by a '' line.
 * Single newlines inside a paragraph become spaces.
 */
export function bodyLines(body, measure, width = TEXT_W) {
  const paras = String(body || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const out = [];
  paras.forEach((p, i) => {
    if (i) out.push('');
    out.push(...wrapText(p, width, measure));
  });
  return out;
}

/** Cut lines into pages: first page holds `first` lines, later pages `rest`. No page starts with a blank line. */
export function paginateLines(lines, first, rest) {
  const pages = [];
  let i = 0;
  let cap = first;
  while (i < lines.length) {
    while (lines[i] === '') i++;
    if (i >= lines.length) break;
    let page = lines.slice(i, i + cap);
    // Do not end a page on a blank line.
    while (page.length && page.at(-1) === '') page = page.slice(0, -1);
    pages.push(page);
    i += cap;
    cap = rest;
  }
  return pages;
}

/**
 * Plan the carousel. Order: opening, sections without spoiler, pull quote (after the first section),
 * spoiler warning, spoiler sections, closing. Each slide gets `index` (1-based) and `total`.
 * @param {{ hook: string, sections: object[], pullQuote: string }} review normalized
 * @param {(text: string) => number} measure width of body text in px at BODY_FONT
 * @returns {object[]} slides
 */
export function planSlides(review, measure) {
  if (review.mode === 'slides') return planOwnSlides(review, measure);
  const slides = [{ kind: 'open' }];
  const filled = review.sections.filter(sectionHasContent);
  const clean = filled.filter(s => !s.spoiler);
  const spoilers = filled.filter(s => s.spoiler);

  const sectionSlides = (s) => {
    const pages = paginateLines(bodyLines(s.body, measure), LINES_WITH_HEADING, LINES_PER_SLIDE);
    if (!pages.length) pages.push([]); // rating-only section still gets its heading slide
    return pages.map((lines, p) => ({
      kind: 'section', sectionId: s.id, title: s.title, rating: s.rating, spoiler: s.spoiler,
      heading: p === 0, part: p + 1, parts: pages.length, lines,
    }));
  };

  clean.forEach((s, i) => {
    slides.push(...sectionSlides(s));
    if (i === 0 && review.pullQuote) slides.push({ kind: 'quote', text: review.pullQuote });
  });
  if (!clean.length && review.pullQuote) slides.push({ kind: 'quote', text: review.pullQuote });
  if (spoilers.length) {
    slides.push({ kind: 'spoiler' });
    spoilers.forEach(s => slides.push(...sectionSlides(s)));
  }
  slides.push({ kind: 'close', aspects: filled.filter(s => s.rating != null && s.title).map(s => ({ title: s.title, rating: s.rating })) });
  return slides.map((s, i, all) => ({ ...s, index: i + 1, total: all.length }));
}

/** Line capacity of an own slide: fewer lines when it has a title. */
export const slideCapacity = item => (item.title ? LINES_WITH_HEADING : LINES_PER_SLIDE);

/** Lines an own slide needs, and how many it may hold. */
export function slideFit(item, measure) {
  const lines = bodyLines(item.body, measure);
  return { lines, used: lines.length, capacity: slideCapacity(item), over: Math.max(0, lines.length - slideCapacity(item)) };
}

/**
 * "Per slide" mode: each item is exactly one slide, in the order written. Opening, quote (after the first
 * slide) and closing stay automatic; one spoiler warning goes right before the first spoiler slide.
 * A slide whose text does not fit is marked `overflow` (never cut silently); the UI blocks sharing.
 */
function planOwnSlides(review, measure) {
  const slides = [{ kind: 'open' }];
  const items = review.slides.filter(s => s.body.trim() || s.title.trim());
  let warned = false;
  items.forEach((s, i) => {
    if (s.spoiler && !warned) { slides.push({ kind: 'spoiler' }); warned = true; }
    const fit = slideFit(s, measure);
    slides.push({
      kind: 'section', own: true, itemId: s.id, title: s.title, rating: null, spoiler: s.spoiler,
      heading: Boolean(s.title), part: 1, parts: 1,
      lines: fit.lines.slice(0, fit.capacity), overflow: fit.over,
    });
    if (i === 0 && review.pullQuote) slides.push({ kind: 'quote', text: review.pullQuote });
  });
  if (!items.length && review.pullQuote) slides.push({ kind: 'quote', text: review.pullQuote });
  slides.push({ kind: 'close', aspects: [] });
  return slides.map((s, i, all) => ({ ...s, index: i + 1, total: all.length }));
}

/** Join wrapped lines back into text: '' lines are paragraph breaks. */
const linesToText = lines => lines.reduce((acc, l) => (l === '' ? `${acc}\n\n` : acc && !acc.endsWith('\n') ? `${acc} ${l}` : acc + l), '');

/**
 * Starting slides when switching from "per bagian" to "per slide": every section, in its written order,
 * split the same way the automatic layout would split it.
 */
export function sectionsToSlides(sections, measure, newId) {
  const out = [];
  for (const s of sections.filter(sectionHasContent)) {
    const pages = paginateLines(bodyLines(s.body, measure), LINES_WITH_HEADING, LINES_PER_SLIDE);
    if (!pages.length) pages.push([]);
    pages.forEach((lines, p) => out.push({ id: newId(), title: p === 0 ? s.title : '', body: linesToText(lines), spoiler: s.spoiler }));
  }
  return out.slice(0, SLIDE_ITEMS_MAX);
}

/** True when any slide overflows or there are more slides than TikTok-friendly maximum. */
export const isShareable = planned => planned.length <= SLIDES_MAX && !planned.some(s => s.overflow);

/** File names that sort in carousel order: cinescope-<slug>-<date>-01.png … */
export function slideFileName(base, index) {
  return base.replace(/\.png$/, `-${String(index).padStart(2, '0')}.png`);
}
