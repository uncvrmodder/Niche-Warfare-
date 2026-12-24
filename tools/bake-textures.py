"""Makes the map's surface textures from noise: colour (sRGB) plus a second image with the bumps (R, G) and roughness (B).
Needs numpy, scipy and pillow. Everything wraps, so the textures tile without seams."""
import sys, os
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, distance_transform_edt, map_coordinates
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'media')
R = np.random.default_rng(9)

def noise(n, beta=1.6, lo=1, hi=None, sx=1, sy=1, seed=None):  # spectral noise, wraps, about -1..1
    r = R if seed is None else np.random.default_rng(seed)
    fx, fy = np.meshgrid(np.fft.fftfreq(n) * n * sx, np.fft.fftfreq(n) * n * sy); f = np.hypot(fx, fy); f[0, 0] = 1
    a = f ** (-beta); a[f < lo] = 0; a[0, 0] = 0
    if hi: a *= np.exp(-(f / hi) ** 2)
    z = np.fft.ifft2(np.fft.fft2(r.standard_normal((n, n))) * a).real
    return z / (z.std() * 2.6)
def cells(n, count, seed=1, k=2, warp=0, jitter=None):
    r = np.random.default_rng(seed); p = r.random((count, 2)) * n if jitter is None else jitter
    y, x = np.mgrid[0:n, 0:n].astype(float)
    if warp: x = x + noise(n, 1.8, 2, 60, seed=seed + 5) * warp; y = y + noise(n, 1.8, 2, 60, seed=seed + 6) * warp
    d, i = cKDTree(p % n, boxsize=n).query(np.stack([x % n, y % n], -1).reshape(-1, 2), k=k)
    return d.reshape(n, n, k), i.reshape(n, n, k)
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a + (b - a) * t
rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def flat(n, h): return np.ones((n, n, 1)) * rgb(h)
def blend(c, h, m): return mix(c, h if isinstance(h, np.ndarray) and h.ndim == 3 else rgb(h), np.clip(m, 0, 1)[..., None])
def wrapblur(a, s): return gaussian_filter(a, s, mode='wrap')
def save(name, col, height, rough, metres, depth=1.0):
    n = len(height); px = metres / n
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * px); gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * px)
    nx, ny = -gx * depth, gy * depth; l = np.sqrt(nx ** 2 + ny ** 2 + 1)  # image y runs down, texture v runs up
    cav = np.clip((height - wrapblur(height, n / 90)) / (metres * 0.004), -1, 1); col = col * (1 + 0.22 * np.minimum(cav, 0) + 0.05 * np.maximum(cav, 0))[..., None]
    Image.fromarray((np.clip(col, 0, 1) * 255).astype('uint8')).save(f'{OUT}/{name}.jpg', quality=86)
    Image.fromarray((np.clip(np.stack([nx / l * .5 + .5, ny / l * .5 + .5, rough], -1), 0, 1) * 255).astype('uint8')).save(f'{OUT}/{name}_n.jpg', quality=88, subsampling=0)
def streaks(n, seed, lo=6, sharp=2): # drips running down
    return np.clip(noise(n, 1.0, lo, 160, sx=1, sy=14, seed=seed), 0, 1) ** sharp
def lines(n, count, seed, width=1.0, length=(20, 160), ang=None):
    r = np.random.default_rng(seed); a = np.zeros((n, n))
    for _ in range(count):
        x, y = r.random(2) * n; t = r.random() * 6.28 if ang is None else ang + r.normal() * .15; L = int(r.uniform(*length)); s = np.arange(L); b = r.normal() * .004
        xs = (x + np.cumsum(np.cos(t + b * s))).astype(int) % n; ys = (y + np.cumsum(np.sin(t + b * s))).astype(int) % n; a[ys, xs] = np.maximum(a[ys, xs], r.uniform(.3, 1))
    return np.clip(wrapblur(a, .6 * width) * 2.2 * width, 0, 1)

