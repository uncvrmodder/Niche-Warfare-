"""Step 2 of lighting the map: traces light through the scene and writes the light map and light volume.
Usage: python3 tools/bake-light.py <folder with scene.json> [quality 0.1-2]. Needs numpy, numba, scipy, pillow."""
import sys, json, os, time
import numpy as np
from numba import njit, prange
from scipy.ndimage import distance_transform_edt, gaussian_filter
from PIL import Image
t00 = time.time(); S = json.load(open(sys.argv[1] + '/scene.json')); Q = float(sys.argv[2]) if len(sys.argv) > 2 else 1; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'media', S['map']); os.makedirs(OUT, exist_ok=True)
F = np.array(S['F'], np.float64); NF = len(F); T = np.array(S['T'], np.float64).reshape(-1, 3, 3); ALB = np.array(S['A'], np.float32); LW, LH = S['light']['w'], S['light']['h']
SKY = S.get('sky') or [[0, 0, 0], [0, 0, 0]]; ALB = np.concatenate([ALB, np.array(SKY, np.float32)]) # the last two rows are the open sky: overhead, and near the horizon
O, U, V, N = F[:, 0:3], F[:, 3:6], F[:, 6:9], F[:, 9:12]
tri = np.concatenate([np.stack([O, O + U, O + U + V], 1), np.stack([O, O + U + V, O + V], 1), T]).astype(np.float32); own = np.concatenate([np.arange(NF), np.arange(NF), NF + np.arange(len(T))]).astype(np.int32)
nrm = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-12; nrm[:NF] = N; nrm[NF:2 * NF] = N; nrm = nrm.astype(np.float32)
# ---- BVH
cen = tri.mean(1); order = np.arange(len(tri)); nodes = []
def make(a, b):
    i = len(nodes); nodes.append(None); s = tri[order[a:b]].reshape(-1, 3); lo, hi = s.min(0), s.max(0)
    if b - a <= 4: nodes[i] = (*lo, *hi, a, b, -1); return i
    ax = np.argmax(np.ptp(cen[order[a:b]], axis=0)); k = np.argsort(cen[order[a:b], ax]); order[a:b] = order[a:b][k]; m = (a + b) // 2; make(a, m); r = make(m, b); nodes[i] = (*lo, *hi, 0, 0, r); return i
sys.setrecursionlimit(10000); make(0, len(tri)); B = np.array([n[:6] for n in nodes], np.float32); BI = np.array([n[6:] for n in nodes], np.int32)
TA = tri[order, 0]; E1 = tri[order, 1] - TA; E2 = tri[order, 2] - TA; TO = own[order]; TN = nrm[order]
@njit(fastmath=True, cache=True)
def trace(o, d, far, anyhit, B, BI, TA, E1, E2, st):
    ix, iy, iz = 1 / (d[0] + 1e-12), 1 / (d[1] + 1e-12), 1 / (d[2] + 1e-12); sp = 0; st[0] = 0; sp = 1; best = far; hit = -1
    while sp:
        sp -= 1; i = st[sp]
        a = (B[i, 0] - o[0]) * ix; b = (B[i, 3] - o[0]) * ix; t0 = min(a, b); t1 = max(a, b); a = (B[i, 1] - o[1]) * iy; b = (B[i, 4] - o[1]) * iy; t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b)); a = (B[i, 2] - o[2]) * iz; b = (B[i, 5] - o[2]) * iz; t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b))
        if t1 < 0 or t0 > t1 or t0 > best: continue
        r = BI[i, 2]
        if r >= 0: st[sp] = r; st[sp + 1] = i + 1; sp += 2; continue
        for k in range(BI[i, 0], BI[i, 1]):
            e1, e2 = E1[k], E2[k]; px = d[1] * e2[2] - d[2] * e2[1]; py = d[2] * e2[0] - d[0] * e2[2]; pz = d[0] * e2[1] - d[1] * e2[0]; det = e1[0] * px + e1[1] * py + e1[2] * pz
            if abs(det) < 1e-10: continue
            q = 1 / det; tx, ty, tz = o[0] - TA[k, 0], o[1] - TA[k, 1], o[2] - TA[k, 2]; u = (tx * px + ty * py + tz * pz) * q
            if u < -1e-5 or u > 1.00001: continue
            qx = ty * e1[2] - tz * e1[1]; qy = tz * e1[0] - tx * e1[2]; qz = tx * e1[1] - ty * e1[0]; v = (d[0] * qx + d[1] * qy + d[2] * qz) * q
            if v < -1e-5 or u + v > 1.00002: continue
            t = (e2[0] * qx + e2[1] * qy + e2[2] * qz) * q
            if t > 1e-4 and t < best:
                best = t; hit = k
                if anyhit: return hit, best
    return hit, best
