#!/usr/bin/env python3
"""Build fonts/stanzino-pixel.{ttf,woff2} from the pixel font table in stanzino-fx.js.

The engine is the single source of truth: this script reads GLYPH_CHARS and
GLYPH_ROWS from it, so the canvas labels and the font file never drift apart.

Usage:
  python3 -m venv .venv && .venv/bin/pip install -r scripts/requirements.txt
  .venv/bin/python scripts/build-font.py [--help]
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENGINE = ROOT / "stanzino-fx.js"
OUT_DIR = ROOT / "fonts"

WIDTH, HEIGHT = 5, 7
CELL = 128                       # font units per pixel cell
UPM = 1024                       # units per em: 8 cells
ADVANCE = (WIDTH + 1) * CELL     # one empty column between glyphs
ASCENT, DESCENT = 8 * CELL, -2 * CELL


def read_table(source):
    def constant(name):
        match = re.search(r"var %s = '((?:\\.|[^'])*)';" % name, source)
        if not match:
            sys.exit("build-font: %s not found in %s" % (name, ENGINE))
        return match.group(1).encode().decode("unicode_escape")
    chars, rows = constant("GLYPH_CHARS"), constant("GLYPH_ROWS")
    if len(rows) != len(chars) * HEIGHT:
        sys.exit("build-font: GLYPH_ROWS has %d rows for %d glyphs" % (len(rows), len(chars)))
    return chars, rows


def glyph_name(char):
    return "u%04X" % ord(char)


def draw_glyph(pen, rows):
    """One rectangle per horizontal run of lit cells; row 0 is the top (cap height)."""
    for row, digit in enumerate(rows):
        bits = int(digit, 32)
        col = 0
        while col < WIDTH:
            if not bits & (1 << (WIDTH - 1 - col)):
                col += 1
                continue
            start = col
            while col < WIDTH and bits & (1 << (WIDTH - 1 - col)):
                col += 1
            x0, x1 = start * CELL, col * CELL
            y1 = (HEIGHT - row) * CELL
            y0 = y1 - CELL
            # Clockwise outer contour (TrueType convention).
            pen.moveTo((x0, y0))
            pen.lineTo((x0, y1))
            pen.lineTo((x1, y1))
            pen.lineTo((x1, y0))
            pen.closePath()


def build():
    from fontTools.fontBuilder import FontBuilder
    from fontTools.pens.ttGlyphPen import TTGlyphPen

    chars, rows = read_table(ENGINE.read_text(encoding="utf-8"))
    names = [".notdef", "space"] + [glyph_name(c) for c in chars]
    glyphs, metrics, cmap = {}, {}, {32: "space"}

    notdef = TTGlyphPen(None)
    draw_glyph(notdef, "vhhhhhv")  # hollow box
    glyphs[".notdef"] = notdef.glyph()
    glyphs["space"] = TTGlyphPen(None).glyph()
    for index, char in enumerate(chars):
        pen = TTGlyphPen(None)
        draw_glyph(pen, rows[index * HEIGHT:(index + 1) * HEIGHT])
        name = glyph_name(char)
        glyphs[name] = pen.glyph()
        cmap[ord(char)] = name
        if char.isalpha():
            cmap[ord(char.lower())] = name  # lowercase shares the capitals, like fx.text
    for name in names:
        metrics[name] = (ADVANCE, 0)

    builder = FontBuilder(UPM, isTTF=True)
    builder.setupGlyphOrder(names)
    builder.setupCharacterMap(cmap)
    builder.setupGlyf(glyphs)
    builder.setupHorizontalMetrics(metrics)
    builder.setupHorizontalHeader(ascent=ASCENT, descent=DESCENT)
    builder.setupNameTable({
        "familyName": "Stanzino Pixel",
        "styleName": "Regular",
        "uniqueFontIdentifier": "stanzinofree: Stanzino Pixel Regular",
        "fullName": "Stanzino Pixel Regular",
        "psName": "StanzinoPixel-Regular",
        "version": "Version 1.000",
        "licenseDescription": "MIT License, see https://github.com/stanzinofree/stanzino-fx",
        "licenseInfoURL": "https://github.com/stanzinofree/stanzino-fx/blob/main/LICENSE",
    })
    builder.setupOS2(sTypoAscender=ASCENT, sTypoDescender=DESCENT, sTypoLineGap=0,
                     usWinAscent=ASCENT, usWinDescent=-DESCENT,
                     sCapHeight=HEIGHT * CELL, sxHeight=HEIGHT * CELL, fsType=0)
    builder.setupPost()

    OUT_DIR.mkdir(exist_ok=True)
    builder.save(str(OUT_DIR / "stanzino-pixel.ttf"))
    builder.font.flavor = "woff2"
    builder.save(str(OUT_DIR / "stanzino-pixel.woff2"))
    print("built fonts/stanzino-pixel.ttf and .woff2: %d glyphs" % len(chars))


if __name__ == "__main__":
    if len(sys.argv) > 1:
        print(__doc__.strip())
        sys.exit(0 if sys.argv[1] in ("-h", "--help") else 2)
    try:
        build()
    except ImportError:
        sys.exit("build-font: fontTools and brotli missing, see --help")
