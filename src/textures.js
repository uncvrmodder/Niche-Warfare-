// Every texture is painted in code, so there are no image files to load.
import * as THREE from 'three';

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')]; // painted and never read back, so the graphics chip can do the drawing
}

function texture(c, { repeat = true, color = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let dust = null;
function grain(g, w, h, amount) { // light and dark specks from one tile, laid only where there is paint: no reading back, so it costs next to nothing
  if (!dust) { const [c, q] = canvas(512), im = q.createImageData(512, 512), r = rng(1); for (let i = 0; i < im.data.length; i += 4) { const n = r() * 2 - 1; im.data[i] = im.data[i + 1] = im.data[i + 2] = n > 0 ? 255 : 0; im.data[i + 3] = Math.abs(n) * 255; } q.putImageData(im, 0, 0); dust = c; }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'none'; g.globalCompositeOperation = 'source-atop'; g.globalAlpha = amount / 256; g.fillStyle = g.createPattern(dust, 'repeat'); g.fillRect(0, 0, w, h); g.restore();
}

// The same idea laid down as one tiled image, for cloth: quick enough for the largest canvases.
let specks = null;
function speckle(g, w, h, amount) {
  if (!specks) { const [c, q] = canvas(256), im = q.createImageData(256, 256), r = rng(3); for (let i = 0; i < im.data.length; i += 4) { const v = r() > 0.5 ? 255 : 0; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = r() * 60; } q.putImageData(im, 0, 0); specks = c; }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = amount / 40; g.fillStyle = g.createPattern(specks, 'repeat'); g.fillRect(0, 0, w, h); g.restore();
}

// Soft dark and light patches: creases, stains, grime.
function smudge(g, w, h, count, size, dark, light, seed) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const s = size * (0.3 + r()), col = r() > 0.45 ? dark : light;
    g.save(); g.translate(r() * w, r() * h); g.rotate(r() * 3); g.scale(1, 0.25 + r() * 0.6);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, s);
    q.addColorStop(0, col); q.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = q; g.fillRect(-s, -s, s * 2, s * 2); g.restore();
  }
}