KIND = dict(bay=0, tube=1, grate=2, cage=3, cone=4, sodium=5, bulb=3, neon=6, moon=7, skylight=8, bar=6)
L = np.array([[KIND[l['k']], l['x'], l['y'], l['z'], *[c ** 1.0 * l['p'] for c in l['c']], l.get('w', 0), l.get('d', 0), np.cos(l.get('r', 0)), -np.sin(l.get('r', 0)), *(l.get('n') or [0, 0, 0])] for l in S['lamps']], np.float32)
@njit(fastmath=True, cache=True)
def direct(p, n, L, ns, B, BI, TA, E1, E2, st, out, dire, sphere): # adds irradiance to out[3], luminance-weighted direction to dire[3]
    o = np.empty(3, np.float32); d = np.empty(3, np.float32)
    for i in range(len(L)):
        k = L[i, 0]
        if k == 7: # moonlight: x, y, z point towards it
            for s in range(ns):
                d[0], d[1], d[2] = L[i, 1] + (np.random.random() - .5) * .05, L[i, 2] + (np.random.random() - .5) * .05, L[i, 3] + (np.random.random() - .5) * .05; l = np.sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2); d /= l; c = .25 if sphere else d[0] * n[0] + d[1] * n[1] + d[2] * n[2]
                if c <= 0: continue
                o[0], o[1], o[2] = p[0] + n[0] * .004, p[1] + n[1] * .004, p[2] + n[2] * .004; h, _ = trace(o, d, 200., True, B, BI, TA, E1, E2, st)
                if h < 0:
                    lum = .3 * L[i, 4] + .59 * L[i, 5] + .11 * L[i, 6]
                    for c_ in range(3): out[c_] += c / ns * L[i, 4 + c_]; dire[c_] += c / ns * lum * d[c_]
            continue
        dx, dy, dz = L[i, 1] - p[0], L[i, 2] - p[1], L[i, 3] - p[2]; r2 = dx * dx + dy * dy + dz * dz; pw = max(L[i, 4], L[i, 5], L[i, 6])
        if pw / max(r2, 0.01) < 0.006: continue
        w = 0.0; sx = sy = sz = 0.0
        for s in range(ns):
            j = (s + np.random.random()) / ns - .5; x, y, z = L[i, 1], L[i, 2], L[i, 3]
            if k == 0: a = np.random.random() * 6.283; r = .26 * np.sqrt(np.random.random()); x += r * np.cos(a); z += r * np.sin(a); y -= .05
            elif k == 1: x += j * L[i, 7] * L[i, 9]; y -= .03; z += j * L[i, 7] * L[i, 10] + (np.random.random() - .5) * .08
            elif k == 6: x += j * L[i, 7] * L[i, 9]; y += (np.random.random() - .5) * L[i, 8]; z += j * L[i, 7] * L[i, 10]
            elif k == 8: x += j * L[i, 7]; z += (np.random.random() - .5) * L[i, 8]; y += .06
            elif k == 2: x += j * L[i, 7]; z += (np.random.random() - .5) * L[i, 8]; y -= .24
            elif k == 5: x += (np.random.random() - .5) * .28; z += (np.random.random() - .5) * .2; y -= .03
            else: x += (np.random.random() - .5) * .07; z += (np.random.random() - .5) * .07; y -= .04 + np.random.random() * .05
            d[0], d[1], d[2] = x - p[0], y - p[1], z - p[2]; l = np.sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2) + 1e-6; d /= l; c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]
            if sphere: c = .25
            if c <= 0: continue
            dn = d[1] # 1 straight below the lamp
            if k == 0: g = max(0., min(1., (dn - .12) / .5)) * (.45 + .55 * dn)
            elif k == 1: g = max(0.05, dn) if dn > 0 else 0.04
            elif k == 2: g = max(0., dn) ** 1.6
            elif k == 4: g = max(0., min(1., (dn - .3) / .3))
            elif k == 5: g = max(0.03, min(1., .3 + dn))
            elif k == 6: g = max(0., -(d[0] * L[i, 11] + d[1] * L[i, 12] + d[2] * L[i, 13])) * .85 + .15 if L[i, 11] != 0 or L[i, 12] != 0 or L[i, 13] != 0 else 1.
            elif k == 8: g = max(0., -dn)
            else: g = 1.
            if g <= 0: continue
            o[0], o[1], o[2] = p[0] + n[0] * .004, p[1] + n[1] * .004, p[2] + n[2] * .004; h, _ = trace(o, d, l - .03, True, B, BI, TA, E1, E2, st)
            if h < 0: q = c * g / max(l * l, .05); w += q; sx += q * d[0]; sy += q * d[1]; sz += q * d[2]
        w /= ns; lum = .3 * L[i, 4] + .59 * L[i, 5] + .11 * L[i, 6]
        for c_ in range(3): out[c_] += w * L[i, 4 + c_]
        dire[0] += sx / ns * lum; dire[1] += sy / ns * lum; dire[2] += sz / ns * lum
