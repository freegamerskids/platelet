"""Writes the reference outlines in outlines.txt.

Lines of: file, weight, glyph id, advance, verbs (M, L, Q, Z), points.
Usage: python3 outlines.py fonttools|harfbuzz FONT_DIR CHARACTERS|all FILE... > outlines.txt
fontTools doesn't move composite glyphs by their left side bearing and ignores USE_MY_METRICS, so
odd.ttf is drawn by HarfBuzz.
"""
import sys
import uharfbuzz as hb
from fontTools.pens.basePen import decomposeQuadraticSegment
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont


def fonttools(path, weight):
    font = TTFont(path)
    glyphs = font.getGlyphSet(location={"wght": weight})

    def draw(glyph):
        name = font.getGlyphName(glyph)
        pen = DecomposingRecordingPen(glyphs)
        glyphs[name].draw(pen)
        out = []
        for verb, args in pen.value:
            if verb == "moveTo":
                out.append(("M", *args))
            elif verb == "lineTo":
                out.append(("L", *args))
            elif verb == "closePath":
                out.append(("Z",))
            elif verb == "qCurveTo":
                if args[-1] is None:
                    first, last = args[0], args[-2]
                    start = ((first[0] + last[0]) / 2, (first[1] + last[1]) / 2)
                    out.append(("M", start))
                    args = (*args[:-1], start)
                out += [("Q", *pair) for pair in decomposeQuadraticSegment(args)]
        return glyphs[name].width, out

    return draw


def harfbuzz(path, weight):
    font = hb.Font(hb.Face(hb.Blob.from_file_path(path)))
    font.set_variations({"wght": weight})
    out = []

    def close(_):
        # The closing line is part of `Z`.
        start = max(i for i, step in enumerate(out) if step[0] == "M")
        if out[-1][0] == "L" and out[-1][1] == out[start][1]:
            out.pop()
        out.append(("Z",))

    funcs = hb.DrawFuncs()
    funcs.set_move_to_func(lambda x, y, _: out.append(("M", (x, y))))
    funcs.set_line_to_func(lambda x, y, _: out.append(("L", (x, y))))
    funcs.set_quadratic_to_func(lambda cx, cy, x, y, _: out.append(("Q", (cx, cy), (x, y))))
    funcs.set_close_path_func(close)

    def draw(glyph):
        out.clear()
        font.draw_glyph(glyph, funcs)
        return font.get_glyph_h_advance(glyph), out

    return draw


reference, folder, characters, *files = sys.argv[1:]
for file in files:
    path = f"{folder}/{file}"
    font = TTFont(path)
    ids = range(len(font.getGlyphOrder()))
    if characters != "all":
        ids = [font.getGlyphID(font.getBestCmap()[ord(c)]) for c in characters]
    for weight in (100, 400, 650, 800, 900):
        draw = {"fonttools": fonttools, "harfbuzz": harfbuzz}[reference](path, weight)
        for glyph in ids:
            advance, steps = draw(glyph)
            verbs = "".join(step[0] for step in steps)
            numbers = " ".join(f"{round(v, 1):g}" for step in steps for p in step[1:] for v in p)
            print(file, weight, glyph, f"{advance:g}", verbs or "-", numbers)