def cracks(n, count, seed, w=1.6, warp=14, keep=.35):
    d, i = cells(n, count, seed, 2, warp); e = d[..., 1] - d[..., 0]; mask = ss(noise(n, 2, 1, 12, seed=seed + 9), keep - .3, keep + .3)
    return (1 - ss(e, 0, w * 1.6)) * mask

def floor(n=1024):
    c = flat(n, '6f6e6a'); big, mid, fine = noise(n, 1.9), noise(n, 1.1, 8), noise(n, .35, 60)
    c *= (1 + .16 * big + .10 * mid + .11 * fine)[..., None]
    d, i = cells(n, 5200, 3); stone = 1 - ss(d[..., 0], 1.2, 3.4); worn = ss(noise(n, 1.7, 2, 40), .1, .7)
    c = blend(c, '9b958a', stone * worn * .5)
    y, x = np.mgrid[0:n, 0:n] / n; j = np.minimum(np.abs((x * 2 + .5) % 1 - .5), np.abs((y * 2 + .5) % 1 - .5)) / 2 * 5.0
    joint = 1 - ss(j, .004, .011); c = blend(c, '1d1c1b', joint * .85)
    cr = cracks(n, 26, 11, 1.2, 26, .25); c = blend(c, '232220', cr * .8)
    oil = ss(noise(n, 2.1, 2, 26), .42, .95); oil2 = ss(noise(n, 1.6, 6, 60), .55, 1.0); wet = ss(noise(n, 2.3, 1, 14), .28, .75)
    c = blend(c, '1f1d1b', oil * .62 + oil2 * .3); c *= (1 - .32 * wet)[..., None]
    tyre = np.clip(lines(n, 16, 21, 9, (300, 900)), 0, 1) * (0.6 + .4 * noise(n, .4, 30)); c = blend(c, '262524', tyre * .4)
    c = blend(c, 'a39a86', lines(n, 160, 5, .8, (10, 90)) * .35)
    h = .0016 * fine + .003 * mid - .014 * joint - .008 * cr - .003 * worn * (1 - stone) ; h = mix(h, wrapblur(h, 3) * .35, wet)
    save('floor', c, h, .82 + .08 * fine - .28 * oil - .52 * wet + .1 * joint, 5)
def concrete(n=1024):
    c = flat(n, '86837b'); big, mid, fine = noise(n, 1.9), noise(n, 1.1, 8), noise(n, .4, 60)
    c *= (1 + .12 * big + .09 * mid + .07 * fine)[..., None]
    y, x = np.mgrid[0:n, 0:n] / n; ex = np.abs((x * 2 + .5) % 1 - .5) / 2 * 4; ey = np.abs((y * 4 + .5) % 1 - .5) / 4 * 4; seam = np.maximum(1 - ss(ex, .002, .009), 1 - ss(ey, .002, .008))
    pid = np.floor(x * 2) + 2 * np.floor(y * 4); shade = np.random.default_rng(4).normal(0, .035, 8)[pid.astype(int) % 8]; c *= (1 + shade)[..., None]
    hx = np.abs(((x * 4 + .25) * 1 + .25) % 1 - .5) / 4 * 4; hy = np.abs((y * 4) % 1 - .5) / 4 * 4; hole = 1 - ss(np.hypot(hx, hy), .012, .018)
    s = streaks(n, 31); s2 = streaks(n, 32, 14, 3); c = blend(c, '4a463e', s * .55); c = blend(c, '6e4a2c', s2 * .5); c = blend(c, 'b9b4a6', streaks(n, 33, 10, 3) * .35)
    cr = cracks(n, 14, 41, 1.1, 30, .5); d, _ = cells(n, 900, 42); pit = (1 - ss(d[..., 0], 1.5, 4)) * ss(noise(n, 1, 6), .0, .6)
    c = blend(c, '33302b', np.maximum(np.maximum(seam * .7, hole), np.maximum(cr * .8, pit * .6)))
    save('concrete', c, .0018 * fine + .003 * mid - .007 * seam - .02 * hole - .007 * cr - .006 * pit, .86 + .06 * fine - .12 * s, 4)
