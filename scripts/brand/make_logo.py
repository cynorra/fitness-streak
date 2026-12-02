"""Generates the DietitianFit logo: a rounded white 'D' with a small leaf on a calm green field.
Run: python scripts/brand/make_logo.py   (writes assets/*.png and android/app/src/main/res/*)"""
import math, os
from PIL import Image, ImageDraw

GREEN = (46, 125, 91)       # #2E7D5B
CREAM = (250, 247, 242)     # #FAF7F2
WHITE = (255, 255, 255)
LEAF = (205, 235, 184)      # soft lime
SS = 4                      # supersampling
N = 1024

def mask_d(scale=1.0):
    """Alpha mask (L, N*SS) of the D letter, centred, fitting the adaptive-icon safe zone."""
    S = N * SS
    m = Image.new('L', (S, S), 0)
    d = ImageDraw.Draw(m)
    H = 420 * scale * SS            # letter height
    W = 380 * scale * SS            # letter width
    st = 96 * scale * SS            # stroke
    cx, cy = S / 2 - 8 * SS * scale, S / 2 + 38 * SS * scale
    x0, y0 = cx - W / 2, cy - H / 2
    x1, y1 = x0 + W, y0 + H
    R = min(H, W) / 2 - 1
    # outer: soft rounded stem on the left + full bowl on the right
    d.rounded_rectangle([x0, y0, x0 + W * 0.5, y1], radius=44 * scale * SS, fill=255)
    bx0 = x0 + W * 0.15
    d.rounded_rectangle([bx0, y0, x1, y1], radius=min(H, x1 - bx0) / 2 - 1, corners=(False, True, True, False), fill=255)
    # counter (hole)
    ix0, iy0, ix1, iy1 = x0 + st, y0 + st, x1 - st, y1 - st
    d.rounded_rectangle([ix0, iy0, ix1, iy1], radius=min(iy1 - iy0, ix1 - ix0) / 2 - 1, corners=(False, True, True, False), fill=0)
    d.rounded_rectangle([ix0, iy0, ix0 + (ix1 - ix0) * 0.4, iy1], radius=22 * SS * scale, fill=0)
    return m, (x0, y0, x1, y1)

def mask_leaf(box, scale=1.0):
    S = N * SS
    x0, y0, x1, y1 = box
    L = 205 * scale * SS            # leaf length
    Wd = 96 * scale * SS            # leaf width
    bx, by = x0 + 118 * scale * SS, y0 + 6 * SS * scale   # base point on the D's top edge
    ang = math.radians(-52)         # growth direction (up/right)
    pts = []
    steps = 60
    for i in range(steps + 1):      # one side of the lens
        t = i / steps
        u = t * L
        v = math.sin(math.pi * t) * Wd / 2 * (1 - 0.15 * t)
        pts.append((u, v))
    for i in range(steps, -1, -1):  # other side
        t = i / steps
        u = t * L
        v = -math.sin(math.pi * t) * Wd / 2 * (1 - 0.15 * t)
        pts.append((u, v))
    rot = [(bx + u * math.cos(ang) - v * math.sin(ang), by + u * math.sin(ang) + v * math.cos(ang)) for u, v in pts]
    m = Image.new('L', (S, S), 0)
    ImageDraw.Draw(m).polygon(rot, fill=255)
    return m

def mark(scale=1.0, d_color=WHITE, leaf_color=LEAF):
    """RGBA transparent canvas with the mark only."""
    S = N * SS
    dm, box = mask_d(scale)
    lm = mask_leaf(box, scale)
    out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    out.paste(Image.new('RGBA', (S, S), d_color + (255,)), (0, 0), dm)
    out.paste(Image.new('RGBA', (S, S), leaf_color + (255,)), (0, 0), lm)
    return out.resize((N, N), Image.LANCZOS)

def on_bg(bg, scale=1.0, **kw):
    img = Image.new('RGBA', (N, N), bg + (255,))
    img.alpha_composite(mark(scale, **kw))
    return img

def save(img, path, size=None, fmt=None, **kw):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if size: img = img.resize((size, size), Image.LANCZOS)
    img.save(path, fmt, **kw)

if __name__ == '__main__':
    A = 'assets/'
    R = 'android/app/src/main/res/'
    # app icon: full bleed green
    full = on_bg(GREEN, 1.0)
    save(full.convert('RGB'), A + 'icon.png')
    save(full.convert('RGB'), A + 'favicon.png', 256)
    # adaptive foreground: transparent, mark kept inside the safe zone
    fg = mark(0.9)
    save(fg, A + 'adaptive-icon.png')
    # splash: cream background with a green badge
    sp = Image.new('RGBA', (N, N), CREAM + (255,))
    badge = on_bg(GREEN, 1.0).resize((520, 520), Image.LANCZOS)
    bm = Image.new('L', (520, 520), 0)
    ImageDraw.Draw(bm).rounded_rectangle([0, 0, 519, 519], radius=130, fill=255)
    sp.paste(badge, ((N - 520) // 2, (N - 520) // 2), bm)
    save(sp.convert('RGB'), A + 'splash.png')
    # native: adaptive foreground per density, legacy square/round launcher icons, splash logo
    for dens, fgs, leg in [('mdpi', 108, 48), ('hdpi', 162, 72), ('xhdpi', 216, 96), ('xxhdpi', 324, 144), ('xxxhdpi', 432, 192)]:
        save(fg, f'{R}mipmap-{dens}/ic_launcher_foreground.webp', fgs, 'WEBP', lossless=True)
        sq = on_bg(GREEN, 1.0)
        m = Image.new('L', (N, N), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, N - 1, N - 1], radius=int(N * 0.22), fill=255)
        sq.putalpha(m)
        save(sq, f'{R}mipmap-{dens}/ic_launcher.webp', leg, 'WEBP', lossless=True)
        rd = on_bg(GREEN, 0.9)
        m = Image.new('L', (N, N), 0); ImageDraw.Draw(m).ellipse([0, 0, N - 1, N - 1], fill=255)
        rd.putalpha(m)
        save(rd, f'{R}mipmap-{dens}/ic_launcher_round.webp', leg, 'WEBP', lossless=True)
    for dens, sz in [('mdpi', 288), ('hdpi', 432), ('xhdpi', 576), ('xxhdpi', 864), ('xxxhdpi', 1152)]:
        badge = on_bg(GREEN, 1.0)
        m = Image.new('L', (N, N), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, N - 1, N - 1], radius=int(N * 0.25), fill=255)
        badge.putalpha(m)
        canvas = Image.new('RGBA', (N, N), (0, 0, 0, 0))
        small = badge.resize((int(N * 0.5), int(N * 0.5)), Image.LANCZOS)
        canvas.paste(small, ((N - small.width) // 2, (N - small.height) // 2), small)
        save(canvas, f'{R}drawable-{dens}/splashscreen_logo.png', sz, 'PNG')
    print('logo written')
