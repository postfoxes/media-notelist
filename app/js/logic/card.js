// Pure helpers for the Story card (no DOM): text wrapping, quote clipping, colours, file name.
// Kept separate from storycard.js so they run under `node --test`.

export const CARD_W = 1080;
export const CARD_H = 1920;
export const SAFE_TOP = 250;    // Instagram UI covers ±250 px at top and bottom (N9)
export const SAFE_BOTTOM = 250;
export const QUOTE_MAX = 280;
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

/** Fill fraction (0, 0.5, 1) for each of the 5 stars of a 1–10 rating. */
export function starFills(rating) {
  if (rating == null) return [];
  return Array.from({ length: 5 }, (_, i) => Math.max(0, Math.min(1, (rating - i * 2) / 2)));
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

const FALLBACK_TINT = '#5b4a8a';

/**
 * Colours for a theme. `cover` darkens the cover colour until white text has ≥ 7:1 contrast,
 * so every card stays readable whatever the artwork.
 */
export function themeColors(theme, coverColor) {
  if (theme === 'light') return { bg: '#f7f4fa', bg2: '#ece5f4', ink: '#1b1426', mute: '#5f5670', accent: '#e0445c', star: '#f0a800', starOff: '#d9d1e3', panel: '#ffffff' };
  if (theme === 'dark') return { bg: '#140f1f', bg2: '#22193a', ink: '#f6f2fb', mute: '#b9b0c9', accent: '#ff5d73', star: '#ffc845', starOff: '#3a3150', panel: '#1f1830' };
  const base = hexToRgb(coverColor) || hexToRgb(FALLBACK_TINT);
  const night = [13, 10, 20];
  let t = 0.45;
  let bg = rgbToHex(mix(base, night, t));
  while (contrast(bg, '#ffffff') < 7 && t < 0.95) { t += 0.05; bg = rgbToHex(mix(base, night, t)); }
  return {
    bg, bg2: rgbToHex(mix(base, night, Math.max(0.2, t - 0.25))), ink: '#ffffff', mute: '#e4ddef',
    accent: '#ff5d73', star: '#ffc845', starOff: 'rgba(255,255,255,0.28)', panel: 'rgba(0,0,0,0.28)',
  };
}

/** `anime-diary-<slug>-<yyyy-mm-dd>.png`; slug is ASCII, ≤ 40 chars. */
export function cardFileName(title, watchedOn) {
  const slug = String(title ?? '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 40).replace(/-+$/, '') || 'anime';
  return `anime-diary-${slug}${watchedOn ? `-${watchedOn}` : ''}.png`;
}