def bricks(n, nx, ny, mortar, metres, seed):
    y, x = np.mgrid[0:n, 0:n] / n; row = np.floor(y * ny).astype(int); u = x * nx + (row % 2) * .5; col = np.floor(u).astype(int) % nx
    wob = noise(n, 1.4, 10, 120, seed=seed) * .0022
    dx = np.abs((u % 1) - .5) * -1 + .5; dy = np.abs((y * ny % 1) - .5) * -1 + .5
    e = np.minimum(dx / nx, dy / ny) * metres + wob; r = np.random.default_rng(seed); return e, r.random((ny, nx))[row, col], r.random((ny, nx))[row, col], x, y
def brick(n=1024):  # near-white paint over brick; the game tints it dark below and pale above. Chips show red brick.
    m = 2.0; e, a, b, x, y = bricks(n, 8, 26, .01, m, 5); inside = ss(e, .004, .009); fine, mid, big = noise(n, .4, 60), noise(n, 1.2, 8), noise(n, 1.8)
    c = flat(n, 'c9c5b6') * (1 + .05 * (a - .5) + .05 * fine + .07 * mid + .07 * big)[..., None]
    chip = ss(noise(n, 1.15, 5, seed=51) + .5 * (b - .5) + .3 * fine, .62, .74) * inside; chip2 = ss(noise(n, 1.1, 9, seed=52), .85, .95)
    red = mix(rgb('7a3b28'), rgb('9c5a3c'), (a[..., None])) * (1 + .22 * fine + .1 * mid)[..., None]
    c = blend(c, red, chip); c = blend(c, '7d776b', chip2 * (1 - chip) * .8); c = blend(c, '57524a', (1 - inside) * .62)
    s = streaks(n, 53, 5, 2); c = blend(c, '3f3a32', s * .5); c = blend(c, '7a5533', streaks(n, 54, 12, 3) * .4)
    h = .006 * inside + .0016 * (a - .5) + .0012 * fine + .001 * mid - .0018 * chip
    save('brick', c, h, .62 + .3 * chip + .2 * (1 - inside) + .06 * fine - .1 * s, m)
def block(n=512):
    m = 1.6; e, a, b, x, y = bricks(n, 4, 8, .01, m, 15); inside = ss(e, .004, .010); fine, mid, big = noise(n, .5, 40), noise(n, 1.2, 6), noise(n, 1.8)
    c = flat(n, 'bfbdb0') * (1 + .06 * (a - .5) + .05 * fine + .06 * mid + .08 * big)[..., None]
    d, _ = cells(n, 2600, 16); pit = (1 - ss(d[..., 0], .7, 2.2)) * ss(noise(n, .8, 6), -.2, .5)
    c = blend(c, '5d584f', (1 - inside) * .55); chip = ss(noise(n, 1.1, 6, seed=17), .8, .9) * inside; c = blend(c, '77736a', chip * .9); c = blend(c, '403c34', streaks(n, 18, 4) * .45)
    save('block', c, .006 * inside + .0012 * fine - .003 * pit - .001 * chip, .66 + .2 * chip + .15 * (1 - inside) + .06 * fine, m)
def tile(n=512):
    m = 1.2; y, x = np.mgrid[0:n, 0:n] / n; k = 8; e = np.minimum(.5 - np.abs(x * k % 1 - .5), .5 - np.abs(y * k % 1 - .5)) / k * m; r = np.random.default_rng(3); a = r.random((k, k))[(y * k).astype(int), (x * k).astype(int)]
    i = ss(e, .0016, .0042); big, fine = noise(n, 1.8), noise(n, .5, 40); c = flat(n, 'd4d8d2') * (1 + .05 * (a - .5) + .03 * big)[..., None]
    broken = (a > .955) * i; c = blend(c, '8b8677', broken * (.85 + .15 * fine)); c = blend(c, '4c463b', (1 - i) * (.6 + .25 * big)); grime = ss(noise(n, 1.6, 2, 40), .3, 1); c = blend(c, '6f6752', grime * .35 + streaks(n, 8, 5) * .3)
    tx = (r.random((k, k)) - .5)[(y * k).astype(int), (x * k).astype(int)]; h = .003 * i + tx * (x * k % 1 - .5) * .0012 - .0026 * broken * (1 + .4 * fine)
    save('tile', c, h, .16 + .6 * (1 - i) + .5 * broken + .25 * grime + .03 * fine, m)
