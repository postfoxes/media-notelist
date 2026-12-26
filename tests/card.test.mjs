import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clipQuote, wrapText, wrapParts, themeColors, contrast, cardFileName, QUOTE_MAX } from '../app/js/logic/card.js';

const mono = s => s.length * 10; // 10 px per character

test('clipQuote keeps short text, collapses whitespace', () => {
  assert.equal(clipQuote('  Bagus\n\nsekali  '), 'Bagus sekali');
  assert.equal(clipQuote(null), '');
});

test('clipQuote cuts long text at a word boundary within the limit', () => {
  const long = 'kata '.repeat(300);
  const q = clipQuote(long);
  assert.ok(q.length <= QUOTE_MAX, `length ${q.length}`);
  assert.ok(q.endsWith('kata…'));
  const noSpaces = 'a'.repeat(QUOTE_MAX + 100);
  assert.equal(clipQuote(noSpaces).length, QUOTE_MAX);
});

test('wrapText wraps by words and respects width', () => {
  const lines = wrapText('satu dua tiga empat lima', 100, mono);
  assert.deepEqual(lines, ['satu dua', 'tiga empat', 'lima']);
  assert.ok(lines.every(l => mono(l) <= 100));
});

test('wrapText splits words longer than a line', () => {
  assert.deepEqual(wrapText('abcdefghijklmnop', 50, mono), ['abcde', 'fghij', 'klmno', 'p']);
});

test('wrapText adds an ellipsis when lines run out', () => {
  const lines = wrapText('satu dua tiga empat lima enam', 100, mono, 2);
  assert.equal(lines.length, 2);
  assert.ok(lines[1].endsWith('…'));
  assert.ok(mono(lines[1]) <= 100);
});

test('wrapParts breaks between parts, never inside one', () => {
  assert.deepEqual(wrapParts(['SERIES', 'MUSIM 2', '2025', null, '10 EPS'], 200, mono), ['SERIES  ·  MUSIM 2', '2025  ·  10 EPS']);
  assert.deepEqual(wrapParts(['TONTON ULANG'], 50, mono), ['TONTON ULANG']);
  assert.deepEqual(wrapParts([''], 50, mono), []);
});

test('cover theme keeps white text readable for any cover colour', () => {
  for (const c of ['#ffffff', '#ffe45d', '#86e4a1', '#000000', '#e45d93', null, 'bad']) {
    const { bg, ink } = themeColors('cover', c);
    assert.ok(contrast(bg, ink) >= 7, `${c} -> ${bg}`);
  }
  assert.equal(themeColors('light').ink, '#131417');
  assert.ok(contrast(themeColors('light').bg, themeColors('light').ink) >= 7);
  assert.ok(contrast(themeColors('dark').bg, themeColors('dark').ink) >= 7);
});

test('cardFileName makes an ASCII slug', () => {
  assert.equal(cardFileName('Sousou no Frieren', '2026-12-01'), 'cinescope-sousou-no-frieren-2026-12-01.png');
  assert.equal(cardFileName('Shingeki no Kyojin: The Final Season – Kanketsu-hen'), 'cinescope-shingeki-no-kyojin-the-final-season-kank.png');
  assert.equal(cardFileName('葬送のフリーレン', '2026-01-02'), 'cinescope-anime-2026-01-02.png');
  assert.equal(cardFileName('Pokémon'), 'cinescope-pokemon.png');
});

test('wrapText ellipsis does not end mid-word when a space is available', () => {
  const lines = wrapText('satu dua tiga empat lima enam', 100, mono, 2);
  assert.match(lines[1], /^(tiga|tiga empat)…$/);
});
