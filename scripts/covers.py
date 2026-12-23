"""Draws the made-up album covers in fixtures/images. usage: python3 scripts/covers.py (needs Pillow and NumPy)"""
import math, pathlib, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = pathlib.Path(__file__).parent.parent / 'fixtures/images'; N = 640
PALETTES = [((18, 32, 66), (239, 96, 71), (250, 214, 137)), ((24, 58, 55), (241, 180, 76), (236, 236, 222)), ((52, 20, 64), (228, 63, 119), (120, 205, 222)), ((230, 222, 204), (38, 70, 131), (209, 73, 46)), ((12, 14, 20), (92, 170, 120), (232, 236, 210))]
def noise(rng, cells):
    small = Image.fromarray((rng.random((cells, cells)) * 255).astype('uint8'))
    return np.asarray(small.resize((N, N), Image.BICUBIC), dtype='float32') / 255
for i, (a, b, c) in enumerate(PALETTES):
    rng, r = np.random.default_rng(i), random.Random(i)
    clouds = sum(noise(rng, 2 ** k) / k for k in range(2, 8)); clouds = (clouds - clouds.min()) / np.ptp(clouds)
    base = np.array(a)[None, None] * (1 - clouds[..., None]) + np.array(b)[None, None] * clouds[..., None]
    im = Image.fromarray(base.astype('uint8')); d = ImageDraw.Draw(im)
    for k in range(26):
        x, y, s = r.uniform(0, N), r.uniform(0, N), r.uniform(12, 150); col = r.choice((a, b, c))
        if i % 2: d.ellipse((x - s, y - s, x + s, y + s), outline=col, width=r.randint(2, 14))
        else: d.polygon([(x + s * math.cos(t), y + s * math.sin(t)) for t in (r.uniform(0, 6.3) for _ in range(4))], fill=col)
    im = Image.blend(im, im.filter(ImageFilter.GaussianBlur(6)), 0.35)
    grain = rng.normal(0, 9, (N, N, 1)); im = Image.fromarray(np.clip(np.asarray(im) + grain, 0, 255).astype('uint8'))
    im.save(OUT / f'cover{i}.jpg', quality=88)