// Shirt body: u runs round the chest (0.75 is the front, and it runs right to left as seen from there), v is height,
// from 0.792 m at the bottom to 1.512 m. stretch: how much wider than tall a pixel must be drawn to look square on the cloth.
export const TOP_H = 1300;
const HEM = { tee: 0.0736, knit: 0.1986, hoodie: 0.1292, jacket: 0.15 };
const heavy = (color) => parseInt(color.slice(1, 3), 16) * 0.3 + parseInt(color.slice(3, 5), 16) * 0.59 + parseInt(color.slice(5, 7), 16) * 0.11;
function sewn(g, x0, x1, y, light) { // a double row of stitches with the slight pucker beside it
  g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x0, y - 4, x1 - x0, 13);
  g.fillStyle = light ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.3)'; for (let x = x0; x < x1; x += 7) { g.fillRect(x, y, 5, 1.6); g.fillRect(x + 2, y + 6, 5, 1.6); }
}
// Outlines shared by the paint and the raised edges sewn along them, in pixels from the middle of the chest.
const TX_AT = (y, P) => { let i = 0; while (i < P.length - 2 && P[i + 1][1] < y) i++; const k = Math.min(1, Math.max(0, (y - P[i][1]) / (P[i + 1][1] - P[i][1]))); return P[i][0] + (P[i + 1][0] - P[i][0]) * k; }; // half width of an open front at this height
const OPENING = [[118, -262], [150, -190], [152, -90], [138, 30], [112, 150], [78, 265], [40, 360], [6, 430]];
// How far an open front stands apart, in pixels from the middle: a zip done up low, or a shirt left open to the hem.
const SPREAD = [[172, -262], [184, -205], [176, -130], [162, -40], [152, 60], [146, 220], [146, 400], [154, 580], [168, 740], [174, 860]]; // an unzipped bomber hanging open all the way down
export const opening = (top) => (top.wide ? SPREAD : top.biker ? [[104, -268], [118, -200], [122, -100], [116, 40], [106, 200], [100, 380], [98, 560], [100, 700], [104, 790]] : top.check || top.stitched ? [[112, -268], [150, -200], [168, -100], [176, 40], [172, 200], [160, 380], [150, 560], [146, 700], [144, 790]] : OPENING);
// A basketball jersey's edge: how far inside it a point of the chest or back is, in metres.
function jerseyEdge(x, y, z) {
  x = Math.abs(x); const front = z < 0.03, neck = (((x / 0.094) ** 2.4 + (Math.max(0, 1.5 - y) / (front ? 0.112 : 0.05)) ** 2.4) ** (1 / 2.4) - 1) * 0.085, hole = 0.128 + 0.012 * THREE.MathUtils.smoothstep(y, 1.38, 1.47) + (y < 1.345 ? ((1.345 - y) / 0.075) ** 2 * 0.06 : 0) - x;
  return Math.min(neck, hole);
}
const trace = (g, pts, close = [], sx = 1) => { g.beginPath(); pts.forEach(([x, y], i) => { if (!i) return g.moveTo(x * sx, y); const [a, b] = pts[i - 1]; g.quadraticCurveTo(a * sx, b, ((a + x) / 2) * sx, (b + y) / 2); if (i === pts.length - 1) g.lineTo(x * sx, y); }); close.forEach(([x, y]) => g.lineTo(x * sx, y)); };
export function pave() { // tiny set stones
  const [c, g] = canvas(128), r = rng(6); g.fillStyle = '#555'; g.fillRect(0, 0, 128, 128); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = 150 + r() * 105; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.arc(x * 8 + (y % 2) * 4 + 2, y * 8 + 4, 3.4, 0, 7); g.fill(); } const t = texture(c); t.repeat.set(3, 2); return t;
}
// A woven check: `ground` crossed by soft wide bands and thin lines. s is one repeat, in pixels.
function plaid(g, W, H, p, sx, sy = sx) {
  if (p.kind) return PATTERNS[p.kind](g, W, H, p, sx / 118, sy / 118);
  const { ground, wide, thin, line } = p;
  g.fillStyle = ground; g.fillRect(0, 0, W, H); g.globalAlpha = 0.5;
  for (const [w, at, c] of [[0.34, 0.08, wide], [0.07, 0.62, line], [0.05, 0.78, thin]]) { g.fillStyle = c; for (let x = -sx; x < W; x += sx) g.fillRect(x + at * sx, 0, w * sx, H); for (let y = -sy; y < H; y += sy) g.fillRect(0, y + at * sy, W, w * sy); }
  g.globalAlpha = 0.1; g.fillStyle = '#000'; for (let i = -H; i < W; i += 5) { g.save(); g.translate(i, 0); g.transform(1, 0, 1, 1, 0, 0); g.fillRect(0, 0, 1.6, H); g.restore(); } g.globalAlpha = 1; // twill
}
// Other all-over cloths. kx and ky undo the stretch of the canvas they are painted on.
const PATTERNS = {
  leopard(g, W, H, { ground, dark, mid, big = [1, 1] }, kx, ky) { // broken rosettes round a darker heart, no two alike
    kx *= big[0] * 0.72; ky *= big[1] * 0.72; const r = rng(53); g.fillStyle = ground; g.fillRect(0, 0, W, H); const cw = 34, nx = Math.max(1, Math.round(W / (cw * kx))), ny = Math.max(1, Math.round(H / (30 * ky)));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = (i + 0.5 * (j % 2) + 0.25 + r() * 0.4) * W / nx, y = (j + 0.3 + r() * 0.4) * H / ny, R = 7.5 + r() * 5, a = r() * 6.3, n = 2 + (r() * 2.4 | 0), sq = 0.7 + r() * 0.3; for (const ox of [0, x > W / 2 ? -W : W]) { g.save(); g.translate(x + ox, y); g.scale(kx, ky); g.rotate(a); g.scale(1, sq); g.fillStyle = mid; g.beginPath(); g.ellipse(0, 0, R * 0.8, R * 0.8, 0, 0, 7); g.fill(); g.strokeStyle = dark; g.lineCap = 'round'; for (let k = 0; k < n; k++) { const b = k * 6.28 / n; g.lineWidth = 3.4 + 1.8 * ((k * 7 + i) % 3) / 2; g.beginPath(); g.arc(0, 0, R, b + 0.25, b + 6.28 / n - 0.5); g.stroke(); } g.restore(); } }
  },
  tweed(g, W, H, { ground, dark }, kx, ky) { // small houndstooth: dark and light threads crossing in fours
    const n = Math.round(W / (9 * kx)), s = W / n, t = 9 * ky; g.fillStyle = ground; g.fillRect(0, 0, W, H); g.fillStyle = dark; for (let y = -t; y < H + t; y += t) for (let i = -1; i <= n; i++) { const x = i * s; g.beginPath(); for (const [k, [u, v]] of [[0, 0.5], [0.25, 0.25], [0.25, 0], [0.75, 0], [0.75, 0.25], [1, 0.25], [1, 0.5], [0.75, 0.75], [0.5, 0.75], [0.5, 1], [0.25, 1], [0.25, 0.75], [0, 0.75]].entries()) g[k ? 'lineTo' : 'moveTo'](x + u * s, y + v * t); g.fill(); }
    const r = rng(71); for (let i = 0; i < W * H / 60; i++) { g.fillStyle = r() > 0.5 ? 'rgba(210,180,140,.12)' : 'rgba(10,6,4,.18)'; g.fillRect(r() * W, r() * H, 1.5 + r() * 4, 1.2); }
  },
  hibiscus(g, W, H, { ground, petals, leaf }, kx, ky) { // flat screen-printed island flowers: five wide petals and a long stamen
    const r = rng(37); g.fillStyle = ground; g.fillRect(0, 0, W, H); const put = (x, y, f) => { for (const oy of [0, y > H / 2 ? -H : H]) for (const ox of [0, x > W / 2 ? -W : W]) { g.save(); g.translate(x + ox, y + oy); g.scale(kx, ky); f(); g.restore(); } }, cw = 104, ch = 92, nx = Math.max(1, Math.round(W / (cw * kx))), ny = Math.max(1, Math.round(H / (ch * ky)));
    const cells = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) cells.push([(i + 0.5 * (j % 2) + 0.3 + r() * 0.4) * W / nx, (j + 0.3 + r() * 0.4) * H / ny, r() * 6.28, 34 + r() * 15, r()]);
    for (const [x, y, a] of cells) put(x, y, () => { g.fillStyle = leaf; for (let k = 0; k < 3; k++) { g.save(); g.rotate(a + k * 2.1); g.translate(26, 0); for (let q = 0; q < 6; q++) for (const s of [-1, 1]) { g.save(); g.translate(q * 7, 0); g.rotate(s * (0.95 - q * 0.09)); g.beginPath(); g.ellipse(13 - q, 0, 13 - q, 2.7, 0, 0, 7); g.fill(); g.restore(); } g.fillRect(0, -1, 46, 2); g.restore(); } });
    for (const [x, y, a, R, k] of cells) put(x, y, () => { g.rotate(a); for (let i = 0; i < 5; i++) { g.save(); g.rotate(i * 1.2566); g.fillStyle = petals[k > 0.5 ? 0 : 1]; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(R * 0.25, -R * 0.62, R * 0.86, -R * 0.68, R, -R * 0.2); g.quadraticCurveTo(R * 0.93, 0, R * 1.02, R * 0.18); g.bezierCurveTo(R * 0.86, R * 0.6, R * 0.3, R * 0.42, 0, 0); g.fill(); g.strokeStyle = ground; g.lineWidth = 1.5; g.stroke(); for (const u of [-0.3, 0, 0.26]) { g.beginPath(); g.moveTo(R * 0.24, u * R * 0.2); g.quadraticCurveTo(R * 0.55, u * R * 0.9, R * 0.82, u * R * 1.2); g.stroke(); } g.restore(); } g.strokeStyle = petals[2]; g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(R * 0.5, -R * 0.3, R * 0.86, -R * 0.62); g.stroke(); g.fillStyle = petals[2]; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(R * (0.6 + i * 0.05), -R * (0.36 + i * 0.05) + (i % 2 ? 3.5 : -3.5), 1.9, 0, 7); g.fill(); } });
  },
  crochet(g, W, H, { ground, dark, mid }, kx, ky) { // open crochet: rows of little fans and ladders in cream on black
    g.fillStyle = dark; g.fillRect(0, 0, W, H); const row = 30 * ky, n = Math.round(W / (15 * kx)), step = W / n; g.lineCap = 'round';
    for (let k = 0, y = 0; y < H + row; k++, y += row) { const t = k % 6;
      if (t === 0 || t === 3) { g.strokeStyle = ground; for (let i = 0; i < n; i++) { const x = (i + 0.5) * step; g.lineWidth = 2.3 * Math.min(kx, ky); for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) { g.beginPath(); g.moveTo(x, y + row * 0.9); g.lineTo(x + Math.sin(a) * step * 0.62, y + row * (0.9 - 0.8 * Math.cos(a))); g.stroke(); } } }
      else if (t === 1 || t === 5) { g.fillStyle = ground; for (let i = 0; i < n * 2; i++) { g.beginPath(); g.ellipse((i + 0.5) * step / 2, y + row * 0.5, step * 0.19, row * 0.36, 0.35, 0, 7); g.fill(); } g.fillStyle = 'rgba(60,46,34,.35)'; g.fillRect(0, y + row * 0.46, W, row * 0.07); }
      else if (t === 2) { g.fillStyle = mid; for (let i = 0; i < n * 2; i++) { g.beginPath(); g.ellipse((i + 0.5) * step / 2, y + row * 0.5, step * 0.17, row * 0.2, -0.5, 0, 7); g.fill(); } }
      else { g.strokeStyle = ground; g.lineWidth = 3 * Math.min(kx, ky); for (let i = 0; i < n; i++) { const x = i * step; g.beginPath(); g.moveTo(x, y + row * 0.15); g.lineTo(x + step * 0.5, y + row * 0.85); g.lineTo(x + step, y + row * 0.15); g.stroke(); } } }
  },
  floral(g, W, H, { ground, petals, leaf }, kx, ky) { // loose painted roses
    const r = rng(83); g.fillStyle = ground; g.fillRect(0, 0, W, H); const put = (x, y, f) => { for (const ox of [0, x > W / 2 ? -W : W]) { g.save(); g.translate(x + ox, y); g.scale(kx, ky); f(); g.restore(); } };
    for (let i = 0; i < (W * H) / (kx * ky) / 5200; i++) { const x = r() * W, y = r() * H, a = r() * 6.28, L = 16 + r() * 22; put(x, y, () => { g.rotate(a); g.globalAlpha = 0.55; g.fillStyle = leaf[Math.floor(r() * leaf.length)]; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.5, -L * 0.42, L, 0); g.quadraticCurveTo(L * 0.5, L * 0.42, 0, 0); g.fill(); }); }
    for (let i = 0; i < (W * H) / (kx * ky) / 8600; i++) { const x = r() * W, y = r() * H, R = 20 + r() * 24, col = petals[Math.floor(r() * petals.length)], seed = Math.floor(r() * 1e6); put(x, y, () => { const q = rng(seed); g.fillStyle = col; for (let ring = 0; ring < 4; ring++) for (let k = 0; k < 6 - ring; k++) { const a = (k / (6 - ring)) * 6.28 + ring * 0.7 + q() * 0.4, d = R * (0.62 - ring * 0.17); g.globalAlpha = 0.8; g.fillStyle = col; g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, R * (0.44 - ring * 0.07), R * (0.32 - ring * 0.05), a + 1.2, 0, 7); g.fill(); g.globalAlpha = 0.28; g.strokeStyle = q() > 0.45 ? '#2f1d14' : '#fff4e6'; g.lineWidth = 2.4; g.beginPath(); g.arc(Math.cos(a) * d * 0.8, Math.sin(a) * d * 0.8, R * (0.36 - ring * 0.06), a - 1, a + 1.1); g.stroke(); } }); }
    g.globalAlpha = 1;
  },
  camo(g, W, H, { ground, leaf, dark, bark }, kx, ky) { // our own woodland print: bark lines with leaves and twigs over them
    const r = rng(47); g.fillStyle = ground; g.fillRect(0, 0, W, H); const put = (x, y, f) => { for (const ox of [0, x > W / 2 ? -W : W]) { g.save(); g.translate(x + ox, y); g.scale(kx, ky); f(); g.restore(); } };
    for (let i = 0; i < (W * H) / (kx * ky) / 900; i++) { const x = r() * W, y = r() * H, L = 30 + r() * 80, col = r() > 0.5 ? bark : dark, a = 0.12 + r() * 0.3, w = 2 + r() * 7, b = (r() - 0.5) * 22; put(x, y, () => { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(b, L / 2, 0, L); g.stroke(); }); }
    for (let i = 0; i < (W * H) / (kx * ky) / 9000; i++) { const x = r() * W, y = r() * H, a = r() * 6.28, L = 60 + r() * 90, k = r(); put(x, y, () => { g.globalAlpha = 0.85; g.rotate(a); g.strokeStyle = dark; g.lineCap = 'round'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.5, 16, L, 0); g.moveTo(L * 0.45, 8); g.lineTo(L * 0.7, -26 * k - 8); g.stroke(); g.strokeStyle = bark; g.lineWidth = 3; g.beginPath(); g.moveTo(2, -2); g.quadraticCurveTo(L * 0.5, 13, L, -2); g.stroke(); }); }
    for (let i = 0; i < (W * H) / (kx * ky) / 2100; i++) { const x = r() * W, y = r() * H, a = r() * 6.28, L = 26 + r() * 30, col = leaf[Math.floor(r() * leaf.length)]; put(x, y, () => { g.rotate(a); g.globalAlpha = 0.4; g.fillStyle = '#0b0c08'; g.beginPath(); g.ellipse(L * 0.5 + 4, 5, L * 0.5, L * 0.26, 0, 0, 7); g.fill(); g.globalAlpha = 0.92; g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); for (let q = 1; q <= 4; q++) { g.lineTo(L * q * 0.22, -L * (q % 2 ? 0.34 : 0.16)); } g.lineTo(L * 1.1, 0); for (let q = 4; q >= 1; q--) g.lineTo(L * q * 0.22, L * (q % 2 ? 0.34 : 0.16)); g.closePath(); g.fill(); g.strokeStyle = 'rgba(20,18,10,.55)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-6, 0); g.lineTo(L, 0); g.stroke(); }); }
    g.globalAlpha = 1;
  },
  fur(g, W, H, { ground, bars, light }, kx, ky) { // long pile with dark tiger bars
    const r = rng(29); g.fillStyle = ground; g.fillRect(0, 0, W, H); const step = 62 * ky, edge = (x, k) => Math.sin(x / (W / 6.283) * 5 + k * 1.7) * 13 * ky + Math.sin(x / (W / 6.283) * 13 + k * 2.9) * 7 * ky, dark = (x, y) => { const k = Math.floor(y / step), v = y - k * step - step * 0.5 - edge(x, k), half = step * (0.24 + 0.13 * Math.sin(x / (W / 6.283) * 3 + k * 4.1)); return Math.abs(v) < half; };
    for (let i = 0; i < (W * H) / (kx * ky) / 22; i++) { const x = r() * W, y = r() * H, L = (12 + r() * 18) * ky, lean = (r() - 0.5) * 9 * kx; g.strokeStyle = dark(x, y) ? (r() > 0.2 ? bars : '#2a1012') : r() > 0.72 ? light : ground; g.globalAlpha = 0.45 + r() * 0.5; g.lineWidth = (1.3 + r() * 1.8) * Math.min(kx, ky); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * 0.3, y + L * 0.5, x + lean, y + L); g.stroke(); }
    g.globalAlpha = 1;
  },
};
// Knitted waves: bands of fine rippling lines in turn, parted by plaited cords. Runs down the body and round the sleeves. s is one repeat of all the bands, in pixels.
function waves(g, W, H, s, down, kx = 1) {
  const bands = [['#124149', '#0d3138', '#d8573a'], ['#403d6c', '#2c2b55', '#86a0c8'], ['#786c74', '#4d454f', '#e6b9ae'], ['#743024', '#42190f', '#e9e2d4'], ['#27486b', '#1b3753', '#d8573a']], n = bands.length, w = s / n, across = down ? W : H, along = down ? H : W, k = down ? kx : 1, r = rng(12); g.save(); if (!down) { g.translate(0, 0); g.transform(0, 1, 1, 0, 0, 0); }
  const count = Math.max(n, Math.round(across / (w * k) / n) * n), each = across / count, wob = (v, i) => Math.sin(v * 0.055 + i * 2.1) * 5 * k + Math.sin(v * 0.021 + i) * 4 * k;
  for (let i = -1; i <= count; i++) { const [a, b] = bands[((i % n) + n) % n], x0 = i * each; g.fillStyle = a; g.beginPath(); for (let v = 0; v <= along; v += 6) g[v ? 'lineTo' : 'moveTo'](x0 + wob(v, 0), v); for (let v = along; v >= 0; v -= 6) g.lineTo(x0 + each + wob(v, 0) + 1, v); g.fill(); g.strokeStyle = b; g.lineWidth = 1.5 * k; g.globalAlpha = 0.8; for (let q = 0.06; q < 1; q += 0.075) { g.beginPath(); for (let v = 0; v <= along; v += 5) g[v ? 'lineTo' : 'moveTo'](x0 + q * each + wob(v, 0) + Math.sin(v * 0.12 + q * 9) * 2.2 * k, v); g.stroke(); } g.globalAlpha = 1; }
  for (let i = 0; i <= count; i++) { const [, , c] = bands[((i % n) + n) % n], c2 = bands[(((i + 2) % n) + n) % n][0], x0 = i * each; g.lineWidth = 19 * k; g.strokeStyle = '#111013'; g.beginPath(); for (let v = 0; v <= along; v += 6) g[v ? 'lineTo' : 'moveTo'](x0 + wob(v, 0), v); g.stroke();
    for (let v = 0, j = 0; v < along; v += 13, j++) { const x = x0 + wob(v, 0); g.fillStyle = j % 2 ? c : '#111013'; g.fillRect(x - 9.5 * k, v, 4.5 * k, 9); g.fillStyle = j % 2 ? '#111013' : c; g.fillRect(x + 5 * k, v, 4.5 * k, 9); if (Math.floor(j / 7) % 2) { g.fillStyle = j % 7 === 3 ? '#e9c1b2' : c2; g.fillRect(x - 3.6 * k, v, 7.2 * k, 11); } else { g.fillStyle = c2; for (let q = -1; q <= 1; q++) if ((q + j) % 2) g.fillRect(x + q * 2.6 * k - 1.2 * k, v + 2, 2.4 * k, 5); } } }
  g.restore();
}
function star(g, x, y, R, a = 0) { g.beginPath(); for (let i = 0; i < 10; i++) { const q = a - Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? R * 0.42 : R; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(q) * d, y + Math.sin(q) * d); } g.closePath(); g.fill(); }
function pinstripes(g, W, H, [a, b, c], s) { g.fillStyle = a; g.fillRect(0, 0, W, H); for (let y = 0; y < H; y += s) { g.fillStyle = b; g.fillRect(0, y, W, s * 0.4); g.fillStyle = c; g.fillRect(0, y + s * 0.2, W, s * 0.12); } } // fine knitted lines
// A jacket whose sleeves are another cloth: paints them up to the shoulder seam, and says where the shine changes.
const seamAt = (x, y, z) => Math.abs(x) - (0.166 + 0.02 * THREE.MathUtils.smoothstep(1.4 - y, 0, 0.12) - 0.008 * Math.min(1, Math.abs(z - 0.03) / 0.08)); // how far past the shoulder seam
export function sleeveSheen(flat, body, sleeve) {
  const [c, g] = canvas(flat.W, flat.H), M = g.createImageData(flat.W, flat.H); for (let i = 0; i < flat.W * flat.H; i++) { const d = Number.isNaN(flat.at[i * 3]) ? -1 : seamAt(flat.at[i * 3], flat.at[i * 3 + 1], flat.at[i * 3 + 2]), k = THREE.MathUtils.smoothstep(d, -0.001, 0.001); M.data.set([0, 255 * THREE.MathUtils.lerp(body.roughness, sleeve.roughness, k), 255 * (sleeve.metalness ?? 0) * k, 255], i * 4); }
  g.putImageData(M, 0, 0); const t = texture(c); t.colorSpace = THREE.NoColorSpace; return t;
}
// A leather jacket worn open: hide on the outside, soft matt cotton in the gap.
export function openSheen(top, stretch) {
  const k = 4, [c, g] = canvas(2048 / k, TOP_H / k), G = (v) => `rgb(0,${Math.round(v * 255)},0)`, pts = opening(top); g.fillStyle = G(top.roughness); g.fillRect(0, 0, c.width, c.height);
  g.scale(1 / k, 1 / k); g.translate(1536, 330); g.scale(-stretch, 1); g.fillStyle = G(top.underRough ?? 0.93); for (const s of [-1, 1]) { g.save(); g.scale(s, 1); trace(g, pts, [[-2, pts.at(-1)[1]], [-2, -340], [118, -340]]); g.fill(); g.restore(); }
  const t = texture(c); t.colorSpace = THREE.NoColorSpace; return t;
}
// Drawings of our own that can go on any shirt, centred on the chest.
const PRINTS = {
  letters(g) { // big worn block letters, our own words
    g.textAlign = 'center'; g.fillStyle = '#ecebe6'; g.save(); g.scale(1, 1.25); g.font = '900 112px Arial, sans-serif'; g.fillText('NO', 0, 20); g.fillText('DAWN', 0, 122); g.restore(); g.fillRect(-150, 186, 300, 7);
    const q = rng(77); g.fillStyle = 'rgba(20,20,23,.85)'; for (let i = 0; i < 260; i++) g.fillRect((q() - 0.5) * 380, -90 + q() * 290, 1 + q() * 5, 1 + q() * 2.5);
  },
  strokes(g) { // dry-brush sweeps: a hill of bristle marks with a pale streak running down one side
    const r = rng(83), brush = (pts, w, rgb, a, dry) => { const n = Math.round(w * 1.5), at = (t) => { const k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1))), q = t * (pts.length - 1) - k, A = pts[Math.max(0, k - 1)], B = pts[k], C = pts[k + 1], D = pts[Math.min(pts.length - 1, k + 2)], f = (i) => 0.5 * (2 * B[i] + (C[i] - A[i]) * q + (2 * A[i] - 5 * B[i] + 4 * C[i] - D[i]) * q * q + (3 * B[i] - A[i] - 3 * C[i] + D[i]) * q ** 3); return [f(0), f(1)]; };
      for (let i = 0; i < n; i++) { const o = (i / n - 0.5) * w + (r() - 0.5) * 3, from = r() ** 2 * dry * 0.35, to = 1 - r() ** 2 * dry * 0.5; let gap = 0; g.lineWidth = 1.4 + r() * 2.2; for (let k = 0; k < 60; k++) { const t0 = from + (to - from) * (k / 60), t1 = from + (to - from) * ((k + 1.15) / 60); if (gap > 0) { gap--; continue; } if (r() < dry * 0.07) { gap = 1 + Math.floor(r() * 6); continue; } const [x, y] = at(t0), [X, Y] = at(t1), d = Math.hypot(X - x, Y - y) || 1, nx = -(Y - y) / d, ny = (X - x) / d, taper = Math.sin(Math.min(1, t0 * 3 + 0.15) * 1.57); g.strokeStyle = `rgba(${rgb},${a * (0.6 + r() * 0.4)})`; g.beginPath(); g.moveTo(x + nx * o * taper, y + ny * o * taper); g.lineTo(X + nx * o * taper, Y + ny * o * taper); g.stroke(); } } };
    g.save(); g.lineCap = 'butt';
    brush([[-40, 10], [-4, 4], [40, -18]], 14, '70,70,74', 0.3, 1); brush([[-150, 330], [-60, 236], [30, 196], [150, 214]], 26, '196,193,190', 0.85, 0.55); brush([[-150, 392], [-50, 300], [30, 262], [150, 286]], 20, '150,148,148', 0.75, 0.7); brush([[-140, 470], [-60, 372], [20, 336], [140, 372]], 15, '104,102,104', 0.7, 0.9); brush([[-120, 560], [-60, 452], [0, 420], [90, 440]], 9, '86,85,88', 0.6, 1);
    brush([[-150, 640], [-40, 672], [60, 660], [150, 676]], 92, '78,77,80', 0.62, 0.9); brush([[-88, 330], [-104, 450], [-78, 560], [-92, 700]], 46, '202,199,195', 0.85, 0.75); brush([[-46, 470], [-58, 560], [-30, 690]], 30, '112,110,112', 0.6, 1); g.restore();
  },
  crow(g) { // a bird on a wire over a cracked bell, white on black
    g.save(); g.translate(0, 40); g.fillStyle = g.strokeStyle = '#e6e3da'; g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.moveTo(-96, -20); g.quadraticCurveTo(-40, -86, 26, -78); g.quadraticCurveTo(44, -112, 76, -100); g.lineTo(112, -88); g.lineTo(78, -76); g.quadraticCurveTo(74, -20, 10, 2); g.lineTo(-70, 26); g.closePath(); g.fill(); g.lineWidth = 6; for (const x of [-4, 16]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 2, 30); g.stroke(); } g.lineWidth = 5; g.beginPath(); g.moveTo(-190, 40); g.quadraticCurveTo(0, 22, 190, 40); g.stroke(); g.fillStyle = '#121214'; g.beginPath(); g.arc(68, -92, 4, 0, 7); g.fill(); for (let i = 0; i < 5; i++) { g.strokeStyle = '#121214'; g.lineWidth = 4; g.beginPath(); g.moveTo(-70 + i * 18, -20 + i * 2); g.quadraticCurveTo(-40 + i * 18, -40, -8 + i * 12, -52); g.stroke(); }
    g.fillStyle = '#e6e3da'; g.beginPath(); g.moveTo(-54, 150); g.bezierCurveTo(-34, 130, -40, 70, 0, 64); g.bezierCurveTo(40, 70, 34, 130, 54, 150); g.closePath(); g.fill(); g.beginPath(); g.arc(0, 160, 11, 0, 7); g.fill(); g.strokeStyle = '#121214'; g.lineWidth = 5; g.beginPath(); g.moveTo(8, 64); g.lineTo(-6, 92); g.lineTo(12, 108); g.lineTo(0, 132); g.stroke(); g.restore();
  },
  ticket(g) { // a gig poster block: bars of type and a red record
    g.save(); g.translate(0, 70); g.fillStyle = '#17171a'; g.textAlign = 'center'; g.font = '900 74px Impact, "Arial Black", sans-serif'; g.fillText('DOORS', 0, -78); g.fillText('AT TEN', 0, -8); g.fillStyle = '#a92a2c'; g.fillRect(-116, 8, 232, 12); g.beginPath(); g.arc(0, 94, 62, 0, 7); g.fill(); g.fillStyle = '#17171a'; for (const R of [48, 38, 28]) { g.lineWidth = 3; g.strokeStyle = '#17171a'; g.beginPath(); g.arc(0, 94, R, 0, 7); g.stroke(); } g.beginPath(); g.arc(0, 94, 15, 0, 7); g.fill(); g.restore();
  },
  sunset(g) { // stripes of a low sun with little stars
    g.save(); g.translate(0, 120); const col = ['#c8362b', '#e2632c', '#efa03a', '#f3cf55']; col.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(0, 40, 168 - i * 34, Math.PI, 0); g.closePath(); g.fill(); }); g.fillStyle = '#23305c'; for (let i = 0; i < 4; i++) g.fillRect(-170, 6 + i * 11 - 22, 340, 2.5 + i); g.fillStyle = '#efb63a'; for (const [x, y, R] of [[-176, -92, 20], [168, -112, 24], [196, -34, 13], [-206, -28, 12]]) star(g, x, y, R, 0.2); g.fillStyle = '#3d8f55'; g.font = 'italic 900 54px Impact, "Arial Black", sans-serif'; g.textAlign = 'center'; g.fillText('PALM COURT', 0, 104); g.restore();
  },
  choir(g) { // a gold bell with wings over a row of candles, in one worn yellow ink
    g.save(); g.translate(0, 60); g.lineCap = g.lineJoin = 'round'; g.fillStyle = g.strokeStyle = '#d29a24'; for (const s of [-1, 1]) { g.save(); g.scale(s, 1); for (let i = 0; i < 8; i++) { g.save(); g.translate(26 + i * 5, -24 + i * 8); g.rotate(-0.72 + i * 0.17); g.beginPath(); g.moveTo(0, -7); g.quadraticCurveTo(80 - i * 5, -16, 150 - i * 12, 2); g.quadraticCurveTo(70, 12, 0, 7); g.fill(); g.restore(); } g.restore(); }
    g.fillStyle = '#8d2f22'; g.beginPath(); g.moveTo(-58, 74); g.bezierCurveTo(-36, 50, -44, -44, 0, -50); g.bezierCurveTo(44, -44, 36, 50, 58, 74); g.closePath(); g.fill(); g.fillStyle = '#d29a24'; g.beginPath(); g.arc(0, 84, 12, 0, 7); g.fill(); g.fillRect(-58, 66, 116, 8); g.beginPath(); g.arc(0, -58, 10, 0, 7); g.fill();
    for (let i = -3; i <= 3; i++) { const h = 34 + 16 * Math.cos(i); g.fillStyle = '#3a3440'; g.fillRect(i * 36 - 7, 176 - h, 14, h); g.fillStyle = '#d29a24'; g.beginPath(); g.moveTo(i * 36, 146 - h); g.quadraticCurveTo(i * 36 + 11, 168 - h, i * 36, 173 - h); g.quadraticCurveTo(i * 36 - 11, 168 - h, i * 36, 146 - h); g.fill(); } g.fillStyle = '#8d2f22'; g.textAlign = 'center'; g.font = '700 62px Papyrus, "Uncial Antiqua", Georgia, serif'; g.fillText('LOW CHOIR', 0, -104); const r = rng(5); g.fillStyle = 'rgba(240,238,232,.6)'; for (let i = 0; i < 900; i++) g.fillRect((r() - 0.5) * 360, -150 + r() * 330, 1 + r() * 3, 1 + r() * 2); g.restore();
  },
  neon(g) { // three stacked words in three kinds of letter, pink over purple
    g.save(); g.translate(0, 40); g.scale(0.74, 0.82); g.textAlign = 'center'; g.lineJoin = 'round'; const row = (word, y, font, fill, line, sx = 1) => { g.save(); g.translate(0, y); g.scale(sx, 1); g.font = font; if (line) { g.strokeStyle = line; g.lineWidth = 5; g.strokeText(word, 0, 0); } if (fill) { g.fillStyle = fill; g.fillText(word, 0, 0); } g.restore(); };
    row('DANCE', 0, '900 118px Impact, "Arial Black", sans-serif', '#c8569a', null, 1.12); row('until it', 92, 'italic 700 88px Georgia, "Times New Roman", serif', '#fbf8f8', '#8f8a94'); row('RINGS', 206, '900 122px "Arial Black", Impact, sans-serif', '#7d4fb0', null, 0.92); g.strokeStyle = '#c8569a'; g.lineWidth = 5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 30, 236); g.lineTo(s * 190, 236); g.stroke(); } g.fillStyle = '#7d4fb0'; star(g, 0, 236, 16); g.restore();
  },
  briar(g) { // a name grown into thorns, over a branched candlestick
    g.save(); g.translate(0, 20); const r = rng(31); g.fillStyle = g.strokeStyle = '#dddbd4'; g.lineJoin = 'miter'; g.miterLimit = 14; g.textAlign = 'center'; g.font = '700 104px "Old English Text MT", "UnifrakturCook", "Times New Roman", serif'; g.save(); g.scale(0.92, 1.3); g.fillText('Briar', 0, 20); g.lineWidth = 2.4; g.strokeText('Briar', 0, 20); g.restore();
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); for (let i = 0; i < 15; i++) { const x = 8 + i * 13, up = 46 + 30 * Math.sin(i * 1.3) + i * 3.4, dn = 26 + 24 * Math.cos(i * 1.7) + i * 1.5; g.beginPath(); g.moveTo(x - 4, -44); g.quadraticCurveTo(x, -56 - up * 0.4, x + 5 + i * 0.6, -48 - up); g.quadraticCurveTo(x + 4, -60, x + 5, -44); g.fill(); g.beginPath(); g.moveTo(x - 4, 34); g.quadraticCurveTo(x, 40 + dn * 0.4, x + 7 + i, 34 + dn); g.quadraticCurveTo(x + 5, 44, x + 4, 34); g.fill(); } g.lineWidth = 7; g.beginPath(); g.moveTo(0, -42); g.quadraticCurveTo(120, -58, 236, -96); g.moveTo(0, 34); g.quadraticCurveTo(110, 48, 214, 82); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(0, 190); g.bezierCurveTo(34, 190, 62, 176, 62, 132); g.moveTo(0, 214); g.bezierCurveTo(60, 214, 104, 190, 104, 142); g.stroke(); for (const [x, y] of [[62, 124], [104, 134]]) { g.fillRect(x - 8, y - 26, 16, 30); g.beginPath(); g.moveTo(x, y - 60); g.quadraticCurveTo(x + 12, y - 36, x, y - 30); g.quadraticCurveTo(x - 12, y - 36, x, y - 60); g.fill(); } g.restore(); }
    g.fillRect(-5, 118, 10, 150); g.beginPath(); g.moveTo(-44, 284); g.quadraticCurveTo(0, 246, 44, 284); g.fill(); g.fillStyle = 'rgba(19,19,21,.75)'; for (let i = 0; i < 900; i++) g.fillRect((r() - 0.5) * 480, -160 + r() * 450, 1 + r() * 4, 1 + r() * 2); g.restore();
  },
  roots(g) { // a bare white tree whose roots run down into candle wax
    g.save(); g.translate(0, 60); const r = rng(9); g.strokeStyle = g.fillStyle = '#e4e2dc'; g.lineCap = 'round'; const limb = (x, y, a, L, w, n) => { const X = x + Math.cos(a) * L, Y = y + Math.sin(a) * L; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + X) / 2 + (r() - 0.5) * L * 0.4, (y + Y) / 2, X, Y); g.stroke(); if (n > 0) for (const d of n % 2 ? [-0.5, 0.42] : [-0.62, 0.08, 0.55]) limb(X, Y, a + d + (r() - 0.5) * 0.35, L * (0.68 + r() * 0.16), w * 0.66, n - 1); };
    limb(0, 60, -1.57, 46, 20, 5); for (let i = -4; i <= 4; i++) { const L = 210 - Math.abs(i) * 16 + r() * 70; g.lineWidth = 11 - Math.abs(i); g.beginPath(); g.moveTo(i * 3, 52); g.bezierCurveTo(i * 10, 100, i * 24 + (r() - 0.5) * 20, 120, i * 21 + (r() - 0.5) * 16, 60 + L); g.stroke(); g.beginPath(); g.ellipse(i * 21, 62 + L, 5, 11, 0, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(16,16,18,.7)'; for (let i = 0; i < 700; i++) g.fillRect((r() - 0.5) * 260, -140 + r() * 460, 1 + r() * 4, 1 + r() * 2); g.restore();
  },
  sprawl(g) { // looping white marker letters and a stick dancer
    g.save(); g.translate(0, 30); g.strokeStyle = '#e8e6df'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 15; const run = (p) => { g.beginPath(); p.forEach(([x, y], i) => { if (!i) return g.moveTo(x, y); const [a, b] = p[i - 1]; g.quadraticCurveTo(a, b, (a + x) / 2, (b + y) / 2); }); g.lineTo(...p.at(-1)); g.stroke(); };
    run([[-214, -30], [-190, -76], [-150, -70], [-158, -24], [-200, -10], [-212, 30]]); run([[-126, 24], [-104, -70], [-78, -68], [-66, 26]]); run([[-114, -10], [-76, -14]]); run([[-36, -64], [-36, 24], [4, 26]]); run([[34, 24], [30, -70], [92, 20], [90, -72]]); run([[126, -60], [188, -76], [200, -22], [160, 30], [122, 8], [128, -44]]); g.lineWidth = 9; g.beginPath(); g.arc(0, 78, 17, 0, 7); g.stroke(); run([[0, 96], [2, 150]]); run([[-54, 84], [-26, 118], [0, 108], [34, 122], [58, 92]]); run([[2, 150], [-28, 176], [-24, 214]]); run([[2, 150], [34, 170], [58, 206]]); g.restore();
  },
};
// How far a jacket's lapel lies back from the opening at a height, and where that opening runs. Shared with outfit.js.
export const lapelAt = (y, O) => TX_AT(y, O), lapelWide = (y) => (y < -74 ? 66 + 38 * Math.max(0, (y + 262) / 188) : 112 * (1 - Math.min(1, Math.max(0, (y + 74) / 434))) ** 0.8 + 4);
export function topTexture({ color, art, under, edge, lines, check, sleeve, stars, quilt, patch, spikes, plain, print, lapel, stitch, wide, panels, net, placket, patches, knitted, stitched, biker, underCheck, neckline = '#b07c5e' }, cut = 'tee', stretch = 1, flat = null) {
  const r2 = rng(19);
  const H = TOP_H, [c, g] = canvas(2048, H), pale = heavy(color) > 120, base = H * (1 - HEM[cut]);
  g.fillStyle = art === 'jersey' ? under : color; g.fillRect(0, 0, 2048, H);
  smudge(g, 2048, H, 70, 210, pale ? 'rgba(70,52,40,.07)' : 'rgba(0,0,0,.2)', pale ? 'rgba(255,252,242,.1)' : 'rgba(110,110,118,.07)', 5);
  if (art === 'heather') heather(g, 2048, H);
  if (lines) pinstripes(g, 2048, H, lines, 8);
  if (check) plaid(g, 2048, H, check, 118 / stretch, 118);
  if (patch) patchwork(g, 2048, H, 1);
  if (quilt) quilting(g, 2048, H, QUILT / 0.000554, 40, pale ? 0.6 : 1);
  if (art === 'waves') waves(g, 2048, H, 560, true, 1 / stretch);
  if (art === 'halftone') halftone(g, 2048, H, 1);
  if (art === 'dots') dots(g, 2048, H, 128, H / 11, 14, 14 / stretch * 0.98);
  g.save(); g.translate(1536, 330); g.scale(-stretch, 1); g.textAlign = 'center';
  if (art === 'open' && panels) { // a panelled track jacket: mesh yokes let in at the shoulders, reflective cord along every seam, a tag on each side of the chest
    const { mesh, pipe } = panels, cord = (path, w = 8) => { g.lineJoin = g.lineCap = 'round'; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = w + 6; g.stroke(path); g.strokeStyle = pipe; g.lineWidth = w; g.stroke(path); };
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1);
      const yoke = new Path2D('M196 -330 L232 -214 Q246 -178 286 -168 L330 -160 Q352 -154 350 -128 L342 -86 Q470 -40 640 -130 L640 -330 Z'); g.save(); g.clip(yoke); g.fillStyle = mesh; g.fillRect(150, -340, 520, 400); g.fillStyle = 'rgba(0,0,0,.42)'; for (let y = -340, k = 0; y < 60; y += 7, k++) for (let x = 150 + (k % 2) * 4; x < 670; x += 8) { g.beginPath(); g.arc(x, y, 1.9, 0, 7); g.fill(); } g.restore(); cord(yoke, 7);
      cord(new Path2D('M470 30 Q438 240 462 420 Q480 560 440 800'), 7); cord(new Path2D('M462 420 Q520 470 700 470'), 7); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(262, 470, 6, 210); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(270, 470, 3, 210); g.restore(); }
    const tag = (word, x, y, tilt, flip) => { g.save(); g.translate(x, y); g.rotate(tilt); g.lineJoin = 'miter'; g.miterLimit = 5; g.font = 'italic 900 84px "Arial Black", Impact, sans-serif'; const L = [...word], step = 41; const each = (f) => L.forEach((c, i) => { const u = i - (L.length - 1) / 2; g.save(); g.translate(u * step, Math.abs(u) * -7 * flip + (i % 2) * 7); g.rotate(u * 0.09 * flip); g.scale(0.72, 1.08 + (i === 0 || i === L.length - 1 ? 0.28 : 0)); f(c); g.restore(); });
      g.strokeStyle = g.fillStyle = pipe; const w = step * L.length / 2; for (const q of [-1, 1]) { g.beginPath(); g.moveTo(q * (w - 14), -40); g.lineTo(q * (w + 40), -76); g.lineTo(q * (w + 14), -26); g.lineTo(q * (w + 34), 8); g.lineTo(q * (w - 10), -6); g.fill(); g.beginPath(); g.moveTo(q * 20, 14); g.lineTo(q * 34, 52); g.lineTo(q * 48, 10); g.fill(); }
      each((c) => { g.lineWidth = 24; g.strokeText(c, 0, 0); }); g.fillStyle = color; each((c) => g.fillText(c, 0, 0)); g.strokeStyle = 'rgba(255,255,255,.5)'; each((c) => { g.lineWidth = 1.5; g.strokeText(c, 0, 0); }); g.restore(); };
    tag('LATE', 286, 112, -0.1, 1); tag('CREW', -286, 112, 0.1, 1);
  } else if (art === 'open' && wide) { // the outside of a leather bomber: dropped shoulder seams, slanted pockets, rubbed high spots
    const r = rng(29); for (let i = 0; i < 60; i++) { g.save(); g.translate((r() - 0.5) * 1000, r() * H - 330); g.rotate(r() * 3); g.scale(20 + r() * 90, 8 + r() * 26); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, 'rgba(120,116,112,.1)'); q.addColorStop(1, 'rgba(120,116,112,0)'); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); }
    for (let i = 0; i < 46; i++) { const x = (r() - 0.5) * 2600, y = -260 + r() * (base - 60), L = 60 + r() * 210, w = 7 + r() * 16, a = (0.1 + r() * 0.16), lean = (r() - 0.5) * 90; const go = (dx, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + dx, y); g.quadraticCurveTo(x + dx + lean, y + L * 0.5, x + dx + lean * 0.4, y + L); g.stroke(); }; g.filter = `blur(${w * 0.5}px)`; go(0, `rgba(176,171,166,${a})`, w); go(w, 'rgba(0,0,0,.8)', w * 0.8); g.filter = 'none'; }
    g.fillStyle = '#0c0c0d'; g.fillRect(-1700, base - 330, 3400, H); g.fillStyle = 'rgba(150,146,142,.2)'; g.fillRect(-1700, base - 335, 3400, 4); // the knitted hem
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); const run = (p, w = 5) => { g.lineWidth = w; g.strokeStyle = 'rgba(0,0,0,.75)'; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); g.save(); g.translate(5, 0); g.lineWidth = 2.5; g.strokeStyle = 'rgba(150,146,142,.26)'; g.stroke(); g.restore(); }; run([[300, 300], [286, 420], [262, 540]], 9); run([[308, 300], [294, 420], [270, 540]], 3); run([[176, 742], [430, 742]], 6); g.restore(); }
  } else if (art === 'open') { // a zip hoodie or a shirt worn open over a tee
    const edgeOf = opening({ check, wide }), foot = edgeOf.at(-1)[1];
    const soft = (w, a) => { g.save(); trace(g, edgeOf, [[0, foot], [0, -340], [118, -340]]); g.clip(); g.filter = 'blur(9px)'; g.strokeStyle = `rgba(0,0,0,${a})`; g.lineWidth = w; trace(g, edgeOf); g.stroke(); g.restore(); };
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); trace(g, edgeOf, [[-2, foot], [-2, -340], [118, -340]]); g.fillStyle = under; g.fill(); if (underCheck) { g.save(); g.clip(); g.translate(-1024, -330); plaid(g, 2048, H, underCheck, 118 / stretch, 118); g.restore(); } soft(wide ? 80 : 46, wide ? 0.8 : 0.5);
      if (check || biker) { g.restore(); continue; }
      g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 4; g.beginPath(); g.moveTo(120, 640); g.lineTo(250, 480); g.lineTo(360, 480); g.stroke(); g.setLineDash([7, 5]); g.strokeStyle = 'rgba(170,180,215,.3)'; g.lineWidth = 2; g.beginPath(); g.moveTo(130, 646); g.lineTo(256, 488); g.stroke(); g.setLineDash([]); g.restore(); }
    if (net) { g.save(); trace(g, edgeOf, [[0, foot], [0, -340], [118, -340]]); g.lineTo(-118, -340); g.restore(); for (const s of [-1, 1]) { g.save(); g.scale(s, 1); trace(g, edgeOf, [[0, foot], [0, -340], [118, -340]]); g.clip(); const sh = g.createRadialGradient(0, 60, 20, 0, 160, 420); sh.addColorStop(0, 'rgba(255,214,180,.16)'); sh.addColorStop(1, 'rgba(70,30,18,.4)'); g.fillStyle = sh; g.fillRect(-10, -340, 260, H); g.strokeStyle = '#0e0d0f'; g.lineWidth = 3.4; for (let k = -40; k < 60; k++) for (const d of [-1, 1]) { g.beginPath(); for (let y = -340; y < foot + 40; y += 6) { const x = k * 21 + d * (y + 340) * 0.62 + 2.4 * Math.sin(y * 0.29 + k); g[y > -340 ? 'lineTo' : 'moveTo'](x, y); } g.stroke(); } g.restore(); } }
    if (biker) { // a leather or velvet jacket: panel seams, rubbed creases, slanted zip or welt pockets
      const pale = heavy(color) > 120, r = rng(61), hi = pale ? 'rgba(255,255,250,.5)' : 'rgba(210,206,204,.2)', lo = pale ? 'rgba(92,80,58,.5)' : 'rgba(0,0,0,.75)'; for (let i = 0; i < 64; i++) { const x = (r() - 0.5) * 2600, y = -260 + r() * (base - 60), L = 50 + r() * 190, w = 6 + r() * 14, lean = (r() - 0.5) * 90; for (const [dx, c2, lw] of [[0, hi, w], [w, lo, w * 0.7]]) { g.filter = `blur(${w * 0.55}px)`; g.globalAlpha = biker.velvet ? 0.5 : 0.36; g.strokeStyle = c2; g.lineWidth = lw; g.beginPath(); g.moveTo(x + dx, y); g.quadraticCurveTo(x + dx + lean, y + L * 0.5, x + dx + lean * 0.4, y + L); g.stroke(); } } g.filter = 'none'; g.globalAlpha = 1;
      for (const s of [-1, 1]) { g.save(); g.scale(s, 1); g.filter = 'blur(12px)'; g.strokeStyle = pale ? 'rgba(60,48,30,.75)' : 'rgba(0,0,0,.9)'; g.lineWidth = 15; g.beginPath(); for (let y = -262; y <= 370; y += 14) g[y > -262 ? 'lineTo' : 'moveTo'](lapelAt(y, edgeOf) + lapelWide(y) + 6, y + 24); g.stroke(); g.filter = 'none'; const run = (p, w = 5) => { g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = lo; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); g.save(); g.translate(6, 0); g.setLineDash([9, 5]); g.lineWidth = 2; g.strokeStyle = hi; g.stroke(); g.restore(); }; run([[236, 40], [250, 300], [236, 700]], 4); run([[420, -60], [300, -96], [200, -110]], 4);
        if (biker.braid) { // a marching-band front: piped panel, rows of cord with a domed stud at each end
          const cord = biker.braid, line = (w, col, dy, pts) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y + dy) : g.moveTo(x, y + dy))); g.stroke(); };
          for (const [w, col, dy] of [[11, 'rgba(0,0,0,.55)', 4], [6.5, cord, 0]]) { line(w, col, dy, [[212, -262], [330, -232], [352, -120], [318, 250], [330, 330], [262, 352], [150, 300]]); line(w, col, dy, [[330, 352], [300, 560], [250, H]]); }
          for (let k = 0; k < 6; k++) { const y = -150 + k * 78, x1 = 332 - Math.max(0, k - 1) * 4; for (const o of [-9, 9]) { line(5, 'rgba(0,0,0,.4)', 2.5, [[178, y + o], [x1, y + o - 8]]); line(2.6, cord, 0, [[178, y + o], [x1, y + o - 8]]); } for (const [x, r] of [[x1 - 20, 11]]) { const m = g.createRadialGradient(x - 4, y - 12, 1, x, y - 8, r); m.addColorStop(0, '#f2f2f0'); m.addColorStop(0.45, '#8f8f92'); m.addColorStop(1, '#2b2b2e'); g.fillStyle = m; g.beginPath(); g.arc(x, y - 8, r, 0, 7); g.fill(); } }
        } else if (biker.velvet) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(190, 372, 150, 7); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(190, 379, 150, 46); } else for (const [a, b] of [[[196, 470], [318, 338]], ...(s > 0 ? [[[232, 40], [352, -8]]] : [])]) { g.lineCap = 'butt'; g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 17; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.strokeStyle = '#a9acb2'; g.lineWidth = 7; g.setLineDash([3, 2]); g.stroke(); g.setLineDash([]); g.fillStyle = '#c8cad0'; g.save(); g.translate(...a); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0])); g.fillRect(-4, -6, 26, 12); g.fillStyle = '#6c6f76'; g.fillRect(4, -2, 12, 4); g.restore(); }
        g.restore(); } }
    if (placket && neckline !== '#b07c5e') { g.fillStyle = neckline; g.beginPath(); g.moveTo(-96, -340); g.lineTo(96, -340); g.quadraticCurveTo(44, -210, 3, -96); g.quadraticCurveTo(-44, -210, -96, -340); g.fill(); }
    if (stitched) { // a trucker jacket: heavy thread along every seam, flap pockets with a moth sewn on each
      const { ink, w: W = 6, cord } = stitched, X0 = (y) => TX_AT(y, edgeOf); if (cord) for (const s of [-1, 1]) { g.save(); g.scale(s, 1); trace(g, edgeOf, [[1100, foot], [1100, -340], [118, -340]]); g.clip(); for (let x = 60; x < 1100; x += 9) { g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(x, -340, 3.4, H + 340); g.fillStyle = 'rgba(255,235,215,.07)'; g.fillRect(x + 4, -340, 3, H + 340); } g.restore(); }
      const line = (p, w = W) => { const go = () => { g.beginPath(); p.forEach(([x, y, a, b], i) => (a === undefined ? g[i ? 'lineTo' : 'moveTo'](x, y) : g.quadraticCurveTo(a, b, x, y))); g.stroke(); }; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = 'rgba(0,0,0,.65)'; g.lineWidth = w + 5; go(); g.strokeStyle = ink; g.lineWidth = w; g.setLineDash([12, w * 0.9]); go(); g.setLineDash([]); };
      for (const s of [-1, 1]) { g.save(); g.scale(s, 1); const run = (o) => Array.from({ length: 24 }, (_, i) => { const y = -262 + i * 46; return [X0(y) + o, y]; }); line(run(15)); line(run(76)); line([[232, -100], [300, -74, 262, -70], [352, -40, 326, -78], [430, -120, 392, -84], [560, -140, 500, -132]]); line([[246, 210], [230, 700]]); line([[262, 210], [247, 700]], W * 0.85); line([[392, 200], [352, 700]]); line([[377, 200], [337, 700]], W * 0.85); line([[262, -66], [262, 14]], W * 0.8); line([[404, -76], [404, 14]], W * 0.8);
        g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(248, 96, 162, 8); line([[250, 18], [410, 18], [406, 74], [368, 92], [330, 70], [292, 92], [254, 74], [250, 18]]); line([[262, 30], [398, 30]], W * 0.75); line([[256, 92], [258, 182], [330, 218], [402, 182], [404, 92]]); line([[270, 100], [271, 172], [330, 201], [389, 172], [390, 100]], W * 0.8); for (const q of [-1, 1]) line([[330, 168], [330 + q * 44, 122, 330 + q * 20, 104], [330 + q * 6, 150, 330 + q * 46, 158]], W * 0.75); line([[330, 128], [330, 176]], W * 0.7);
        for (const y of [-196, -58, 84, 226, 368, 510, 650]) { if (s < 0) { const x = X0(y) + 46; g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(x + 1, y + 3, 15, 0, 7); g.fill(); g.fillStyle = '#b4b6bb'; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); g.fillStyle = '#7e8187'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); g.fillStyle = '#d6d8dc'; star(g, x, y, 6); } else line([[X0(y) + 30, y], [X0(y) + 62, y]], W * 0.9); } g.restore(); } }
    if (placket) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(-26, -330, 52, foot + 330); g.strokeStyle = 'rgba(60,62,72,.35)'; g.lineWidth = 2.5; for (const x of [-26, 26]) { g.beginPath(); g.moveTo(x, -330); g.lineTo(x, foot); g.stroke(); } for (let y = -190; y < foot - 60; y += 124) { g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(1, y + 2, 7.5, 0, 7); g.fill(); g.fillStyle = '#f6f5f0'; g.beginPath(); g.arc(0, y, 7, 0, 7); g.fill(); g.fillStyle = 'rgba(40,40,46,.7)'; for (const [a, b] of [[-2, -2], [2, 2], [2, -2], [-2, 2]]) g.fillRect(a - 0.8, y + b - 0.8, 1.6, 1.6); } }
    if (patches) for (const [x, y, w, h, tilt, col] of [[286, 96, 104, 150, 0.03, '#5b3a86'], [-262, 330, 92, 158, -0.05, '#a7b32c'], [-330, -196, 70, 100, 0.5, '#c4243c'], [300, 560, 62, 170, 0.04, '#2b55b8']]) { const q = rng(Math.abs(x)); g.save(); g.translate(x, y); g.rotate(tilt); g.fillStyle = '#b9b6b0'; g.fillRect(-w / 2, -h / 2, w, h); for (let i = 0; i < 420; i++) { g.fillStyle = q() > 0.45 ? 'rgba(30,30,34,.5)' : 'rgba(240,238,232,.5)'; g.fillRect((q() - 0.5) * w, (q() - 0.5) * h, 2 + q() * 7, 1 + q() * 3); } g.fillStyle = col; g.beginPath(); g.roundRect(-w * 0.26, -h * 0.28, w * 0.52, h * 0.56, 6); g.fill(); g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2; for (let i = -3; i < 4; i++) { g.beginPath(); g.moveTo(-w * 0.24, i * h * 0.07); g.lineTo(w * 0.24, i * h * 0.07 + 8); g.stroke(); } g.setLineDash([8, 5]); g.strokeStyle = '#1c1a1b'; g.lineWidth = 3; g.strokeRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12); g.setLineDash([]); g.restore(); } // sewn-on scraps
    if (stars) { g.fillStyle = '#b8242a'; for (const [x, y, R, a] of [[-78, -66, 44, -0.2], [4, 14, 46, 0.25], [-52, 118, 40, 0.5], [40, 170, 44, -0.35]]) star(g, x, y, R, a); }
    if (spikes) { // a jagged metal-style word of our own: NIGHTFALL as thorns
      g.save(); g.translate(0, -30); g.strokeStyle = g.fillStyle = '#cfd1d6'; g.lineJoin = 'miter'; g.miterLimit = 12; const r = rng(38); for (const s of [-1, 1]) { g.save(); g.scale(s, 1); for (let i = 0; i < 9; i++) { const x = 6 + i * 13.5, h = 40 + 16 * Math.sin(i * 1.9) + i * 2.5; g.beginPath(); g.moveTo(x - 5, 6); g.lineTo(x - 1.5 + r() * 3, -h); g.lineTo(x + 5, 4); g.lineTo(x + r() * 5, h * 0.72); g.closePath(); g.fill(); g.beginPath(); g.moveTo(x - 8, -8 + (i % 3) * 7); g.lineTo(x + 15, -14 + (i % 2) * 14); g.lineTo(x + 4, -3 + (i % 3) * 6); g.fill(); } g.beginPath(); g.moveTo(118, 4); g.quadraticCurveTo(140, -30, 134, -78); g.quadraticCurveTo(122, -34, 104, -12); g.fill(); g.beginPath(); g.moveTo(112, 6); g.quadraticCurveTo(138, 34, 128, 82); g.quadraticCurveTo(116, 40, 98, 20); g.fill(); g.restore(); } g.restore(); }
    if (print) { g.save(); trace(g, edgeOf, [[0, foot], [0, -340], [118, -340]]); g.scale(0.62, 0.62); PRINTS[print](g); g.restore(); }
    if (knitted) { for (let y = 455; y < H - 420; y += 96) { g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(1, y + 2, 15, 0, 7); g.fill(); g.fillStyle = '#3a3027'; g.beginPath(); g.arc(0, y, 14, 0, 7); g.fill(); g.strokeStyle = 'rgba(220,200,170,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(0, y, 10, 0, 7); g.stroke(); } g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 3; g.beginPath(); g.moveTo(26, foot); g.lineTo(26, H); g.stroke(); g.fillStyle = 'rgba(255,255,255,.03)'; for (let x = -900; x < 900; x += 10) g.fillRect(x, -330, 4, H + 330); }
    if (check?.kind === 'fur' || check?.kind === 'tweed') { if (check.kind === 'tweed') for (const s of [-1, 1]) { g.fillStyle = 'rgba(12,8,6,.55)'; g.fillRect(s * 250 - 74, 452, 148, 5); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(s * 250 - 74, 457, 148, 44); } } else if (!check && !biker && !stars && !spikes && !plain && !print) {
    // a small printed card on the shirt: a fox-eared hero of our own
    g.save(); g.translate(0, 92); g.fillStyle = '#e9e4d6'; g.beginPath(); g.roundRect(-44, -76, 88, 150, 18); g.fill(); g.clip(); g.fillStyle = '#2f77a8'; g.fillRect(-44, -76, 88, 150); g.fillStyle = '#d9452f'; g.beginPath(); g.ellipse(0, 4, 40, 52, 0, 0, 7); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 36, -8); g.lineTo(s * 30, -70); g.lineTo(s * 6, -40); g.fill(); }
    g.fillStyle = '#f2c9a8'; g.beginPath(); g.ellipse(0, 6, 22, 28, 0, 0, 7); g.fill(); g.fillStyle = '#d9452f'; g.beginPath(); g.moveTo(-26, -6); g.quadraticCurveTo(-6, -34, 28, -8); g.quadraticCurveTo(4, -14, -26, 4); g.fill(); g.fillStyle = '#1d4d3a'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 9, 4, 4, 6, 0, 0, 7); g.fill(); } g.fillStyle = '#f3efe2'; g.beginPath(); g.ellipse(0, 66, 40, 26, 0, 0, 7); g.fill(); g.restore();
    } else if (!knitted) { g.save(); g.translate(300, 40); g.strokeStyle = 'rgba(40,30,28,.5)'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(-74, -80); g.lineTo(74, -80); g.lineTo(74, 66); g.lineTo(0, 92); g.lineTo(-74, 66); g.closePath(); g.moveTo(-74, -48); g.lineTo(74, -48); g.stroke(); g.restore(); for (let y = -190; y < 780; y += 140) { g.fillStyle = '#d8d2c4'; g.beginPath(); g.arc(-(TX_AT(y, edgeOf) + 16), y, 7, 0, 7); g.fill(); } }
  } else if (art === 'jersey') { // a sleeveless basketball jersey over a tee
    const cut2 = document.createElement('canvas'); cut2.width = 2048; cut2.height = H; const j = cut2.getContext('2d'); j.fillStyle = color; j.fillRect(0, 0, 2048, H); smudge(j, 2048, H, 40, 200, 'rgba(40,80,10,.12)', 'rgba(240,255,200,.12)', 9);
    j.strokeStyle = 'rgba(16,96,58,.7)'; j.lineWidth = 3.5; for (let x = 14; x < 2048; x += 114) { j.beginPath(); j.moveTo(x, 0); j.lineTo(x, H); j.stroke(); }
    j.fillStyle = 'rgba(0,30,0,.05)'; for (let y = 0; y < H; y += 7) for (let x = (y % 14) / 2; x < 2048; x += 7) j.fillRect(x, y, 2, 2); // the holes of the mesh
    for (const mid of [1536, 512]) { j.save(); j.translate(mid, 330); j.scale(-stretch, 1); const f = mid === 1536 ? 1 : 0.62;
      j.globalCompositeOperation = 'source-over'; j.textAlign = 'center';
      if (f === 1) { j.fillStyle = 'rgba(170,232,70,.55)'; j.beginPath(); j.ellipse(-38, 150, 235, 178, -0.2, 0, 7); j.fill(); j.fillStyle = '#0f8f6e'; j.beginPath(); for (let i = 0; i <= 80; i++) { const a = (i / 80) * 6.283, q = 118 + 26 * Math.sin(a * 5) + 12 * Math.sin(a * 3 + 1); j[i ? 'lineTo' : 'moveTo'](142 + Math.cos(a) * q, 300 + Math.sin(a) * q); } j.fill();
        j.fillStyle = '#10130f'; j.font = 'italic 900 270px Impact, "Arial Black", sans-serif'; j.fillText('07', -46, 236); j.font = 'italic 900 128px Impact, "Arial Black", sans-serif'; j.fillText('26', 146, 346); j.font = 'italic 900 30px "Arial Black", sans-serif'; j.fillText('NICHE', 148, -112); }
      else { j.fillStyle = '#10130f'; j.font = 'italic 900 330px Impact, "Arial Black", sans-serif'; j.fillText('07', 0, 250); }
      j.restore(); }
    const [mask, m] = canvas(flat.W, flat.H), [trim, e] = canvas(flat.W, flat.H), M = m.createImageData(flat.W, flat.H), E = e.createImageData(flat.W, flat.H), col = new THREE.Color(edge).convertLinearToSRGB(), step = THREE.MathUtils.smoothstep;
    for (let i = 0; i < flat.W * flat.H; i++) { const d = Number.isNaN(flat.at[i * 3]) ? 1 : jerseyEdge(flat.at[i * 3], flat.at[i * 3 + 1], flat.at[i * 3 + 2]); M.data[i * 4 + 3] = 255 * step(d, -0.0005, 0.0005); const k = d > 0 && d < 0.0105 ? 0.72 + 0.36 * Math.sin((d / 0.0105) * Math.PI) : 0.6; E.data.set([col.r * 255 * k, col.g * 255 * k, col.b * 255 * k, 255 * step(d, -0.0005, 0.0005) * (1 - step(d, 0.0098, 0.0108))], i * 4); }
    m.putImageData(M, 0, 0); e.putImageData(E, 0, 0); j.setTransform(1, 0, 0, 1, 0, 0); j.imageSmoothingQuality = 'high'; j.drawImage(trim, 0, 0, 2048, H); j.globalCompositeOperation = 'destination-in'; j.drawImage(mask, 0, 0, 2048, H);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 16; g.shadowOffsetY = 3; g.drawImage(cut2, 0, 0); g.restore();
  } else if (art === 'arch') { // a night moth with speaker cones for wing spots, printed big
    g.save(); g.translate(0, 250); g.lineJoin = g.lineCap = 'round'; const ink = '#14171a', pale = '#efe9da', hot = '#f2701d', wing = (k) => { g.beginPath(); g.moveTo(14, -92); g.bezierCurveTo(70, -250 * k, 250, -300 * k, 330 * k, -236 * k); g.bezierCurveTo(352 * k, -150, 300, -40, 196, 6); g.bezierCurveTo(262, 40, 268, 150, 214 * k, 236 * k); g.bezierCurveTo(150, 214, 64, 130, 14, 52); g.closePath(); };
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); g.fillStyle = ink; wing(1); g.fill(); g.save(); wing(1); g.clip(); g.strokeStyle = pale; g.lineWidth = 7; for (let q = 0; q < 9; q++) { g.beginPath(); g.moveTo(10, -30); g.quadraticCurveTo(150, -210 + q * 44, 380, -330 + q * 78); g.stroke(); } g.restore(); g.strokeStyle = ink; g.lineWidth = 16; wing(1); g.stroke(); g.strokeStyle = pale; g.lineWidth = 6; wing(0.95); g.stroke();
      for (const [x, y, R] of [[196, -150, 76], [160, 112, 50]]) for (const [q, col] of [[1.12, ink], [1, hot], [0.8, ink], [0.7, pale], [0.6, ink], [0.36, hot], [0.2, pale]]) { g.fillStyle = col; g.beginPath(); g.arc(x, y, R * q, 0, 7); g.fill(); }
      g.strokeStyle = ink; g.lineWidth = 11; g.beginPath(); g.moveTo(8, -128); g.bezierCurveTo(20, -190, 60, -240, 112, -262); g.stroke(); for (let q = 0; q < 6; q++) { g.lineWidth = 6; g.beginPath(); g.moveTo(34 + q * 14, -196 - q * 11); g.lineTo(26 + q * 17, -224 - q * 11); g.stroke(); } g.restore(); }
    g.fillStyle = ink; g.beginPath(); g.ellipse(0, 20, 34, 150, 0, 0, 7); g.fill(); g.beginPath(); g.arc(0, -118, 34, 0, 7); g.fill(); g.fillStyle = hot; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 14, -124, 9, 13, s * 0.4, 0, 7); g.fill(); } g.strokeStyle = pale; g.lineWidth = 7; for (let q = 0; q < 6; q++) { g.beginPath(); g.moveTo(-24 + q * 1.5, -40 + q * 32); g.quadraticCurveTo(0, -26 + q * 32, 24 - q * 1.5, -40 + q * 32); g.stroke(); }
    g.fillStyle = ink; g.font = 'italic 900 62px Impact, "Arial Black", sans-serif'; g.fillText('AFTER HOURS', 0, 336); g.restore();
  } else if (art === 'henley') { // buttons all the way down and a small woven label
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(-25, -330, 50, H); g.strokeStyle = 'rgba(10,12,26,.7)'; g.lineWidth = 3; g.strokeRect(-24, -340, 48, H + 40);
    for (let y = -238; y < H - 380; y += 152) { g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(1, y + 2, 12, 0, 7); g.fill(); g.fillStyle = '#d9d2c3'; g.beginPath(); g.arc(0, y, 10.5, 0, 7); g.fill(); g.strokeStyle = 'rgba(90,80,66,.8)'; g.lineWidth = 2; g.beginPath(); g.arc(0, y, 7, 0, 7); g.stroke(); g.fillStyle = '#4a4238'; for (const d of [-2.6, 2.6]) { g.beginPath(); g.arc(d, y, 1.5, 0, 7); g.fill(); } }
    g.fillStyle = '#101114'; g.fillRect(150, -24, 66, 22); g.fillStyle = '#d6d4ce'; for (let i = 0; i < 7; i++) g.fillRect(158 + i * 7.4, -17, 4.4 - (i % 3), 8);
  } else if (art === 'college') { // arched varsity letters of our own on the front
    g.fillStyle = '#e4e2dc'; g.strokeStyle = 'rgba(8,10,14,.55)'; g.font = '900 104px Rockwell, "Roboto Slab", "Courier New", serif'; const arch = (word, R, y, size) => { g.font = `900 ${size}px Rockwell, "Roboto Slab", "Liberation Serif", Georgia, serif`; const n = word.length, W = [...word].map((c) => g.measureText(c).width * 1.06 + size * 0.13), all = W.reduce((a, b) => a + b); let at = -all / 2; for (let i = 0; i < n; i++) { const q = (at + W[i] / 2) / R; at += W[i]; g.save(); g.translate(Math.sin(q) * R, y + R - Math.cos(q) * R); g.rotate(q); g.scale(1.06, 1.18); g.lineWidth = size * 0.055; g.strokeStyle = '#e4e2dc'; g.lineJoin = 'miter'; g.strokeText(word[i], 0, 0); g.fillText(word[i], 0, 0); g.restore(); } };
    arch('LOWEND', 620, 60, 96); arch('FREIGHT', 1700, 176, 84); g.fillRect(-150, 214, 300, 5); g.font = '700 30px Rockwell, "Liberation Serif", Georgia, serif'; g.fillText('N I G H T   C R E W', 0, 256);
  } else if (art === 'baroque') { // a knitted-in urn of scrolls, mirrored, drawn for this game
    g.save(); g.translate(0, 190); g.scale(1.22, 1.22); g.globalAlpha = 0.78; g.strokeStyle = g.fillStyle = edge ?? '#6d7f88'; g.lineCap = 'round';
    const curl = (x, y, R, a, dir, w) => { g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 46; i++) { const q = i / 46, b = a + dir * q * 7.6, d = R * (1 - q * 0.86); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(b) * d, y + Math.sin(b) * d); } g.stroke(); }, leafy = (x, y, L, a) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * 0.3, -L * 0.34, L * 0.8, -L * 0.26, L, 0); g.bezierCurveTo(L * 0.8, L * 0.1, L * 0.35, L * 0.2, 0, 0); g.fill(); g.restore(); };
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); for (const [x, y, R, a, d, w] of [[96, -120, 58, 2.6, 1, 9], [178, -30, 66, 3.4, -1, 10], [112, 84, 54, 1.2, 1, 9], [236, -150, 44, 2.2, -1, 8], [250, 88, 42, 3.9, 1, 8], [60, -232, 38, 1.8, 1, 7], [184, 178, 36, 4.2, -1, 7]]) curl(x, y, R, a, d, w * 1.5); for (const [x, y, L, a] of [[36, -168, 60, -0.9], [140, -196, 56, -0.5], [232, -76, 62, 0.3], [262, 24, 52, 1], [170, 122, 58, 0.8], [66, 152, 60, 1.3], [128, -44, 40, 2.4], [36, -40, 46, 0.5], [206, -214, 44, -1.1], [96, 220, 46, 0.9]]) leafy(x, y, L, a); g.lineWidth = 12; g.beginPath(); g.moveTo(0, 226); g.lineTo(60, 226); g.moveTo(24, 214); g.quadraticCurveTo(70, 150, 34, 104); g.quadraticCurveTo(16, 80, 46, 56); g.stroke(); g.restore(); }
    g.beginPath(); g.ellipse(0, -96, 20, 46, 0, 0, 7); g.fill(); for (const [y, R] of [[-176, 14], [-212, 10], [20, 16], [140, 20]]) { g.beginPath(); g.arc(0, y, R, 0, 7); g.fill(); }
    g.globalAlpha = 0.5; g.fillStyle = color; for (let y = -300; y < 260; y += 9) g.fillRect(-330, y, 660, 2.6); for (let x = -330; x < 330; x += 11) g.fillRect(x, -300, 2.4, 560); g.restore(); // seen through the stitches
  } else if (art === 'faded') { // a washed-out drawing low on the front: rails running to a small sun
    g.save(); g.translate(0, 470); g.globalAlpha = 0.3; g.strokeStyle = g.fillStyle = '#5c5a62'; g.lineCap = 'round'; g.lineWidth = 7; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 168, 210); g.lineTo(s * 16, -70); g.stroke(); } for (let k = 0; k < 9; k++) { const q = (k / 9) ** 1.7, y = -66 + q * 270, x = 22 + q * 176; g.lineWidth = 3 + q * 13; g.beginPath(); g.moveTo(-x, y); g.lineTo(x, y); g.stroke(); } g.beginPath(); g.arc(0, -112, 42, 0, 7); g.fill(); g.globalAlpha = 0.5; g.globalCompositeOperation = 'source-over'; g.fillStyle = color; for (let i = 0; i < 260; i++) { const a = Math.sin(i * 12.9) * 43758.5, b = Math.sin(i * 78.2) * 9341.7; g.beginPath(); g.arc((a - Math.floor(a) - 0.5) * 420, (b - Math.floor(b)) * 380 - 160, 2 + (i % 5) * 2, 0, 7); g.fill(); } g.restore();
  } else if (art === 'varsity') { // a snapped leather front with welted pockets and a raised shield of our own
    g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 6; for (const x of [-34, 34]) { g.beginPath(); g.moveTo(x, -330); g.lineTo(x, H); g.stroke(); } g.setLineDash([8, 6]); g.strokeStyle = 'rgba(150,150,160,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-26, -330); g.lineTo(-26, H); g.stroke();
    g.setLineDash([]); for (const s of [-1, 1]) { g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineWidth = 16; g.beginPath(); g.moveTo(s * 170, 470); g.lineTo(s * 268, 300); g.stroke(); g.strokeStyle = 'rgba(120,120,130,.4)'; g.lineWidth = 3; g.beginPath(); g.moveTo(s * 162, 466); g.lineTo(s * 260, 296); g.stroke(); }
    for (let y = -238; y < H - 420; y += 128) { g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(0, y + 2, 15, 0, 7); g.fill(); g.fillStyle = '#2a2a2f'; g.beginPath(); g.arc(0, y, 13, 0, 7); g.fill(); g.strokeStyle = 'rgba(190,190,200,.5)'; g.lineWidth = 2; g.beginPath(); g.arc(0, y, 10, 3.6, 5.4); g.stroke(); }
    g.save(); g.translate(-176, -36); const badge = (k) => { g.beginPath(); g.moveTo(-58 * k, -66 * k); g.lineTo(58 * k, -66 * k); g.lineTo(58 * k, 14 * k); g.quadraticCurveTo(50 * k, 58 * k, 0, 82 * k); g.quadraticCurveTo(-50 * k, 58 * k, -58 * k, 14 * k); g.closePath(); }; g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 10; g.shadowOffsetY = 4; badge(1); g.fillStyle = '#26262b'; g.fill(); g.shadowColor = 'transparent'; g.lineWidth = 5; g.strokeStyle = '#85858f'; g.stroke(); badge(0.84); g.lineWidth = 2; g.stroke(); g.strokeStyle = '#a3a3ad'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(-26, 38); g.lineTo(-26, -34); g.lineTo(26, 30); g.lineTo(26, -42); g.stroke(); g.restore(); // a bent N for the depot's own team
  } else if (art === 'blackout') { // black letters pressed into black cotton
    g.font = '64px "UnifrakturCook", "Old English Text MT", "Times New Roman", serif'; g.save(); g.scale(0.8, 1.5); g.font = '900 104px "Times New Roman", Georgia, serif'; for (const [dx, dy, c] of [[3, 4, 'rgba(0,0,0,.8)'], [-2, -2, 'rgba(150,150,165,.3)'], [0, 0, '#0b0b0d']]) { g.fillStyle = c; g.fillText('low tide', dx, 20 + dy); } g.restore();
    g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 4; for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(s * 20, 76 + k * 12); g.quadraticCurveTo(s * 90, 60 + k * 14, s * (190 - k * 26), 84 + k * 12); g.stroke(); }
  } else if (art === 'work') { // a buttoned work shirt with two flap pockets
    const seam = (p, w = 4, c = 'rgba(0,0,0,.6)') => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); }, dash = (p) => { g.setLineDash([6, 5]); seam(p, 1.8, 'rgba(185,190,202,.4)'); g.setLineDash([]); };
    for (const x of [-30, 30]) { seam([[x, -330], [x, H]]); dash([[x * 0.72, -330], [x * 0.72, H]]); } for (let y = -226; y < H - 390; y += 122) { g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(1, y + 2, 10, 0, 7); g.fill(); g.fillStyle = '#17181b'; g.beginPath(); g.arc(0, y, 9, 0, 7); g.fill(); g.fillStyle = 'rgba(200,205,215,.6)'; for (const [a, b] of [[-2.5, -2.5], [2.5, 2.5], [2.5, -2.5], [-2.5, 2.5]]) g.fillRect(a - 1, y + b - 1, 2, 2); }
    for (const s of [-1, 1]) { const X = s * 190, box = [[X - 88, -62], [X + 88, -62], [X + 88, 122], [X + 62, 146], [X - 62, 146], [X - 88, 122], [X - 88, -62]], flap = [[X - 92, -76], [X + 92, -76], [X + 92, -22], [X, 4], [X - 92, -22], [X - 92, -76]]; g.fillStyle = 'rgba(255,255,255,.022)'; g.fillRect(X - 88, -62, 176, 204); seam(box); dash(box.map(([x, y]) => [X + (x - X) * 0.93, 42 + (y - 42) * 0.93])); g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 9; g.shadowOffsetY = 5; g.fillStyle = color; g.beginPath(); flap.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.fill(); g.shadowColor = 'transparent'; seam(flap); dash(flap.map(([x, y]) => [X + (x - X) * 0.93, -40 + (y + 40) * 0.86])); g.fillStyle = '#17181b'; g.beginPath(); g.arc(X, -18, 9, 0, 7); g.fill(); seam([[s * 40, -196], [s * 420, -170]]); dash([[s * 40, -188], [s * 420, -162]]); }
  } else if (art === 'western') { // a satin stage shirt: white cord runs off each shoulder, swings across the chest and follows the snaps down
    const cord = (path, w = 8) => { g.lineJoin = g.lineCap = 'round'; g.beginPath(); path(); g.strokeStyle = 'rgba(0,0,0,.65)'; g.lineWidth = w + 6; g.stroke(); g.strokeStyle = edge ?? '#e4e1d9'; g.lineWidth = w; g.stroke(); g.setLineDash([3, 4]); g.strokeStyle = 'rgba(90,88,84,.5)'; g.lineWidth = w * 0.5; g.stroke(); g.setLineDash([]); };
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); cord(() => { g.moveTo(30, -330); g.lineTo(30, H); }, 7); cord(() => { g.moveTo(262, -400); g.bezierCurveTo(286, -240, 300, -120, 262, -20); g.bezierCurveTo(236, 44, 176, 52, 158, 6); g.bezierCurveTo(144, -34, 96, -30, 88, 24); g.bezierCurveTo(70, 130, 66, 240, 66, H); }, 8); cord(() => { g.moveTo(470, -120); g.bezierCurveTo(400, -96, 340, -86, 290, -104); }, 7); g.restore(); }
    for (let y = -236; y < H - 380; y += 104) { g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(1, y + 2, 11, 0, 7); g.fill(); g.fillStyle = '#c9ccd3'; g.beginPath(); g.arc(0, y, 9.5, 0, 7); g.fill(); g.fillStyle = '#f3f1ea'; g.beginPath(); g.arc(-1, y - 1, 6.5, 0, 7); g.fill(); }
  } else if (art === 'rodeo') { // a black snap shirt: white cord along the yoke, a white hawk of ours over each pocket
    const seam = (p, w = 4, c = 'rgba(0,0,0,.7)') => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); };
    for (const x of [-30, 30]) { seam([[x, -330], [x, H]]); g.setLineDash([6, 5]); seam([[x * 0.72, -330], [x * 0.72, H]], 1.8, 'rgba(185,190,202,.35)'); g.setLineDash([]); }
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); for (const [w, c] of [[11, 'rgba(0,0,0,.6)'], [5, '#e9e7e0']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(560, -96); g.quadraticCurveTo(360, -64, 232, 22); g.quadraticCurveTo(140, -10, 34, -34); g.stroke(); } const box = [[112, 62], [300, 62], [292, 214], [206, 246], [120, 214]], flap = [[108, 54], [304, 54], [296, 96], [252, 118], [206, 92], [160, 118], [116, 96]]; seam([...box, box[0]], 4, 'rgba(0,0,0,.75)'); g.save(); g.translate(0, 2); seam([...box, box[0]], 1.6, 'rgba(150,154,164,.32)'); g.restore(); g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 9; g.shadowOffsetY = 5; g.fillStyle = color; g.beginPath(); flap.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill(); g.shadowColor = 'transparent'; seam([...flap, flap[0]]); for (const x of [150, 262]) { g.fillStyle = '#d9d9d6'; g.beginPath(); g.arc(x, 92, 7, 0, 7); g.fill(); }
      g.save(); g.translate(206, -96); g.scale(1.25, 1.25); g.lineCap = 'round'; const feather = (x, y, a, L, w) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#f0eee8'; g.beginPath(); g.moveTo(0, -w); g.quadraticCurveTo(L * 0.7, -w * 1.1, L, 0); g.quadraticCurveTo(L * 0.6, w * 1.2, 0, w); g.fill(); g.strokeStyle = 'rgba(70,72,80,.75)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.9, 0); g.stroke(); g.restore(); };
      for (let i = 0; i < 7; i++) feather(8 + i * 6.5, -6 - i * 4.2, 0.95 - i * 0.19, 30 + i * 3.4, 4.2); for (let i = 0; i < 6; i++) feather(-4 - i * 5.5, -8 - i * 5, 2.05 + i * 0.13, 25 + i * 2.6, 3.8); for (let i = -2; i <= 2; i++) feather(-13, 20, 2.15 + i * 0.17, 27, 3.4); g.fillStyle = '#f0eee8'; g.beginPath(); g.ellipse(-2, 6, 21, 9.5, -0.9, 0, 7); g.fill(); g.beginPath(); g.ellipse(13, -11, 8.5, 7, -0.5, 0, 7); g.fill(); g.fillStyle = '#d9a13a'; g.beginPath(); g.moveTo(19, -15); g.quadraticCurveTo(30, -14, 27, -5); g.quadraticCurveTo(22, -9, 18, -8); g.fill(); g.fillStyle = '#17181b'; g.beginPath(); g.arc(15, -13, 1.5, 0, 7); g.fill(); g.strokeStyle = '#d9a13a'; g.lineWidth = 2.4; for (const x of [2, 9]) { g.beginPath(); g.moveTo(x, 12); g.lineTo(x + 7, 24); g.moveTo(x + 7, 24); g.lineTo(x + 13, 22); g.moveTo(x + 7, 24); g.lineTo(x + 8, 30); g.stroke(); } g.restore(); g.restore(); }
    for (let y = -236; y < H - 380; y += 104) { g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(1, y + 2, 10, 0, 7); g.fill(); g.fillStyle = '#b9bcc3'; g.beginPath(); g.arc(0, y, 8.5, 0, 7); g.fill(); g.fillStyle = '#eeece6'; g.beginPath(); g.arc(-1, y - 1, 5.5, 0, 7); g.fill(); }
  } else if (art === 'club') { // a bowling-league shirt: a black band with orange lettering, a bat patch and an embroidered tree
    for (let i = 0; i < 40; i++) { const x = (r2() - 0.5) * 1500, y = -260 + r2() * 1000; g.filter = 'blur(16px)'; g.fillStyle = i % 2 ? 'rgba(190,140,255,.1)' : 'rgba(10,0,30,.22)'; g.beginPath(); g.ellipse(x, y, 40 + r2() * 90, 20 + r2() * 60, r2() * 3, 0, 7); g.fill(); } g.filter = 'none';
    g.fillStyle = '#121014'; g.fillRect(-1100, 96, 2200, 150); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2; for (const y of [104, 238]) { g.setLineDash([9, 6]); g.beginPath(); g.moveTo(-1100, y); g.lineTo(1100, y); g.stroke(); g.setLineDash([]); }
    g.save(); g.scale(0.78, 1.25); g.font = '900 78px Impact, "Arial Black", sans-serif'; const word = 'LATE GRAVES'; let x = -[...word].reduce((a, c) => a + g.measureText(c).width + 7, 0) / 2; g.textAlign = 'left'; for (const c of word) { g.fillStyle = '#7a3608'; g.fillText(c, x + 3, 164 + 4); g.fillStyle = '#f08a24'; g.fillText(c, x, 164); x += g.measureText(c).width + 7; } g.restore();
    g.save(); g.translate(-196, -14); g.fillStyle = '#ece8dc'; g.fillRect(-62, -44, 124, 88); g.fillStyle = '#b5302c'; g.fillRect(-56, -38, 112, 76); g.fillStyle = '#15121a'; g.beginPath(); g.moveTo(0, -14); for (const s of [1, -1]) { const q = (a, b) => [s * a, b]; if (s > 0) { g.lineTo(...q(6, -24)); g.lineTo(...q(10, -10)); g.quadraticCurveTo(...q(30, -30), ...q(50, -14)); g.quadraticCurveTo(...q(38, -8), ...q(36, 8)); g.quadraticCurveTo(...q(24, 0), ...q(16, 12)); g.quadraticCurveTo(...q(8, 8), 0, 24); } else { g.quadraticCurveTo(...q(8, 8), ...q(16, 12)); g.quadraticCurveTo(...q(24, 0), ...q(36, 8)); g.quadraticCurveTo(...q(38, -8), ...q(50, -14)); g.quadraticCurveTo(...q(30, -30), ...q(10, -10)); g.lineTo(...q(6, -24)); } } g.closePath(); g.fill(); g.restore();
    g.save(); g.translate(196, 10); g.strokeStyle = '#8a5a24'; g.lineCap = 'round'; const limb = (x1, y1, a, L, w, n) => { const X = x1 + Math.cos(a) * L, Y = y1 + Math.sin(a) * L; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(X, Y); g.stroke(); if (n) for (const d of [-0.6, 0.05, 0.62]) limb(X, Y, a + d, L * 0.7, w * 0.64, n - 1); }; limb(0, 46, -1.57, 34, 13, 4); for (const q of [-1, 0, 1]) limb(0, 44, 1.57 - q * 0.75, 22, 6, 0); g.restore();
    g.strokeStyle = 'rgba(10,0,20,.6)'; g.lineWidth = 3; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 26, -330); g.lineTo(s * 26, 96); g.stroke(); } for (const y of [-150, -44, 56]) { g.fillStyle = '#17131c'; g.beginPath(); g.arc(0, y, 8.5, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.arc(-2, y - 2, 2.4, 0, 7); g.fill(); }
    g.fillStyle = neckline; g.beginPath(); g.moveTo(-90, -340); g.lineTo(90, -340); g.quadraticCurveTo(38, -244, 4, -180); g.quadraticCurveTo(-42, -244, -90, -340); g.fill();
  } else if (art === 'button') { // a plain satin shirt: placket, buttons and long soft folds of light
    for (let i = 0; i < 34; i++) { const x = (r2() - 0.5) * 1300, y = -200 + r2() * 760, L = 120 + r2() * 260; g.filter = 'blur(10px)'; g.strokeStyle = i % 2 ? 'rgba(255,190,180,.1)' : 'rgba(40,0,6,.2)'; g.lineWidth = 12 + r2() * 20; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (r2() - 0.5) * 80, y + L / 2, x + (r2() - 0.5) * 120, y + L); g.stroke(); } g.filter = 'none';
    g.strokeStyle = 'rgba(30,0,4,.55)'; g.lineWidth = 3.5; for (const x of [-28, 28]) { g.beginPath(); g.moveTo(x, -330); g.lineTo(x, H); g.stroke(); } for (let y = -170; y < H - 400; y += 128) { g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.arc(1, y + 2, 8, 0, 7); g.fill(); g.fillStyle = edge ?? '#e8d6d2'; g.beginPath(); g.arc(0, y, 7, 0, 7); g.fill(); }
    g.fillStyle = neckline; g.beginPath(); g.moveTo(-96, -340); g.lineTo(96, -340); g.quadraticCurveTo(40, -240, 4, -172); g.quadraticCurveTo(-46, -240, -96, -340); g.fill();
  } else if (art === 'polo') { // a knitted polo with a tiny repeating mark, a short placket and two buttons
    g.save(); g.strokeStyle = 'rgba(246,248,255,.86)'; g.lineWidth = 2.6; for (let y = -340, k = 0; y < H; y += 38, k++) for (let x = -1700 + (k % 2) * 25; x < 1700; x += 50) { for (const [u, v] of [[0, -9], [9, 0], [0, 9], [-9, 0]]) { g.beginPath(); g.moveTo(x + u * 0.35, y + v * 0.35); g.lineTo(x + u, y + v); g.stroke(); } } g.restore();
    g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(-34, -330, 68, 372); g.strokeStyle = 'rgba(20,34,66,.5)'; g.lineWidth = 3; g.strokeRect(-34, -340, 68, 382); g.setLineDash([6, 5]); g.strokeStyle = 'rgba(235,240,255,.5)'; g.lineWidth = 1.8; g.strokeRect(-28, -340, 56, 376); g.setLineDash([]); for (const y of [-128, -36]) { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(1, y + 2, 10, 0, 7); g.fill(); g.fillStyle = '#41516f'; g.beginPath(); g.arc(0, y, 9, 0, 7); g.fill(); }
  } else if (art === 'race') { // a race-day tee of our own: a rubbed chequered shoulder, a poster of a low car, big numerals and flames up both sides
    const checks = (x0, y0, nx, ny, s, skew, wear) => { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if ((i + j) % 2) { g.fillStyle = '#1b1b1f'; g.beginPath(); const at = (a, b) => [x0 + a * s + b * skew, y0 + b * s + a * skew * 0.25]; [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].forEach(([a, b], k) => g[k ? 'lineTo' : 'moveTo'](...at(a, b))); g.fill(); } for (let i = 0; i < wear; i++) { g.fillStyle = color; g.globalAlpha = 0.5 + r() * 0.5; g.beginPath(); g.ellipse(x0 + r() * nx * s + r() * ny * skew, y0 + r() * ny * s, 2 + r() * 11, 1 + r() * 6, r() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; }, r = rng(77);
    checks(-560, -330, 9, 10, 40, 6, 420);
    g.fillStyle = '#1b1b1f'; g.save(); g.transform(1, -0.03, -0.14, 1, 0, 0); g.textAlign = 'left'; g.font = '900 78px Impact, "Arial Black", sans-serif'; g.fillText('THE', -196, -120); g.restore();
    const px = -200, py = -104, pw = 400, ph = 330; g.save(); g.beginPath(); g.rect(px, py, pw, ph); g.clip(); const sky = g.createLinearGradient(0, py, 0, py + ph); sky.addColorStop(0, '#2b2430'); sky.addColorStop(0.35, '#a8332c'); sky.addColorStop(0.62, '#e59a35'); sky.addColorStop(1, '#3a2a2e'); g.fillStyle = sky; g.fillRect(px, py, pw, ph); for (let i = 0; i < 26; i++) { g.fillStyle = ['rgba(255,214,120,.28)', 'rgba(30,24,34,.35)', 'rgba(70,150,190,.4)'][i % 3]; g.beginPath(); const y = py + 60 + r() * 220; g.moveTo(px, y); g.lineTo(px + pw, y - 60 - r() * 40); g.lineTo(px + pw, y - 52 - r() * 30); g.lineTo(px, y + 6 + r() * 10); g.fill(); }
    const car = (x, y, k, body, dark, num) => { g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = dark; g.beginPath(); g.ellipse(0, 46, 150, 12, 0, 0, 7); g.fill(); g.fillStyle = body; g.beginPath(); g.moveTo(-150, 34); g.quadraticCurveTo(-158, 2, -118, -6); g.lineTo(-58, -14); g.quadraticCurveTo(-30, -52, 18, -52); g.quadraticCurveTo(62, -50, 84, -16); g.quadraticCurveTo(146, -10, 152, 14); g.lineTo(150, 36); g.closePath(); g.fill(); g.fillStyle = '#20242c'; g.beginPath(); g.moveTo(-44, -16); g.quadraticCurveTo(-22, -43, 12, -43); g.lineTo(16, -14); g.closePath(); g.moveTo(24, -14); g.lineTo(22, -43); g.quadraticCurveTo(54, -40, 70, -14); g.closePath(); g.fill(); g.fillStyle = dark; g.fillRect(-152, 20, 304, 7); g.fillRect(104, -40, 46, 6); g.fillRect(118, -36, 6, 24); for (const u of [-94, 94]) { g.fillStyle = '#131316'; g.beginPath(); g.arc(u, 34, 25, 0, 7); g.fill(); g.fillStyle = '#c9ccd2'; g.beginPath(); g.arc(u, 34, 13, 0, 7); g.fill(); } g.fillStyle = '#f4efe2'; g.beginPath(); g.arc(-8, 6, 19, 0, 7); g.fill(); g.fillStyle = '#17171a'; g.textAlign = 'center'; g.font = '900 30px Impact, "Arial Black", sans-serif'; g.fillText(num, -8, 17); g.restore(); };
    car(52, 60, 0.92, '#5f9ec0', '#23384a', '4'); car(-30, 158, 1.25, '#d3362c', '#551315', '9'); g.restore(); g.fillStyle = '#1b1b1f'; g.fillRect(px, py - 2, pw, 60); g.font = '900 62px Impact, "Arial Black", sans-serif'; g.textAlign = 'center'; [...'NIGHTLAPS'].forEach((c, i) => { g.fillStyle = ['#efc23a', '#efc23a', '#e9e4d8', '#e9e4d8', '#e2574a', '#e2574a', '#58a8cf', '#58a8cf', '#efc23a'][i]; g.save(); g.translate(px + 26 + i * 43.5, py + 51); g.scale(1.12, 1); g.fillText(c, 0, 0); g.restore(); });
    g.lineJoin = 'round'; g.save(); g.translate(0, 372); g.font = 'italic 900 176px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; [...'0900'].forEach((c, i) => { const x = (i - 1.5) * 92; g.lineWidth = 12; g.strokeStyle = '#1b1b1f'; g.strokeText(c, x, 0); g.lineWidth = 6; g.strokeStyle = '#f3f1ea'; g.strokeText(c, x, 0); g.fillStyle = i < 2 ? '#2a72b4' : '#c5272d'; g.fillText(c, x, 0); }); g.restore();
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); for (const [k, c] of [[1, '#c5272d'], [0.62, '#efa63a']]) { g.fillStyle = c; g.beginPath(); g.moveTo(420, 560); for (let i = 0; i < 5; i++) { const y = 540 - i * 96, x = 360 - i * 6; g.bezierCurveTo(x - 60 * k, y - 10, x - 24, y - 70, x - 96 * k, y - 110); g.bezierCurveTo(x - 20, y - 96, x + 24, y - 40, x + 18, y - 96); } g.lineTo(420, 30); g.closePath(); g.fill(); } g.restore(); }
    for (const s of [-1, 1]) for (let j = 0; j < 22; j++) for (let i = 0; i < 20; i++) { const q = 9.5 * (1 - i / 20) * Math.min(1, (22 - j) / 9); if (q > 1 && (i + j) % 2 === 0) { g.fillStyle = '#1b1b1f'; g.fillRect(s * (430 - i * 17) - q / 2, 830 - j * 16 + 40 * Math.sin(i * 0.15), q * 1.5, q * 1.3); } }
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(243,241,234,${0.25 + r() * 0.5})`; g.fillRect((r() - 0.5) * 860, -120 + r() * 900, 1 + r() * 3, 1 + r() * 2.4); }
  } else if (PRINTS[art]) { PRINTS[art](g);
  } else if (art === 'band') { // one wide stripe across the chest and back, edged with a thin one
    g.restore(); g.save(); for (const [y, h, c] of [[372, 118, edge], [502, 12, edge]]) { g.fillStyle = c; g.fillRect(0, y, 2048, h); } g.translate(1536, 330); g.scale(-stretch, 1); g.textAlign = 'center'; g.fillStyle = color; g.font = 'italic 900 78px Impact, "Arial Black", sans-serif'; g.fillText('LATE FEE', 0, 128);
  } else if (art === 'stitch') { // a denim jacket drawn in heavy white thread: yoke, placket, two pockets with a stitched moth on each
    const line = (p, w = 6) => { g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = w + 5; g.lineJoin = 'round'; const go = () => { g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); }; go(); g.setLineDash([13, 5]); g.strokeStyle = '#e9e6dc'; g.lineWidth = w; go(); g.setLineDash([]); };
    line([[0, -330], [0, 860]], 5); for (const s of [-1, 1]) { line([[s * 34, -330], [s * 34, 860]]); line([[s * 34, -96], [s * 330, -66]]); line([[s * 34, -84], [s * 330, -54]], 5); line([[s * 118, -40], [s * 92, 470]]); line([[s * 292, -28], [s * 236, 470]]); const X = s * 196; line([[X - 78, -44], [X + 78, -30], [X + 72, 116], [X, 144], [X - 72, 104], [X - 78, -44]]); line([[X - 80, 2], [X, 28], [X + 80, 14]], 5);
      g.save(); g.translate(X, 78); g.strokeStyle = '#e9e6dc'; g.lineWidth = 6; g.lineCap = 'round'; for (const q of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(q * 20, -44, q * 58, -34, q * 48, -2); g.bezierCurveTo(q * 46, 18, q * 24, 28, 0, 6); g.stroke(); } g.beginPath(); g.moveTo(0, -20); g.lineTo(0, 30); g.stroke(); g.restore(); }
    for (let y = -238; y < 420; y += 132) { g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(16, y + 2, 13, 0, 7); g.fill(); g.fillStyle = '#b9bcc2'; g.beginPath(); g.arc(16, y, 11, 0, 7); g.fill(); g.strokeStyle = '#5a5d64'; g.lineWidth = 2; g.beginPath(); g.arc(16, y, 6.5, 0, 7); g.stroke(); }
  } else if (art === 'outline') { // hand-cut outline letters running wide across the chest, one of them turned into a crescent
    g.save(); g.translate(0, 235); g.lineJoin = 'round'; g.strokeStyle = '#ecebe6'; g.fillStyle = color; const L = [...'MOONSET'], r = rng(33); g.font = '900 132px "Arial Black", Impact, sans-serif';
    for (const pass of [0, 1]) L.forEach((c, i) => { const u = i - 3; g.save(); g.translate(u * 86, 22 * Math.sin(i * 1.7) + Math.abs(u) * 5); g.rotate(0.12 * Math.sin(i * 2.3 + 1)); g.scale(0.74 + 0.1 * Math.sin(i * 3.1), 1 + 0.16 * Math.cos(i * 2.1)); if (i === 1) { g.beginPath(); g.arc(0, -48, 50, 0.7, 5.6); g.quadraticCurveTo(6, -62, 34, -18); g.closePath(); if (pass) g.fill(); else { g.lineWidth = 20; g.stroke(); } } else if (pass) g.fillText(c, 0, 0); else { g.lineWidth = 20; g.strokeText(c, 0, 0); } g.restore(); });
    g.fillStyle = '#ecebe6'; g.font = 'italic 700 38px Georgia, serif'; g.save(); g.translate(26, 76); g.rotate(0.05); g.fillText('out till the trains start', 0, 0); g.restore();
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(20,20,23,${0.2 + r() * 0.5})`; g.fillRect((r() - 0.5) * 640, -110 + r() * 210, 1 + r() * 3, 1 + r() * 2); } g.restore();
  } else if (art === 'cracked') { // old plastisol letters on a pigment-dyed sweatshirt, split by the wash
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); smudge(g, 2048, H, 46, 260, 'rgba(24,60,24,.16)', 'rgba(214,236,190,.13)', 31); g.restore();
    const [m, e] = canvas(720, 560), r = rng(71); e.textAlign = 'center'; e.fillStyle = '#ded6bd'; e.save(); e.translate(360, 170); e.scale(0.78, 1.12); e.font = '900 150px Impact, "Arial Black", sans-serif'; e.letterSpacing = '16px'; e.fillText('DEPOT', 8, 0); e.restore(); e.save(); e.translate(360, 430); e.scale(0.86, 1); e.font = '900 230px Impact, "Arial Black", sans-serif'; e.letterSpacing = '14px'; e.fillText('09', 7, 0); e.restore();
    e.globalCompositeOperation = 'destination-out'; e.lineCap = 'round'; for (let i = 0; i < 1500; i++) { let x = r() * 720, y = r() * 560, a = r() * 6.28; e.lineWidth = 0.8 + r() * 1.8; e.globalAlpha = 0.5 + r() * 0.5; e.beginPath(); e.moveTo(x, y); for (let k = 0; k < 4; k++) { a += (r() - 0.5) * 1.7; x += Math.cos(a) * (6 + r() * 9); y += Math.sin(a) * (6 + r() * 9); e.lineTo(x, y); } e.stroke(); } for (let i = 0; i < 260; i++) { e.globalAlpha = 0.6; e.beginPath(); e.ellipse(r() * 720, r() * 560, 1 + r() * 7, 1 + r() * 4, r() * 3, 0, 7); e.fill(); }
    g.drawImage(m, -230, -130, 460, 358);
  } else if (art === 'numb') { // blackletter drawn stroke by stroke: tall broken stems with diamond feet
    g.save(); g.translate(-262, 40); const ink = g.createLinearGradient(0, -130, 0, 40); ink.addColorStop(0, '#d9a35c'); ink.addColorStop(1, '#a8482a'); g.fillStyle = ink; const poly = (p) => { g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill(); };
    const foot = (x, y) => poly([[x - 20, y], [x, y - 20], [x + 22, y], [x, y + 20]]), stem = (x, top, low = 0) => { poly([[x - 11, top + 10], [x + 11, top - 8], [x + 11, low + 4], [x - 11, low - 6]]); foot(x, top); foot(x, low); }, over = (a, b, y) => poly([[a + 6, y + 12], [b - 6, y - 16], [b + 8, y - 6], [a + 10, y + 22]]), under = (a, b, y) => poly([[a - 6, y + 6], [b - 12, y - 14], [b - 2, y - 4], [a + 8, y + 16]]);
    let x = 0; stem(x, -92); stem(x + 54, -92); over(x, x + 54, -92); x += 112; stem(x, -92); stem(x + 54, -92); under(x, x + 54, 0); x += 112; stem(x, -92); stem(x + 54, -92); stem(x + 108, -92); over(x, x + 54, -92); over(x + 54, x + 108, -92); x += 166; stem(x, -168); stem(x + 56, -84); over(x, x + 56, -88); under(x, x + 56, 0); poly([[x - 11, -168], [x + 30, -190], [x + 12, -160]]);
    g.fillRect(-30, 54, 560, 5); g.font = 'italic 700 34px Georgia, serif'; g.fillText('a l l   n i g h t', 250, 98); g.restore();
  } else if (art === 'piped') { // a zipped track top: dark shoulders edged in white cord, letters and three stars sewn across the front
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); const line = () => { g.moveTo(92, -330); g.bezierCurveTo(150, -232, 214, -150, 232, -20); g.bezierCurveTo(238, 40, 226, 66, 232, 120); g.lineTo(330, 72); g.lineTo(560, -40); }; g.beginPath(); line(); g.lineTo(700, -40); g.lineTo(700, -400); g.lineTo(92, -400); g.closePath(); g.fillStyle = edge; g.fill(); g.lineJoin = 'round'; g.beginPath(); line(); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 13; g.stroke(); g.strokeStyle = '#e9e9ec'; g.lineWidth = 7.5; g.stroke(); g.restore(); }
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(-12, -330, 24, H); g.fillStyle = '#1b1d28'; g.fillRect(-7, -330, 14, H); g.fillStyle = '#8f929c'; for (let y = -330; y < H - 330; y += 8) g.fillRect(-4, y, 8, 4);
    const word = (txt, y0, size, bow) => { g.font = `900 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`; const W = [...txt].map((c) => g.measureText(c).width + 11), total = W.reduce((a, b) => a + b, 0); let x = -total / 2; [...txt].forEach((c, i) => { const m = x + W[i] / 2, y = y0 + bow * (m / 200) ** 2; g.save(); g.translate(m, y); g.rotate((2 * bow * m) / 40000); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillText(c, 2, 4); g.fillStyle = '#dfe1e6'; g.fillText(c, 0, 0); g.globalAlpha = 0.28; g.strokeStyle = '#7f838f'; g.lineWidth = 1.2; g.strokeText(c, 0, 0); g.globalAlpha = 1; g.restore(); x += W[i]; }); }; word('NIGHT', 116, 94, 18); word('SERVICE', 218, 80, 18);
    for (const [x, y] of [[-112, 292], [0, 276], [112, 292]]) { g.fillStyle = 'rgba(0,0,0,.45)'; star(g, x + 2, y + 4, 40); g.fillStyle = '#d23a22'; star(g, x, y, 38); g.strokeStyle = 'rgba(255,150,110,.5)'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { const q = -Math.PI / 2 + i * 1.2566; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(q) * 34, y + Math.sin(q) * 34); g.stroke(); } }
  } else if (art === 'crest') { // a team crest of our own: the front of a night train over crossed drumsticks
    g.save(); g.translate(0, 120); g.lineJoin = 'round'; const shield = (k) => { g.beginPath(); g.moveTo(-150 * k, -168 * k); g.quadraticCurveTo(0, -204 * k, 150 * k, -168 * k); g.bezierCurveTo(158 * k, 30 * k, 96 * k, 150 * k, 0, 204 * k); g.bezierCurveTo(-96 * k, 150 * k, -158 * k, 30 * k, -150 * k, -168 * k); g.closePath(); };
    g.save(); for (const s of [-1, 1]) { g.save(); g.scale(s, 1); g.rotate(0.62); g.fillStyle = '#c3c6cb'; g.beginPath(); g.roundRect(-9, -262, 18, 520, 9); g.fill(); g.beginPath(); g.ellipse(0, -262, 14, 24, 0, 0, 7); g.fill(); g.restore(); } g.restore();
    shield(1); g.fillStyle = '#c3c6cb'; g.fill(); shield(0.93); g.fillStyle = '#0d0e11'; g.fill(); shield(0.87); g.lineWidth = 4; g.strokeStyle = '#c3c6cb'; g.stroke();
    const ink = '#0d0e11', silver = '#d3d6da', shape = (c, p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], k) => g[k ? 'lineTo' : 'moveTo'](x, y)); g.fill(); }; shape(silver, [[-26, -140], [26, -140], [20, -78], [-20, -78]]); shape(silver, [[-36, -150], [36, -150], [30, -134], [-30, -134]]);
    for (const [q, c] of [[84, silver], [73, ink], [66, silver], [34, ink], [26, silver]]) { g.fillStyle = c; g.beginPath(); g.arc(0, -8, q, 0, 7); g.fill(); } g.fillStyle = ink; for (let k = 0; k < 10; k++) { g.beginPath(); g.arc(Math.cos(k * 0.6283) * 51, -8 + Math.sin(k * 0.6283) * 51, 5, 0, 7); g.fill(); }
    shape(silver, [[-104, 78], [104, 78], [104, 94], [-104, 94]]); for (const s of [-1, 1]) { shape(silver, [[s * 68, 58], [s * 96, 58], [s * 96, 80], [s * 68, 80]]); for (const k of [0, 1, 2]) shape(silver, [[s * (4 + k * 29), 100], [s * (22 + k * 29), 100], [s * (12 + k * 15), 168 - k * 13], [s * (3 + k * 14), 170 - k * 12]]); }
    g.fillStyle = '#c3c6cb'; g.font = '900 78px Impact, "Arial Black", sans-serif'; g.fillText('DEPOT', 0, -232); g.font = '900 40px Impact, "Arial Black", sans-serif'; g.fillText('N I N E', 0, 252); g.restore();
  } else if (art === 'pocket') { // a sewn chest pocket with a washed-out round badge
    g.save(); g.translate(-172, 18); g.fillStyle = 'rgba(255,255,255,.028)'; g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 4; g.beginPath(); g.moveTo(-92, -92); g.lineTo(92, -92); g.lineTo(92, 78); g.lineTo(0, 118); g.lineTo(-92, 78); g.closePath(); g.fill(); g.stroke(); g.setLineDash([6, 4]); g.strokeStyle = 'rgba(150,155,170,.3)'; g.lineWidth = 2; for (const y of [-84, -58]) { g.beginPath(); g.moveTo(-90, y); g.lineTo(90, y); g.stroke(); } g.setLineDash([]);
    g.strokeStyle = g.fillStyle = 'rgba(134,146,172,.72)'; g.lineWidth = 5; for (const q of [60, 40]) { g.beginPath(); g.arc(0, 18, q, 0, 7); g.stroke(); } for (let i = 0; i < 22; i++) { g.save(); g.translate(0, 18); g.rotate((i / 22) * 6.283); g.fillRect(-3, -57, 6, i % 3 ? 9 : 14); g.restore(); } for (let i = 0; i < 8; i++) { g.save(); g.translate(0, 18); g.rotate((i / 8) * 6.283); g.beginPath(); g.moveTo(0, -6); g.quadraticCurveTo(i % 2 ? 6 : 11, -20, 0, i % 2 ? -26 : -35); g.quadraticCurveTo(i % 2 ? -6 : -11, -20, 0, -6); g.fill(); g.restore(); } g.restore();
  } else if (art === 'stripes') {
    g.strokeStyle='#e6dfdb'; g.lineWidth=5;
    for (const s of [-1,1]) for (const d of [0,16]) {
      g.beginPath(); g.moveTo(s*(198+d),-328);
      g.quadraticCurveTo(s*344,-275+d,s*522,-206+d); g.stroke();
    }
  } else if (art === 'zip') {
    g.fillStyle = '#0f0e12'; g.fillRect(-14,-330,28,H); g.fillRect(-355,-16,710,30);
    g.fillStyle = '#b8b6b4'; g.fillRect(-350,-6,700,9);
    for (let x=-350;x<=350;x+=6) g.fillRect(x,-9,3,15);
    for (let y=-330;y<H-330;y+=7) g.fillRect(-7,y,14,5);
    g.fillStyle = '#eeeae7'; g.fillRect(-9,-13,18,62);
    g.fillStyle = '#514e4a'; g.fillRect(-5,29,10,10);
  } else if (art === 'halftone') {
    g.fillStyle = 'rgba(12,12,16,.85)'; g.fillRect(-30, -330, 7, H); g.fillRect(24, -330, 7, H); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(-22, -330, 45, H);
    for (const q of [-1, 1]) { g.strokeStyle = 'rgba(12,12,16,.8)'; g.lineWidth = 7; g.beginPath(); g.moveTo(q * 150, 470); g.lineTo(q * 330, 250); g.stroke(); }
  } else if (art === 'track') { // a zipped front, bright tape on the zips
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-16, -330, 32, H); g.fillStyle = '#e0532c'; g.fillRect(-12, -330, 7, H); g.fillRect(5, -330, 7, H); g.fillStyle = '#b9bdc2'; for (let y = -330; y < H - 330; y += 8) g.fillRect(-4, y, 8, 4);
    for (const q of [-1, 1]) { g.strokeStyle = '#e0532c'; g.lineWidth = 8; g.beginPath(); g.moveTo(q * 130, -40); g.quadraticCurveTo(q * 230, -70, q * 330, -40); g.stroke(); }
  } else if (art === 'piping') {
    g.fillStyle='#694436';
    g.beginPath(); g.moveTo(-196,-330); g.lineTo(196,-330); g.lineTo(0,54); g.fill();
    for (const s of [-1,1]) {
      g.save(); g.scale(s,1);
      g.lineWidth=7; g.strokeStyle='#efebdc';
      g.beginPath(); g.moveTo(240,-330); g.lineTo(125,-183); g.lineTo(193,-112); g.lineTo(24,260); g.lineTo(24,H); g.stroke();
      g.strokeRect(183,-34,239,196); g.strokeRect(183,-34,239,61);
      g.fillStyle='#b9b9b4';
      for (const [x,y] of [[298,0],[38,363],[38,513]]) { g.beginPath(); g.arc(x,y,11,0,Math.PI*2); g.fill(); }
      g.restore();
    }
  } else if (art === 'tape') {
    const random=rng(432);
    g.save(); g.rotate(-0.052);
    g.fillStyle='#292631'; g.fillRect(-245,-162,490,374);
    g.strokeStyle='#d5cfc4'; g.lineWidth=5; g.strokeRect(-188,-84,376,233);
    g.fillStyle='#e5e0d3'; g.fillRect(-158,-52,316,117);
    for (const x of [-100,100]) {
      g.fillStyle='#1c1b22'; g.beginPath(); g.arc(x,8,42,0,Math.PI*2); g.fill();
      g.strokeStyle='#d6ced3'; g.beginPath(); g.arc(x,8,17,0,Math.PI*2); g.stroke();
    }
    g.fillRect(-53,1,106,16);
    g.font='bold 26px monospace'; g.fillText('LUCY BEDROQUE   /   SIDE A',0,259);
    for (let y=277;y<534;y+=14) for (let x=-240;x<215;x+=32) g.fillRect(x,y,8+random()*25,3+random()*5);
    for (let i=0;i<4800;i++) {
      g.fillStyle=random()>0.5?'#fff9ed53':'#1f19282d';
      g.fillRect(random()*492-246,random()*690-164,random()*7,random()*10);
    }
    g.restore();
  } else if (art === 'racer') {
    // Piped yoke, diagonal zip pockets and metal teeth along the placket.
    for (const s of [-1, 1]) {
      g.save(); g.scale(s, 1);
      g.fillStyle = '#ad2639'; g.beginPath(); g.moveTo(12,-140); g.lineTo(430,-225); g.lineTo(430,-125); g.lineTo(12,-65); g.fill();
      g.strokeStyle = '#e6e2d6'; g.lineWidth = 11; g.beginPath(); g.moveTo(12,-51); g.lineTo(430,-110); g.stroke();
      g.strokeStyle = '#151519'; g.lineWidth = 30; g.beginPath(); g.moveTo(155,445); g.lineTo(295,265); g.stroke();
      g.lineWidth = 5; g.strokeStyle = '#929594'; g.stroke();
      g.fillStyle = '#d2cabc'; g.font = 'italic 900 58px sans-serif'; if (s === 1) g.fillText('07',166,35);
      g.restore();
    }
    g.fillStyle = '#0b0a0f'; g.fillRect(-14,-330,28,H);
    g.fillStyle = '#bbb9ad'; for (let y=-330;y<H-330;y+=10) g.fillRect(-6,y,12,5);
  } else if (art === 'sun' || art === 'gothic') {
    g.fillStyle = art === 'sun' ? '#511d36' : '#e6cfac';
    g.translate(0,70);
    for (let i=0;i<24;i++) {
      g.rotate(Math.PI/12); g.beginPath(); g.moveTo(-10,60);
      g.lineTo(0,i%6===0 ? 240 : i%2 ? 112 : 158); g.lineTo(10,60); g.fill();
    }
    g.font = 'italic bold 80px Georgia, serif'; g.fillText('V',0,27);
    g.font = 'bold 36px Georgia, serif'; g.fillText('V E S P E R',0,300);
  } else if (art === 'crisis') {
    g.fillStyle = '#e9e8e4'; g.font = '900 98px "Helvetica Neue", Helvetica, Arial, Roboto, sans-serif'; g.letterSpacing = '-5px';
    g.fillText('early life crisis.', 0, 0, 640);
  } else if (art === 'chest') { // small slanted chest print
    g.translate(170, -40); g.transform(1, 0.08, -0.2, 1, 0, 0); g.font = 'italic 900 50px Impact, "Arial Black", Arial, sans-serif'; g.lineJoin = 'round';
    for (const [t, y] of [['XAV', 0], ['1C34', 42]]) { g.strokeStyle = '#1b1b1f'; g.lineWidth = 13; g.strokeText(t, 0, y); g.fillStyle = '#f3efe6'; g.fillText(t, 0, y); }
  } else if (art === 'dots') { // boxed chest patch
    g.fillStyle = '#0a0a0c'; g.fillRect(-140, 30, 280, 84); g.strokeStyle = '#2c2c32'; g.lineWidth = 4; g.strokeRect(-140, 30, 280, 84);
    g.fillStyle = '#f1efe9'; g.font = 'italic 900 66px "Helvetica Neue", Arial, sans-serif'; g.fillText('1c34', 0, 95);
  }
  g.restore();
  if (sleeve) { const [m, e] = canvas(flat.W, flat.H), M = e.createImageData(flat.W, flat.H), col = new THREE.Color(sleeve.color).convertLinearToSRGB(), step = THREE.MathUtils.smoothstep; for (let i = 0; i < flat.W * flat.H; i++) { const d = Number.isNaN(flat.at[i * 3]) ? -1 : seamAt(flat.at[i * 3], flat.at[i * 3 + 1], flat.at[i * 3 + 2]), on = step(d, -0.001, 0.001), dip = 1 - 0.55 * Math.exp(-((d / 0.0035) ** 2)), stitch = Math.abs(d + 0.007) < 0.0008 ? 0.5 : 0; M.data.set(on ? [col.r * 255 * dip, col.g * 255 * dip, col.b * 255 * dip, 255 * on] : [150, 150, 160, 255 * stitch], i * 4); } e.putImageData(M, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(m, 0, 0, 2048, H); }
  if (cut === 'tee') sewn(g, 0, 2048, base - 38, !pale); else sewn(g, 0, 2048, base - 104, !pale);
  speckle(g, 2048, H, 7);
  return texture(c);
}
function heather(g, w, h) { const r = rng(23), n = (w * h) / 130; for (let i = 0; i < n; i++) { g.fillStyle = r() > 0.5 ? 'rgba(250,250,252,.2)' : 'rgba(40,42,50,.2)'; g.fillRect(r() * w, r() * h, 1 + r() * 5, 1); } }
function halftone(g, w, h, k) { // a colour print blown up until its dots show
  const s = 30 * k, blob = (seed) => { const r = rng(seed), p = Array.from({ length: Math.round((w * h) / (52000 * k * k)) }, () => [r() * w, r() * h, (60 + r() * 90) * k]); return (x, y) => { let v = 0; for (const [a, b, q] of p) { const dx = Math.min(Math.abs(x - a), w - Math.abs(x - a)); v += Math.exp(-(dx * dx + (y - b) ** 2) / (q * q)); } return v; }; };
  g.fillStyle = '#e9d9a8'; g.fillRect(0, 0, w, h);
  [['#f0c21c', 0.1, 5], ['#d8372b', 0.5, 9], ['#1f8a72', 1, 14], ['#15151c', 0.75, 21]].forEach(([col, turn, seed], n) => { const f = blob(seed), nx = Math.round(w / s), ny = Math.round(h / s); g.fillStyle = col; for (let j = -1; j <= ny; j++) for (let i = 0; i < nx; i++) { const x = ((i + (j % 2 ? 0.5 : 0) + turn * 0.4) * w) / nx, y = (j + turn * 0.5) * s, q = s * Math.min(0.62, 0.16 + 0.3 * f(x, y) * [0.9, 0.85, 0.75, 0.6][n]); g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); if (x + q > w) { g.beginPath(); g.arc(x - w, y, q, 0, 7); g.fill(); } } });
}
function dots(g, w, h, sx, sy, rx, ry) { // staggered rows that tile
  g.fillStyle = '#efede6';
  for (let j = w > 1000 ? 1 : 0; j * sy < h - 1; j++) for (let i = 0; i * sx < w - 1; i++) { g.beginPath(); g.ellipse((i + (j % 2 ? 0.75 : 0.25)) * sx, (j + 0.5) * sy, rx, ry, 0, 0, 7); g.fill(); }
}
// Black leather worn soft: grey along the folds, dark in them, with knitted cuffs. The second picture says where it shines.
export function trackSleeve({ color, panels: { mesh, pipe } }) { // the sleeve of the panelled jacket: a mesh cap at the shoulder and a long blade of it from the elbow to the cuff
  const W = 1024, H = 2048, [c, g] = canvas(W, H); g.fillStyle = color; g.fillRect(0, 0, W, H); smudge(g, W, H, 40, 200, 'rgba(0,0,0,.25)', 'rgba(150,150,160,.07)', 27);
  const [net, dot] = canvas(14, 20); dot.fillStyle = 'rgba(0,0,0,.42)'; for (const [x, y] of [[0, 0], [14, 0], [0, 20], [14, 20], [7, 10]]) { dot.beginPath(); dot.ellipse(x, y, 3.4, 2.6, 0, 0, 7); dot.fill(); } const holes = g.createPattern(net, 'repeat');
  const piece = (d) => { for (const o of [-W, 0, W]) { const q = new Path2D(d); g.save(); g.translate(o, 0); g.save(); g.clip(q); g.fillStyle = mesh; g.fillRect(0, 0, W, H); g.fillStyle = holes; g.fillRect(0, 0, W, H); g.restore(); g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 24; g.stroke(q); g.strokeStyle = pipe; g.lineWidth = 14; g.stroke(q); g.restore(); } };
  const Y = (v) => (1 - v) * H; piece(`M-10 ${Y(-0.05)} L-10 ${Y(0.14)} Q260 ${Y(0.24)} 512 ${Y(0.13)} Q780 ${Y(0.24)} 1034 ${Y(0.14)} L1034 ${Y(-0.05)} Z`); piece(`M180 ${Y(0.66)} Q250 ${Y(0.48)} 330 ${Y(0.47)} Q470 ${Y(0.5)} 420 ${Y(0.68)} L360 ${Y(0.9)} L230 ${Y(0.9)} Z`); piece(`M700 ${Y(0.66)} Q760 ${Y(0.48)} 840 ${Y(0.47)} Q980 ${Y(0.5)} 930 ${Y(0.68)} L870 ${Y(0.9)} L750 ${Y(0.9)} Z`);
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, Y(0.93), W, 10); return texture(c);
}
export function hideSleeve() {
  const W = 1024, H = 2048, [c, g] = canvas(W, H), [d, e] = canvas(W, H), r = rng(47); g.fillStyle = '#0d0c0c'; g.fillRect(0, 0, W, H); e.fillStyle = 'rgb(0,150,0)'; e.fillRect(0, 0, W, H); smudge(g, W, H, 60, 210, 'rgba(0,0,0,.4)', 'rgba(150,146,142,.07)', 23);
  const fold = (x, y, L, tilt, sag, w, a) => { for (const ox of [-W, 0, W]) { const go = (k, dy, col, lw, ctx) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + ox - L / 2, y + dy); ctx.quadraticCurveTo(x + ox, y + dy + sag, x + ox + L / 2, y + dy + tilt); ctx.stroke(); }; g.filter = `blur(${w * 0.55}px)`; go(0, 0, `rgba(176,171,166,${a})`, w, g); go(0, w * 1.05, 'rgba(0,0,0,.85)', w * 0.8, g); g.filter = `blur(${w * 0.16}px)`; go(0, -w * 0.12, `rgba(205,200,194,${a * 0.7})`, w * 0.26, g); g.filter = 'none'; e.filter = `blur(${w * 0.6}px)`; go(0, 0, `rgba(0,112,0,${Math.min(0.8, a * 2.4)})`, w * 1.2, e); e.filter = 'none'; } };
  for (const [v, n, a] of [[0.1, 7, 0.16], [0.34, 11, 0.27], [0.46, 10, 0.24], [0.6, 11, 0.27], [0.69, 13, 0.32]]) for (let i = 0; i < n; i++) fold(r() * W, (1 - v + (r() - 0.5) * 0.1) * H, 130 + r() * 330, (r() - 0.5) * 150, (r() - 0.5) * 90, 9 + r() * 22, a * (0.5 + r() * 0.8));
  for (let i = 0; i < 9000; i++) { const x = r() * W, y = r() * H, a = r() * 6.28, L = 3 + r() * 8; g.strokeStyle = r() > 0.45 ? 'rgba(0,0,0,.4)' : 'rgba(170,166,162,.09)'; g.lineWidth = 0.8 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); }
  { const y = (x) => (1 - 0.235 + 0.018 * Math.cos((x / W) * 12.566)) * H, seam = (dy, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let x = -8; x <= W + 8; x += 8) g[x < 0 ? 'moveTo' : 'lineTo'](x, y(x) + dy); g.stroke(); }; seam(0, 13, 'rgba(0,0,0,.9)'); seam(-12, 6, 'rgba(170,165,160,.5)'); seam(26, 4, 'rgba(170,165,160,.4)'); } // the dropped shoulder's seam
  g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, W, H * 0.25); e.fillStyle = 'rgb(0,240,0)'; e.fillRect(0, 0, W, H * 0.25); g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(0, H * 0.25, W, 9); // v runs up the canvas: the cuff is at the top
  const m = texture(c), k = texture(d); k.colorSpace = THREE.NoColorSpace; return { map: m, rough: k };
}
export function hideShine() { // the jacket's body: leather above, wool at the hem
  const H = TOP_H, [c, g] = canvas(2048, H), r = rng(13), base = H * (1 - HEM.jacket); g.fillStyle = 'rgb(0,150,0)'; g.fillRect(0, 0, 2048, H); g.filter = 'blur(14px)'; for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(0,${r() > 0.5 ? 118 : 178},0,.5)`; g.beginPath(); g.ellipse(r() * 2048, r() * H, 14 + r() * 40, 50 + r() * 170, (r() - 0.5) * 0.7, 0, 7); g.fill(); } g.filter = 'none'; g.fillStyle = 'rgb(0,240,0)'; g.fillRect(0, base, 2048, H); const t = texture(c); t.colorSpace = THREE.NoColorSpace; return t;
}
export function clothTexture({ color, art, lines, check, collar, waffle, quilt, patch }, cut = 'tee') { // matching sleeves: v from the shoulder to the cuff
  if (lines || check) { const [c, g] = canvas(512, 2048); if (lines) pinstripes(g, 512, 2048, lines, 11); else plaid(g, 512, 2048, check, collar ? (check.kind ? 66 : 512 / 6) : check.kind ? 80 : 512 / 5, collar ? (check.kind ? 890 : 4096) : check.kind ? 200 : 168); smudge(g, 512, 2048, 14, 160, 'rgba(0,0,0,.14)', 'rgba(255,255,255,.05)', 6); speckle(g, 512, 2048, 6); return texture(c); }
  const [c, g] = canvas(512), pale = heavy(color) > 120;
  g.fillStyle = color; g.fillRect(0, 0, 512, 512);
  smudge(g, 512, 512, 16, 120, pale ? 'rgba(70,52,40,.06)' : 'rgba(0,0,0,.16)', pale ? 'rgba(255,252,242,.08)' : 'rgba(110,110,118,.04)', 6);
  if (art === 'heather') heather(g, 512, 512);
  if (patch && !collar) patchwork(g, 512, 512, 0.6);
  if (quilt && !collar) quilting(g, 512, 512, 512 / 7, 30, pale ? 0.6 : 1);
  if (art === 'waves' && !collar) waves(g, 512, 512, 330, false);
  if (art === 'halftone') halftone(g, 512, 512, 0.62);
  if (art === 'polo' && !collar) { g.strokeStyle = 'rgba(246,248,255,.86)'; g.lineWidth = 1.6; const dx = 512 / 14, dy = 512 / 26; for (let y = 0, k = 0; k < 26; y += dy, k++) for (let x = (k % 2) * dx / 2; x < 512; x += dx) for (const [u, v] of [[0, -5.4], [6.6, 0], [0, 5.4], [-6.6, 0]]) { g.beginPath(); g.moveTo(x + u * 0.35, y + v * 0.35); g.lineTo(x + u, y + v); g.stroke(); } }
  if (art === 'dots') dots(g, 512, 512, 512 / 6, 512 / 10, 10, 6.5);
  if (art === 'stripes') {
    g.fillStyle='#e6dfdb';
    for (const x of [118,134,374,390]) g.fillRect(x,0,5,512);
  }
  if (art === 'piping') {
    g.fillStyle='#efebdc'; g.fillRect(122,0,9,512); g.fillRect(0,438,512,6);
  }
  if (art === 'racer') {
    g.fillStyle = '#ad2639'; g.fillRect(0,82,512,58);
    g.fillStyle = '#e6e2d6'; g.fillRect(0,148,512,8);
  }
  const end = cut === 'tee' ? 0.5 : 0.765; sewn(g, 0, 512, 512 * (1 - end), !pale);
  speckle(g, 512, 512, 7);
  return texture(c);
}
// Trouser legs: u runs round the leg (0 the outer seam, 0.5 the inner, 0.75 the front), v is height, 0 to 1 m.
export function tippedCollar({ color, tip }) { // a knitted collar with two thin lines near its edge
  const [c, g] = canvas(512); g.fillStyle = color; g.fillRect(0, 0, 512, 512); for (let y = 0; y < 512; y += 3) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(0, y, 512, 1); } g.fillStyle = tip; for (const [y, h] of [[266, 13], [292, 11]]) { g.fillRect(0, y, 512, h); } speckle(g, 512, 512, 6); return texture(c);
}
export function fleeceTexture(color = '#85888d') { // heather sweatpants
  const W = 1024, H = 2048, [c, g] = canvas(W, H), r = rng(41), y = (m) => (1 - m) * H;
  g.fillStyle = color; g.fillRect(0, 0, W, H);
  smudge(g, W, H, 60, 260, 'rgba(40,42,48,.12)', 'rgba(240,240,244,.1)', 15);
  for (let i = 0; i < 15000; i++) { g.fillStyle = r() > 0.5 ? 'rgba(245,245,248,.15)' : 'rgba(30,31,38,.17)'; g.fillRect(r() * W, r() * H, 1.5, 3 + r() * 7); }
  for (const x of [0, W / 2, W]) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x - 2, 0, 4, H); g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(x - 9, 0, 18, H); }
  g.strokeStyle = 'rgba(20,20,26,.55)'; g.lineWidth = 5; g.beginPath(); g.moveTo(W * 0.9, y(0.925)); g.lineTo(W * 0.985, y(0.8)); g.stroke(); // pocket
  g.strokeStyle = 'rgba(20,20,26,.3)'; g.lineWidth = 2; g.beginPath(); g.moveTo(W * 0.875, y(0.925)); g.lineTo(W * 0.965, y(0.795)); g.stroke();
  sewn(g, 0, W, y(0.945), false); sewn(g, 0, W, y(0.1), false);
  speckle(g, W, H, 10); return texture(c);
}
export function boxerTexture({ color, check = 'rgba(235,240,250,.2)' }) { // checked cotton boxers
  const [c, g] = canvas(1024, 128); g.fillStyle = color; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = 'rgba(0,0,0,.2)'; for (let x = 0; x < 1024; x += 32) g.fillRect(x, 0, 14, 128); for (let y = 0; y < 128; y += 42) g.fillRect(0, y, 1024, 18);
  g.fillStyle = check; for (let x = 23; x < 1024; x += 32) g.fillRect(x, 0, 2, 128); for (let y = 30; y < 128; y += 42) g.fillRect(0, y, 1024, 3);
  speckle(g, 1024, 128, 8); return texture(c);
}
export function scarfTexture() { // black silk with a lattice of leafy crosses, drawn for this game
  const [c, g] = canvas(1024), S = 256; g.fillStyle = '#101013'; g.fillRect(0, 0, 1024, 1024); const leaf = (L, w) => { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w, -L * 0.3, w * 0.9, -L * 0.8, 0, -L); g.bezierCurveTo(-w * 0.9, -L * 0.8, -w, -L * 0.3, 0, 0); g.fill(); };
  for (let y = 0; y <= 4; y++) for (let x = 0; x <= 4; x++) for (const [ox, oy, k, turn] of [[0, 0, 1, 0], [S / 2, S / 2, 0.62, Math.PI / 4]]) { g.save(); g.translate(x * S + ox, y * S + oy); g.scale(k, k); g.rotate(turn); g.fillStyle = '#dcdde0'; for (let q = 0; q < 4; q++) { g.save(); g.rotate(q * Math.PI / 2); g.translate(0, -12); leaf(62, 17); for (const s of [-1, 1]) { g.save(); g.translate(0, -34); g.rotate(s * 0.95); leaf(38, 10); g.restore(); g.save(); g.translate(0, -58); g.rotate(s * 0.6); leaf(26, 8); g.restore(); } g.fillStyle = '#101013'; g.fillRect(-1.6, -54, 3.2, 48); g.fillStyle = '#dcdde0'; g.restore(); } g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill(); g.fillStyle = '#101013'; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); g.restore(); }
  g.strokeStyle = 'rgba(220,221,224,.55)'; g.lineWidth = 3; for (let i = -4; i < 9; i++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(i * S, 0); g.lineTo(i * S + s * 1024, 1024); g.stroke(); } speckle(g, 1024, 1024, 6); return texture(c);
}
// Stitch lines of a quilted jacket, soft and dark in the seam with light on the swell below it.
function quilting(g, W, H, step, off = 0, k = 1) { for (let y = off; y < H; y += step) { const q = g.createLinearGradient(0, y - step * 0.5, 0, y + step * 0.5); q.addColorStop(0, 'rgba(255,255,255,.05)'); q.addColorStop(0.44, `rgba(0,0,0,${0.12 * k})`); q.addColorStop(0.5, `rgba(0,0,0,${0.42 * k})`); q.addColorStop(0.56, `rgba(0,0,0,${0.08 * k})`); q.addColorStop(1, 'rgba(255,255,255,.05)'); g.fillStyle = q; g.fillRect(0, y - step * 0.5, W, step); } }
// Panels of worn cloth in near shades, sewn edge to edge.
function patchwork(g, W, H, k) { const r = rng(53), tones = ['#4b4a30', '#565438', '#3d3f2b', '#605a3d', '#45432f', '#6a6245'], w = 210 * k, h = 170 * k; for (let y = 0, j = 0; y < H; y += h, j++) for (let x = -w / 2 * (j % 2); x < W; x += w) { g.fillStyle = tones[Math.floor(r() * tones.length)]; g.fillRect(x, y, w + 1, h + 1); g.fillStyle = `rgba(0,0,0,${r() * 0.14})`; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(16,16,8,.65)'; g.lineWidth = 3.5 * k; g.strokeRect(x, y, w, h); g.setLineDash([7 * k, 5 * k]); g.strokeStyle = 'rgba(210,204,160,.3)'; g.lineWidth = 1.6 * k; g.strokeRect(x + 6 * k, y + 6 * k, w - 12 * k, h - 12 * k); g.setLineDash([]); } }
export function towelTexture([middle, edge]) { // a sweatband: loops of terry with coloured edges
  const [c, g] = canvas(256, 128), r = rng(3); g.fillStyle = middle; g.fillRect(0, 0, 256, 128); g.fillStyle = edge; g.fillRect(0, 0, 256, 36); g.fillRect(0, 92, 256, 36);
  for (let i = 0; i < 3000; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.16)'; g.fillRect(r() * 256, r() * 128, 2, 3); } return texture(c);
}
export function bandTexture({ band, color }) { // elastic waistband with a woven stripe
  const [c, g] = canvas(1024, 64); g.fillStyle = band; g.fillRect(0, 0, 1024, 64); g.fillStyle = color; g.fillRect(0, 13, 1024, 5); g.fillRect(0, 46, 1024, 5);
  g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, 0, 1024, 3); g.fillRect(0, 60, 1024, 4); speckle(g, 1024, 64, 8); return texture(c);
}

const WASH = { // cloth, worn colour, how worn, thread
  lined: ['#111113', '70,72,80', 0.16, '#17171a'], scribble: ['#34435c', '168,186,212', 0.66, '#a9793f'],
  dusty: ['#1d1c1c', '122,113,97', 0.44, '#7d766a'],
  stitched: ['#15161a', '92,94,104', 0.36, '#e9e6dc'], blue: ['#2b3a55', '150,172,204', 0.62, '#a9793f'], indigo: ['#1c2536', '104,124,158', 0.45, '#8f6a3c'], light: ['#5f7898', '204,216,230', 0.7, '#c09a62'],
  khaki: ['#b9a98c', '226,214,190', 0.42, '#9d8c6c'],
  ripped: ['#131417', '78,80,88', 0.4, '#2c2d33'], purple: ['#3d2552', '146,112,180', 0.36, '#6a4a86'], black: ['#17181c', '88,90,98', 0.42, '#3a3b42'], grey: ['#4b4f58', '168,172,180', 0.5, '#74777f'], sand: ['#a59a85', '222,214,196', 0.5, '#7d6e55'],
};
export function hideTexture() { // creased black leather trousers, cut like jeans
  const W = 1024, H = 2048, [c, g] = canvas(W, H), r = rng(67), y = (m) => (1 - m) * H; g.fillStyle = '#17171a'; g.fillRect(0, 0, W, H); smudge(g, W, H, 60, 190, 'rgba(0,0,0,.3)', 'rgba(150,152,165,.09)', 23);
  for (let i = 0; i < 5200; i++) { const a = r() * 6.28, L = 5 + r() * 15; let x = r() * W, v = r() * H; g.strokeStyle = r() > 0.4 ? 'rgba(0,0,0,.42)' : 'rgba(170,172,186,.13)'; g.lineWidth = 0.8 + r() * 1.3; g.beginPath(); g.moveTo(x, v); for (let k = 0; k < 3; k++) { x += Math.cos(a + (r() - 0.5) * 1.6) * L; v += Math.sin(a + (r() - 0.5) * 1.6) * L; g.lineTo(x, v); } g.stroke(); }
  for (const x of [2, W / 2, W - 2]) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x - 3, 0, 6, H); g.fillStyle = 'rgba(190,192,205,.14)'; g.fillRect(x + 4, 0, 5, H); }
  g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 5; for (const m of [0.945, 0.985, 0.42]) { g.beginPath(); g.moveTo(0, y(m)); g.lineTo(W, y(m)); g.stroke(); } g.beginPath(); g.moveTo(W * 0.86, y(0.945)); g.quadraticCurveTo(W * 0.885, y(0.865), W, y(0.85)); g.stroke(); g.beginPath(); g.moveTo(W * 0.6, y(0.945)); g.lineTo(W * 0.6, y(0.86)); g.quadraticCurveTo(W * 0.59, y(0.825), W * 0.51, y(0.815)); g.stroke();
  speckle(g, W, H, 7); return texture(c);
}
export function denimTexture(wash = 'blue') {
  const [base, worn, much, thread] = WASH[wash], W = 1024, H = 2048, [c, g] = canvas(W, H), r = rng(12), y = (m) => (1 - m) * H;
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  const fade = (u, m, rx, ry, a) => { g.save(); g.translate(u * W, y(m)); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); for (let i = 0; i <= 5; i++) q.addColorStop(i / 5, `rgba(${worn},${a * much * (0.5 + 0.5 * Math.cos(i / 5 * Math.PI))})`); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
  if (wash === 'dusty') { fade(0.75, 0.62, 150, 620, 0.75); fade(0.25, 0.6, 150, 560, 0.5); for (let i = 0; i < 9; i++) fade(r(), 0.05 + r() * 0.3, 60 + r() * 110, 14 + r() * 26, 0.6); }
  fade(0.75, 0.66, 250, 560, 1.15); fade(0.74, 0.42, 200, 330, 0.7); fade(0.25, 0.8, 210, 260, 0.75); fade(0.25, 0.36, 190, 380, 0.4); // thigh, knee, seat, calf
  smudge(g, W, H, 70, 150, 'rgba(8,10,16,.16)', `rgba(${worn},.12)`, 9);
  const line = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(...pts[0]); g.quadraticCurveTo(...pts[1], ...pts[2]); g.stroke(); };
  const crease = (u, m, len, tilt, sag, w, a) => { const x = u * W, Y = y(m), X = x + len, Z = Y - tilt; line([[x, Y], [(x + X) / 2, (Y + Z) / 2 + sag], [X, Z]], w, `rgba(${worn},${a})`); line([[x, Y + w * 0.95], [(x + X) / 2, (Y + Z) / 2 + sag + w * 0.95], [X, Z + w * 0.95]], w * 0.8, `rgba(8,10,18,${a * 0.8})`); };
  g.filter = 'blur(5px)';
  for (let i = 0; i < 7; i++) crease(0.55 + r() * 0.03, 0.83 - i * 0.017, 210 + r() * 130, 34 - i * 20, 10 + r() * 14, 9 + r() * 5, 0.34 * much); // whiskers
  for (let i = 0; i < 9; i++) crease(0.12 + r() * 0.05, 0.56 - i * 0.018, 170 + r() * 80, (r() - 0.5) * 60, 14 * (r() - 0.5), 8 + r() * 5, 0.26 * much); // behind the knee
  for (let i = 0; i < 46; i++) crease(r(), 0.06 + 0.27 * r() ** 1.4, 90 + r() * 200, (r() - 0.5) * 70, (r() - 0.5) * 50, 6 + r() * 7, (0.12 + r() * 0.2) * much); // stacked above the shoe
  g.filter = 'none';
  for (let i = 0; i < 6500; i++) { g.fillStyle = r() > 0.5 ? `rgba(${worn},.1)` : 'rgba(6,8,14,.13)'; g.fillRect(r() * W, r() * H, 1.4, 12 + r() * 90); } // slubs
  // Raised seams wear pale on top and dark beside.
  const seam = (x, y0, y1) => { g.fillStyle = 'rgba(5,7,12,.5)'; g.fillRect(x - 3, y0, 3, y1 - y0); g.fillStyle = `rgba(${worn},${0.35 * much})`; g.fillRect(x + 1, y0, 12, y1 - y0); for (let t = y0; t < y1; t += 26 + r() * 30) { g.fillStyle = `rgba(${worn},${0.5 * much * r()})`; g.fillRect(x + 1, t, 13, 8 + r() * 12); } };
  seam(4, 0, H); seam(W / 2, 0, H);
  const stitch = (path, w = 2.4) => { g.save(); g.setLineDash([9, 4.5]); g.strokeStyle = thread; g.lineWidth = w; g.stroke(path); g.restore(); }, P = (d) => new Path2D(d), px = (u) => u * W;
  for (const o of [16, 22]) { stitch(P(`M${W / 2 + o} 0V${H}`)); }
  // Back pocket, front pocket, fly, waistband.
  const pk = P(`M${px(0.13)} ${y(0.88)}H${px(0.37)}L${px(0.36)} ${y(0.755)}L${px(0.25)} ${y(0.73)}L${px(0.14)} ${y(0.755)}Z`); g.save(); g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 12; g.strokeStyle = 'rgba(5,7,12,.5)'; g.lineWidth = 4; g.stroke(pk); g.restore(); stitch(pk); stitch(P(`M${px(0.135)} ${y(0.862)}H${px(0.365)}`));
  for (const o of [0, 9]) stitch(P(`M${px(0.86)} ${y(0.945) + o}Q${px(0.885)} ${y(0.865) + o} ${px(0.998)} ${y(0.85) + o}`)); g.fillStyle = 'rgba(5,7,12,.42)'; g.fill(P(`M${px(0.868)} ${y(0.945)}Q${px(0.89)} ${y(0.872)} ${px(0.998)} ${y(0.86)}V${y(0.945)}Z`));
  for (const o of [0, 8]) stitch(P(`M${px(0.6) + o} ${y(0.945)}V${y(0.86)}Q${px(0.59) + o} ${y(0.825)} ${px(0.51)} ${y(0.815)}`));
  g.fillStyle = 'rgba(5,7,12,.45)'; g.fillRect(0, y(0.947), W, 5); stitch(P(`M0 ${y(0.943) - 14}H${W}`)); stitch(P(`M0 ${y(0.985)}H${W}`));
  for (const u of [0.02, 0.27, 0.68]) { g.fillStyle = base; g.fillRect(px(u), y(0.992), 22, 108); g.strokeStyle = 'rgba(5,7,12,.6)'; g.lineWidth = 2; g.strokeRect(px(u), y(0.992), 22, 108); }
  for (const [u, m] of [[0.862, 0.938], [0.985, 0.853]]) { g.fillStyle = '#8a6a44'; g.beginPath(); g.arc(px(u), y(m), 6, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(5,7,12,.4)'; g.fillRect(0, y(0.092), W, 4); stitch(P(`M0 ${y(0.088)}H${W}`)); // hem, roped and rubbed pale
  for (let x = 0; x < W; x += 20) { g.fillStyle = `rgba(${worn},${(0.2 + r() * 0.5) * much})`; g.beginPath(); g.ellipse(x, y(0.064), 13, 5, -0.7, 0, 7); g.fill(); }
  if (wash === 'lined' || wash === 'scribble') { const q = rng(58), ink = '#e9e8ee'; g.lineCap = g.lineJoin = 'round'; const loop = (x0, m0, m1, amp, w, seed) => { g.lineWidth = w; g.strokeStyle = ink; for (const o of [-W, 0, W]) { g.beginPath(); for (let i = 0; i <= 160; i++) { const t = i / 160, a = seed + t * 34; const x = x0 + o + amp * (Math.sin(a) * 0.8 + Math.sin(a * 0.37 + seed) * 0.9), Y = y(m0 + (m1 - m0) * t) + amp * 0.9 * Math.cos(a); g[i ? 'lineTo' : 'moveTo'](x, Y); } g.stroke(); } };
    if (wash === 'lined') { for (const [d, w] of [[-74, 9], [0, 11], [74, 9]]) for (const o of [0, W]) { g.strokeStyle = ink; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 60; i++) { const m = 0.94 - (i / 60) * 0.9; g[i ? 'lineTo' : 'moveTo'](o + d + 16 * Math.sin(m * 7 + d), y(m)); } g.stroke(); } loop(118, 0.46, 0.08, 34, 6, 1.4); loop(W - 118, 0.42, 0.1, 30, 6, 4.1); }
    else { g.globalAlpha = 0.92; loop(W * 0.76, 0.6, 0.42, 44, 6, 0.6); loop(W * 0.62, 0.34, 0.16, 36, 5, 3.3); loop(W * 0.9, 0.78, 0.66, 30, 5, 5.2); g.fillStyle = ink; for (const [u, m, R] of [[0.68, 0.7, 26], [0.86, 0.5, 20], [0.72, 0.24, 22]]) star(g, u * W, y(m), R, q()); g.globalAlpha = 1; } }
  if (wash === 'ripped') { const q = rng(97), rip = (u, m, rw, rh) => { g.save(); g.translate(u * W, y(m)); g.beginPath(); for (let i = 0; i <= 26; i++) { const a = (i / 26) * 6.283, d = 0.82 + q() * 0.3; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rw * d, Math.sin(a) * rh * d); } g.fillStyle = '#4e3528'; g.fill(); g.lineWidth = 5; g.strokeStyle = 'rgba(178,180,188,.55)'; g.stroke(); g.clip(); for (let i = 0; i < rh * 0.42; i++) { const v = (q() * 2 - 1) * rh; g.strokeStyle = `rgba(${205 + q() * 40},${205 + q() * 38},${205 + q() * 34},${0.45 + q() * 0.5})`; g.lineWidth = 1.2 + q() * 2; g.beginPath(); g.moveTo(-rw * 1.1, v); g.quadraticCurveTo(0, v + (q() - 0.2) * 22, rw * 1.1, v + (q() - 0.5) * 9); g.stroke(); } g.restore(); }; rip(0.74, 0.53, 92, 62); rip(0.77, 0.7, 60, 26); rip(0.71, 0.4, 46, 22); }
  speckle(g, W, H, 11);
  return texture(c);
}

export function shoeTexture({ color = 0xe9e6df, panel, stripe, sole = 0xe4e1da, lace = 0xe8e6e0 }, laces = false) { // the shoe's side, toe on the left
  const W = 1024, H = 384, [c, g] = canvas(W, H), r = rng(51), hex = (n) => '#' + n.toString(16).padStart(6, '0'), X = (z) => ((z * 4 + 0.8) / 1.3) * W, Y = (y) => H - ((y * 4) / 0.5) * H;
  const dark = heavy(hex(color)) < 90, path = (pts) => { const p = new Path2D(); p.moveTo(X(pts[0][0]), Y(pts[0][1])); for (const q of pts.slice(1)) q.length > 2 ? p.quadraticCurveTo(X(q[0]), Y(q[1]), X(q[2]), Y(q[3])) : p.lineTo(X(q[0]), Y(q[1])); return p; };
  g.fillStyle = hex(color); g.fillRect(0, 0, W, H);
  const tone = panel === undefined ? (dark ? 'rgba(255,255,255,.07)' : 'rgba(60,50,44,.13)') : hex(panel);
  const parts = [path([[-0.2, 0], [-0.2, 0.09], [-0.15, 0.09, -0.128, 0.03], [-0.12, 0]]), path([[0.045, 0], [0.06, 0.06, 0.05, 0.14], [0.13, 0.14], [0.13, 0]]), path([[-0.105, 0.066], [-0.07, 0.05, -0.02, 0.066], [0.01, 0.078, 0.03, 0.095], [0.02, 0.135], [-0.12, 0.135]])];
  for (const p of parts) { g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 9; g.shadowOffsetY = 3; g.fillStyle = tone; g.fill(p); g.restore(); }
  if (stripe !== undefined) { const p = path([[-0.09, 0.028], [-0.04, 0.03, 0.05, 0.07], [0.052, 0.082], [-0.03, 0.044, -0.085, 0.044]]); g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 6; g.fillStyle = hex(stripe); g.fill(p); g.restore(); parts.push(p); }
  g.setLineDash([7, 4]); g.lineWidth = 2; for (const p of parts) { g.save(); g.translate(0, 6); g.strokeStyle = dark ? 'rgba(230,230,235,.4)' : 'rgba(50,42,38,.4)'; g.stroke(p); g.restore(); } g.setLineDash([]);
  g.fillStyle = 'rgba(0,0,0,.4)'; for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) { g.beginPath(); g.arc(X(-0.112 + i * 0.0065), Y(0.05 - j * 0.008 + i * 0.001), 3.2, 0, 7); g.fill(); }
  if (laces) { g.fillStyle = hex(lace); g.fillRect(0, 0, W, Y(0.05)); }
  const edge = new Path2D(); edge.moveTo(0, H); for (const [z, y] of [[-0.21, 0.038], [-0.185, 0.0365], [-0.15, 0.0305], [-0.08, 0.0305], [-0.04, 0.0315], [0.05, 0.0355], [0.105, 0.0385], [0.14, 0.039]]) edge.lineTo(X(z), Y(y)); edge.lineTo(W, H); edge.closePath();
  g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 8; g.shadowOffsetY = -4; g.fillStyle = hex(sole); g.fill(edge); g.restore(); // rubber
  g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 2.5; for (const o of [9, 40]) { g.save(); g.translate(0, o); g.stroke(edge); g.restore(); } g.fillStyle = 'rgba(0,0,0,.22)'; for (let x = 0; x < W; x += 9) g.fillRect(x, Y(0.011), 4, H);
  smudge(g, W, H, 40, 90, 'rgba(40,34,30,.13)', 'rgba(255,255,255,.07)', 52); g.fillStyle = 'rgba(40,32,26,.12)'; g.fillRect(0, Y(0.018), W, H);
  for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(30,25,22,${0.1 * r()})`; g.lineWidth = 1 + r() * 2; const x = r() * W, y = Y(0.02 + r() * 0.03); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 70, y + (r() - 0.5) * 16); g.stroke(); }
  speckle(g, W, H, 8); const t = texture(c); t.repeat.set(1 / 1.3, 2); t.offset.set(0.8 / 1.3, 0); return t;
}
export function leatherTexture() { // scuffed white belt with punched holes
  const [c, g] = canvas(1024, 64), r = rng(8);
  g.fillStyle = '#d3d0c8'; g.fillRect(0, 0, 1024, 64);
  smudge(g, 1024, 64, 50, 40, 'rgba(70,60,50,.28)', 'rgba(255,255,255,.3)', 7);
  g.strokeStyle = 'rgba(80,72,62,.6)'; g.lineWidth = 2; g.setLineDash([7, 5]); g.strokeRect(-9, 7, 1050, 50);
  g.fillStyle = '#2a2622'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(690 - i * 26, 32, 4, 0, 7); g.fill(); }
  grain(g, 1024, 64, 20);
  return texture(c);
}