def ribbed(n=512):  # corrugated steel, ribs run up the wall
    m = 1.12; y, x = np.mgrid[0:n, 0:n] / n; u = x * 4 % 1; p = np.clip(np.abs(u - .5) * 6.2 - .7, 0, 1); prof = p * p * (3 - 2 * p)
    fine, mid, big = noise(n, .5, 40), noise(n, 1.2, 5), noise(n, 1.8); c = flat(n, 'c4c4c0') * (1 + .04 * fine + .06 * mid + .07 * big)[..., None]
    rust = ss(noise(n, .9, 8, seed=61) + .3 * fine, 1.02, 1.2) * .8; halo = wrapblur(rust, 7); c = blend(c, '8f7b66', halo * .5); red = mix(rgb('5a2d18'), rgb('8f5226'), np.clip(.5 + .5 * mid, 0, 1)[..., None]) * (1 + .15 * fine)[..., None]; c = blend(c, red, rust)
    c = blend(c, '6a3d20', streaks(n, 62, 10, 3) * .7); c = blend(c, '4a4844', streaks(n, 63, 4) * .4); sc = lines(n, 60, 64, .7, (15, 120)); c = blend(c, 'dedcd4', sc * .5)
    save('ribbed', c, .036 * prof + .0008 * fine + .001 * rust * (1 + fine), .48 + .4 * rust + .05 * fine - .08 * sc, m)
def paint(n=512):
    m = 1.5; fine, mid, big = noise(n, .5, 40), noise(n, 1.2, 5), noise(n, 1.8); c = flat(n, 'c8c8c4') * (1 + .03 * fine + .05 * mid + .06 * big)[..., None]
    chip = ss(noise(n, .9, 9, seed=71) + .25 * fine, .98, 1.1); red = mix(rgb('4a2a1a'), rgb('7d4a28'), np.clip(.5 + .6 * mid, 0, 1)[..., None]); c = blend(c, '9a948a', ss(wrapblur(chip, 3), .1, .5) * .4); c = blend(c, red, chip)
    sc = lines(n, 90, 72, .8, (10, 110)); c = blend(c, '86837d', sc * .7); c = blend(c, '45433f', streaks(n, 73, 4) * .4 + ss(noise(n, 1.7, 2, 30), .4, 1) * .25)
    save('paint', c, .0006 * fine + .0008 * mid - .001 * chip - .0006 * sc, .42 + .4 * chip + .06 * fine + .12 * mid, m)
def plate(n=512):  # steel tread
    m = .64; y, x = np.mgrid[0:n, 0:n] / n; k = 8; h = np.zeros((n, n))
    for ox, oy, s in ((0, 0, 1), (.5, .5, 1), (.5, 0, -1), (0, .5, -1)):
        u = (x * k / 2 + ox + .5) % 1 - .5; v = (y * k / 2 + oy + .5) % 1 - .5; a = (u + s * v) * .7071; b = (u - s * v) * .7071; h = np.maximum(h, 1 - ss(np.hypot(a / .23, b / .062), .75, 1.05))
    fine, mid, big = noise(n, .5, 40), noise(n, 1.2, 4), noise(n, 1.8); c = flat(n, '6b6c6c') * (1 + .06 * fine + .1 * mid + .08 * big)[..., None]; c = blend(c, 'a3a4a2', h * .55); rust = ss(noise(n, 1.3, 3, seed=81), .55, .85) * (1 - h * .7); c = blend(c, '5d3a22', rust * .75); c = blend(c, '2a2927', (1 - h) * .25 + ss(noise(n, 1.6, 3, 40), .4, 1) * .3)
    save('plate', c, .0024 * h + .0003 * fine, .5 - .18 * h + .35 * rust + .06 * fine, m)
