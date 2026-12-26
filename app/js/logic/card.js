// Pure helpers for the Story card (no DOM): text wrapping, quote clipping, colours, file name.
// Kept separate from storycard.js so they run under `node --test`.

export const CARD_W = 1080;
export const CARD_H = 1920;
export const SAFE_TOP = 250;    // Instagram UI covers ±250 px at top and bottom (N9)
export const SAFE_BOTTOM = 250;
export const QUOTE_MAX = 1000;   // more than 12 card lines hold; the line limit does the real cut
export const THEMES = ['cover', 'dark', 'light'];

/** Clip a review to `max` characters at a word boundary, adding "…". Whitespace is collapsed. */
export function clipQuote(text, max = QUOTE_MAX) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s.,;:!?-]+$/, '')}…`;
}

/**
 * Greedy word wrap. `measure(str)` returns width in px. Words longer than a line are split by character.
 * When more than `maxLines` lines are needed the last kept line ends with "…".
 * @returns {string[]}
 */
export function wrapText(text, maxWidth, measure, maxLines = Infinity) {
  const words = String(text ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = [];
  let line = '';
  const pushWord = (w) => {
    const next = line ? `${line} ${w}` : w;
    if (measure(next) <= maxWidth) { line = next; return; }
    if (line) lines.push(line);
    if (measure(w) <= maxWidth) { line = w; return; }
    let part = '';
    for (const ch of w) {
      if (measure(part + ch) > maxWidth && part) { lines.push(part); part = ch; } else part += ch;
    }
    line = part;
  };
  words.forEach(pushWord);
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  // Drop whole words first so the line does not end mid-word; fall back to characters.
  while (last.includes(' ') && measure(`${last}…`) > maxWidth) last = last.slice(0, last.lastIndexOf(' '));
  while (last && measure(`${last}…`) > maxWidth) last = last.slice(0, -1).trimEnd();
  kept[maxLines - 1] = `${last.replace(/[\s.,;:!?-]+$/, '')}…`;
  return kept;
}

/** Join short parts with `sep`, starting a new line instead of splitting a part ("SERIES · MUSIM 2" / "2025 · 10 EPS"). */
export function wrapParts(parts, maxWidth, measure, sep = '  ·  ') {
  const lines = [];
  for (const p of parts.filter(Boolean)) {
    const next = lines.length ? `${lines.at(-1)}${sep}${p}` : p;
    if (lines.length && measure(next) <= maxWidth) lines[lines.length - 1] = next;
    else lines.push(p);
  }
  return lines;
}

// ---------- colours ----------

const hexToRgb = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = (rgb) => `#${rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** WCAG relative luminance of a #rrggbb colour. */
export function luminance(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const FALLBACK_TINT = '#4a5566';

/**
 * Colours for a theme (silver screen palette). `cover` darkens the cover colour until white text
 * has ≥ 7:1 contrast, so every card stays readable whatever the artwork.
 */
export function themeColors(theme, coverColor) {
  const lamp = '#f2b33d';
  if (theme === 'light') return { bg: '#e4e6e8', ink: '#131417', mute: '#5a5f67', accent: '#b3261e', star: lamp, starOff: '#b9bec4', rule: '#131417' };
  if (theme === 'dark') return { bg: '#1b1d20', ink: '#eceef0', mute: '#9aa0a8', accent: '#e5483e', star: lamp, starOff: '#43474d', rule: lamp };
  const base = hexToRgb(coverColor) || hexToRgb(FALLBACK_TINT);
  const night = [12, 13, 15];
  let t = 0.45;
  let bg = rgbToHex(mix(base, night, t));
  while (contrast(bg, '#ffffff') < 7 && t < 0.95) { t += 0.05; bg = rgbToHex(mix(base, night, t)); }
  return { bg, ink: '#ffffff', mute: 'rgba(255,255,255,0.72)', accent: '#ff5a4e', star: lamp, starOff: 'rgba(255,255,255,0.25)', rule: lamp };
}

/** `cinescope-<slug>-<yyyy-mm-dd>.png`; slug is ASCII, ≤ 40 chars. */
export function cardFileName(title, watchedOn) {
  const slug = String(title ?? '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 40).replace(/-+$/, '') || 'anime';
  return `cinescope-${slug}${watchedOn ? `-${watchedOn}` : ''}.png`;
}

const KIND_WORD = { anime: 'ANIME', film: 'FILM', series: 'SERIES' };

/**
 * Info line under the title on the entry card and the first slide (Langkah 13):
 * anime "2023 · TV · 28 EPS", film "FILM · 1999", series "SERIES · MUSIM 2 · 2025 · 10 EPS".
 */
export function metaLine(w) {
  if (!w) return '';
  const eps = w.episodes ? `${w.episodes} EPS` : null;
  if (w.kind === 'film') return ['FILM', w.year].filter(Boolean).join('  ·  ');
  if (w.kind === 'series') {
    const season = Number.isInteger(w.seasonNumber) ? (w.seasonNumber === 0 ? 'SPESIAL' : `MUSIM ${w.seasonNumber}`) : null;
    return ['SERIES', season, w.year, eps].filter(Boolean).join('  ·  ');
  }
  return [w.year, w.format, eps].filter(Boolean).join('  ·  ');
}

/** Words for a list card: one kind names it ("PERINGKAT FILM", "12 SERIES"); a mix says "JUDUL". */
export function listWords(works, ranked) {
  const kinds = new Set(works.map(w => w?.kind).filter(Boolean));
  const word = kinds.size === 1 ? KIND_WORD[[...kinds][0]] || 'JUDUL' : 'JUDUL';
  return {
    label: kinds.size === 1 ? `${ranked ? 'PERINGKAT' : 'LIST'} ${word}` : (ranked ? 'PERINGKAT' : 'LIST'),
    count: n => (ranked ? `TOP ${n}` : `${n} ${word}`),
  };
}