// Knit cap UVs wrap once, with the folded brim in the bottom third.
export function knitTexture(color, emblem) {
  const [c,g] = canvas(1024,512), r = rng(68);
  g.fillStyle = '#' + color.toString(16).padStart(6,'0');
  g.fillRect(0,0,1024,512);
  for (let x=0; x<1024; x+=4) {
    g.fillStyle='rgba(255,255,255,0.045)'; g.fillRect(x,0,1,512);
    g.fillStyle='rgba(0,0,0,0.32)'; g.fillRect(x+2,0,1,512);
  }
  if (emblem) {
    g.save(); g.translate(512,433);
    g.font = 'bold 39px Georgia, serif';
    g.textAlign='center'; g.fillStyle='#f0eee6';
    g.fillText('OVERTONIGHT',0,12,212);
    // Jagged white embroidery, drawn in pairs around the wordmark.
    for (const s of [-1,1]) for (let i=0;i<24;i++) {
      const x = (r()-0.5)*202, y = s*(8+r()*5);
      g.beginPath(); g.moveTo(x-3,y); g.lineTo(x+r()*20-10,y+s*(5+r()*29));
      g.lineTo(x+3,y); g.fill();
    }
    g.restore();
  }
  grain(g,1024,512,10);
  return texture(c);
}

