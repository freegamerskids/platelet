"""Writes odd.ttf and odd.woff2: the parts of the format that the Fontsource fonts don't use.

Components that are scaled, sheared, nested and moved by their scale, a left side bearing that isn't
the left edge (left out of the WOFF2 for the last glyphs), contours without points on the curve, `gvar` without `HVAR`, regions that end before
the end of the axis, a character past U+FFFF, and a name in Mac Roman.
Usage: python3 odd_font.py FOLDER
"""
import sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont, woff2
from fontTools.ttLib.tables._g_l_y_f import GlyphComponent
from fontTools.ttLib.tables.TupleVariation import TupleVariation

order = [".notdef", "box", "blob", "scaled", "sheared", "nested", "metrics", "moved", "space"]
pen = TTGlyphPen(None)
for contour in [[(100, 0), (100, 700), (600, 700), (600, 0)], [(200, 100), (500, 100), (500, 600), (350, 650), (200, 600)]]:
    pen.moveTo(contour[0])
    for p in contour[1:]:
        pen.lineTo(p)
    pen.closePath()
box = pen.glyph()
pen = TTGlyphPen(None)
pen.qCurveTo((50, -20), (50, 480), (450, 500), (470, 0), None)
pen.closePath()
blob = pen.glyph()


def composite(*parts):
    pen = TTGlyphPen(dict.fromkeys(order))
    for name, matrix, _ in parts:
        pen.addComponent(name, matrix)
    glyph = pen.glyph()
    for component, (_, _, flags) in zip(glyph.components, parts):
        component.flags |= flags
    return glyph


glyphs = {
    ".notdef": TTGlyphPen(None).glyph(),
    "box": box,
    "blob": blob,
    "scaled": composite(("box", (0.5, 0, 0, 0.5, 30, -40), 0), ("blob", (1.5, 0, 0, -0.75, 300, 200), 0)),
    "sheared": composite(("box", (1, 0.25, -0.5, 0.75, 10, 20), 0)),
    "nested": composite(("scaled", (0.5, 0.5, -0.5, 0.5, 100, 0), 0), ("box", (1, 0, 0, 1, 700, 0), 0)),
    "moved": composite(("box", (0.5, 0, 0, 0.5, 200, 100), 0x800)),
    "metrics": composite(("box", (1, 0, 0, 1, 0, 0), 0x200), ("blob", (1, 0, 0, 1, 0, 800), 0)),
    "space": TTGlyphPen(None).glyph(),
}
fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder(order)
fb.setupCharacterMap({0x41: "box", 0x42: "blob", 0x20: "space", 0x1F600: "metrics", 0xC4: "sheared"})
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics({
    n: (510 if n == "metrics" else 500 + 10 * min(i, 7), (fb.font["glyf"][n].xMin if hasattr(fb.font["glyf"][n], "xMin") else 0) + (25 if n in ("blob", "nested") else 0))
    for i, n in enumerate(order)
})
fb.setupHorizontalHeader(ascent=0, descent=0)
fb.setupNameTable({}, mac=False)
fb.font["name"].setName("Caf\u00e9 Odd", 1, 1, 0, 0)
fb.setupOS2(sTypoAscender=0, sTypoDescender=0, sTypoLineGap=0, usWinAscent=900, usWinDescent=250, usWeightClass=300, fsSelection=1)
fb.setupPost(underlinePosition=-120, underlineThickness=60)
fb.setupFvar([("wdth", 50, 100, 200, "Width"), ("wght", 200, 300, 900, "Weight")], [])
none = None
fb.setupGvar({
    "box": [
        TupleVariation({"wght": (0, 1, 1)}, [(-20, 0), none, none, (40, 10), (15, 0), none, none, none, (-30, 5), none, (90, 0), none, none]),
        TupleVariation({"wght": (0.25, 0.5, 0.75)}, [(300, -300)] + [none] * 12),
        TupleVariation({"wght": (-1, -1, 0)}, [(1, 2)] * 13),
        TupleVariation({"wdth": (0, 1, 1)}, [(500, 0)] * 13),
    ],
    "blob": [TupleVariation({"wght": (0, 1, 1)}, [(0, -10), none, (30, 0), none, (12, 0), (200, 0), none, none])],
    "scaled": [TupleVariation({"wght": (0, 1, 1)}, [(100, 0), none, none, (-50, 0), none, none])],
    "sheared": [TupleVariation({"wght": (0, 1, 1)}, [(0, 77), (0, 0), (33, 0), (0, 0), (0, 0)])],
})
folder = sys.argv[1]
fb.save(f"{folder}/odd.ttf")


def store(data, **_):
    """A Brotli stream of one uncompressed block, so that damage to the file reaches the tables."""
    return (0b1_0000_0000_0000_0000_00_0_0 | len(data) - 1 << 4).to_bytes(3, "little") + data + b"\x03"


woff2.brotli.compress = store
font = TTFont(f"{folder}/odd.ttf")
font["head"].flags |= 1 << 1
font.flavor = "woff2"
font.flavorData = woff2.WOFF2FlavorData(transformedTables={"glyf", "loca", "hmtx"})
font.save(f"{folder}/odd.woff2")