def gravel(n=1024):
    m = 2.2; d, i = cells(n, 5200, 91, 2, 3); f = ss(d[..., 1] - d[..., 0], 0, 7); r = np.random.default_rng(92); a = r.random(5200)[i[..., 0]]; b = r.random(5200)[i[..., 0]]; ang = r.random((5200, 2))[i[..., 0]] - .5
    fine, big = noise(n, .5, 60), noise(n, 1.8); c = mix(rgb('4b4640'), rgb('837b70'), a[..., None]) * (.55 + .45 * f)[..., None] * (1 + .14 * fine + .14 * big)[..., None]; c = blend(c, '6a4a30', (b > .8) * .4); c = blend(c, '1a1917', ss(noise(n, 1.9, 1, 20), .25, .9) * .55)
    y, x = np.mgrid[0:n, 0:n]; save('gravel', c, .016 * f * (.5 + a) + .001 * fine, .88 + .05 * fine, m, .8)
def planks(n, seed, gaps, vertical=True):
    r = np.random.default_rng(seed); y, x = np.mgrid[0:n, 0:n] / n; u = x if vertical else y; v = y if vertical else x; edges = np.array([0, *gaps, 1.]); k = np.searchsorted(edges, u, 'right') - 1; k = np.clip(k, 0, len(edges) - 2); e = np.minimum(u - edges[k], edges[k + 1] - u); off = r.random(len(edges)) * 7; tone = r.random(len(edges))[k]
    g = noise(n, 1.0, 3, 200, sx=1 if vertical else 16, sy=16 if vertical else 1, seed=seed + 1); w = noise(n, 1.7, 1, 10, seed=seed + 2); ring = np.sin((u * 34 + g * 1.3 + w * 3.2 + off[k]) * 6.28) * .5 + .5; return e, tone, g, ring, x, y
def wood(n=512):
    m = 1.; e, t, g, ring, x, y = planks(n, 101, [.2, .4, .6, .8]); fine = noise(n, .5, 40); c = mix(rgb('6d5236'), rgb('a38257'), np.clip(.25 + .5 * t + .28 * g + .14 * ring, 0, 1)[..., None]) * (1 + .06 * fine)[..., None]
    gap = 1 - ss(e, .002, .007); c = blend(c, '1c140d', gap * .9); c = blend(c, '3a3128', ss(noise(n, 1.6, 2, 40), .2, .9) * .5)
    save('wood', c, .0006 * g + .0004 * ring - .006 * gap, .76 + .1 * g + .1 * gap, m)
def crate(n=512):  # one whole crate face: boards, a frame and a brace
    e, t, g, ring, x, y = planks(n, 111, [.17, .335, .5, .665, .83]); fine = noise(n, .5, 40); base = lambda g, r, t: mix(rgb('725437'), rgb('b08a5a'), np.clip(.3 + .5 * t + .26 * g + .14 * r, 0, 1)[..., None])
    c = base(g, ring, t); gap = 1 - ss(e, .003, .010); c = blend(c, '120d08', gap); h = -.010 * gap + .0005 * g
    e2, t2, g2, r2, _, _ = planks(n, 121, [.5], False); fr = .1; bx = np.minimum(x, 1 - x); by = np.minimum(y, 1 - y); diag = np.abs((x - y)) / 1.414
    def lay(m, G, Rr, T, lift):
        nonlocal c, h; edge = wrapblur(m, 2.2); c = c * (1 - .55 * np.clip(wrapblur(m, 7) - m, 0, 1))[..., None]; c = np.where(m[..., None] > .5, base(G, Rr, T) * (1 + .05 * fine)[..., None], c); h = np.where(m > .5, lift + .0005 * G, h)
    lay((diag < .058) * 1., np.roll(g, 90, 0), ring, .45, .016); lay((by < fr) * 1., g2, r2, .62, .02); lay(((bx < fr) & (by >= fr)) * 1., g, ring, .52, .02)
    nail = np.zeros((n, n)); 
    for a in (.05, .95):
        for b in (.03, .07, .28, .5, .72, .93, .97):
            for p, q in ((a, b), (b, a)): nail = np.maximum(nail, 1 - ss(np.hypot(x - p, y - q), .005, .008))
    c = blend(c, '2a2623', nail); c = blend(c, '2e261d', ss(noise(n, 1.6, 2, 40), .15, .9) * .45 + ss(.05 - np.minimum(bx, by), 0, .05) * .25); sc = lines(n, 40, 122, .8, (10, 80)); c = blend(c, 'cdb087', sc * .4)
    save('crate', c, h, .78 + .08 * fine - .2 * nail, 1.15, .7)
