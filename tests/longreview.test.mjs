import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateLongReview, isEmptyLongReview, bodyLines, paginateLines, planSlides, slideFileName,
  slideFit, sectionsToSlides, isShareable,
  HOOK_MAX, SECTIONS_MAX, SLIDE_ITEMS_MAX, FORMATS, BODY_LINE,
} from '../app/js/logic/longreview.js';

const { lines: LINES_PER_SLIDE, linesWithHeading: LINES_WITH_HEADING } = FORMATS['9:16'];

const mono = s => s.length * 20; // 20 px per character: a 832 px line holds 41 characters
const sec = (title, body, extra = {}) => ({ title, body, rating: null, spoiler: false, ...extra });
const fieldsOf = fn => {
  try { fn(); } catch (e) { assert.equal(e.code, 'VALIDATION_FAILED'); return e.details.fields; }
  assert.fail('expected VALIDATION_FAILED');
};

test('validateLongReview normalizes and keeps aspect ratings', () => {
  const r = validateLongReview({ hook: '  Wajib tonton  ', pullQuote: '', theme: 'nope', sections: [sec(' Musik ', 'Bagus\r\nsekali', { rating: 95, spoiler: 'ya' })] });
  assert.equal(r.hook, 'Wajib tonton');
  assert.equal(r.theme, 'cover');
  assert.deepEqual(r.sections[0], { id: 's1', title: 'Musik', body: 'Bagus\nsekali', rating: 95, spoiler: false });
});

test('validateLongReview rejects over-long fields, bad ratings, too many sections', () => {
  const f = fieldsOf(() => validateLongReview({
    hook: 'x'.repeat(HOOK_MAX + 1), pullQuote: '',
    sections: [sec('a', 'b', { rating: 61.5 }), ...Array.from({ length: SECTIONS_MAX }, () => sec('a', 'b'))],
  }));
  assert.ok('hook' in f && 'sections' in f && 'sections.0.rating' in f);
});

test('isEmptyLongReview: rating-only section counts as content', () => {
  assert.ok(isEmptyLongReview({ hook: ' ', pullQuote: '', sections: [sec('Cerita', '  ')] }));
  assert.ok(!isEmptyLongReview({ hook: '', pullQuote: '', sections: [sec('Musik', '', { rating: 90 })] }));
  assert.ok(isEmptyLongReview(null));
});

test('bodyLines keeps paragraphs apart and never exceeds the width', () => {
  const lines = bodyLines('satu dua tiga\nempat\n\n\nlima', mono, 200);
  assert.deepEqual(lines, ['satu dua', 'tiga empat', '', 'lima']);
  assert.ok(lines.every(l => mono(l) <= 200));
});

test('paginateLines: first page smaller, no page starts or ends blank', () => {
  const lines = ['a', 'b', '', 'c', 'd', 'e', '', 'f'];
  const pages = paginateLines(lines, 2, 3);
  assert.deepEqual(pages, [['a', 'b'], ['c', 'd', 'e'], ['f']]);
});

test('planSlides orders opening, sections, quote, spoiler warning, spoiler sections, closing', () => {
  const r = validateLongReview({
    hook: 'Hook', pullQuote: 'Kutipan',
    sections: [sec('Cerita', 'isi'), sec('Akhir', 'rahasia', { spoiler: true }), sec('Kosong', ''), sec('Musik', 'enak', { rating: 95 })],
  });
  const s = planSlides(r, mono);
  assert.deepEqual(s.map(x => x.kind + (x.title ? `:${x.title}` : '')),
    ['open', 'section:Cerita', 'quote', 'section:Musik', 'spoiler', 'section:Akhir', 'close']);
  assert.deepEqual(s.map(x => x.index), [1, 2, 3, 4, 5, 6, 7]);
  assert.ok(s.every(x => x.total === 7));
  assert.deepEqual(s.at(-1).aspects, [{ title: 'Musik', rating: 95 }]);
});