// The tips of each strand fray into points.
export function hairTexture() {
  const [c, g] = canvas(256, 512), r = rng(31);
  g.fillStyle = 'rgb(205,205,205)'; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 420; i++) {
    const x = r() * 256, v = Math.floor(118 + r() * 137);
    g.strokeStyle = `rgba(${v},${v},${v},.55)`; g.lineWidth = 0.7 + r() * 2.2;
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (r() - 0.5) * 14, 170, x + (r() - 0.5) * 14, 340, x + (r() - 0.5) * 22, 512); g.stroke();
  }
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  for (let x = -4; x < 260;) { // cut gaps upward from the tip (canvas bottom)
    const w = 7 + r() * 24, h = 70 + r() * 260;
    g.beginPath(); g.moveTo(x, 513); g.lineTo(x + w / 2 + (r() - 0.5) * 4, 512 - h); g.lineTo(x + w, 513); g.fill(); x += w + r() * 9;
  }
  const t = texture(c, { repeat: false }); t.flipY = false; return t;
}

const curve = (g, p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2); g.lineTo(p[p.length - 2], p[p.length - 1]); g.stroke(); };
const ARM_VEINS = [{ w: 7, p: [330, 420, 352, 520, 338, 620, 372, 720, 360, 830, 384, 940] }, { w: 6, p: [430, 440, 418, 560, 446, 660, 420, 760, 400, 840, 384, 900] }, { w: 5, p: [338, 620, 300, 690, 312, 780, 286, 880] }, { w: 5, p: [120, 560, 150, 660, 128, 760, 160, 860, 150, 940] }, { w: 6, p: [360, 120, 344, 230, 356, 340, 330, 420] }];
let armBump = null;
export function armBumps() { // veins, tendons at the wrist and the soft lines of the muscles
  if (armBump) return armBump; const W = 256, H = 512, [, g] = canvas(W, H); g.fillStyle = '#808080'; g.fillRect(0, 0, W, H); g.scale(0.5, 0.5); g.lineCap = 'round';
  g.filter = 'blur(3px)'; for (const v of ARM_VEINS) { g.strokeStyle = 'rgba(255,255,255,.34)'; g.lineWidth = v.w; curve(g, v.p); }
  g.filter = 'blur(5px)'; g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 9; for (const x of [352, 384]) curve(g, [x - 14, 800, x, 860, x, 930, x, 970]);
  g.filter = 'blur(12px)'; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 16; for (const p of [[250, 470, 236, 600, 250, 740, 262, 860], [90, 470, 70, 600, 86, 740], [470, 460, 486, 600, 470, 760]]) curve(g, p); g.filter = 'none';
  const d = g.getImageData(0, 0, W, H).data, o = new Uint8Array(W * H * 4), at = (x, y) => d[(Math.min(H - 1, Math.max(0, y)) * W + ((x + W) % W)) * 4];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = 0.03 * Math.min(1, Math.max(0, (505 - y) / 60)), nx = -(at(x + 1, y) - at(x - 1, y)) * k, ny = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(nx, ny, 1), i = (y * W + x) * 4; o[i] = (nx / l * 0.5 + 0.5) * 255; o[i + 1] = (ny / l * 0.5 + 0.5) * 255; o[i + 2] = (0.5 / l + 0.5) * 255; o[i + 3] = 255; }
  const c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d'), im = q.createImageData(W, H); im.data.set(o); q.putImageData(im, 0, 0); armBump = texture(c); armBump.colorSpace = THREE.NoColorSpace; return armBump;
}
export function armTexture(side, look) { // u runs around the arm, v from shoulder to wrist
  const [c, g] = canvas(512, 1024), r = rng(21);
  g.fillStyle = look.paint.neck; g.fillRect(0, 0, 512, 1024);
  smudge(g, 512, 1024, 60, 90, 'rgba(150,90,75,.13)', 'rgba(255,235,220,.12)', 14);
  // The outside of the arm sees more sun, the elbow is rougher and redder, and veins show through on the inside.
  const sun = g.createLinearGradient(0, 0, 512, 0); for (const [at, k] of [[0, 0.1], [0.25, 0.16], [0.5, 0.02], [0.75, -0.07], [1, 0.1]]) sun.addColorStop(at, k > 0 ? `rgba(120,62,40,${k})` : `rgba(255,238,226,${-k})`); g.fillStyle = sun; g.fillRect(0, 0, 512, 960);
  smudge(g, 512, 1024, 150, 26, 'rgba(150,70,56,.07)', 'rgba(255,226,206,.07)', 7);
  g.save(); g.filter = 'blur(14px)'; g.fillStyle = 'rgba(170,70,52,.2)'; g.beginPath(); g.ellipse(200, 500, 58, 46, 0, 0, 7); g.fill(); g.restore();
  g.save(); g.filter = 'blur(2.2px)'; g.lineCap = 'round'; for (const v of ARM_VEINS) { g.strokeStyle = 'rgba(92,110,126,.1)'; g.lineWidth = v.w * 1.5; curve(g, v.p); } g.restore();
  g.lineCap = 'round'; for (let i = 0; i < 900; i++) { const x = (90 + r() * 260 + 512) % 512, y = 520 + r() * 400, l = 5 + r() * 9, a = 0.9 + r() * 0.6; g.strokeStyle = `rgba(60,38,28,${0.05 + r() * 0.1})`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.4, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } // fine hair
  for (let i = 0; i < 7; i++) { g.fillStyle = `rgba(86,44,32,${0.2 + r() * 0.35})`; g.beginPath(); g.arc(r() * 512, 120 + r() * 780, 1 + r() * 1.6, 0, 7); g.fill(); }
  const wrist = g.createLinearGradient(0, 850, 0, 1000); const tone = new THREE.Color(look.skin).getStyle(), clear = tone.replace('rgb(', 'rgba(').replace(')', ',0)'); wrist.addColorStop(0, clear); wrist.addColorStop(1, tone); g.save(); g.fillStyle = wrist; g.fillRect(0, 850, 512, 174); g.restore(); // meets the hand in one plain tone
  g.strokeStyle = 'rgba(38,48,54,.8)'; g.lineCap = 'round';
  if (!look.tattoos) { /* bare */ } else if (side === 'R') {
    // A tree beside the elbow: dense crown above, roots trailing down the forearm.
    const branch = (x, y, a, len, w) => {
      if (len < 6) return;
      const X = x + Math.cos(a) * len, Y = y + Math.sin(a) * len;
      g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke();
      for (const s of [-1, 1]) branch(X, Y, a + s * (0.2 + r() * 0.5), len * 0.77, w * 0.76);
    };
    g.save(); g.filter = 'blur(6px)'; g.fillStyle = 'rgba(38,48,54,.4)'; g.beginPath(); g.ellipse(200, 432, 40, 40, 0, 0, 7); g.fill(); g.restore();
    branch(200, 512, -Math.PI / 2, 30, 8); branch(192, 500, -1.9, 22, 5); branch(208, 500, -1.2, 22, 5);
    for (const a of [1.2, 1.57, 1.95]) branch(200, 508, a, 27, 5);
    // small lettering across the outside of the wrist
    g.lineWidth = 3.2;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(142 + i * 12, 950); for (let k = 0; k < 4; k++) g.lineTo(142 + i * 12 + r() * 9, 932 + r() * 20); g.stroke(); }
  } else { g.lineWidth = 4; g.beginPath(); g.moveTo(130, 968); g.quadraticCurveTo(256, 980, 385, 962); g.stroke(); } // thin line across the wrist
  grain(g, 512, 1024, 14);
  return texture(c); // v runs negative down the arm, so this one has to wrap
}