def card(n=512):
    m = .7; y, x = np.mgrid[0:n, 0:n] / n; fine, mid = noise(n, .5, 40), noise(n, 1.4, 3); flute = np.sin(x * 6.283 * 90); c = flat(n, 'a98458') * (1 + .04 * fine + .07 * mid + .015 * flute)[..., None]; tape = (np.abs(y - .5) < .055) * 1.; c = blend(c, 'c9ab77', tape * .7); c = blend(c, '4d3a26', ss(noise(n, 1.6, 2, 30), .5, 1.1) * .4)
    save('card', c, .0002 * flute + .0006 * mid + .0004 * tape, .82 - .45 * tape + .04 * fine, m)
def roof(n=1024):  # rolled roofing felt after rain: lapped sheets, tar, grit and standing water
    m = 4.; big, mid, fine = noise(n, 1.9), noise(n, 1.1, 8), noise(n, .3, 90); y, x = np.mgrid[0:n, 0:n] / n
    c = flat(n, '4a4b4d') * (1 + .12 * big + .12 * mid + .26 * fine)[..., None]; e = np.abs((x * 4 + .5) % 1 - .5) / 4 * m + noise(n, 1.5, 4, 60) * .012; lap = 1 - ss(e, .006, .016); tar = 1 - ss(np.abs(e - .05) + noise(n, 1.2, 6, 80) * .02, .01, .035)
    cross = np.abs(((y * 1 + np.floor(x * 4 + .5) * .37) % 1) - .5) * m; lap = np.maximum(lap, 1 - ss(cross, .006, .016)); c = blend(c, '19191b', np.maximum(lap * .85, tar * .6)); d, i = cells(n, 9000, 143); grit = (1 - ss(d[..., 0], .6, 1.9)) * ss(noise(n, 1, 5), -.4, .4); c = blend(c, '8d8a84', grit * .5)
    pool = ss(wrapblur(noise(n, 2.2, 1, 12, seed=144) + .12 * mid, 4), .16, .34); damp = ss(noise(n, 2.2, 1, 12, seed=144), -.15, .3); c *= (1 - .42 * damp)[..., None]; c = blend(c, '141518', pool * .5); c = blend(c, '6d5a45', ss(noise(n, 1.4, 4, 60, seed=146), .6, 1) * .35 * (1 - pool))
    h = (.0016 * fine + .002 * mid + .004 * grit - .006 * lap + .004 * tar) * (1 - pool); save('roof', c, h, np.clip(.86 - .3 * damp + .06 * fine - .2 * tar, 0, 1) * (1 - pool) + .045 * pool, m)
def plaster(n=512):  # painted wall: roller texture, scuffs and a few hairline cracks; the map tints it
    m = 3.; big, mid, fine = noise(n, 1.9), noise(n, 1.1, 8), noise(n, .5, 50); c = flat(n, 'cfcbc0') * (1 + .06 * big + .03 * mid + .025 * fine)[..., None]
    cr = cracks(n, 7, 151, .7, 30, .55); c = blend(c, '6b655a', cr * .7); peel = ss(noise(n, 1.1, 5, seed=152) + .2 * fine, .86, .93); c = blend(c, '8f897b', peel * .9); c = blend(c, '6d6353', streaks(n, 153, 4, 2) * .3); sc = lines(n, 40, 154, .7, (10, 80)); c = blend(c, '77726a', sc * .35)
    save('plaster', c, .0009 * fine + .0012 * mid - .002 * cr - .0016 * peel, .66 + .06 * fine + .15 * peel - .05 * big, m)