test('planSlides splits a long section over several slides', () => {
  const body = Array.from({ length: 40 }, (_, i) => `kalimat nomor ${i} cukup panjang untuk satu baris.`).join(' ');
  const s = planSlides(validateLongReview({ hook: '', pullQuote: '', sections: [sec('Cerita', body)] }), mono);
  const parts = s.filter(x => x.kind === 'section');
  assert.ok(parts.length >= 2);
  assert.ok(parts[0].heading && !parts[1].heading);
  assert.ok(parts[0].lines.length <= LINES_WITH_HEADING);
  assert.ok(parts.slice(1).every(p => p.lines.length <= LINES_PER_SLIDE));
  const words = parts.flatMap(p => p.lines).join(' ').split(/\s+/).filter(Boolean);
  assert.equal(words.length, body.split(' ').length, 'no word lost or cut');
});

test('planSlides: rating-only section gets a heading slide; no sections still has open and close', () => {
  const s = planSlides(validateLongReview({ hook: '', pullQuote: '', sections: [sec('Musik', '', { rating: 80 })] }), mono);
  assert.deepEqual(s.map(x => x.kind), ['open', 'section', 'close']);
  assert.deepEqual(s[1].lines, []);
  const none = planSlides(validateLongReview({ hook: 'x', pullQuote: 'q', sections: [] }), mono);
  assert.deepEqual(none.map(x => x.kind), ['open', 'quote', 'close']);
});

test('slideFileName pads the index', () => {
  assert.equal(slideFileName('cinescope-frieren-2026-12-01.png', 3), 'cinescope-frieren-2026-12-01-03.png');
});

const own = (title, body, extra = {}) => ({ title, body, spoiler: false, ...extra });
const longText = n => Array.from({ length: n }, (_, i) => `kalimat nomor ${i} cukup panjang untuk satu baris.`).join(' ');

test('per-slide mode keeps the written order; one warning before the first spoiler slide', () => {
  const r = validateLongReview({ mode: 'slides', hook: '', pullQuote: 'Q', sections: [], slides: [
    own('Awal', 'satu'), own('', 'dua', { spoiler: true }), own('', 'tiga'), own('', 'empat', { spoiler: true }), own('', '  '),
  ] });
  const s = planSlides(r, mono);
  assert.deepEqual(s.map(x => x.kind), ['open', 'section', 'quote', 'spoiler', 'section', 'section', 'section', 'close']);
  assert.deepEqual(s.filter(x => x.kind === 'section').map(x => x.lines[0]), ['satu', 'dua', 'tiga', 'empat']);
  assert.ok(isShareable(s));
});

test('per-slide mode marks overflow instead of cutting text silently', () => {
  const r = validateLongReview({ mode: 'slides', hook: '', pullQuote: '', sections: [], slides: [own('Judul', longText(30))] });
  const fit = slideFit(r.slides[0], mono);
  assert.equal(fit.capacity, LINES_WITH_HEADING);
  assert.ok(fit.over > 0);
  const s = planSlides(r, mono);
  assert.equal(s[1].overflow, fit.over);
  assert.equal(s[1].lines.length, LINES_WITH_HEADING);
  assert.equal(isShareable(s), false);
  assert.equal(slideFit(own('', 'pendek'), mono).capacity, LINES_PER_SLIDE);
});

test('validate: per-slide limits and both lists are kept', () => {
  const r = validateLongReview({ mode: 'slides', hook: '', pullQuote: '', sections: [sec('Cerita', 'isi')], slides: [own('a', 'b')] });
  assert.equal(r.mode, 'slides');
  assert.equal(r.sections.length, 1);
  assert.equal(r.slides.length, 1);
  assert.equal(validateLongReview({ hook: '', pullQuote: '', sections: [] }).mode, 'sections');
  const f = fieldsOf(() => validateLongReview({ mode: 'slides', hook: '', pullQuote: '', sections: [], slides: Array.from({ length: SLIDE_ITEMS_MAX + 1 }, () => own('', 'x')) }));
  assert.ok('slides' in f);
});