export function lips(x, LIPS) { // smooth curve through the table, or null outside the mouth
  if (x >= LIPS.at(-1)[0]) return null;
  let i = 0; while (x > LIPS[i + 1][0]) i++;
  const b = LIPS[i], c = LIPS[i + 1], a = LIPS[i - 1] ?? [-c[0], ...c.slice(1)], d = LIPS[i + 2] ?? c, h = c[0] - b[0], t = (x - b[0]) / h;
  const at = (k) => {
    const m0 = ((c[k] - a[k]) / (c[0] - a[0])) * h, m1 = ((d[k] - b[k]) / (d[0] - b[0])) * h;
    return (2 * t ** 3 - 3 * t * t + 1) * b[k] + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * c[k] + (t ** 3 - t * t) * m1;
  };
  return { top: at(1), line: at(2), bottom: at(3) };
}

// Planes of the face in colour: sockets, the sides of the nose, under the cheekbones and lips, set against warmer cheeks and a lit forehead.
function modelling(g, P, half, up, wide, r, soft = 0) {
  const old = 1 - 0.75 * soft, eye = 1 - 0.4 * soft, flush = P.flush ?? 1, lx = P.lit ?? 1, sock = P.socket ?? 1; // creases and hollows fade on a young face
  const n = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16), base = [0, 1, 2].map((i) => n(P.base, i)), part = (x, y, rx, ry, col, a, rot = 0) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); for (let i = 0; i <= 6; i++) q.addColorStop(i / 6, `rgba(${col},${a * (0.5 + 0.5 * Math.cos((i / 6) * Math.PI))})`); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
  const dark = base.map((v, i) => Math.round(v * (heavy(P.base) < 110 ? [0.6, 0.48, 0.42] : [0.5, 0.36, 0.32])[i])).join(), rich = heavy(P.base) < 110, warm = base.map((v, i) => Math.round(v * (rich ? [0.98, 0.8, 0.75] : [0.98, 0.7, 0.64])[i])).join(), lit = base.map((v, i) => Math.min(255, Math.round(v * [1.16, 1.15, 1.13][i] + 8))).join(), cool = base.map((v, i) => Math.round(v * (rich ? [0.9, 0.85, 0.82] : [0.74, 0.72, 0.74])[i])).join();
  part(0, 5, 5, 2.6, lit, 0.3 * lx); part(0, -1.4, 0.42, 2.6, lit, 0.42 * lx); part(0, -8.9, 1.1, 0.7, lit, 0.3 * lx); part(0, -5.1, 0.24, 0.45, dark, 0.2); // forehead, bridge, chin, the groove above the lip
  for (const s of [-1, 1]) {
    part(s * 1.45, 1.05, 0.85, 1.1, dark, 0.34 * eye * sock); part(s * 3.3, 1.35, 1.9, 0.5, dark, 0.24 * eye * sock, s * -0.05); part(s * 3.2, -0.72, 1.6, 0.34, dark, 0.2 * old, s * 0.12); part(s * 3.3, -1.25, 1.5, 0.4, lit, 0.22 * lx, s * 0.12); // socket, crease, under the eye
    part(s * (0.95 * wide), -1.9, 0.42, 2, dark, 0.2, s * 0.12); part(s * 1.75 * wide, -3.75 + up, 0.5, 0.75, dark, 0.3); part(s * 2.5, -4.9, 0.4, 1.5, dark, 0.18 * old, s * 0.5); // sides of the nose, its wings, the smile line
    part(s * 4.6, -2.3, 1.7, 0.9, lit, 0.3 * lx, s * 0.3); part(s * 4.1, -3.2, 1.9, 1.5, warm, 0.3 * flush); part(s * 5.4, -5.2, 1.5, 2.7, dark, 0.09 * old, s * -0.42); part(s * 6.6, 3, 1.3, 3, dark, 0.2); // cheekbone, blood in the cheek, the hollow, temple
    part(s * (half + 0.1), -6.7, 0.5, 0.6, dark, 0.22 * old); part(s * 3.4, -9.6, 2.2, 1.0, cool, 0.12 * old, s * 0.4);
  }
  part(0, -3.5 + up, 1, 0.75, warm, 0.32 * flush); part(0, -8.0, 1.5, 0.42, dark, 0.26); part(0, 8.2, 7, 1.8, dark, 0.24); // tip of the nose, under the lip, the shade of the hair
  for (let i = 0; i < 260; i++) part((r() * 2 - 1) * 5.9, r() * 20 - 11, 0.12 + r() * 0.5, 0.12 + r() * 0.45, r() > 0.45 ? warm : cool, 0.1 * (0.35 + 0.65 * flush)); // mottling
  for (let i = 0; i < 9000; i++) { const x = (r() * 2 - 1) * 5.9, y = r() * 19 - 11; g.fillStyle = `rgba(${dark},${0.05 + r() * 0.1})`; g.beginPath(); g.arc(x, y, 0.012 + r() * 0.018, 0, 7); g.fill(); } // pores
}

