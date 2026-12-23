#!/bin/sh
# Rebuilds the files of this folder. Needs fontTools, uharfbuzz and brotli.
cd "$(dirname "$0")" || exit 1
python3 odd_font.py .
{
    python3 outlines.py fonttools ../../../fixtures/fonts 'AÄeg&i' inter-latin-wght-normal.ttf anybody-latin-wght-normal.ttf
    python3 outlines.py harfbuzz . all odd.ttf
} > outlines.txt
