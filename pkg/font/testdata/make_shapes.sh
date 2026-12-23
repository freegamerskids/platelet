#!/bin/sh
# Rebuilds odd_lookups.ttf and shapes.txt. Needs fontTools and uharfbuzz.
cd "$(dirname "$0")" || exit 1
python3 odd_lookups_font.py odd_lookups.ttf
{
    for font in inter-latin-wght-normal anybody-latin-wght-normal inter-latin-ext-wght-normal; do
        python3 shapes.py ../../../fixtures/fonts/$font.ttf 0
    done
    python3 shapes.py odd_lookups.ttf 240
} > shapes.txt