// Painted in centimetres: x -10..10, y -13..13, origin at the middle of the face.
// The sculpt does most of the shading; this adds colour, soft creases, brows, lashes and lips.
export const QUILT = 0.092; // one row of a puffer, in metres
const lerp2 = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
export function faceTexture(look) {
  const P = look.paint, LIPS = look.face.lips, half = LIPS.at(-1)[0], up = look.face.nose.lift * 100, wide = look.face.nose.width;
  const N = 2048, [c, g] = canvas(N), r = rng(17);
  g.fillStyle = P.base; g.fillRect(0, 0, N, N);
  g.translate(N / 2, N / 2); g.scale(N / 20, -N / 26); g.lineCap = 'round';
  const skin3 = [1, 3, 5].map((i) => parseInt(P.base.slice(i, i + 2), 16)), deep = THREE.MathUtils.smoothstep(150 - heavy(P.base), 0, 60), own = new Set(Object.values(P)); // the fixed tints were mixed for lighter skin: on deeper skin they follow it
  const blob = (x, y, rx, ry, col, rot = 0) => {
    if (deep && !own.has(col)) { const v = col.split(',').map(Number); col = [...v.slice(0, 3).map((q, i) => Math.round(q * (1 - deep + deep * skin3[i] / [208, 166, 141][i]))), v[3]].join(); }
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 1), a = +col.match(/[\d.]+$/)[0], rgb = col.replace(/,[^,]+$/, '');
    for (let i = 0; i <= 6; i++) q.addColorStop(i / 6, `rgba(${rgb},${a * (0.5 + 0.5 * Math.cos((i / 6) * Math.PI))})`);
    g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore();
  };
  for (let i = 0; i < 420; i++) blob(r() * 18 - 9, r() * 24 - 12, 0.25 + r() * 1.1, 0.25 + r() * 0.9, r() > 0.5 ? '178,108,90,0.07' : '255,236,220,0.08');
  blob(0, -2.9, 1.9, 1.1, `196,116,98,${0.3 * (P.flush ?? 1)}`); blob(0, -3.45 + up, 0.6 * wide, 0.42, P.shine);
  blob(0, -8.8, 2, 1.0, '214,140,120,0.14');
  blob(0, -4.4 + up, 1.5 * wide, 0.42, P.under);
  blob(0, -7.85, 1.5, 0.35, '140,84,72,0.2');
  if (look.tattoos) blob(0, -11.6, 8, 1.4, '95,58,48,0.45');
  for (const s of [-1, 1]) {
    blob(s * 4.6, -2.6, 2.6, 2, `205,118,100,${0.14 * (P.flush ?? 1)}`);
    const young = look.face.soft ?? 0; blob(s * 1.3, 0.9, 0.9, 1.5, `105,60,52,${(P.socket ?? 1) * (0.5 - 0.18 * young) * (0.4 + 0.6 * (P.flush ?? 1))}`);
    blob(s * 3.15, 0.75, 2.4, 1.35, `${(P.flush ?? 1) < 0.5 ? '96,68,54' : '96,54,48'},${(P.socket ?? 1) * (0.62 - 0.2 * young) * (0.45 + 0.55 * (P.flush ?? 1))}`);
    blob(s * 3.0, -0.75, 1.9, 0.5, `150,94,88,${0.28 - 0.2 * young}`, s * 0.1);
    blob(s * 0.95 * wide, -4.18 + up, 0.42 * wide, 0.14, '64,26,20,1', s * -0.2);
    blob(s * 1.88 * wide, -3.6 + up, 0.2, 0.6, '150,88,74,0.35');
    blob(s * 6.8, -6.5, 1.6, 4, '130,82,68,0.14', s * -0.25);
    g.save(); g.scale(s, 1); // one eye, x growing outward
    g.save();
    if (P.eyeWidth) {
      g.translate(3.15*(1-P.eyeWidth),0.18);
      g.scale(P.eyeWidth,P.eyeHeight);
    } else if (look.piercings) {
      // Keep the inner and outer corners inside the eyeball.
      g.translate(0.68,0.18);
      g.scale(0.79,1.04);
    }
    const almond = P.eyes === 'almond', top = almond ? (P.heavy ? `M1.62 -.02 C2.05 ${0.3 - 0.13 * P.heavy} 2.6 ${0.5 - 0.24 * P.heavy} 3.2 ${0.5 - 0.23 * P.heavy} C3.95 ${0.5 - 0.23 * P.heavy} 4.5 ${0.36 - 0.12 * P.heavy} 4.86 .14` : 'M1.66 .02 C2.05 .3 2.62 .5 3.25 .5 C3.95 .5 4.45 .36 4.8 .2') : 'M1.75 .22 C2.2 .56 3.0 .74 3.65 .66 C4.15 .58 4.5 .36 4.66 .1', H = P.heavy ?? 0, lid = new Path2D(top + (almond ? ' C4.4 -.02 3.8 -.17 3.15 -.18 C2.5 -.18 2.0 -.1 1.66 .02Z' : ' C4.1 -.1 3.5 -.16 2.95 -.12 C2.4 -.07 2.0 .06 1.75 .22Z'));
    if (almond) { blob(3.25, 0.62, 2, 0.34, '92,58,44,0.5'); blob(3.2, -0.42, 1.7, 0.26, '120,80,64,0.28'); }
    g.strokeStyle = 'rgba(160,88,80,.7)'; g.lineWidth = 0.13; g.stroke(lid);
    g.save(); g.translate(0, 0.05); g.strokeStyle = '#23130f'; g.lineWidth = 0.19; g.stroke(new Path2D(top)); g.restore();
    for (let i = 0; i < 26; i++) { // lashes
      const t = i / 25, x = 2.1 + t * 2.6, y = almond ? 0.32 + Math.sin(t * 2.6 + 0.35) * 0.2 - t * 0.12 : 0.5 + Math.sin(t * 2.5 + 0.25) * 0.2 - t * 0.34;
      g.strokeStyle = 'rgba(30,17,13,.6)'; g.lineWidth = 0.035; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.06 + t * 0.16, y + 0.2 + r() * 0.08); g.stroke();
    }
    if (H) { blob(3.3, 0.5, 1.75, 0.2, P.shine.replace(/[\d.]+$/, '0.4')); blob(3.25, -0.62, 1.6, 0.34, `92,58,50,${0.38 * H}`); }
    g.strokeStyle = 'rgba(110,62,54,.6)'; g.lineWidth = 0.1 + 0.04 * H; g.stroke(new Path2D(almond ? 'M1.9 .34 C2.5 .7 3.8 .82 4.95 .42' : 'M1.95 .62 C2.6 .98 3.7 1.08 4.75 .5')); // lid fold
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill(lid); g.globalCompositeOperation = 'source-over';
    g.restore();
    if (!P.brows) blob(3.3, 1.98, 2.3, 0.5, '110,76,56,0.55');
    if (P.brows) { // a full brow: dense short hairs that fan from the bridge and lie flat towards the end
      const B = P.brows; blob(2.9, B.y + 0.08, 2.2, 0.36, `${P.brow},0.3`, 0.02);
      for (let i = 0; i < 1500; i++) { const q = r(), x = (B.from ?? 1.12) + q * B.long, mid = B.y + B.arch * Math.sin(Math.min(1, q * 1.35) * Math.PI * 0.62) - (B.drop ?? 0.42 * B.arch) * Math.max(0, q - 0.6) * 4, half2 = B.thick * (0.72 + 0.28 * Math.sin(Math.min(1, q * 2.4) * 1.57)) * (1 - 0.62 * Math.max(0, (q - 0.5) / 0.5) ** 1.8), y = mid + (r() + r() - 1) * half2; if (B.nick === s && q > 0.79 && q < 0.835) continue;
        if (B.soft && r() > smooth(q, -0.04, 0.16) * (1 - 0.75 * smooth(q, 0.72, 1)) * (1 - 0.45 * Math.abs((y - mid) / half2) ** 2)) continue; const lean = lerp2(1.25, -0.22, Math.min(1, q * 1.7)) + (y < mid ? 0.25 : -0.15), L = 0.26 + r() * 0.2; g.strokeStyle = `rgba(${P.brow[0] + r() * 16},${P.brow[1] + r() * 12},${P.brow[2] + r() * 10},${0.34 + r() * 0.36})`; g.lineWidth = 0.02 + r() * 0.02; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(lean) * L * 0.6, y + Math.sin(lean) * L * 0.5, x + Math.cos(lean * 0.6) * L, y + Math.sin(lean * 0.6) * L); g.stroke(); }
    } else for (let i = 0; i < 420; i++) { // soft, low, nearly straight brow
      const t = r(), thick = 0.72 * P.browWidth * Math.sin(Math.min(1, t * 1.5 + 0.35) * 1.57) * (1 - t * 0.72), x = 1.35 + t * 3.9;
      const y = 1.62 + Math.sin(t * 2.5) * (look.piercings ? 0.58 : 0.26) - t * 0.08 + (r() - 0.5) * thick;
      g.strokeStyle = `rgba(${P.brow[0] + r() * 34},${P.brow[1] + r() * 24},${P.brow[2] + r() * 20},.4)`; g.lineWidth = 0.025 + r() * 0.025;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.2 + t * 0.12, y + 0.17 - t * 0.25); g.stroke();
    }
    g.restore();
  }
  // Mouth: no outline. Colour is close to the skin and fades out at the edges.
  const trace = (a, b) => {
    const p = new Path2D(), xs = Array.from({ length: 61 }, (_, i) => (i / 30 - 1) * (half - 0.01));
    xs.forEach((x, i) => p[i ? 'lineTo' : 'moveTo'](x, lips(Math.abs(x), LIPS)[a]));
    if (b) { xs.reverse().forEach((x) => p.lineTo(x, lips(Math.abs(x), LIPS)[b])); p.closePath(); }
    return p;
  };
  g.save(); g.filter = 'blur(7px)';
  g.fillStyle = P.lipTop; g.fill(trace('top', 'line')); g.fillStyle = P.lipLow; g.fill(trace('line', 'bottom'));
  g.filter = 'none'; g.save(); g.clip(trace('top', 'bottom'));
  for (const s of [-1, 1]) { blob(s * 1.5, -6.2, 0.8, 0.35, '120,68,60,0.4'); blob(s * 1.5, -6.85, 0.55, 0.5, '165,98,90,0.35'); }
  for (const s of [-1, 1]) { blob(s * 2.0, -6.2, 0.75, 0.3, P.lipEnd); blob(s * 1.75, -6.85, 0.5, 0.42, P.lipEndLow); }
  blob(0, -6.44, 1.8, 0.13, '130,56,56,0.3'); blob(0, -6.9, 1.05, 0.26, '246,182,186,0.45');
  for (let i = 0; i < 70; i++) { const x = (r() - 0.5) * 3.2; g.strokeStyle = r() > 0.5 ? 'rgba(150,76,74,.06)' : 'rgba(250,206,200,.07)'; g.lineWidth = 0.02 + r() * 0.02; g.beginPath(); g.moveTo(x, -6.55); g.lineTo(x * 1.05, -6.8 - r() * 0.35); g.stroke(); }
  g.restore();
  g.filter = 'blur(2.5px)'; g.strokeStyle = 'rgba(84,32,30,.9)'; g.lineWidth = 0.085; g.stroke(trace('line'));
  for (const s of [-1, 1]) blob(s * (half + 0.03), -6.46, 0.24, 0.13, '96,54,42,0.55');
  blob(0, -7.6, 1.0, 0.13, '110,60,46,0.5'); // shadow tucked under the lower lip
  if (look.lipStud) blob(-1.37, -7.37, 0.17, 0.17, '70,36,28,0.7'); // around the lip stud
  g.restore();
  if (look.mole) { g.fillStyle = 'rgba(70,42,34,.85)'; g.beginPath(); g.arc(...look.mole, 0.07, 0, 7); g.fill(); }
  if (P.planes) { const J2 = look.face.jaw, edge = (x) => { let i = 1; while (i < J2.length - 1 && J2[i][0] * 100 < x) i++; const [a, b] = [J2[i - 1], J2[i]]; return (a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (x / 100 - a[0]) / (b[0] - a[0])))) * 100; }, k = P.planes, dk = P.base.match(/[0-9a-f]{2}/g).map((h, i) => Math.round(parseInt(h, 16) * [0.5, 0.38, 0.32][i])).join();
    for (const s of [-1, 1]) { blob(s * 5.9, -4.4, 1.9, 3.4, `${dk},${0.42 * k}`, s * -0.3); blob(s * 6.4, 2.4, 1.7, 3.6, `${dk},${0.34 * k}`); blob(s * 4.4, -5.2, 1.5, 1.7, `${dk},${0.2 * k}`, s * -0.5); for (let i = 0; i <= 44; i++) { const x = (i / 44) * 6.6; blob(s * x, edge(x) - 0.12, 0.75, 0.62, `${dk},${0.26 * k}`); } } blob(0, -8.05, 1.5, 0.4, `${dk},${0.3 * k}`); }
  for (const [x, y, q = 0.06] of look.moles ?? []) { blob(x, y, q * 2.1, q * 2, '74,42,32,0.5'); g.fillStyle = 'rgba(62,34,27,.82)'; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }
  if (look.freckles) {
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(140,84,64,${0.08 + r() * 0.2})`; g.beginPath(); g.arc((r() - 0.5) * 11, -4.5 + r() * 5, 0.02 + r() * 0.03, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(84,48,40,.8)'; g.beginPath(); g.arc(-3.9, -4.6, 0.075, 0, 7); g.fill();
  }
  if (!look.tattoos) modelling(g, P, half, up, wide, r, look.face.soft); // light and dark planes, warmer and cooler skin
  if (look.facialHair === 'trimmed') { // a thin moustache parted in the middle, a patch under the lip, and stubble that thickens towards the chin: only fine dark hairs
    const J2 = look.face.jaw, edge = (x) => { let i = 1; while (i < J2.length - 1 && J2[i][0] * 100 < x) i++; const [a, b] = [J2[i - 1], J2[i]], q = Math.min(1, Math.max(0, (x / 100 - a[0]) / (b[0] - a[0]))); return (a[1] + (b[1] - a[1]) * q) * 100; };
    const hair = (x, y, turn, len, a, w = 0.02) => { const bend = (r() - 0.5) * 0.7; g.strokeStyle = `rgba(${26 + r() * 22},${19 + r() * 16},${16 + r() * 12},${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(turn) * len * 0.5, y + Math.sin(turn) * len * 0.5, x + Math.cos(turn + bend) * len, y + Math.sin(turn + bend) * len); g.stroke(); };
    blob(0, -9.6, 2.8, 1.2, '70,54,46,0.3'); for (const s of [-1, 1]) { blob(s * 1.35, -5.6, 1.25, 0.26, '104,80,66,0.2', s * -0.14); blob(s * 4, -8, 1.9, 1.5, '92,74,62,0.16', s * 0.7); }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 520; i++) { // sparse, close along the upper lip, thinning to nothing at both ends
        const q = r(), x = 0.16 + q * 2.45, lip = lips(Math.min(x, half - 0.02), LIPS)?.top ?? LIPS.at(-1)[1], full2 = Math.sin(Math.min(1, q * 1.7 + 0.18) * 1.57) * (1 - smooth(q, 0.72, 1)), rise = 0.1 + r() * (0.24 + 0.14 * full2) + 0.16 * (1 - Math.min(1, x)) - 0.42 * smooth(x, 2.0, 2.6); if (r() > 0.25 + 0.75 * full2) continue;
        hair(s * x, lip + rise + 0.06, -1.57 + s * (0.3 + q * 0.6 + (r() - 0.5) * 0.7), 0.08 + r() * 0.1, 0.14 + r() * 0.27, 0.011 + r() * 0.008); }
      for (let i = 0; i < 3400; i++) { const x = 1.2 + r() * 4.5, q = (x - 1.2) / 4.5, up2 = r() ** (1.5 + q) * (1.7 + 2.2 * q), y = edge(x) + 0.05 + up2; hair(s * x, y, -1.57 + s * (0.25 + (r() - 0.5) * 0.7), 0.06 + r() * 0.07, (0.5 - 0.26 * q) * (1 - 0.55 * up2 / (1.7 + 2.2 * q)), 0.016); }
    }
    for (let i = 0; i < 130; i++) { const y = r(); hair((r() + r() - 1) * (0.62 - 0.2 * y), -7.95 - y * 1.1, -1.57 + (r() - 0.5) * 0.7, 0.1 + r() * 0.08, 0.34); }
    for (let i = 0; i < 1900; i++) { const x = (r() + r() - 1) * 2.7; hair(x, edge(Math.abs(x)) + 0.02 + r() ** 1.4 * (1.55 - 0.2 * Math.abs(x)), -1.57 + x * 0.16 + (r() - 0.5) * 0.6, 0.11 + r() * 0.1, 0.36 + r() * 0.3); }
  } else if (look.facialHair === 'strap') { // a thin moustache parted under the nose, a patch under the lip, and a close beard that runs along the jaw into the sideburns
    const J2 = look.face.jaw, edge = (x) => { let i = 1; while (i < J2.length - 1 && J2[i][0] * 100 < x) i++; const [a, b] = [J2[i - 1], J2[i]], q = Math.min(1, Math.max(0, (x / 100 - a[0]) / (b[0] - a[0]))); return (a[1] + (b[1] - a[1]) * q) * 100; };
    const hair = (x, y, turn, len, a, w = 0.02) => { const bend = (r() - 0.5) * 1.5; g.strokeStyle = `rgba(${12 + r() * 14},${8 + r() * 10},${7 + r() * 8},${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(turn) * len * 0.5, y + Math.sin(turn) * len * 0.5, x + Math.cos(turn + bend) * len, y + Math.sin(turn + bend) * len); g.stroke(); };
    for (let i = 0; i <= 50; i++) for (const s of [-1, 1]) { const x = (i / 50) * 6.1, k = x < 2.4 ? 1 : 1 - 0.55 * smooth(x, 2.4, 5.8); blob(s * x, edge(x) + lerp2(0.62, 0.42, smooth(x, 1, 4)), 0.62, lerp2(1.05, 0.72, smooth(x, 1, 4)), `16,11,10,${(x < 2.7 ? 0.28 : 0.17) * k}`); blob(s * x, edge(x) - 0.75, 0.7, 0.9, `16,11,10,${0.13 * k}`); }
    for (const s of [-1, 1]) { blob(s * 1.5, -5.5, 1.1, 0.24, '16,11,10,0.24', s * -0.2); blob(s * 6.95, -3.4, 0.5, 3, '16,11,10,0.2'); }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 780; i++) { const q = r(), x = 0.3 + q * 2.55, lip = lips(Math.min(x, half - 0.02), LIPS)?.top ?? LIPS.at(-1)[1], full2 = smooth(q, 0, 0.3) * (1 - 0.6 * smooth(q, 0.7, 1)), y = lip + 0.16 + r() * (0.12 + 0.2 * full2) + 0.12 * (1 - Math.min(1, x)) - 0.6 * smooth(x, 2.2, 2.9); if (r() > 0.12 + 0.88 * full2) continue; hair(s * x, y, -1.57 + s * (0.3 + q * 0.7 + (r() - 0.5) * 0.8), 0.09 + r() * 0.1, 0.3 + r() * 0.35, 0.013 + r() * 0.01); }
      for (let i = 0; i < 5200; i++) { const x = 1 + r() * 5.2, q = (x - 1) / 5.2, up2 = r() ** 1.35 * lerp2(1.75, 1.15, smooth(q, 0, 0.5)), y = edge(x) - (r() < 0.25 ? r() * 1.4 : 0.1) + up2; hair(s * x, y, -1.57 + s * (0.25 + (r() - 0.5) * 0.9), 0.06 + r() * 0.08, (0.55 - 0.36 * q) * (1 - 0.6 * up2 / 1.8) * smooth(y - edge(x), -1.5, 0.35 + 0.5 * q), 0.016 + r() * 0.008); }
      for (let i = 0; i < 1500; i++) { const q = r(); const w = Math.sqrt(r()); hair(s * (6.55 + w * 0.8 - 0.45 * q), -0.6 - q * 6, -1.57 + (r() - 0.5) * 0.8, 0.05 + r() * 0.06, (0.12 + r() * 0.3) * w, 0.016); }
      for (let i = 0; i < 90; i++) { const q = r(); hair(s * (2.55 + r() * 0.42), -6.3 - q * 2, -1.57 + (r() - 0.5) * 0.7, 0.1, 0.16 + r() * 0.16, 0.014); }
    }
    for (let i = 0; i < 260; i++) { const q = r(); hair((r() + r() - 1) * (0.75 - 0.2 * q), -8.0 - q * 0.9, -1.57 + (r() - 0.5) * 0.9, 0.1 + r() * 0.08, 0.4, 0.016); }
    for (let i = 0; i < 3400; i++) { const x = (r() + r() - 1) * 2.7; hair(x, edge(Math.abs(x)) - 0.1 + r() ** 1.3 * (1.85 - 0.18 * Math.abs(x)), -1.57 + x * 0.16 + (r() - 0.5) * 0.9, 0.09 + r() * 0.1, 0.42 + r() * 0.32, 0.018); }
  } else if (look.facialHair === 'thin' || look.facialHair === 'goatee') {
    const full = look.facialHair === 'goatee'; // a first moustache and a few hairs on the chin, each one drawn, thick at the root and fine at the tip
    const h = full ? [46, 30, 24] : [92, 56, 40], hair = (x, y, turn, len, a) => { const bow = (r() - 0.5) * 0.5; let px = x, py = y; for (let k = 0; k < 4; k++) { const q = turn + bow * k * 0.3, nx = px + Math.cos(q) * len / 4, ny = py + Math.sin(q) * len / 4; g.strokeStyle = `rgba(${h[0] * 0.8 + r() * 14},${h[1] * 0.8 + r() * 10},${h[2] * 0.8 + r() * 8},${a})`; g.lineWidth = 0.026 * (1 - k * 0.2); g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke(); px = nx; py = ny; } };
    for (const s of [-1, 1]) blob(s * 1.25, -5.5, 1.35, 0.34, full ? '74,48,38,0.4' : '132,84,64,0.24', s * -0.17);
    for (let i = 0; i < (full ? 760 : 330); i++) { const s = r() > 0.5 ? 1 : -1, t = r() ** 1.25, x = (full ? 0.05 : 0.2) + t * 2.1, y = (full ? -5.56 - x * x * 0.055 : -5.36 - x * x * 0.085) + (r() + r() - 1) * (0.26 - 0.12 * t); hair(s * x, y, -1.57 + s * (0.35 + t * 0.55 + (r() - 0.5) * 0.4), 0.13 + r() * 0.1, 0.2 + r() * 0.26); }
    for (let i = 0; i < (full ? 160 : 30); i++) hair((r() - 0.5) * 0.7, -7.98 - r() * 0.3, -1.57 + (r() - 0.5) * 0.6, 0.12, 0.28); for (let i = 0; i < (full ? 900 : 80); i++) { const x = (r() + r() - 1) * (full ? 2.2 : 1.7); hair(x, -9.5 - r() * 0.75 + x * x * 0.1, -1.57 + (r() - 0.5) * 0.8, 0.16 + r() * 0.1, 0.24); }
    if (full) { // a chin beard, stubble along the jaw, a line down from the moustache
      blob(0, -9.7, 2.3, 1.1, '66,44,36,0.5'); for (const s of [-1, 1]) { blob(s * 4.2, -8.6, 2.6, 1.1, '86,60,50,0.26', s * 0.55); for (let i = 0; i < 90; i++) hair(s * (2.35 + r() * 0.35), -6.3 - r() * 2.4, -1.57 + s * (r() - 0.5), 0.13, 0.26); for (let i = 0; i < 1000; i++) { const q = r(); hair(s * (1.6 + q * 3.9), -10 + q * q * 3.4 + r() * 1.1, -1.57 + (r() - 0.5) * 0.7, 0.1, 0.3 * (1 - 0.85 * q)); } }
      for (let i = 0; i < 500; i++) { const x = (r() + r() - 1) * 2; hair(x, -8.7 - r() * 1.7, -1.57 + x * 0.2 + (r() - 0.5) * 0.6, 0.22, 0.42); }
    }
  } else if (look.facialHair === 'droop') { // a soft moustache, thin under the nose, thicker towards its ends and hanging past the corners of the mouth
    for (const s of [-1, 1]) { blob(s * 1.55, -5.55, 1.15, 0.28, '70,46,38,0.2', s * -0.24); blob(s * 2.45, -6.2, 0.32, 0.55, '70,46,38,0.18', s * 0.12); }
    for (const s of [-1, 1]) for (let i = 0; i < 430; i++) {
      const q = r() ** 0.75, x = 0.22 + q * 2.42, lip = lips(Math.min(x, half - 0.02), LIPS)?.top ?? LIPS.at(-1)[1], full = 0.3 + 0.7 * smooth(q, 0.15, 0.6), y = lip + 0.12 + r() * (0.16 + 0.26 * full) - 0.5 * smooth(q, 0.82, 1) * r(); if (r() > full) continue;
      const turn = -1.57 + s * (0.28 + 0.55 * (1 - q) + (r() - 0.5) * 0.5), L = 0.13 + r() * 0.13; g.strokeStyle = `rgba(${28 + r() * 16},${19 + r() * 11},${15 + r() * 8},${0.14 + r() * 0.26})`; g.lineWidth = 0.011 + r() * 0.011; g.beginPath(); g.moveTo(s * x, y); g.quadraticCurveTo(s * x + Math.cos(turn) * L * 0.5, y + Math.sin(turn) * L * 0.5, s * x + Math.cos(turn - s * 0.3) * L, y + Math.sin(turn - s * 0.3) * L); g.stroke();
    }
    for (const s of [-1, 1]) for (let i = 0; i < 70; i++) { const q = r(), x = half + 0.05 + r() * 0.3 - 0.12 * q, y = -6.1 - q * 0.75, L = 0.12 + r() * 0.08; g.strokeStyle = `rgba(34,22,17,${(0.42 - 0.34 * q) * (0.5 + r() * 0.5)})`; g.lineWidth = 0.018; g.beginPath(); g.moveTo(s * x, y); g.lineTo(s * x + (r() - 0.5) * 0.05, y - L); g.stroke(); }
    for (let i = 0; i < 46; i++) { const x = (r() + r() - 1) * 0.55, y = -8.0 - r() * 0.4; g.strokeStyle = `rgba(40,26,20,${0.1 + r() * 0.18})`; g.lineWidth = 0.016; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 0.1); g.stroke(); }
  } else if (look.facialHair === 'light') { // a soft moustache, a little on the chin, along the jaw and in front of the ears
    const hairs = (n, at, a, len, turn) => { for (let i = 0; i < n; i++) { const [x, y] = at(), q = turn(x) + (r() - 0.5) * 0.7, l = len * (0.5 + r()); g.strokeStyle = `rgba(34,22,17,${a * (0.4 + r() * 0.6)})`; g.lineWidth = 0.018 + r() * 0.014; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(q) * l, y + Math.sin(q) * l); g.stroke(); } }, sign = () => (r() > 0.5 ? 1 : -1);
    for (const s of [-1, 1]) { blob(s * 1.45, -5.5, 1.3, 0.3, '58,36,28,0.36', s * -0.2); blob(s * 6.5, -3.4, 0.6, 2.6, '46,30,24,0.14'); }
    hairs(520, () => { const x = (0.25 + r() * 2.2) * sign(); return [x, -5.32 - Math.abs(x) * 0.17 + (r() - 0.5) * 0.36]; }, 0.4, 0.14, (x) => (x > 0 ? -0.75 : -2.4));
    hairs(40, () => [(r() - 0.5) * 0.7, -7.95 - r() * 0.35], 0.3, 0.1, () => -1.57);
    hairs(420, () => { const x = (r() + r() - 1) * 2.1; return [x, -9.5 - r() * 1.0 + x * x * 0.12]; }, 0.3, 0.16, () => -1.57);
    hairs(420, () => { const t = r(); return [sign() * (1.7 + t * 4.3), -10.1 + t * t * 3.6 + r() * 0.5]; }, 0.24, 0.13, () => -1.57);
    hairs(260, () => [sign() * (6.2 + r() * 0.8), -1.4 - r() * 3.6], 0.34, 0.14, () => -1.57);
    for (let i = 0; i < 26; i++) { const x = sign() * (3.4 + r() * 2.6), y = -3 - r() * 3.6; blob(x, y, 0.07 + r() * 0.08, 0.07 + r() * 0.07, '142,76,60,0.3'); } // small marks on the cheeks
  } else if (look.facialHair) { // thin moustache, a patch under the lip, light sideburns and jaw stubble
    const hairs = (n, at, a, len, turn) => { for (let i = 0; i < n; i++) { const [x, y] = at(), q = turn(x) + (r() - 0.5) * 0.7, l = len * (0.5 + r()); g.strokeStyle = `rgba(30,20,16,${a * (0.4 + r() * 0.6)})`; g.lineWidth = 0.018 + r() * 0.014; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(q) * l, y + Math.sin(q) * l); g.stroke(); } };
    const down = (x) => (x > 0 ? -0.75 : -2.4);
    for (const s of [-1, 1]) { blob(s * 1.35, -5.6, 1.35, 0.26, '58,36,28,0.4', s * -0.16); blob(s * 2.75, -6.3, 0.22, 0.6, '58,36,28,0.2'); blob(s * 6.7, -2.2, 0.6, 4, '40,26,20,0.16'); }
    hairs(420, () => { const x = (0.15 + r() * 2.5) * (r() > 0.5 ? 1 : -1); return [x, -5.38 - Math.abs(x) * 0.17 + (r() - 0.5) * 0.34]; }, 0.3, 0.12, down);
    hairs(70, () => [(r() - 0.5) * 0.9, -7.95 - r() * 0.45], 0.25, 0.11, () => -1.57);
    hairs(420, () => { const t = r(), s = r() > 0.5 ? 1 : -1; return [s * (6.3 - t * t * 3.4 + (r() - 0.5) * 0.9), -2.5 - t * 6.3 + (r() - 0.5) * 0.8]; }, 0.2, 0.12, () => -1.57);
    hairs(200, () => [(r() - 0.5) * 3.4, -9.7 - r() * 0.8], 0.26, 0.13, () => -1.57);
    hairs(700, () => { const t = r(), s = r() > 0.5 ? 1 : -1; return [s * (1.4 + t * 4.7), -10.1 + t * t * 3.6 + r() * 0.55]; }, 0.3, 0.12, () => -1.57); // along the jaw's edge
  }
  g.setTransform(1, 0, 0, 1, 0, 0); grain(g, N, N, 12);
  const t = texture(c, { repeat: false }); t.anisotropy = 8; return t;
}

// Neck skin: black line-work over soft grey shading, then the jaw's shadow, a U that hangs lowest under the chin.
// u = 0.75 is the front. Drawn at 1024 x 512.
export function wordInk(word) { // a short word in broken letters, tattooed
  const [c, g] = canvas(512, 256); g.clearRect(0, 0, 512, 256); g.fillStyle = g.strokeStyle = 'rgba(30,32,42,.84)'; g.font = '700 132px "Old English Text MT", "UnifrakturCook", "Times New Roman", serif'; g.textAlign = 'center'; const L = [...word], step = 430 / L.length; L.forEach((ch, i) => { const x = 256 + (i - (L.length - 1) / 2) * step, y = 160 + 6 * Math.sin(i * 1.9); g.save(); g.translate(x, y); g.scale(Math.min(1, step / 92), 1.12); g.fillText(ch, 0, 0); g.beginPath(); g.moveTo(-22, 8); g.lineTo(0, 30); g.lineTo(20, 8); g.closePath(); g.fill(); g.lineWidth = 5; g.beginPath(); g.moveTo(-34, -78); g.quadraticCurveTo(-20, -104, 6, -96); g.stroke(); g.restore(); }); return texture(c, { repeat: false });
}
export function neckTexture(look) {
  const [c, g] = canvas(1024, 512), r = rng(8), INK = 'rgba(24,24,30,.86)';
  g.fillStyle = look.paint.neck; g.fillRect(0, 0, 1024, 512);
  const line = (d, w = 3.2) => { g.lineWidth = w; g.stroke(new Path2D(d)); };
  const smoke = (x, y, rx, ry, a) => { g.save(); g.filter = 'blur(7px)'; g.fillStyle = `rgba(44,46,54,${a})`; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(x + (r() - 0.5) * rx, y + (r() - 0.5) * ry, rx * (0.25 + r() * 0.3), ry * (0.25 + r() * 0.3), r() * 3, 0, 7); g.fill(); } g.restore(); };
  if (look.facialHair === 'strap') { // the beard thins out under the jaw instead of stopping at it
    g.save(); g.filter = 'blur(16px)'; g.fillStyle = 'rgba(14,10,9,.42)'; g.beginPath(); g.ellipse(768, 96, 190, 62, 0, 0, 7); g.fill(); g.restore(); g.lineCap = 'round'; for (let i = 0; i < 4200; i++) { const x = 768 + (r() - 0.5) * 430, y = 60 + r() * 165, d = (1 - ((y - 60) / 165)) ** 1.2 * (1 - (Math.abs(x - 768) / 215) ** 2); if (r() > d) continue; g.strokeStyle = `rgba(${14 + r() * 12},${10 + r() * 8},9,${0.25 + r() * 0.35})`; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y + 3 + r() * 5); g.stroke(); }
  }
  g.lineCap = g.lineJoin = 'round';
  const curl = (x, y, q, turns, dir, w) => { g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, a = dir * t * turns * 6.28 + x, R = q * (1 - t * 0.9); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * R, y + Math.sin(a) * R); } g.stroke(); };
  const creature = (n) => { // a spiked, wobbling body packed with curls, hatching and scribble
    smoke(0, 6, 52, 40, 0.5); smoke(-14, 14, 26, 20, 0.45);
    g.lineWidth = 3.4; g.beginPath();
    for (let i = 0; i <= n; i++) { const a = (i / n) * 6.283, q = (i % n) % 2 ? 26 + r() * 8 : 38 + r() * 16; g[i ? 'quadraticCurveTo' : 'moveTo'](...(i ? [Math.cos(a - 0.18) * 30, Math.sin(a - 0.18) * 26] : []), Math.cos(a) * q, Math.sin(a) * q * 0.85); }
    g.stroke();
    curl(-10, -4, 15, 1.6, 1, 2.8); curl(13, 6, 11, 1.4, -1, 2.6); curl(2, 17, 8, 1.2, 1, 2.4);
    for (let i = 0; i < 12; i++) { const x = -24 + i * 4; g.lineWidth = 1.7; g.beginPath(); g.moveTo(x, 12 + r() * 6); g.lineTo(x + 5, 22 + r() * 8); g.stroke(); }
    g.lineWidth = 2.6; g.beginPath(); g.moveTo(8, -14); for (let i = 0; i < 16; i++) g.lineTo(8 + (r() - 0.5) * 22, -14 + (r() - 0.5) * 14); g.stroke();
  };
  const wing = () => {
    smoke(0, 8, 60, 26, 0.45);
    line('M-48 14 C-30 -28 10 -40 48 -30 C36 -24 34 -16 40 -10 C28 -10 22 -2 26 6 C14 4 8 12 10 20 C-4 14 -10 22 -10 30 C-22 20 -36 24 -48 14Z'); line('M-38 12 C-20 -10 6 -24 34 -26', 2); line('M-26 16 C-12 2 6 -8 24 -10', 2); line('M-14 20 C-6 10 2 4 12 4', 2);
  };
  const snake = () => {
    smoke(4, 0, 46, 46, 0.5);
    line('M-30 36 C-52 10 -34 -18 -6 -14 C18 -10 18 18 -2 18 C-18 18 -18 0 -4 0', 4); line('M-20 42 C-2 50 34 38 34 4 C34 -26 8 -40 -10 -40 C-24 -40 -30 -48 -22 -54 C-12 -60 2 -54 4 -46', 4); line('M4 -46 L14 -50 M4 -46 L13 -42', 2);
    for (let i = 0; i < 22; i++) { const a = -1.5 + i * 0.13; line(`M${Math.cos(a) * 32 + 2} ${Math.sin(a) * 38 + 2} l${-Math.cos(a) * 9} ${-Math.sin(a) * 7}`, 1.8); }
  };
  const thorns = () => { smoke(0, 0, 36, 36, 0.6); let d = ''; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, q = i % 2 ? 9 : i % 4 ? 22 : 38; d += `${i ? 'L' : 'M'}${Math.cos(a) * q} ${Math.sin(a) * q} `; } line(d + 'Z', 2.8); g.beginPath(); g.arc(0, 0, 5, 0, 7); g.fill(); };
  g.strokeStyle = g.fillStyle = INK;
  if (look.tattoos) for (let i = 0; i < 26; i++) smoke(70 + r() * 884, 130 + r() * 140, 34, 20, 0.2 + r() * 0.18); // loose shading between the pieces
  // [piece, x, y, size, turn]; x 768 is the throat.
  if (look.tattoos) for (const [m, x, y, k, a] of [[creature, 588, 166, 0.82, -0.2], [snake, 660, 214, 0.72, 0.3], [wing, 600, 240, 0.62, 0.2], [thorns, 706, 252, 0.42, 0.2], [wing, 736, 240, 0.5, -0.3], [creature, 790, 250, 0.5, 0.4], [snake, 838, 222, 0.55, -0.3], [thorns, 846, 176, 0.34, 0], [wing, 872, 250, -0.6, 0.2], [creature, 938, 160, 0.85, 0.1], [snake, 930, 234, 0.6, 0.8], [thorns, 984, 226, 0.5, 0], [thorns, 548, 226, 0.55, 0.3], [snake, 506, 170, 0.85, 0.4], [wing, 448, 232, 0.8, 0], [creature, 420, 150, 0.85, 0.2], [snake, 340, 200, 0.9, -0.3], [creature, 250, 170, 0.9, 1], [wing, 170, 220, 0.8, 0.3], [snake, 90, 170, 0.85, 0], [creature, 40, 235, 0.55, 0.5], [thorns, 300, 250, 0.5, 0], [thorns, 130, 140, 0.5, 0]]) {
    g.save(); g.translate(x, y); g.rotate(a); g.scale(k, Math.abs(k)); g.fillStyle = INK; m(15); g.restore();
  }
  g.filter = look.tattoos ? 'blur(10px)' : 'blur(38px)'; g.fillStyle = look.tattoos ? 'rgba(70,38,30,.5)' : 'rgba(84,46,36,.42)';
  g.beginPath(); g.moveTo(-40, -40); g.lineTo(-40, 120);
  g.bezierCurveTo(400, 120, 500, 128, 580, 160); g.bezierCurveTo(660, 196, 690, 262, 768, 262); g.bezierCurveTo(846, 262, 876, 196, 956, 160); g.quadraticCurveTo(990, 132, 1024, 120); g.lineTo(1064, 120); g.lineTo(1064, -40); g.fill();
  g.filter = 'none'; grain(g, 1024, 512, 10);
  const t = texture(c, { repeat: false }); t.anisotropy = 8; return t;
}

// The hand's own skin map with a small tattoo on the back of it. Repainted once the skin has loaded.
const INKS = {
  clef(g) { g.lineWidth = 5.5; g.beginPath(); g.moveTo(-4, 62); g.bezierCurveTo(-26, 66, -24, 40, -8, 44); g.moveTo(-4, 62); g.bezierCurveTo(16, 58, 4, 10, -2, -30); g.bezierCurveTo(-8, -66, 14, -84, 16, -60); g.bezierCurveTo(18, -34, -34, -18, -30, 14); g.bezierCurveTo(-26, 40, 28, 40, 28, 12); g.bezierCurveTo(28, -10, -4, -10, -6, 8); g.bezierCurveTo(-6, 20, 4, 22, 8, 18); g.stroke(); },
  star(g) { g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 44, 0, 7); g.stroke(); g.beginPath(); for (let i = 0; i <= 5; i++) { const a = -1.57 + i * 2.513; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 42, Math.sin(a) * 42); } g.stroke(); },
};
export function handSkin(ink, source) {
  const [c, g] = canvas(1024), t = texture(c, { repeat: true }), paint = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(source.image, 0, 0, 1024, 1024); g.translate(612, 590); g.rotate(0.12); g.strokeStyle = 'rgba(30,34,44,.78)'; g.lineCap = g.lineJoin = 'round'; INKS[ink](g); t.needsUpdate = true; };
  g.fillStyle = '#c2c2c2'; g.fillRect(0, 0, 1024, 1024); t.anisotropy = 4; if (source.ready) paint(); else source.wait.push(paint); return t;
}
// A hand-drawn star in a circle on the back of the right hand, on a clear ground. Laid out for the palm's sphere mapping; units are centimetres.
export function handInkTexture() {
  const [c, g] = canvas(1024, 1024);
  g.clearRect(0, 0, 1024, 1024); g.translate(512, 490); g.scale(31.3, 79.5); g.lineCap = g.lineJoin = 'round'; g.rotate(0.15);
  g.strokeStyle = 'rgba(34,48,52,.85)'; g.lineWidth = 0.17;
  g.beginPath(); g.ellipse(0, 0, 1.45, 1.38, 0.3, 0, 7); g.stroke();
  g.beginPath(); for (let i = 0; i <= 5; i++) { const a = -1.6 + ((i * 2) % 5) * 1.2566; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 1.4, Math.sin(a) * 1.34); } g.stroke();
  return texture(c, { repeat: false });
}

export function eyeTexture([inner, mid, outer]) { // the eyeball seen straight on
  const [c, g] = canvas(256), r = rng(2);
  g.fillStyle = '#cfc4bc'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#20221f'; g.beginPath(); g.arc(128, 128, 62, 0, 7); g.fill();
  const q = g.createRadialGradient(128, 128, 18, 128, 128, 58); q.addColorStop(0, inner); q.addColorStop(0.45, mid); q.addColorStop(1, outer);
  g.fillStyle = q; g.beginPath(); g.arc(128, 128, 57, 0, 7); g.fill();
  for (let i = 0; i < 90; i++) { const a = r() * 6.28; g.strokeStyle = r() > 0.5 ? (heavy(inner) < 45 ? 'rgba(120,78,50,.22)' : 'rgba(170,180,165,.2)') : 'rgba(10,14,14,.28)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(128 + Math.cos(a) * 24, 128 + Math.sin(a) * 24); g.lineTo(128 + Math.cos(a) * 54, 128 + Math.sin(a) * 54); g.stroke(); }
  g.fillStyle = '#070707'; g.beginPath(); g.arc(128, 128, 25, 0, 7); g.fill();
  const lid = g.createLinearGradient(0, 40, 0, 120); lid.addColorStop(0, 'rgba(20,10,8,.95)'); lid.addColorStop(1, 'rgba(20,10,8,0)'); // shade under the upper lid
  g.fillStyle = lid; g.fillRect(0, 0, 256, 120);
  g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(144, 106, 6, 0, 7); g.fill();
  return texture(c, { repeat: false });
}

export function snakeTexture() { // cream skin with dark-edged scales
  const [c, g] = canvas(256), img = g.createImageData(256, 256), r = rng(9), n = 8;
  const pts = Array.from({ length: n * n }, () => [0.5 + (r() - 0.5) * 0.7, 0.5 + (r() - 0.5) * 0.7]);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const X = (x / 256) * n, Y = (y / 256) * n, ix = Math.floor(X), iy = Math.floor(Y); let a = 9, b = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = pts[((iy + j + n) % n) * n + ((ix + i + n) % n)], d = Math.hypot(ix + i + p[0] - X, iy + j + p[1] - Y);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    const e = Math.min(1, (b - a) / 0.16) ** 2, o = (y * 256 + x) * 4;
    [[62, 150], [55, 142], [46, 126]].forEach(([d, l], k) => { img.data[o + k] = d + (l - d) * e - a * 30; }); img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); grain(g, 256, 256, 20);
  return texture(c);
}

export function floorTexture() { // stained, cracked concrete
  const [c, g] = canvas(1024), r = rng(3);
  g.fillStyle = '#5d5f5c'; g.fillRect(0, 0, 1024, 1024);
  smudge(g, 1024, 1024, 130, 200, 'rgba(18,20,18,.3)', 'rgba(150,150,140,.13)', 4);
  g.strokeStyle = 'rgba(12,12,12,.7)';
  for (let i = 0; i < 9; i++) {
    let x = r() * 1024, y = r() * 1024, a = r() * 6; g.lineWidth = 1 + r() * 1.5; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 14; k++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * 26; y += Math.sin(a) * 26; g.lineTo(x, y); } g.stroke();
  }
  g.lineWidth = 5; g.strokeRect(0, 0, 1024, 1024);
  grain(g, 1024, 1024, 34);
  return texture(c);
}

export function brickTexture() { // painted block: dark dado below, faded green above
  const [c, g] = canvas(1024), r = rng(5), rows = 16;
  g.fillStyle = '#1d2422'; g.fillRect(0, 0, 1024, 1024);
  for (let y = 0; y < rows; y++) for (let x = -1; x < 8; x++) {
    const k = 0.82 + r() * 0.3, base = y > 10 ? [40, 58, 56] : [92, 106, 98];
    g.fillStyle = `rgb(${base.map((v) => v * k).join()})`;
    g.fillRect(x * 128 + (y & 1) * 64 + 3, y * 64 + 3, 122, 58);
    g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x * 128 + (y & 1) * 64 + 3, y * 64 + 3, 122, 4);
  }
  smudge(g, 1024, 1024, 100, 170, 'rgba(10,12,10,.2)', 'rgba(150,145,120,.1)', 9);
  for (let i = 0; i < 40; i++) { const x = r() * 1024, y = r() * 700, h = 60 + r() * 260, q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, 'rgba(15,12,8,.35)'); q.addColorStop(1, 'rgba(15,12,8,0)'); g.fillStyle = q; g.fillRect(x, y, 3 + r() * 10, h); }
  grain(g, 1024, 1024, 26);
  return texture(c);
}

export function crateTexture() {
  const [c, g] = canvas(512), r = rng(6);
  const plank = (x, y, w, h) => {
    const k = 0.8 + r() * 0.35; g.fillStyle = `rgb(${[134, 102, 68].map((v) => v * k).join()})`; g.fillRect(x, y, w, h);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(40,24,12,${0.1 + r() * 0.25})`; g.lineWidth = 1 + r() * 2; g.beginPath();
      if (w > h) { const Y = y + r() * h; g.moveTo(x, Y); g.bezierCurveTo(x + w / 3, Y + r() * 10 - 5, x + w * 0.66, Y + r() * 10 - 5, x + w, Y); }
      else { const X = x + r() * w; g.moveTo(X, y); g.bezierCurveTo(X + r() * 10 - 5, y + h / 3, X + r() * 10 - 5, y + h * 0.66, X, y + h); } g.stroke(); }
    g.restore(); g.strokeStyle = 'rgba(15,9,5,.85)'; g.lineWidth = 4; g.strokeRect(x, y, w, h);
  };
  for (let i = 0; i < 5; i++) plank(0, i * 102.4, 512, 102.4);
  plank(0, 0, 62, 512); plank(450, 0, 62, 512); plank(62, 0, 388, 58); plank(62, 454, 388, 58);
  g.fillStyle = '#26211c'; for (const x of [31, 481]) for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x, 30 + i * 90, 5, 0, 7); g.fill(); }
  smudge(g, 512, 512, 40, 130, 'rgba(12,8,4,.35)', 'rgba(190,160,110,.1)', 11);
  grain(g, 512, 512, 26);
  return texture(c);
}