@njit(fastmath=True, cache=True)
def lookup(h, px, py, pz, F, TO, ALB, M, SE, NF, rad):
    f = TO[h]
    if f >= NF:
        for c in range(3): rad[c] = SE[f - NF, c] * ALB[f, c] * .3183
        return
    x, y, z = px - F[f, 0], py - F[f, 1], pz - F[f, 2]; u = (x * F[f, 3] + y * F[f, 4] + z * F[f, 5]) / (F[f, 3] ** 2 + F[f, 4] ** 2 + F[f, 5] ** 2); v = (x * F[f, 6] + y * F[f, 7] + z * F[f, 8]) / (F[f, 6] ** 2 + F[f, 7] ** 2 + F[f, 8] ** 2)
    a = int(min(max(u, 0), .9999) * F[f, 14]); b = int(min(max(v, 0), .9999) * F[f, 15])
    if F[f, 16] > 0: a, b = b, a
    i, j = int(F[f, 13]) + b, int(F[f, 12]) + a
    for c in range(3): rad[c] = M[i, j, c] * ALB[f, c] * .3183
@njit(fastmath=True, cache=True)
def gather(p, n, rays, sphere, F, TO, TN, ALB, M, SE, NF, B, BI, TA, E1, E2, st, out, dire): # returns share of rays that saw a back face
    o = np.empty(3, np.float32); d = np.empty(3, np.float32); rad = np.empty(3); back = 0; ro = np.random.random()
    if abs(n[1]) > .9: tx, ty, tz = 1., 0., 0.
    else: tx, ty, tz = 0., 1., 0.
    bx, by, bz = n[1] * tz - n[2] * ty, n[2] * tx - n[0] * tz, n[0] * ty - n[1] * tx; l = np.sqrt(bx * bx + by * by + bz * bz); bx /= l; by /= l; bz /= l; cx, cy, cz = n[1] * bz - n[2] * by, n[2] * bx - n[0] * bz, n[0] * by - n[1] * bx
    o[0], o[1], o[2] = p[0] + n[0] * .004, p[1] + n[1] * .004, p[2] + n[2] * .004
    for s in range(rays):
        a = 6.2831853 * ((s * .61803399 + ro) % 1.); u = (s + np.random.random()) / rays
        if sphere: y = 1 - 2 * u; r = np.sqrt(max(0., 1 - y * y)); d[0], d[1], d[2] = r * np.cos(a), y, r * np.sin(a)
        else:
            r = np.sqrt(u); y = np.sqrt(1 - u); q, w = r * np.cos(a), r * np.sin(a); d[0], d[1], d[2] = bx * q + cx * w + n[0] * y, by * q + cy * w + n[1] * y, bz * q + cz * w + n[2] * y
        h, t = trace(o, d, 60., False, B, BI, TA, E1, E2, st)
        if h < 0:
            m = len(ALB); k = max(0., 1 - abs(d[1])) ** 3
            if d[1] > -.35:
                for c in range(3): rad[c] = ALB[m - 2, c] * (1 - k) + ALB[m - 1, c] * k
                lum = .3 * rad[0] + .59 * rad[1] + .11 * rad[2]; k = 3.14159265 / rays
                for c in range(3): out[c] += rad[c] * k; dire[c] += lum * d[c] * k
            continue
        if d[0] * TN[h, 0] + d[1] * TN[h, 1] + d[2] * TN[h, 2] > 0:
            if TO[h] < NF: back += 1; continue
        lookup(h, o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t, F, TO, ALB, M, SE, NF, rad); lum = .3 * rad[0] + .59 * rad[1] + .11 * rad[2]; k = 3.14159265 / rays
        for c in range(3): out[c] += rad[c] * k; dire[c] += lum * d[c] * k
    return back / rays
