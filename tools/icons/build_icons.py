"""Build the CS app icons as SVG (text converted to outlines, no webfont needed).

The mark uses the header logo's colours: Archivo at weight 900, "C" in bar ink, "S" in lamp amber, on the dark bar
colour. The icon uses the font's narrowest width (100%), not the header's 125%, and a smaller word, so the letters do not look
stretched on a phone home screen (revision 2026-12-21). Writes:
  app/icons/icon.svg              favicon + source of icon-192/512.png (rounded square)
  tools/icons/icon-maskable.svg   source of icon-maskable-192/512.png (full bleed, safe zone 80%)
PNG files are rendered from these SVGs with a headless browser (see README.md).

Usage: python tools/icons/build_icons.py   (needs fontTools and brotli)
"""
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[2]
BAR, INK, LAMP = "#0c0d0f", "#e9eaec", "#f2b33d"
TRACKING = -0.02  # em, as .bar-mark letter-spacing

font = instantiateVariableFont(TTFont(ROOT / "app/fonts/archivo-latin-var.woff2"), {"wght": 900, "wdth": 100})
glyphs = font.getGlyphSet()
cmap = font.getBestCmap()
upem = font["head"].unitsPerEm


def layout():
    """Glyph names with x offsets (font units) and the ink bounds of the whole word."""
    x, out = 0, []
    for ch in "CS":
        name = cmap[ord(ch)]
        out.append((name, x))
        x += glyphs[name].width + TRACKING * upem
    bp = BoundsPen(glyphs)
    for name, dx in out:
        glyphs[name].draw(TransformPen(bp, (1, 0, 0, 1, dx, 0)))
    return out, bp.bounds


def word_paths(target_w, cx, cy):
    """SVG paths for C and S, ink box target_w wide and centred on (cx, cy)."""
    items, (x0, y0, x1, y1) = layout()
    s = target_w / (x1 - x0)
    tx = cx - (x0 + x1) / 2 * s
    ty = cy + (y0 + y1) / 2 * s  # y is flipped
    paths = []
    for (name, dx), fill in zip(items, (INK, LAMP)):
        pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
        glyphs[name].draw(TransformPen(pen, (s, 0, 0, -s, tx + dx * s, ty)))
        paths.append(f'  <path fill="{fill}" d="{pen.getCommands()}"/>')
    return "\n".join(paths), (x1 - x0) * s, (y1 - y0) * s


def svg(background, body, comment):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">\n  <!-- {comment} -->\n'
            f"  {background}\n{body}\n</svg>\n")


body, w, h = word_paths(204, 256, 256)
(ROOT / "app/icons/icon.svg").write_text(svg(f'<rect width="512" height="512" rx="112" fill="{BAR}"/>', body,
    "CS mark, built by tools/icons/build_icons.py"), encoding="utf-8")
print(f"icon.svg: word {w:.0f}x{h:.0f}")

body, w, h = word_paths(176, 256, 256)
assert (w * w + h * h) ** 0.5 <= 409, "maskable mark leaves the 80% safe circle"
(Path(__file__).parent / "icon-maskable.svg").write_text(svg(f'<rect width="512" height="512" fill="{BAR}"/>', body,
    "Maskable: full bleed, mark inside the central safe circle (diameter 409 = 80%). Built by build_icons.py"), encoding="utf-8")
print(f"icon-maskable.svg: word {w:.0f}x{h:.0f}, diagonal {(w*w+h*h)**0.5:.0f} <= 409")