test('sectionsToSlides splits each section like the automatic layout and every slide fits', () => {
  let n = 0;
  const secs = validateLongReview({ hook: '', pullQuote: '', sections: [sec('Cerita', longText(40)), sec('Akhir', 'rahasia', { spoiler: true }), sec('Kosong', '')] }).sections;
  const out = sectionsToSlides(secs, mono, () => `p${++n}`);
  assert.ok(out.length >= 3);
  assert.equal(out[0].title, 'Cerita');
  assert.equal(out[1].title, '');
  assert.deepEqual(out.at(-1), { id: `p${out.length}`, title: 'Akhir', body: 'rahasia', spoiler: true });
  assert.ok(out.every(s => slideFit(s, mono).over === 0));
  const words = out.slice(0, -1).map(s => s.body).join(' ').split(/\s+/).filter(Boolean);
  assert.equal(words.length, longText(40).split(' ').length);
});

test('isEmptyLongReview looks at own slides too', () => {
  assert.ok(!isEmptyLongReview({ hook: '', pullQuote: '', sections: [], slides: [own('', 'isi')] }));
});

test('format: old or unknown values fall back to 9:16, 3:4 is kept', () => {
  const base = { hook: '', pullQuote: '', sections: [] };
  for (const format of [undefined, null, '1:1', 'toString', 34]) assert.equal(validateLongReview({ ...base, format }).format, '9:16');
  assert.equal(validateLongReview({ ...base, format: '3:4' }).format, '3:4');
  assert.equal(FORMATS['9:16'].height, 1920);
  assert.equal(FORMATS['3:4'].height, 1440);
});

test('3:4 slides use their own line width and capacity, and lose no words', () => {
  const f = FORMATS['3:4'];
  const r = validateLongReview({ hook: '', pullQuote: '', format: '3:4', sections: [sec('Cerita', longText(40))] });
  const parts = planSlides(r, mono).filter(x => x.kind === 'section');
  assert.ok(parts.length >= 2);
  assert.ok(parts[0].lines.length <= f.linesWithHeading && parts.slice(1).every(p => p.lines.length <= f.lines));
  const all = parts.flatMap(p => p.lines);
  assert.ok(all.every(l => mono(l) <= f.bodyW) && all.some(l => mono(l) > FORMATS['9:16'].bodyW));
  assert.equal(all.join(' ').split(/\s+/).filter(Boolean).length, longText(40).split(' ').length);
  const own = sectionsToSlides(r.sections, mono, () => 'p', '3:4');
  assert.ok(own.every(s => slideFit(s, mono, '3:4').over === 0));
});

test('own slides that fit 9:16 still fit 3:4; a full 3:4 slide is flagged in 9:16', () => {
  for (let n = 1; n < 25; n++) for (const title of ['', 'Judul']) {
    const s = own(title, longText(n));
    if (!slideFit(s, mono, '9:16').over) assert.equal(slideFit(s, mono, '3:4').over, 0);
  }
  const full = Array.from({ length: 17 }, () => 'x'.repeat(43)).join(' ');
  const plan = format => planSlides(validateLongReview({ mode: 'slides', hook: '', pullQuote: '', sections: [], format, slides: [own('', full)] }), mono);
  assert.ok(isShareable(plan('3:4')));
  assert.ok(!isShareable(plan('9:16')));
});

test('a full 3:4 body stays above the bottom margin', () => {
  const f = FORMATS['3:4'];
  assert.ok(f.top + 70 + 60 + f.lines * BODY_LINE <= f.bottom);
});

test('slideFileName marks 3:4 images so both sizes can sit in one gallery', () => {
  assert.equal(slideFileName('cinescope-a-2026-12-01.png', 2, '3:4'), 'cinescope-a-2026-12-01-3x4-02.png');
  assert.equal(slideFileName('cinescope-a-2026-12-01.png', 2, '9:16'), 'cinescope-a-2026-12-01-02.png');
});
