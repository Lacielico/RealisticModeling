#!/usr/bin/env python3
"""Make a seamless PBR texture set from everyday words. Needs: pip install numpy pillow

  python texture.py "old mossy stone wall" --out out/wall            makes the maps and a lit preview
  python texture.py --material brick --age 0.8 --color "#8c4a36"      choose values yourself
  python texture.py --check out/wall                                  test seams and value ranges of any set

Files: color, normal (OpenGL, green up; --directx flips it for Unreal), roughness, height (16 bit), ao, metalness, orm (packed), preview.
"""

import argparse, json, re, sys
from pathlib import Path
import numpy as np
from PIL import Image

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
mix = lambda a, b, t: a + (b - a) * t
sat = lambda x: np.clip(x, 0, 1)


def smooth(a, b, x):
    t = sat((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def lin(hexcol):
    c = np.array([int(hexcol.lstrip("#")[i : i + 2], 16) for i in (0, 2, 4)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = sat(c)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


class Field:
    """Noise that repeats exactly at the picture edge, because every lattice wraps around."""

    def __init__(self, n, seed):
        self.n, self.seed, self.k = n, seed, 0
        a = ((np.arange(n) + 0.5) / n).astype(np.float32)
        self.x, self.y = np.meshgrid(a, a)

    def rng(self):
        self.k += 1
        return np.random.default_rng((self.seed, self.k))

    def noise(self, fx, fy=None, x=None, y=None):
        fx, fy = int(fx), int(fy or fx)
        x = self.x if x is None else x
        y = self.y if y is None else y
        g = self.rng().random((fy, fx), dtype=np.float32) * 2 * np.pi
        gx, gy = np.cos(g), np.sin(g)
        u, v = x * fx, y * fy
        i, j = np.floor(u).astype(int), np.floor(v).astype(int)
        a, b = u - i, v - j
        w = lambda t: t * t * t * (t * (t * 6 - 15) + 10)
        d = lambda di, dj: gx[(j + dj) % fy, (i + di) % fx] * (a - di) + gy[(j + dj) % fy, (i + di) % fx] * (b - dj)
        return mix(mix(d(0, 0), d(1, 0), w(a)), mix(d(0, 1), d(1, 1), w(a)), w(b)) * 1.5

    def fbm(self, f, octaves=5, gain=0.5, fy=None, **k):
        t, a, s = 0, 1, 0
        for o in range(octaves):
            if f * 2**o > self.n / 3:
                break
            t = t + a * self.noise(f * 2**o, (fy or f) * 2**o, **k)
            s += a
            a *= gain
        return t / s if s else np.zeros_like(self.x)  # small pictures cannot hold the finest noise

    def cells(self, fx, fy=None, jitter=0.8, x=None, y=None):
        """Nearest cell: distance to the border between cells, distance to its centre, and a random value per cell."""
        fx, fy = int(fx), int(fy or fx)
        x = self.x if x is None else x
        y = self.y if y is None else y
        r = self.rng()
        px, py = ((r.random((fy, fx), dtype=np.float32) - 0.5) * jitter + 0.5 for _ in range(2))
        cid = r.random((fy, fx), dtype=np.float32)
        u, v = x * fx, y * fy
        i, j = np.floor(u).astype(np.int32), np.floor(v).astype(np.int32)
        a, b = u - i, v - j

        def at(di, dj):
            q = (j + dj) % fy * fx + (i + di) % fx
            return di + px.ravel()[q] - a, dj + py.ravel()[q] - b, q

        best = np.full(u.shape, 9, np.float32)
        x0, y0, c0 = np.zeros_like(best), np.zeros_like(best), np.zeros_like(best)
        for dj in (-1, 0, 1):
            for di in (-1, 0, 1):
                X, Y, q = at(di, dj)
                d = X * X + Y * Y
                m = d < best
                best = np.where(m, d, best)
                x0 = np.where(m, X, x0)
                y0 = np.where(m, Y, y0)
                c0 = np.where(m, cid.ravel()[q], c0)
        edge = np.full(u.shape, 9, np.float32)
        for dj in range(-2, 3):
            for di in range(-2, 3):
                X, Y, _ = at(di, dj)
                ex, ey = X - x0, Y - y0
                L = np.sqrt(ex * ex + ey * ey)
                edge = np.minimum(edge, np.where(L > 1e-4, ((X + x0) * ex + (Y + y0) * ey) * 0.5 / np.maximum(L, 1e-4), 9))
        return edge, np.sqrt(best), c0

    def grid(self, cols, rows, offset=0.5, x=None, y=None):
        """Bricks or planks: distance to the nearest edge (in rows) and a random value per piece."""
        x = self.x if x is None else x
        y = self.y if y is None else y
        v = y * rows
        j = np.floor(v).astype(int)
        u = x * cols + (j % 2) * offset
        i = np.floor(u).astype(int)
        a, b = u - i, v - j
        asp = rows / cols
        edge = np.minimum(np.minimum(a, 1 - a) * asp, np.minimum(b, 1 - b))
        r = self.rng().random((rows, cols), dtype=np.float32)
        return edge, r[j % rows, i % cols], j


def blur(a, px):
    f = np.fft.rfft2(a)
    n = a.shape[0]
    k = np.exp(-2 * (np.pi * px) ** 2 * (np.fft.fftfreq(n)[:, None] ** 2 + np.fft.rfftfreq(n)[None] ** 2))
    return np.fft.irfft2(f * k, s=a.shape).astype(np.float32)


def tint(base, *layers):
    """Start from a colour and blend others in: (colour, mask)."""
    c = np.broadcast_to(base, layers[0][1].shape + (3,)).copy()
    for col, m in layers:
        c = mix(c, col, sat(m)[..., None])
    return c


# Each material returns height 0..1, linear colour, roughness, metalness, relief depth (part of the tile width).
def stone(F, col):
    w = F.fbm(4, 4)
    e, _, i = F.cells(5, 7, 0.75, F.x + w * 0.025, F.y + F.fbm(5, 4) * 0.025)
    d = F.fbm(12, 6, 0.55)
    f = smooth(0.02, 0.17, e + d * 0.05)
    h = f * (0.62 + i * 0.22 + F.noise(6) * 0.10) + d * 0.10 * f + F.fbm(40, 4) * 0.035
    c = tint(
        lin(col) * 0.9,
        (lin("#b0a28c"), i * 0.55),
        (lin("#6d6a64"), smooth(0.55, 0.95, F.fbm(3) + i) * 0.6),
        (lin("#a69c8a") * 0.62, 1 - f),
    )
    return h, c * (1 + d * 0.5 + F.fbm(60, 3) * 0.3)[..., None], 0.82 + d * 0.12 - f * 0.05, 0, 0.055


def cobble(F, col):
    e, r, i = F.cells(9, 9, 0.6, F.x + F.fbm(6) * 0.012, F.y + F.fbm(6) * 0.012)
    d = F.fbm(24, 5)
    dome = np.sqrt(sat(e / 0.42))
    h = dome * (0.8 + i * 0.15) + d * 0.05 + F.fbm(80, 3) * 0.02 * (1 + 2 * (1 - dome))
    c = tint(lin(col) * 0.75, (lin("#8d8478"), i * 0.6), (lin("#4c453b") * 0.7, 1 - smooth(0.02, 0.14, e)))
    return h, c * (1 + d * 0.45)[..., None], 0.68 + d * 0.12 + (1 - dome) * 0.2, 0, 0.05


def brick(F, col):
    e, i, _ = F.grid(4, 12, x=F.x + F.fbm(16, 3) * 0.002, y=F.y + F.fbm(16, 3) * 0.002)
    d = F.fbm(24, 6, 0.6)
    f = smooth(0.05, 0.13, e + d * 0.035)
    pit = smooth(0.35, 0.6, F.fbm(48, 3))
    h = f * (0.7 + i * 0.12 - pit * 0.12) + d * 0.08 + F.fbm(90, 2) * 0.05
    c = tint(
        lin(col),
        (lin(col) * 0.42, smooth(0.5, 1, i)),
        (lin("#c08a63"), smooth(0.35, 0.0, i) * 0.5),
        (lin("#9b9488") * 0.8, 1 - f),
    )
    return h, c * (1 + d * 0.6 + F.fbm(6) * 0.3)[..., None], 0.86 + d * 0.08, 0, 0.03


def wood(F, col):
    rows = 6  # even, or the first and last row line up their joints where tiles meet
    e, i, j = F.grid(1, rows, 0.37, y=F.y)
    s = i * 7.3
    warp = F.fbm(3, 4) * 0.05
    g = F.y * rows + warp * 8 + s
    ring = 0.5 + 0.5 * np.sin((g * 3 + F.fbm(2, 3, fy=6) * 2.2) * 2 * np.pi)
    fib = F.fbm(6, 4, fy=160)
    pore = smooth(0.25, 0.6, F.noise(10, 220))
    f = smooth(0.0, 0.03, e)
    h = f * (0.75 + ring * 0.08 + fib * 0.10 - pore * 0.10)
    c = tint(lin(col), (lin(col) * 0.45, ring**3 * 0.75), (lin(col) * 0.35, pore * 0.5), (lin("#120b07"), 1 - f))
    return h, c * (0.78 + i * 0.45 + fib * 0.35)[..., None], 0.55 + pore * 0.2 - ring * 0.06 + F.fbm(5) * 0.08, 0, 0.012


def fabric(F, col):
    n = 72
    wob = F.fbm(10, 3) * 0.0016
    u, v = (F.x + wob) * n, (F.y + F.fbm(10, 3) * 0.0016) * n
    over = (np.floor(u) + np.floor(v)) % 2
    pu, pv = np.sin(np.pi * (u % 1)), np.sin(np.pi * (v % 1))
    th = 1 + F.noise(n, 2) * 0.12
    warp_h = pu**0.7 * (0.55 + 0.45 * pv * over) * th
    weft_h = pv**0.7 * (0.55 + 0.45 * pu * (1 - over))
    h = np.maximum(warp_h * (0.7 + 0.3 * over), weft_h * (1 - 0.3 * over))
    fuzz = F.fbm(120, 2)
    top = warp_h * (0.7 + 0.3 * over) > weft_h * (1 - 0.3 * over)
    c = tint(lin(col), (lin(col) * 0.82, top * 1.0))
    return h * 0.9 + fuzz * 0.05, c * (0.55 + 0.5 * h + fuzz * 0.12 + F.fbm(4) * 0.12)[..., None], 0.82 + fuzz * 0.06, 0, 0.006


def metal(F, col):
    b = F.fbm(3, 5, 0.75, fy=230) + F.noise(6, 330) * 0.5
    m = F.fbm(5, 4)
    sc = smooth(0.62, 0.66, F.noise(4, 90)) * smooth(0.0, 0.3, F.noise(7))
    h = 0.6 + b * 0.10 - sc * 0.2
    return (
        h,
        np.broadcast_to(lin(col), h.shape + (3,)) * (1 + b * 0.10 + m * 0.05)[..., None],
        0.32 + b * 0.07 + m * 0.10 + sc * 0.15,
        1,
        0.0009,
    )


def rust(F, col):
    m = smooth(-0.12, 0.16, F.fbm(3, 7, 0.6) + F.fbm(16, 4) * 0.35)
    d = F.fbm(20, 6, 0.65)
    flake, _, i = F.cells(26, 26, 1, F.x + d * 0.02, F.y)
    h = mix(0.45 + F.fbm(3, 4, fy=120) * 0.02, 0.55 + d * 0.25 + smooth(0, 0.12, flake) * i * 0.12, m)
    c = tint(lin(col), (tint(lin("#7a3b1c"), (lin("#b8682c"), smooth(0, 0.5, d)), (lin("#3a1a10"), smooth(0.05, -0.45, d))), m))
    return h, c * (1 + d * 0.25)[..., None], mix(0.42 + F.fbm(6) * 0.12, 0.88 + d * 0.08, m), 1 - m, 0.012


def leather(F, col):
    e, r, i = F.cells(46, 46, 0.95, F.x + F.fbm(8) * 0.02, F.y + F.fbm(8) * 0.02)
    fold = np.abs(F.fbm(3, 4, x=F.x + F.fbm(3) * 0.05))
    cr = smooth(0.05, 0.0, fold)
    h = smooth(0, 0.28, e) * (0.75 + i * 0.15) - cr * 0.25 + F.fbm(90, 2) * 0.04
    c = tint(lin(col), (lin(col) * 0.45, (1 - smooth(0, 0.2, e)) * 0.7 + cr * 0.5))
    return h, c * (1 + F.fbm(4) * 0.3)[..., None], 0.52 + F.fbm(6) * 0.14 + (1 - smooth(0, 0.2, e)) * 0.18, 0, 0.005


def marble(F, col):
    q = F.fbm(2, 6)
    r = F.fbm(2, 6)
    v = np.abs(F.fbm(3, 7, x=F.x + q * 0.16, y=F.y + r * 0.16))
    v2 = np.abs(F.fbm(6, 6, x=F.x + r * 0.08, y=F.y + q * 0.08))
    ve = sat(smooth(0.05, 0, v) * 0.85 + smooth(0.025, 0, v2) * 0.35) * smooth(-0.35, 0.3, F.fbm(2))
    c = tint(lin(col), (lin("#b9b4ad"), smooth(-0.2, 0.6, q) * 0.45), (lin("#5d5a5c"), ve))
    return 0.6 + F.fbm(6) * 0.03 - ve * 0.05, c, 0.16 + F.fbm(5) * 0.06 + ve * 0.08, 0, 0.0008


def concrete(F, col):
    d = F.fbm(5, 7, 0.6)
    hole_e, hr, i = F.cells(22, 22, 1)
    hole = smooth(0.10, 0.05, hr / np.maximum(0.25, i * 1.3)) * (i > 0.62)
    stain = smooth(0.0, 0.5, F.fbm(2, 5))
    h = 0.65 + d * 0.10 - hole * 0.45 + F.fbm(100, 2) * 0.05
    c = tint(lin(col), (lin(col) * 0.62, stain * 0.7), (lin(col) * 0.35, hole))
    return h, c * (1 + d * 0.28 + F.fbm(110, 2) * 0.15)[..., None], 0.84 + d * 0.08 - stain * 0.08, 0, 0.012


def sand(F, col):
    w = F.fbm(3, 4) * 0.05
    r = 0.5 + 0.5 * np.sin((F.y + w + F.fbm(6, 3) * 0.008) * 14 * 2 * np.pi)
    r = r**1.6
    g = F.fbm(170, 2)
    h = r * 0.6 + F.fbm(5) * 0.2 + g * 0.10 + 0.15
    c = tint(lin(col), (lin(col) * 0.72, (1 - r) * 0.55), (lin("#5a4632"), (F.rng().random(r.shape) > 0.97) * 0.45))
    return h, c * (1 + g * 0.3)[..., None], 0.92 + g * 0.05, 0, 0.018


def moss(F, col):
    d = F.fbm(9, 6, 0.6)
    e, r, i = F.cells(80, 80, 1, F.x + d * 0.01, F.y)
    e2, r2, i2 = F.cells(130, 130, 1)
    tuft = (1 - sat(r / 0.75)) * (0.6 + i * 0.5) * 0.6 + (1 - sat(r2 / 0.75)) * 0.4
    h = 0.35 + d * 0.35 + tuft * 0.35
    c = tint(
        lin(col) * 0.5,
        (lin(col) * 1.5, tuft),
        (lin("#8a8a3c"), smooth(0.2, 0.7, i2) * tuft * 0.6),
        (lin("#2a2415"), smooth(-0.1, -0.5, d) * 0.7),
    )
    return h, c * (0.8 + d * 0.5)[..., None], 0.93 + d * 0.04, 0, 0.03


MATERIALS = {  # everyday names, default colour, and the function
    "cobble": (cobble, "#8b8780", "cobble cobblestone paving street pavement jalan"),
    "brick": (brick, "#8f4a34", "brick bricks bata"),
    "marble": (marble, "#eeebe4", "marble marmer countertop"),
    "wood": (wood, "#8f5f3a", "wood wooden planks plank floorboards table kayu parquet timber"),
    "fabric": (fabric, "#a8b4c0", "fabric cloth linen cotton denim wool canvas kain textile sofa"),
    "leather": (leather, "#6b3f28", "leather kulit"),
    "rust": (rust, "#9a9a9a", "rust rusty rusted corroded karat"),
    "metal": (metal, "#c9c8c6", "metal steel aluminium aluminum brass gold silver copper logam emas perak besi iron"),
    "sand": (sand, "#c9ab7f", "sand beach desert dune pasir"),
    "concrete": (concrete, "#a3a09a", "concrete cement plaster stucco beton semen tembok"),
    "moss": (moss, "#4f6424", "grass ground forest-floor lawn rumput"),
    "stone": (stone, "#8f887c", "stone rock rocks wall batu castle dinding"),
}
METALS = {
    "gold": "#ffd98f",
    "emas": "#ffd98f",
    "brass": "#e3c27a",
    "copper": "#f2a98a",
    "silver": "#f4f2ee",
    "perak": "#f4f2ee",
    "iron": "#a9a49d",
    "besi": "#a9a49d",
}  # reflectance colours
COLOURS = dict(
    red="#8f2f28",
    blue="#3f5f8f",
    green="#4a6b45",
    white="#e2ded6",
    black="#2c2b2b",
    grey="#8a8a88",
    gray="#8a8a88",
    brown="#6b4a32",
    beige="#cbb594",
    cream="#e4d9c0",
    pink="#c98f95",
    yellow="#c9a344",
    navy="#28344f",
    merah="#8f2f28",
    biru="#3f5f8f",
    hijau="#4a6b45",
    putih="#e2ded6",
    hitam="#2c2b2b",
)


def make(material, n=1024, seed=1, age=0.3, wet=0.0, shine=0.45, mossy=0.0, colour=None):
    fn, default, _ = MATERIALS[material]
    F = Field(n, seed)
    h, c, r, m, depth = fn(F, colour or default)
    m = np.broadcast_to(np.asarray(m, float), h.shape).copy()
    # surface imperfection: slow hand-sized patches and small smudges in the roughness, whatever the material
    r = r + F.fbm(3, 3) * 0.10 + F.fbm(14, 3) * 0.05 - (shine - 0.45) * 0.5
    # curvature: how far a point stands above its own neighbourhood; edges wear bright, creases keep dirt
    s = n / 1024
    curv = h - blur(h, 9 * s)
    curv /= curv.std() * 2.5 + 1e-6
    cav = smooth(0.05, 1.1, -curv)
    edge = smooth(0.35, 1.3, curv + F.fbm(10) * 0.5)
    if material not in ("marble", "metal", "moss", "sand"):
        c = mix(c, c * np.array([0.42, 0.36, 0.28]), (cav * age * 0.8)[..., None])
        c = mix(c, c * 1.35 + 0.02, (edge * age * 0.45)[..., None])
        r = r + cav * age * 0.1 - edge * age * 0.08
        h = h - edge * age * 0.05
    if age > 0.5:
        c = c * (1 - smooth(0.05, 0.55, F.fbm(3, 5)) * (age - 0.4) * 0.55)[..., None]
    if mossy:
        t = F.fbm(110, 2)
        k = smooth(0.62 - mossy * 0.55, 0.95 - mossy * 0.45, F.fbm(3, 6) * 0.9 + cav * 0.65 + 0.30 + t * 0.12)
        c = mix(
            c,
            tint(
                lin("#43551f"), (lin("#7d8a35"), smooth(-0.2, 0.5, t + F.fbm(12) * 0.6)), (lin("#22300f"), smooth(0.1, -0.5, t))
            ),
            k[..., None],
        )
        r = mix(r, 0.95, k)
        h = h + k * (0.10 + t * 0.09)
        m = m * (1 - k)
    if wet:
        # porous things darken when wet, metal does not; low places fill with still water
        por = sat((r - 0.35) * 1.4) * (1 - m)
        c = c ** (1 + por * wet * 0.45)[..., None] * (1 - por * wet * 0.35)[..., None]
        r = mix(r, np.minimum(r, 0.22), wet * 0.85)
        lo = np.quantile(h, 0.10 + 0.22 * max(0, wet - 0.4))
        p = smooth(lo + 0.03, lo - 0.02, blur(h, 2 * s)) * (wet > 0.4)
        h = mix(h, np.maximum(h, lo), p)
        r = mix(r, 0.04, p)
        c = c * (1 - p * 0.35)[..., None]
    h = h - h.min()
    h /= h.max() + 1e-9
    c = sat(c)
    if m.mean() < 0.5:
        c = np.clip(c, 0.0125, 0.87) * (1 - m[..., None]) + c * m[..., None]  # real non-metals stay within about sRGB 30-240
    r = np.clip(r, 0.04, 1)
    k = depth * n
    gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * k, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * k
    N = np.stack([-gx, gy, np.ones_like(h)], -1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    ao = 1.0
    for px in (3, 9, 27):
        ao = ao * (1 - sat((blur(h, px * s) - h) * k / (px * s) * 0.9) * 0.6)
    return dict(color=c, normal=N, roughness=r, height=h, ao=sat(ao), metalness=m, depth=depth)


def light(t, size=560, tiles=1.5):
    """Small software renderer: sun with shadows, sky and ground bounce, on a tilted slab and a ball."""
    n = t["height"].shape[0]
    ys, xs = (np.mgrid[0:size, 0:size] / size).astype(np.float32)
    t = {k: v.astype(np.float32) if hasattr(v, "astype") else v for k, v in t.items()}

    def shade(u, v, N0, T, B, V, foot=1.0):
        # average several samples per screen pixel, so the preview does not shimmer
        out = 0
        for q in range(3):
            ju, jv = (q - 1) * 0.36 * foot / size, ((q * 2) % 3 - 1) * 0.36 * foot / size
            i, j = (np.floor((u + ju) * n).astype(int)) % n, (np.floor((v + jv) * n).astype(int)) % n
            c, nm, r, ao, m, h = (
                t["color"][j, i],
                t["normal"][j, i],
                t["roughness"][j, i],
                t["ao"][j, i],
                t["metalness"][j, i][..., None],
                t["height"][j, i],
            )
            N = T * nm[..., :1] + B * nm[..., 1:2] + N0 * nm[..., 2:]
            N /= np.linalg.norm(N, axis=-1, keepdims=True)
            L = np.array([-0.62, 0.50, 0.60])
            L = L / np.linalg.norm(L)
            H = L + V
            H /= np.linalg.norm(H, axis=-1, keepdims=True)
            d = lambda a, b: np.sum(a * b, -1)
            nl, nv, nh, vh = sat(d(N, L)), np.maximum(d(N, V), 1e-3), sat(d(N, H)), sat(d(V, H))
            a2 = r**4
            D = a2 / (np.pi * (nh * nh * (a2 - 1) + 1) ** 2 + 1e-9)
            G = 0.5 / (mix(2 * nl * nv, nl + nv, r * r) + 1e-5)
            F0 = mix(0.04, c, m)
            Fr = F0 + (1 - F0) * ((1 - vh) ** 5)[..., None]
            lt = np.stack(
                [d(np.broadcast_to(L, T.shape), T), -d(np.broadcast_to(L, B.shape), B), d(np.broadcast_to(L, N0.shape), N0)]
            )
            sh = np.ones_like(u)
            for st in range(1, 15):
                f = st / 14 * t["depth"] * 1.2 / np.maximum(lt[2], 0.15)
                hu, hv = u + lt[0] * f, v + lt[1] * f
                hh = t["height"][np.floor(hv * n).astype(int) % n, np.floor(hu * n).astype(int) % n] * t["depth"]
                sh = np.minimum(sh, 1 - smooth(0, t["depth"] * 0.10, hh - h * t["depth"] - f * lt[2]) * 0.9)
            sun = np.array([1.0, 0.90, 0.76]) * 3.3 * (nl * sh)[..., None]
            up = N[..., 1:2] * 0.5 + 0.5
            amb = mix(np.array([0.30, 0.25, 0.2]), np.array([0.55, 0.68, 0.88]), up) * ao[..., None]
            R = 2 * nv[..., None] * N - V
            ru = R[..., 1:2] * 0.5 + 0.5
            sky = mix(np.array([0.16, 0.14, 0.12]), np.array([0.62, 0.72, 0.88]), smooth(0.35, 0.65, ru)) + np.array(
                [1, 0.93, 0.8]
            ) * (smooth(0.75, 1, d(R, np.array([0.5, 0.55, 0.67])))[..., None] * 1.6)
            Fa = F0 + (np.maximum(1 - r[..., None], F0) - F0) * ((1 - nv) ** 5)[..., None]
            out = out + (
                (c * (1 - m) / np.pi * (1 - Fr) + (D * G)[..., None] * Fr) * sun
                + c * (1 - m) * amb * 0.75
                + mix(sky, amb, r[..., None]) * Fa * ao[..., None]
            )
        return out / 3

    zero = np.zeros_like(xs)
    one = zero + 1
    tilt = 0.42
    N0 = np.stack([zero, zero + np.sin(tilt), zero + np.cos(tilt)], -1)
    T = np.stack([one, zero, zero], -1)
    B = np.stack([zero, zero + np.cos(tilt), zero - np.sin(tilt)], -1)
    V = np.stack([zero, zero, one], -1)
    slab = shade(xs * tiles, ys * tiles / np.cos(tilt), N0, T, B, V, tiles)
    px, py = (xs - 0.5) * 2.25, (0.5 - ys) * 2.25
    rr = px**2 + py**2
    z = np.sqrt(sat(1 - rr))
    N0 = np.stack([px, py, z], -1)
    N0 /= np.maximum(np.linalg.norm(N0, axis=-1, keepdims=True), 1e-6)
    th = np.arctan2(px, np.maximum(z, 1e-4))
    T = np.stack([np.cos(th), zero, -np.sin(th)], -1)
    B = np.cross(N0, T)
    ball = shade(th / np.pi * 2, np.arccos(np.clip(py, -1, 1)) / np.pi * 2, N0, T, B, V, 1.4)
    cover = smooth(1, 0.985, rr)[..., None]
    ball = mix(np.array([0.21, 0.215, 0.22]) * (1.15 - ys[..., None] * 0.45), ball, cover)
    img = np.concatenate([slab, ball], 1)
    x = img * 0.8
    return srgb(sat((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)))


def save(t, out, size=560, directx=False):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    b = lambda a: (sat(a) * 255 + 0.5).astype(np.uint8)
    # half a level of noise before rounding hides banding in smooth areas
    Image.fromarray(b(srgb(t["color"]) + (np.random.default_rng(0).random(t["color"].shape) - 0.5) / 255)).save(out / "color.png")
    n = t["normal"] * (np.array([1, -1, 1], np.float32) if directx else 1)
    Image.fromarray(b(n * 0.5 + 0.5)).save(out / "normal.png")
    for k in ("roughness", "ao", "metalness"):
        Image.fromarray(b(t[k])).save(out / f"{k}.png")
    Image.fromarray((t["height"] * 65535).astype(np.uint16)).save(out / "height.png")
    Image.fromarray(b(np.stack([t["ao"], t["roughness"], t["metalness"]], -1))).save(out / "orm.png")
    Image.fromarray(b(light(t, size))).save(out / "preview.png")


def check(folder):
    """Seams: the step across the tile edge must look like any other step inside. Ranges: values a real material can have."""
    d = Path(folder)
    get = lambda k: np.asarray(Image.open(d / f"{k}.png")).astype(float)
    ok = True

    def say(good, text):
        nonlocal ok
        ok &= bool(good)
        print("ok  " if good else "FAIL", text)

    for k in ("color", "normal", "roughness", "height", "ao"):
        if not (d / f"{k}.png").exists():
            continue
        a = get(k)
        a = a.reshape(*a.shape[:2], -1)
        worst = 0
        for ax in (0, 1):
            steps = lambda px: np.abs(np.roll(a, -px, ax) - a).mean(axis=(1 - ax, 2)) + 1e-3
            one, two = steps(1), steps(2)
            seam = one[-1] / np.quantile(one[:-1], 0.995)
            # a gap between planks may lie exactly on the tile edge: fine when it is no stronger than the gaps inside.
            # Compared two pixels apart, because a gap inside is often spread over two.
            gap = two[-2:].max() / two[:-2].max()
            worst = max(worst, gap if gap < 1.1 else seam)
        say(worst < 1.35, f"{k} seam: {worst:.2f} times the strongest normal step (below 1.35 is invisible)")
    met = get("metalness") / 255 if (d / "metalness.png").exists() else np.zeros(get("color").shape[:2])
    c = get("color").mean(-1)
    non = c[met < 0.1]
    if non.size > 100:
        lo, hi = np.quantile(non, [0.02, 0.98])
        say(lo >= 20 and hi <= 243, f"non-metal colour runs {lo:.0f}-{hi:.0f} (real ones stay within about 30-240)")
    if (met > 0.9).mean() > 0.05:
        m = np.median(c[met > 0.9])
        say(m >= 140, f"metal colour median {m:.0f} (real metals are bright, usually 170-255)")
    say(np.abs(np.linalg.norm(get("normal") / 127.5 - 1, axis=-1) - 1).mean() < 0.02, "normals have length 1")
    s = (get("roughness") / 255).std()
    say(s > 0.02, f"roughness varies by {s:.3f} (a flat value looks like plastic)")
    return ok


def main():
    sys.stdout.reconfigure(encoding="utf8")
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("words", nargs="*")
    a.add_argument("--material", choices=MATERIALS)
    a.add_argument("--out", default="texture-out")
    a.add_argument("--size", type=int, default=1024)
    a.add_argument("--seed", type=int, default=1)
    a.add_argument("--color")
    a.add_argument("--check")
    a.add_argument("--list", action="store_true")
    a.add_argument(
        "--directx", action="store_true", help="flip the green channel of the normal map, for Unreal and other DirectX engines"
    )
    for k in ("age", "wet", "shine", "moss"):
        a.add_argument(f"--{k}", type=float)
    o = a.parse_args()
    if o.list:
        print("\n".join(f"{k:9} {v[2]}" for k, v in MATERIALS.items()))
        return
    if o.check:
        sys.exit(not check(o.check))
    text = " ".join(o.words).lower()
    have = re.findall(r"[a-z-]+", text)
    look = {}
    if text:
        from plan import plan

        look = plan(text, output="textures")["look"]
    mat = o.material or next((k for k, v in MATERIALS.items() if set(v[2].split()) & set(have)), None)
    if not mat:
        a.error("no known material in those words. Use --material with one of: " + ", ".join(MATERIALS))
    pick = lambda k, d: getattr(o, k) if getattr(o, k) is not None else look.get(k, d)
    col = (
        o.color
        or (next((METALS[w] for w in have if w in METALS), None) if mat == "metal" else None)
        or next((COLOURS[w] for w in have if w in COLOURS), None)
    )
    mossy = o.moss if o.moss is not None else (0.6 if {"mossy", "lumut", "moss"} & set(have) and mat != "moss" else 0)
    v = dict(age=pick("age", 0.3), wet=pick("wet", 0), shine=pick("shine", 0.45))
    print(f"material {mat}, " + ", ".join(f"{k} {x}" for k, x in v.items()) + f", moss {mossy}, {o.size} px, seed {o.seed}")
    save(make(mat, o.size, o.seed, mossy=mossy, colour=col, **v), o.out, directx=o.directx)
    print("saved in", o.out)
    sys.exit(not check(o.out))


if __name__ == "__main__":
    main()