def terrazzo(n=1024):  # polished chips in cement, brass strips on a metre grid, dust and old spills
    m = 2.; d, i = cells(n, 5200, 161, 2, 2); r = np.random.default_rng(162); a = r.random(5200)[i[..., 0]]; edge = ss(d[..., 1] - d[..., 0], .5, 2.5) * (r.random(5200)[i[..., 0]] > .28); pal = np.array([rgb(k) for k in ('d9cfbd', 'b9a58c', '8c6a55', '6f7770', 'e6e1d6', 'a8492f')])[r.choice(6, 5200, p=[.3, .24, .14, .14, .14, .04])[i[..., 0]]]
    big, mid, fine = noise(n, 1.9), noise(n, 1.1, 6), noise(n, .5, 50); c = mix(np.ones((n, n, 1)) * rgb('b3aa9a'), pal * (.9 + .2 * a)[..., None], (edge * .85)[..., None]) * (1 + .05 * big + .03 * fine)[..., None]
    y, x = np.mgrid[0:n, 0:n] / n; j = np.minimum(np.abs((x * 2 + .5) % 1 - .5), np.abs((y * 2 + .5) % 1 - .5)) / 2 * m; strip = 1 - ss(j, .0025, .0045); c = blend(c, '7c6335', strip * .9); dirt = ss(noise(n, 1.7, 1, 30, seed=163) + .2 * mid, .05, .8); c = blend(c, '5b5345', dirt * .5); cr = cracks(n, 10, 164, 1, 30, .5); c = blend(c, '35302a', cr * .8); sc = lines(n, 70, 165, .8, (20, 160)); c = blend(c, '6d6658', sc * .25)
    save('terrazzo', c, .0002 * fine - .002 * strip * .4 - .004 * cr, .2 + .5 * dirt + .1 * sc + .04 * fine + .3 * cr, m)
def carpet(n=512):  # worn carpet with a loud pattern, like the ones in cinemas and arcades
    m = 1.6; y, x = np.mgrid[0:n, 0:n] / n; fine, mid, big = noise(n, .2, 90), noise(n, 1.1, 6), noise(n, 1.9); c = flat(n, '2b2036'); r = np.random.default_rng(171)
    for k in range(34):
        px, py, s, t = r.random(), r.random(), r.uniform(.02, .06), r.random() * 6.28; dx, dy = (x - px + .5) % 1 - .5, (y - py + .5) % 1 - .5; u, v = dx * np.cos(t) + dy * np.sin(t), dy * np.cos(t) - dx * np.sin(t); kind = k % 3
        f = np.abs(np.hypot(u, v) - s) - .006 if kind == 0 else np.maximum(np.abs(u) - s * 1.4, np.abs(v + .012 * np.sin(u * 160)) - .006) if kind == 1 else np.maximum(np.abs(u) + np.abs(v) * .6 - s * .7, -1); c = blend(c, ('b8442f', '2f8f8a', 'c79a35', '7a4aa0')[r.integers(4)], (1 - ss(f, 0, .004)) * .8)
    c *= (1 + .3 * fine + .1 * mid)[..., None]; worn = ss(noise(n, 1.8, 1, 16, seed=172), .1, .9); c = blend(c, '4b4238', worn * .55); save('carpet', c, .003 * fine, .96 - .02 * fine, m)
if __name__ == '__main__':
    todo = sys.argv[1:] or 'floor concrete brick block tile ribbed paint plate gravel wood crate card roof plaster terrazzo carpet'.split()
    for k in todo: R = np.random.default_rng(sum(map(ord, k))); globals()[k]()
