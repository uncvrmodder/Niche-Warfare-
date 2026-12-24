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
  return [c, c.getContext('2d')];
}

function texture(c, { repeat = true, color = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Tiling snakeskin: jittered cells, stretched sideways. shade(edge, id) -> [r,g,b]
function scales(size, cols, rows, jitter, seed, shade) {
  const [c, g] = canvas(size), img = g.createImageData(size, size), rand = rng(seed);
  const pts = Array.from({ length: cols * rows }, () => [
    0.5 + (rand() - 0.5) * jitter, 0.5 + (rand() - 0.5) * jitter, rand()]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const fy = (y / size) * rows, fx = (x / size) * cols;
    const iy = Math.floor(fy), ix = Math.floor(fx);
    let a = 9, b = 9, id = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 1; dx++) {
      const ry = iy + dy, rx = ix + dx;
      const p = pts[((ry + rows) % rows) * cols + ((rx + cols) % cols)];
      const off = (ry & 1) * 0.5;
      const d = Math.hypot(rx + p[0] + off - fx, ry + p[1] - fy);
      if (d < a) { b = a; a = d; id = p[2]; } else if (d < b) b = d;
    }
    const col = shade(b - a, id), i = (y * size + x) * 4;
    img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const step = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export const shirtTexture = () => texture(scales(512, 10, 12, 0.75, 4, (e, id) => {
  const pale = [226, 212, 240], mid = [196, 172, 219], line = [150, 122, 178];
  // pale gap, dark outline, then a softly shaded middle
  const outline = step(0.06, 0.13, e) * (1 - step(0.2, 0.3, e));
  return mix(mix(pale, mid, step(0.3, 0.7, e) * (0.35 + id * 0.6)), line, outline * 0.75);
}));

export const pantsTexture = () => texture(scales(512, 8, 24, 0.22, 9, (e, id) =>
  mix([112, 121, 126], mix([190, 197, 199], [240, 243, 240], id), step(0.01, 0.16, e))));

export const pantsBump = () => texture(scales(512, 8, 24, 0.22, 9, (e) => {
  const v = 255 * step(0, 0.45, e); return [v, v, v];
}), { color: false });

export function canvasTexture() { // tan woven canvas with a plain diamond motif
  const [c, g] = canvas(256);
  g.fillStyle = '#b39a6c'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#a58b5e';
  for (let i = 0; i < 256; i += 4) { g.fillRect(i, 0, 1.5, 256); g.fillRect(0, i, 256, 1.5); }
  g.strokeStyle = '#75572f'; g.lineWidth = 5;
  for (let y = 0; y <= 4; y++) for (let x = 0; x <= 4; x++) {
    const X = x * 64 + (y & 1) * 32, Y = y * 64;
    g.beginPath(); g.moveTo(X, Y - 14); g.lineTo(X + 14, Y); g.lineTo(X, Y + 14); g.lineTo(X - 14, Y); g.closePath(); g.stroke();
  }
  return texture(c);
}

export function armTexture() { // u runs around the arm, v from shoulder to wrist
  const [c, g] = canvas(512, 1024), r = rng(21);
  g.fillStyle = '#e3bda6'; g.fillRect(0, 0, 512, 1024);
  g.strokeStyle = 'rgba(38,48,54,.82)'; g.lineCap = 'round';
  const branch = (x, y, a, len, w) => {
    if (len < 7) return;
    const X = x + Math.cos(a) * len, Y = y + Math.sin(a) * len;
    g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke();
    branch(X, Y, a + 0.2 + r() * 0.5, len * 0.78, w * 0.75);
    branch(X, Y, a - 0.2 - r() * 0.5, len * 0.78, w * 0.75);
  };
  branch(256, 560, -Math.PI / 2, 46, 9);
  return texture(c, { repeat: false });
}

// Painted in centimetres: x -10..10, y -13..13, origin at the middle of the face.
export function faceTexture() {
  const [c, g] = canvas(1024);
  g.fillStyle = '#e6c0aa'; g.fillRect(0, 0, 1024, 1024);
  g.translate(512, 512); g.scale(51.2, -39.385);
  const blob = (x, y, rx, ry, col) => {
    g.save(); g.translate(x, y); g.scale(rx, ry);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    q.addColorStop(0, `rgba(${col})`); q.addColorStop(1, `rgba(${col.replace(/[\d.]+$/, '0')})`);
    g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore();
  };
  blob(0, -2.6, 1.6, 1.2, '205,130,110,0.35');
  blob(0, -7.2, 2.4, 0.9, '165,105,88,0.35');
  for (const s of [-1, 1]) {
    blob(s * 4.6, -2.6, 2.6, 2.2, '215,135,115,0.28');
    blob(s * 3.1, 0.6, 2.3, 1.7, '150,95,85,0.42');
    blob(s * 5.8, -5, 1.8, 3.5, '160,110,92,0.3');
    blob(s * 0.75, -3.25, 0.42, 0.28, '90,45,38,0.8');
    g.save(); g.scale(s, 1); // draw one eye, x growing outward
    const lid = new Path2D('M1.75 .22 C2.2 .85 3.6 1.2 4.5 .55 C4 -.02 2.6 -.3 1.75 .22Z');
    g.fillStyle = '#e9e2dc'; g.fill(lid);
    g.save(); g.clip(lid);
    g.fillStyle = '#46545a'; g.beginPath(); g.arc(3.12, 0.42, 0.62, 0, 7); g.fill();
    g.fillStyle = '#8fa3a6'; g.beginPath(); g.arc(3.12, 0.4, 0.5, 0, 7); g.fill();
    g.fillStyle = '#101214'; g.beginPath(); g.arc(3.12, 0.42, 0.24, 0, 7); g.fill();
    blob(3.1, 1.05, 1.8, 0.62, '40,25,22,0.85');
    g.restore();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(3.12 + s * 0.17, 0.58, 0.09, 0, 7); g.fill();
    g.lineCap = 'round';
    g.strokeStyle = '#3a2823'; g.lineWidth = 0.17; g.stroke(new Path2D('M1.75 .22 C2.2 .85 3.6 1.2 4.62 .5'));
    g.strokeStyle = 'rgba(120,75,65,.6)'; g.lineWidth = 0.08; g.stroke(new Path2D('M4.5 .5 C4 -.02 2.6 -.3 1.75 .22'));
    g.stroke(new Path2D('M1.9 .75 C2.6 1.4 3.8 1.5 4.6 .95'));
    g.fillStyle = 'rgba(74,52,42,.88)';
    g.fill(new Path2D('M1.4 1.5 C2.6 1.75 3.8 2.05 5.2 1.6 C4 2.55 2.5 2.4 1.35 2.1Z'));
    g.restore();
  }
  g.fillStyle = '#cf9788';
  g.save(); g.translate(0, -0.55); g.scale(0.92, 0.9);
  g.fill(new Path2D('M-2.35 -5.55 C-1.5 -5.1 -.7 -4.75 0 -4.98 C.7 -4.75 1.5 -5.1 2.35 -5.55 C1.5 -6.65 -1.5 -6.65 -2.35 -5.55Z'));
  g.strokeStyle = '#8d534b'; g.lineWidth = 0.11;
  g.stroke(new Path2D('M-2.4 -5.55 C-1.2 -5.42 -.5 -5.62 0 -5.52 C.5 -5.62 1.2 -5.42 2.4 -5.55'));
  g.restore();
  blob(0, -6.02, 1.1, 0.3, '240,190,180,0.5');
  g.fillStyle = 'rgba(80,45,38,.8)'; g.beginPath(); g.arc(-3.9, -4.4, 0.09, 0, 7); g.fill();
  return texture(c, { repeat: false });
}

export function strapTexture() {
  const [c, g] = canvas(32, 32);
  g.fillStyle = '#20352a'; g.fillRect(0, 0, 32, 32);
  g.fillStyle = '#8e2428'; g.fillRect(0, 11, 32, 10);
  return texture(c);
}

export function concreteTexture(base, seams) {
  const [c, g] = canvas(512), r = rng(3);
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)';
    const s = 1 + r() * 5; g.fillRect(r() * 512, r() * 512, s, s);
  }
  if (seams) { g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 3; g.strokeRect(0, 0, 512, 512); }
  return texture(c);
}