# ---- Texel list
P = []; IJ = []; FI = []
for f in range(NF):
    ax, ay, tw, th, turn = F[f, 12:17].astype(int); a, b = np.meshgrid(np.arange(tw), np.arange(th)); a, b = a.ravel(), b.ravel()
    IJ.append(np.stack([ay + (a if turn else b), ax + (b if turn else a)], 1)); P.append(np.stack([(a + .5) / tw, (b + .5) / th], 1)); FI.append(np.full(len(a), f))
P = np.concatenate(P).astype(np.float32); IJ = np.concatenate(IJ).astype(np.int32); FI = np.concatenate(FI).astype(np.int32); print('texels', len(P), 'tris', len(tri), 'nodes', len(B), round(time.time() - t00, 1), 's', flush=True)
@njit(parallel=True, fastmath=True, cache=True)
def pass_flats(P, FI, F, mode, ns, L, TO, TN, ALB, M, SE, NF, B, BI, TA, E1, E2):
    n = len(P); out = np.zeros((n, 3), np.float32); dr = np.zeros((n, 3), np.float32); bad = np.zeros(n, np.float32)
    for i in prange(n):
        st = np.empty(64, np.int32); f = FI[i]; u, v = P[i, 0], P[i, 1]; p = np.empty(3, np.float32); nn = np.empty(3, np.float32)
        for c in range(3): p[c] = F[f, c] + F[f, 3 + c] * u + F[f, 6 + c] * v; nn[c] = F[f, 9 + c]
        if mode == 0: direct(p, nn, L, ns, B, BI, TA, E1, E2, st, out[i], dr[i], False)
        else: bad[i] = gather(p, nn, ns, False, F, TO, TN, ALB, M, SE, NF, B, BI, TA, E1, E2, st, out[i], dr[i])
    return out, dr, bad
@njit(parallel=True, fastmath=True, cache=True)
def pass_points(C, NN, sphere, mode, ns, L, F, TO, TN, ALB, M, SE, NF, B, BI, TA, E1, E2):
    n = len(C); out = np.zeros((n, 3), np.float32); dr = np.zeros((n, 3), np.float32); bad = np.zeros(n, np.float32)
    for i in prange(n):
        st = np.empty(64, np.int32)
        if mode != 1: direct(C[i], NN[i], L, ns, B, BI, TA, E1, E2, st, out[i], dr[i], sphere)
        if mode != 0: bad[i] = gather(C[i], NN[i], ns if mode == 1 else ns * 16, sphere, F, TO, TN, ALB, M, SE, NF, B, BI, TA, E1, E2, st, out[i], dr[i])
    return out, dr, bad
