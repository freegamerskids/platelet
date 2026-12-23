"""Prints what HarfBuzz makes of some texts, one a line: FONT WEIGHT LIGATURES CHARACTERS GLYPHS.

Characters are hexadecimal; a glyph is id:cluster:advance:dx:dy in font units. The random texts of odd_lookups.ttf mix
the letters its rules name. Usage: shapes.py FONT RANDOM_COUNT [SEED]; no random texts for the Fontsource fonts.
"""
import os
import random
import sys

import uharfbuzz as hb

TEXTS = [
    "AVATAR To Ty. Wa", "Songs for an Empty Swimming Pool", "128,430", "1/2 ->", "platelet.dev", "\u00c4lva \u00e9 \u00d1 \u0175 \u017f",
    "e\u0301 q\u0323", "e\u0301\u0323 \u00e9\u0323 a\u0302\u0301 q\u0323\u0301\u0301 \u0301x", "fi ffi fl ff office", "-> <- => --> <-> |-> <=>",
    "10x20 0xFF 3:45 (A) [B] {c} @a", "\u0141\u00f3d\u017a, \u010ce\u0161tina \u0163 \u015f", "f\u200ci e\u200d\u0301 a\u00adb \ufeffT\u200bo", "i\u0307 j\u0301 I\u0307 \u012f\u0301",
    "Te\u0301 V\u0301A T\u0323o", "\u201cQuote\u201d \u2018a\u2019 1\u20132\u20143\u2026", "\u0416\u0443\u043a \u0391\u03b8\u03ae\u03bd\u03b1", "L\u00b7L l\u00b7l", "a", " ",
]
WEIGHTS = (400, 600, 800)
OFF = {"liga": False, "clig": False, "calt": False}


def number(units):
    return f"{units / 64:.2f}".rstrip("0").rstrip(".")


def main():
    path, count = sys.argv[1], int(sys.argv[2])
    face = hb.Face(hb.Blob.from_file_path(path))
    rng = random.Random(sys.argv[3] if len(sys.argv) > 3 else "shapes")
    texts = TEXTS
    if count:
        letters = "abcdefghijklmnopqrstuvwxyz" + "stsaabfcfi" + "\u0301\u0300\u0304\u0323\u0328" * 3 + "\u00e9 \u200c\u200d"
        texts = ["".join(rng.choice(letters) for _ in range(rng.randint(1, 14))) for _ in range(count)]
    for i, text in enumerate(texts):
        for weight in WEIGHTS if not count else WEIGHTS[i % 3 : i % 3 + 1]:
            for ligatures in (True, False) if not count else (i % 5 != 0,):
                font = hb.Font(face)
                font.scale = (face.upem * 64, face.upem * 64)
                font.set_variations({"wght": weight})
                buf = hb.Buffer()
                buf.add_codepoints([ord(c) for c in text])
                buf.guess_segment_properties()
                if buf.script in (None, "", "Zyyy", "Zinh"): buf.script = "Latn"
                buf.direction, buf.language = "ltr", "und"
                hb.shape(font, buf, {} if ligatures else OFF)
                glyphs = ",".join(
                    f"{i.codepoint}:{i.cluster}:{number(p.x_advance)}:{number(p.x_offset)}:{number(p.y_offset)}"
                    for i, p in zip(buf.glyph_infos, buf.glyph_positions))
                print(os.path.basename(path), weight, int(ligatures), ",".join(f"{ord(c):x}" for c in text), glyphs)


main()
