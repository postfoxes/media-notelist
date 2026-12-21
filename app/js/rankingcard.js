// Story card for a ranking (F12, Langkah 11): podium 1-2-3, then places 4–10 as rows.
// Same 1080×1920 canvas, safe areas and themes as the entry card (storycard.js).
import { CARD_W, CARD_H, SAFE_TOP, SAFE_BOTTOM, THEMES, wrapText, themeColors } from './logic/card.js';
import { formatRating } from './logic/rules.js';
import { KIND_LABEL, rankingFileName } from './logic/ranking.js';
import { font, spacing, fontsReady, loadCover, caps, byline, background, drawCover } from './storycard.js';
import { getAuthor } from './prefs.js';

const PAD = 88;
const INNER = CARD_W - PAD * 2;
let canvas = null;

function lines(ctx, text, maxW, maxLines) {
  return wrapText(text, maxW, s => ctx.measureText(s).width, maxLines);
}

/**
 * @param {{ title: string, kind: 'podium'|'top', items: number[] }} ranking
 * @param {Array<{ anime: object, rating: number|null }>} places in ranking order (anime snapshot + latest rating)
 */
export async function render(ranking, places, { theme = 'cover', author = getAuthor() } = {}) {
  if (!THEMES.includes(theme)) theme = 'cover';
  const big = ranking.kind === 'podium';
  const top3 = places.slice(0, 3);
  const [bmps] = await Promise.all([
    Promise.all(top3.map(p => loadCover(p.anime.cover?.large || p.anime.cover?.medium))),
    fontsReady(),
  ]);
  if (!canvas) { canvas = document.createElement('canvas'); canvas.width = CARD_W; canvas.height = CARD_H; }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, CARD_W, CARD_H);
  const c = themeColors(theme, top3[0]?.anime.cover?.color);
  background(ctx, c, theme, bmps[0], 0.72);

  // Header and footer, as on the entry card.
  const headY = SAFE_TOP + 92;
  const markW = caps(ctx, 'CINESCOPE', PAD, headY, c.ink, 26);
  ctx.fillStyle = c.star; ctx.fillRect(PAD + markW + 14, headY - 19, 10, 10);
  caps(ctx, KIND_LABEL[ranking.kind].toUpperCase(), CARD_W - PAD, headY, c.mute, 24, 'right');
  const footY = CARD_H - SAFE_BOTTOM - 72;
  const leftW = caps(ctx, 'PERINGKAT ANIME', PAD, footY, c.mute, 24);
  byline(ctx, author, CARD_W - PAD, footY, CARD_W - 2 * PAD - leftW - 40, c.ink, 24);

  // Title.
  let y = headY + 70;
  const titleSize = big ? 96 : 80;
  font(ctx, 800, titleSize, true); spacing(ctx, -titleSize * 0.015);
  ctx.fillStyle = c.ink;
  for (const line of lines(ctx, ranking.title, INNER, 2)) { y += titleSize * 0.92; ctx.fillText(line, PAD, y); y += titleSize * 0.12; }
  spacing(ctx, 0);
  y += big ? 70 : 48;

  // Podium: 2 | 1 | 3. Each column stacks cover, title and score right on top of its step;
  // the winner's step is lit. The whole block (podium + places 4–10) is centred in the free space.
  const colW = Math.floor((INNER - 2 * 28) / 3);
  const stepH = [big ? 230 : 130, big ? 170 : 96, big ? 130 : 76];
  const titleFont = big ? 32 : 26;
  const scoreFont = big ? 44 : 32;
  const rest = places.slice(3);
  const avail = footY - 70 - y;
  // Fit: rows of places 4–10 shrink first (70 -> 58 px), then the podium covers (down to 70 %).
  let cols, podiumH, rowH = 70, restH = 0;
  for (const scale of [1, 0.92, 0.84, 0.77, 0.7]) {
    const coverW = (big ? [280, 228, 228] : [210, 172, 172]).map(w => Math.round(w * scale));   // by place 1, 2, 3
    font(ctx, 700, titleFont);
    cols = [0, 1, 2].map(p => {
      const place = top3[p];
      const cw = coverW[p], ch = Math.round(cw * 1.42);
      const tl = place ? lines(ctx, place.anime.title.romaji, colW, big ? 3 : 2) : [];
      const textH = tl.length * (titleFont + 8) + (place?.rating != null ? scoreFont + 14 : 0);
      return { place, cw, ch, tl, height: ch + 20 + textH + 16 + stepH[p] };
    });
    podiumH = Math.max(...cols.map(c => c.height));
    rowH = rest.length ? Math.max(58, Math.min(70, Math.floor((avail - podiumH - 30) / rest.length))) : 0;
    restH = rest.length ? 30 + rest.length * rowH : 0;
    if (podiumH + restH <= avail) break;
  }
  const free = avail - podiumH - restH;
  y += Math.max(0, Math.round(free * 0.42));
  const floor = y + podiumH;                       // bottom of all steps

  [[1, 0], [0, 1], [2, 2]].forEach(([p, col]) => {
    const x0 = PAD + col * (colW + 28);
    const sTop = floor - stepH[p];
    ctx.fillStyle = p === 0 ? c.star : c.starOff;
    ctx.fillRect(x0, sTop, colW, stepH[p]);
    const numSize = big ? 110 : 64;
    font(ctx, 900, numSize, true);
    ctx.fillStyle = p === 0 ? '#0c0d0f' : c.ink;
    ctx.textAlign = 'center';
    ctx.fillText(String(p + 1), x0 + colW / 2, sTop + Math.min(stepH[p] - 16, numSize * 0.86 + 14));
    ctx.textAlign = 'left';

    const { place, cw, ch, tl } = cols[p];
    const cx = x0 + (colW - cw) / 2;
    let yy = sTop - 16;                            // draw upward from the step
    if (!place) {
      ctx.save(); ctx.setLineDash([10, 10]); ctx.strokeStyle = c.mute; ctx.lineWidth = 3;
      ctx.strokeRect(cx, yy - ch, cw, ch); ctx.restore();
      return;
    }
    ctx.textAlign = 'center';
    if (place.rating != null) {
      font(ctx, 800, scoreFont, true); ctx.fillStyle = c.ink;
      ctx.fillText(formatRating(place.rating), x0 + colW / 2, yy);
      yy -= scoreFont + 14;
    }
    font(ctx, 700, titleFont); ctx.fillStyle = c.ink;
    for (let i = tl.length - 1; i >= 0; i--) { ctx.fillText(tl[i], x0 + colW / 2, yy); yy -= titleFont + 8; }
    ctx.textAlign = 'left';
    yy -= 20 - 8 + (titleFont * 0.2);
    drawCover(ctx, cx, yy - ch, cw, ch, bmps[p], place.anime);
  });

  // Places 4–10.
  if (rest.length) {
    let ry = floor + 30;
    ctx.fillStyle = c.rule; ctx.fillRect(PAD, ry, INNER, 3);
    rest.forEach((p, i) => {
      const base = ry + rowH * (i + 1) - Math.round(rowH * 0.32);
      font(ctx, 800, 38, true); ctx.fillStyle = c.mute;
      ctx.fillText(String(i + 4), PAD, base);
      let scoreW = 0;
      if (p.rating != null) {
        font(ctx, 800, 38, true); ctx.fillStyle = c.ink; ctx.textAlign = 'right';
        const sc = formatRating(p.rating);
        ctx.fillText(sc, CARD_W - PAD, base); scoreW = ctx.measureText(sc).width + 32;
        ctx.textAlign = 'left';
      }
      font(ctx, 600, 36); ctx.fillStyle = c.ink;
      const [tt] = lines(ctx, p.anime.title.romaji, INNER - 100 - scoreW, 1);
      ctx.fillText(tt || '', PAD + 100, base);
      if (i < rest.length - 1) { ctx.globalAlpha = 0.25; ctx.fillStyle = c.mute; ctx.fillRect(PAD, ry + rowH * (i + 1), INNER, 1); ctx.globalAlpha = 1; }
    });
  }
  return canvas;
}

export function toFile(cv, ranking) {
  return new Promise((resolve, reject) => {
    cv.toBlob(blob => blob
      ? resolve(new File([blob], rankingFileName(ranking.title), { type: 'image/png' }))
      : reject(new Error('Gagal membuat gambar kartu.')), 'image/png');
  });
}

export { THEMES };