G = (TO, TN, ALB); H = (B, BI, TA, E1, E2)
def tomap(v): m = np.zeros((LH, LW, 3), np.float32); m[IJ[:, 0], IJ[:, 1]] = v; return m
C = T.mean(1).astype(np.float32); CN = nrm[2 * NF:]; Z = np.zeros((LH, LW, 3), np.float32); ZS = np.zeros((len(T), 3), np.float32)
D, Dd, _ = pass_flats(P, FI, F, 0, max(4, int(14 * Q)), L, *G, Z, ZS, NF, *H); print('direct', round(time.time() - t00, 1), flush=True)
SD, _, _ = pass_points(C, CN, False, 0, 6, L, F, *G, Z, ZS, NF, *H)
I1, _, bad = pass_flats(P, FI, F, 1, int(40 * Q) + 8, L, *G, tomap(D), SD, NF, *H); S1, _, _ = pass_points(C, CN, False, 1, 48, L, F, *G, tomap(D), SD, NF, *H); print('bounce 1', round(time.time() - t00, 1), flush=True)
M1 = tomap(D + I1); I2, Id, bad = pass_flats(P, FI, F, 1, int(120 * Q) + 8, L, *G, M1, SD + S1, NF, *H); print('bounce 2', round(time.time() - t00, 1), flush=True)
# ---- Smooth the bounce light inside each patch, fill texels that sit inside something
def finish(vals, blur):
    out = np.zeros((LH, LW, vals.shape[1]), np.float32); k = 0
    for f in range(NF):
        ax, ay, tw, th, turn = F[f, 12:17].astype(int); n = tw * th; a = vals[k:k + n].reshape(th, tw, -1); b = bad[k:k + n].reshape(th, tw) > .3; k += n
        if b.any() and not b.all(): i = distance_transform_edt(b, return_distances=False, return_indices=True); a = a[i[0], i[1]]
        if blur: a = gaussian_filter(a, (blur, blur, 0), mode='nearest')
        out[ay:ay + (tw if turn else th), ax:ax + (th if turn else tw)] = a.transpose(1, 0, 2) if turn else a
    return out
E = finish(D, 0.55) + finish(I2, 1.6); DD = finish(Dd, 1.0) + finish(Id, 2.0); lum = E @ np.array([.3, .59, .11], np.float32); DD /= lum[..., None] + 1e-5; m = np.linalg.norm(DD, axis=-1, keepdims=True); DD /= np.maximum(m, 1)
used = np.zeros((LH, LW), bool); used[IJ[:, 0], IJ[:, 1]] = True; i = distance_transform_edt(~used, return_distances=False, return_indices=True); E = E[i[0], i[1]]; DD = DD[i[0], i[1]]
SCALE = 6.0; r = np.random.default_rng(1).random(E.shape) - .5; print('irradiance median/p99/max', np.percentile(lum[used], [50, 99, 100]).round(3), flush=True)
Image.fromarray(np.clip(np.sqrt(np.clip(E / SCALE, 0, 1)) * 255 + r + .5, 0, 255).astype('uint8')).save(OUT + '/light.jpg', quality=93, subsampling=0)
Image.fromarray(np.clip(DD * 127 + 128, 0, 255).astype('uint8')).resize((LW // 2, LH // 2), Image.BOX).save(OUT + '/lightdir.jpg', quality=90, subsampling=0)
# ---- Light volume for people, guns and props
v = S['volume']; nx, ny, nz = v['n']; gx, gy, gz = np.meshgrid(np.arange(nx), np.arange(ny), np.arange(nz), indexing='ij'); X = np.stack([gx, gy, gz], -1).reshape(-1, 3) * np.array(v['step']) + np.array([v['x0'], v['y0'], v['z0']]); X = X.astype(np.float32); NN = np.tile(np.array([0, 1, 0], np.float32), (len(X), 1))
X = X + .011
VE, VD, vb = pass_points(X, NN, True, 2, max(3, int(8 * Q)), L, F, *G, M1, SD + S1, NF, *H); print('volume', round(time.time() - t00, 1), flush=True)
VE, VD, vb = [a.reshape(nx, ny, nz, -1) for a in (VE, VD, vb)]; b = vb[..., 0] > .12; i = distance_transform_edt(b, return_distances=False, return_indices=True); VE = VE[i[0], i[1], i[2]]; VD = VD[i[0], i[1], i[2]]
# VE is the average over all directions; the same 0..SCALE square-root coding as the light map
lv = VE @ np.array([.3, .59, .11], np.float32); VD = VD / (lv[..., None] + 1e-5); 
img = lambda a: a.transpose(2, 1, 0, 3).reshape(nz, ny * nx, 3)
Image.fromarray(np.clip(np.sqrt(np.clip(img(VE) / SCALE, 0, 1)) * 255 + .5, 0, 255).astype('uint8')).save(OUT + '/volume.png'); Image.fromarray(np.clip(img(VD) * 127 + 128, 0, 255).astype('uint8')).save(OUT + '/volumedir.png')
print('done', round(time.time() - t00, 1), 's')
