// Hair made of cards: strips that follow a combed path over the skull, each carrying a painted lock of strands.
// Positions are measured from the head joint. Everything about a haircut is in one merged mesh.
import * as THREE from 'three';
import { rng } from './textures.js';
import { V } from './shapes.js';

const made = {}, { lerp, clamp, smoothstep } = THREE.MathUtils, MID = 0.095, textures = {};
const HEAD = { c: V(0, MID + 0.02, 0.006), r: V(0.0755, 0.091, 0.097) }; // an ellipsoid just outside the skull
const DOWN = V(0, -1, 0);

// Four locks side by side, root at the top. Brightness is painted; the haircut supplies the colour.
function lockTexture(kind) {
  if (textures[kind]) return textures[kind];
  const c = document.createElement('canvas'), W = 1024, H = 512, r = rng(kind.length * 97); c.width = W; c.height = H; const g = c.getContext('2d'); g.lineCap = 'round'; g.lineJoin = 'round';
  if (kind === 'wisp' || kind === 'fine') { g.fillStyle = 'rgba(170,170,170,0.02)'; g.fillRect(0, 0, W, H); } // keeps the gaps from darkening the edges of each hair
  for (let k = 0; k < 4; k++) {
    const cx = 128 + k * 256; g.save(); g.beginPath(); g.rect(k * 256 + 2, 0, 252, H); g.clip();
    if (kind === 'curl') {
      // Columns 0 and 1: soft tufts. Column 2: three separate ringlets. Column 3: loose frizz.
      const groups = k < 2 ? [0, 1, 2, 3].map(() => ({ ph: r() * 6.28, off: (r() - 0.5) * 130, f: 5.5 + r() * 3, amp: 17 })) : k === 2 ? [-84, 0, 84].map((off) => ({ ph: r() * 6.28, off, f: 5 + r() * 1.5, amp: 25 })) : [];
      const strands = Array.from({ length: k === 3 ? 34 : k === 2 ? 27 : 92 }, (_, i) => { const q = k === 2 ? groups[i % 3] : k < 2 ? groups[Math.floor(r() * 4)] : { ph: r() * 6.28, off: (r() - 0.5) * 190, f: 3 + r() * 6, amp: 10 + r() * 12 }, loose = k === 2 ? 0.5 : 2; return { ph: q.ph + (r() - 0.5) * loose, off: q.off + (r() - 0.5) * (k === 2 ? 5 : 44), f: q.f, amp: q.amp * (0.75 + r() * 0.5), end: k === 2 ? 0.86 + r() * 0.14 : 0.6 + r() * 0.4, w: k === 3 ? 1.1 + r() * 0.8 : (k === 2 ? 2.6 : 1.9) + r() * 1.9, b: 0.6 + r() * 0.4 }; });
      const segs = []; // paint the far side of every coil before the near side
      for (const s of strands) for (let i = 0; i < 96; i++) { const t = (i / 96) * s.end, t2 = ((i + 1.4) / 96) * s.end, at = (q) => { const a = s.ph + q * s.f * 6.28, A = s.amp * smoothstep(q, -0.1, 0.2) * (1 - 0.4 * q); return [cx + s.off * (k === 2 ? 1 : lerp(0.8, 1, q) * (1 - 0.3 * q * q)) + Math.sin(a) * A, q * H + (k === 2 ? Math.cos(a) * 7 : 0), Math.cos(a)]; }; segs.push([at(t), at(t2), s, t]); }
      segs.sort((a, b) => a[0][2] - b[0][2]);
      for (const [a, b, s, t] of segs) { const v = Math.round(255 * s.b * lerp(0.3, 1, (a[2] + 1) / 2) ** 1.2); g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = s.w * (1 - 0.55 * smoothstep(t / s.end, 0.6, 1)); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    } else if (kind === 'wisp') { // locks that close to a point: two full ones, one that splits, one of loose single hairs
      const n = [300, 260, 230, 26][k], ends = [[0], [10], [-46, 52], [-70, -20, 30, 78]][k];
      const strands = Array.from({ length: n }, () => { const q = r() + r() - 1, x = cx + q * [112, 100, 104, 96][k], e = k > 1 ? ends.reduce((a, b) => (Math.abs(cx + b - x) < Math.abs(cx + a - x) ? b : a)) : ends[0]; return { x, tip: cx + e + (r() + r() - 1) * [26, 34, 24, 34][k], end: 0.66 + 0.34 * Math.sqrt(r()), w: 1.2 + r() * 1.9, b: r(), bow: (r() - 0.5) * 26, q }; }).sort((a, b) => a.b - b.b);
      for (const s of strands) { const v = Math.round(255 * (0.46 + 0.54 * s.b) * (0.86 + 0.14 * Math.cos(s.q * 9))), m = 12; g.strokeStyle = `rgb(${v},${v},${v})`; let px = s.x, py = -4; for (let i = 1; i <= m; i++) { const t = i / m, x = lerp(s.x, s.tip, t ** 1.7) + Math.sin(t * 3.14) * s.bow, y = t * s.end * H; g.lineWidth = s.w * (1 - 0.5 * t ** 3); g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke(); px = x; py = y; } }
    } else if (kind === 'fine') { // hundreds of separate hairs that gather into soft points
      const tips = Array.from({ length: 6 }, (_, i) => cx + (i - 2.5) * 38 + (r() - 0.5) * 26), strands = Array.from({ length: 430 }, () => { const x = cx + (r() + r() - 1) * 122, tip = tips.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)); return { x, tip: lerp(x, tip, r() * 0.75) + (r() - 0.5) * 16, end: 0.5 + 0.5 * Math.sqrt(r()), w: 1.1 + r() * 1.7, b: r(), bow: (r() - 0.5) * 20 }; }).sort((a, b) => a.b - b.b);
      for (const s of strands) { const v = Math.round(255 * (0.4 + 0.6 * s.b)), n = 9; g.strokeStyle = `rgb(${v},${v},${v})`; let px = s.x, py = -4; for (let i = 1; i <= n; i++) { const t = i / n, x = lerp(s.x, s.tip, t * t) + Math.sin(t * 3.14) * s.bow, y = t * s.end * H; g.lineWidth = s.w * (1 - 0.55 * t ** 3); g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke(); px = x; py = y; } }
    } else {
      const tips = Array.from({ length: 5 }, (_, i) => cx + (i - 2) * 44 + (r() - 0.5) * 30), strands = Array.from({ length: 150 }, () => { const x = cx + (r() - 0.5) * 236, tip = tips.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)); return { x, tip: lerp(x, tip, 0.45 + r() * 0.4), end: 0.62 + r() * 0.38, w: 2.6 + r() * 4, b: r(), bow: (r() - 0.5) * 26 }; }).sort((a, b) => a.b - b.b);
      for (const s of strands) { // each strand narrows to its own end
        const v = Math.round(255 * (0.32 + 0.68 * s.b ** 0.8)), n = 7; g.strokeStyle = `rgb(${v},${v},${v})`; let px = s.x, py = -4;
        for (let i = 1; i <= n; i++) { const t = i / n, x = lerp(s.x, s.tip, t * t) + Math.sin(t * 3.14) * s.bow, y = t * s.end * H; g.lineWidth = s.w * (1 - 0.6 * t ** 3); g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke(); px = x; py = y; }
      }
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return textures[kind] = t;
}

// A close-packed mat of tiny coils that tiles both ways: the inside of an afro.
function matTexture() {
  if (textures.mat) return textures.mat;
  const N = 512, c = document.createElement('canvas'), r = rng(19); c.width = c.height = N; const g = c.getContext('2d'); g.fillStyle = '#2a2a2a'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
  for (let i = 0; i < 2600; i++) { const x = r() * N, y = r() * N, q = 5 + r() * 9, a = r() * 6.28, v = Math.round(255 * (0.25 + 0.75 * (i / 2600)) * (0.55 + r() * 0.45)); for (const [ox, oy] of [[0, 0], [x > N / 2 ? -N : N, 0], [0, y > N / 2 ? -N : N]]) { if (ox && Math.min(x, N - x) > 24) continue; if (oy && Math.min(y, N - y) > 24) continue; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1.5 + r() * 1.7; g.beginPath(); g.arc(x + ox, y + oy, q, a, a + 2.4 + r() * 2.6); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return textures.mat = t;
}

// Cropped hair seen from above: short dark strokes lying close together.
function buzzTexture() {
  if (textures.buzz) return textures.buzz;
  const c = document.createElement('canvas'), r = rng(5); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 9000; i++) { const v = Math.round(60 + r() * 195), x = r() * 512, y = r() * 512; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y + 5 + r() * 7); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 6.5); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return textures.buzz = t;
}

class Cards {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.dir = []; this.idx = []; }
  // path: points from root to tip. face: which way the flat side looks. tone(t) gives a colour.
  add(path, face, width, column, tone, bulge = 0.18, slice = null) {
    const [u0, u1] = slice ?? [column / 4 + 0.0025, (column + 1) / 4 - 0.0025];
    const base = this.pos.length / 3, n = path.length - 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = path[i], T = (path[Math.min(n, i + 1)]).clone().sub(path[Math.max(0, i - 1)]).normalize(), side = T.clone().cross(face(p, t)).normalize(), out = side.clone().cross(T).normalize(), w = width(t), c = tone(t, p), round = p.clone().sub(HEAD.c).divide(HEAD.r).normalize();
      for (const k of [-1, 0, 1]) {
        const q = p.clone().addScaledVector(side, k * w).addScaledVector(out, k ? -bulge * w : 0); this.pos.push(q.x, q.y, q.z);
        const m = round.clone().multiplyScalar(1.1).addScaledVector(out, 0.55 * Math.sign(out.dot(round) || 1)).addScaledVector(side, k * 0.45).normalize(); this.nor.push(m.x, m.y, m.z);
        this.col.push(c.r, c.g, c.b); this.uv.push(lerp(u0, u1, (k + 1) / 2), t); this.dir.push(T.x, T.y, T.z);
      }
      if (i < n) for (let k = 0; k < 2; k++) { const a = base + i * 3 + k, b = a + 3; this.idx.push(a, a + 1, b, b, a + 1, b + 1); }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.col, 3], ['uv', this.uv, 2], ['strand', this.dir, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    g.setIndex(this.idx); if (this.lite) g.userData.lite = this.lite; return g;
  }
}

// Hair catches light in bands across the strands, not in round spots.
export function hairMaterial(kind, shine = 0.3, tip = 1) {
  const m = new THREE.MeshStandardMaterial({ map: lockTexture(kind), vertexColors: true, alphaTest: 0.36, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.6 }); m.alphaToCoverage = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.glow = { value: kind === 'fine' || kind === 'wisp' ? 1 : 0 }; s.uniforms.shine = { value: new THREE.Vector2(shine, tip) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 strand; varying vec3 vStrand;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvStrand = normalMatrix * strand;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vStrand; uniform vec2 shine; uniform float glow;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 texel = vMapUv * vec2(textureSize(map, 0)); float d = max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel))); diffuseColor.a = min(1., diffuseColor.a * (1. + max(0., .5 * log2(d)) * .3)); }`) // strands keep their thickness as they get smaller on screen
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);') // both faces of a card are lit as the outside of the hair
      .replace('#include <opaque_fragment>', `outgoingLight = totalDiffuse + totalEmissiveRadiance;
      #if NUM_DIR_LIGHTS > 0
      { vec3 T = normalize(vStrand), E = normalize(vViewPosition); float bright = diffuseColor.r + diffuseColor.g + diffuseColor.b;
        #pragma unroll_loop_start
        for (int i = 0; i < NUM_DIR_LIGHTS; i++) { { vec3 L = directionalLights[i].direction, h = normalize(L + E); float a = dot(T, h) + .12, b = dot(T, h) - .1, lit = saturate(dot(normal, L) * .8 + .3);
          outgoingLight += directionalLights[i].color * lit * shine.x * (pow(max(0., 1. - a * a), 90.) * .055 + diffuseColor.rgb * pow(max(0., 1. - b * b), 22.) * .5) * saturate(bright * 6.); } }
        #pragma unroll_loop_end
        #if NUM_DIR_LIGHTS > 0
        { float edge = pow(1. - saturate(abs(dot(normal, E))), 2.5), behind = pow(saturate(dot(-directionalLights[0].direction, E) * .5 + .5), 2.); outgoingLight += directionalLights[0].color * diffuseColor.rgb * edge * (.25 + .9 * behind) * glow; }
        #endif
      }
      #endif
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'hair'; return m;
}

// The surface hair lies on, by angle round the head (0 the face) and distance combed down from the crown:
// over the skull, then in along the nape and neck. Every lock is laid on it, so none can come away.
const QUARTER = 0.135, TOP = HEAD.c.y;
const NAPE = [[-0.06, 0.05], [-0.04, 0.0525], [-0.0125, 0.0632], [0.014, 0.0702], [0.031, 0.0775], [0.05, 0.0885], [0.075, 0.1], [0.1, 0.1045], [0.115, 0.103]]; // how far back the head and neck reach, by height
const behind = (y) => { if (y <= NAPE[0][0]) return NAPE[0][1]; for (let i = 1; i < NAPE.length; i++) if (y < NAPE[i][0]) return lerp(NAPE[i - 1][1], NAPE[i][1], smoothstep(y, NAPE[i - 1][0], NAPE[i][0]) * 0.4 + 0.6 * (y - NAPE[i - 1][0]) / (NAPE[i][0] - NAPE[i - 1][0])); return NAPE.at(-1)[1]; };
function scalp(az, along, out = 0) {
  const front = Math.max(0, Math.cos(az));
  if (along < QUARTER) { const a = (along / QUARTER) * Math.PI / 2, n = V(Math.sin(a) * Math.sin(az), Math.cos(a), -Math.sin(a) * Math.cos(az)); return n.clone().multiply(HEAD.r).add(HEAD.c).addScaledVector(n.clone().divide(HEAD.r).normalize(), out); }
  const y = TOP - (along - QUARTER), k = smoothstep(TOP - y, 0.012, 0.115), rx = lerp(HEAD.r.x, 0.0575, k), z = lerp(HEAD.c.z, 0.012, k * (1 - front)), rz = Math.cos(az) > 0 ? HEAD.r.z : behind(y) - z;
  return V(Math.sin(az) * (rx + out), y, z - Math.cos(az) * (rz + out));
}
const alongTo = (y) => QUARTER + TOP - y;
// Where hair starts to grow, as a height: forehead, temple, over the ear, nape.
const hairline = (az, up = 0) => { const a = Math.abs(az); return MID + (a < 0.62 ? 0.066 + up : a < 1.2 ? lerp(0.066 + up, 0.004, smoothstep(a, 0.62, 1.2)) : a < 1.7 ? lerp(0.004, 0.0, smoothstep(a, 1.2, 1.7)) : lerp(0.0, -0.07, smoothstep(a, 1.7, 2.4))); };
const growth = (az, up = 0) => { const y = hairline(az, up); return y > TOP ? (QUARTER * 2 / Math.PI) * Math.acos(Math.min(1, (y - TOP) / HEAD.r.y)) : alongTo(y); };

// The outline of a full afro, measured from its middle.
const PUFF = { c: V(0, MID + 0.046, 0.012), side: 0.143, up: 0.128, down: 0.135, front: 0.118, back: 0.138 };
const puffPoint = (d, k) => V(PUFF.c.x + d.x * PUFF.side * k, PUFF.c.y + d.y * (d.y > 0 ? PUFF.up : PUFF.down) * k, PUFF.c.z + d.z * (d.z < 0 ? PUFF.front : PUFF.back) * k);
const puffFloor = (az) => { const a = Math.abs(az); return MID + (a < 0.66 ? 0.04 : a < 1.25 ? lerp(0.04, -0.05, smoothstep(a, 0.66, 1.25)) : lerp(-0.05, -0.088, smoothstep(a, 1.25, 2.2))); };
const lumps = (d) => 1 + 0.045 * Math.sin(d.x * 9 + d.y * 7 + 1) * Math.sin(d.z * 8 - d.y * 6) + 0.03 * Math.sin(d.x * 19 + d.z * 17);
const squeeze = (p, band) => (band ? 1 - 0.43 * Math.exp(-(((p.y - bandLine(p)) / 0.034) ** 2)) : 1);
const bandLine = (p) => MID + 0.054 - 0.1 * (p.z + 0.08) * 0.35; // a headband sits a little lower at the back

// The lower edge of a buzzed top by angle: square at the front, high over the ears, open at the back where the length starts.
const cropEdge = (az) => { const a = Math.abs(az); return MID + (a < 0.5 ? 0.0555 + 0.0035 * smoothstep(a, 0.2, 0.5) : a < 0.95 ? lerp(0.059, 0.047, smoothstep(a, 0.62, 0.95)) : a < 2.1 ? 0.047 : lerp(0.047, -0.07, smoothstep(a, 2.1, 2.5))); };
// The same for a short cut that is faded all the way round.
const fadeEdge = (az) => { const a = Math.abs(az); return a < 0.95 ? cropEdge(az) : MID + lerp(0.047, 0.026, smoothstep(a, 1.7, 2.7)); };
const frontEdge = (x) => MID + 0.053 + 0.0045 * smoothstep(Math.abs(x), 0.022, 0.046) - 0.009 * smoothstep(Math.abs(x), 0.05, 0.064);
const growthAt = (y) => (QUARTER * 2 / Math.PI) * Math.acos(Math.min(1, (y - TOP) / HEAD.r.y));
// A rounded natural kept short: a ruled line across the forehead, square corners at the temples, a sideburn, an arch over the ear and a tapered nape.
const ROUND = [[0, 0.0575], [0.6, 0.0575], [0.68, 0.036], [0.86, 0.026], [1.0, 0.01], [1.08, -0.02], [1.3, -0.02], [1.4, 0.013], [1.72, 0.018], [2.05, -0.026], [2.4, -0.066], [3.2, -0.074]];
const BUZZ = [[0, 0.0735], [0.35, 0.0715], [0.6, 0.063], [0.78, 0.05], [0.95, 0.034], [1.08, 0.012], [1.18, -0.01], [1.32, -0.012], [1.42, 0.014], [1.72, 0.018], [2.05, -0.022], [2.4, -0.06], [3.2, -0.068]]; // a grown-out clipper cut: a high rounded front, short sideburns
const roundEdge = (az, T = ROUND) => { const a = Math.abs(az); let i = 1; while (i < T.length - 1 && T[i][0] < a) i++; const [p, q] = [T[i - 1], T[i]]; return MID + lerp(p[1], q[1], clamp((a - p[0]) / (q[0] - p[0]), 0, 1)); };
const roundRise = (az) => roundEdge(az) + lerp(0.0035, 0.036, smoothstep(Math.abs(az), 0.8, 1.25)); // where the fade ends and the hair starts to stand up
const roundDepth = (az, y, len, taper) => { // short over the ears and nape, full on top, standing up straight behind the front line
  const a = Math.abs(az), Y = y - MID, front = 1 - smoothstep(a, 0.5, 0.95), up = y - roundRise(az), side = 0.0035 + (len - 0.0035) * smoothstep(Y, 0.012 - 0.03 * smoothstep(a, 1.9, 2.6), 0.012 + taper + 0.03), edge = smoothstep(up, 0, lerp(0.02, 0.016, front)); return edge * lerp(side, len * lerp(0.5, 1, smoothstep(up, 0, 0.034)), front); };
const nap = (x, y, z) => 1 + 0.07 * Math.sin(x * 118 + y * 61) * Math.sin(z * 103 - y * 74) + 0.06 * Math.sin(x * 211 + z * 97 + 2) * Math.sin(y * 189 - z * 130) + 0.05 * Math.sin(x * 390 - z * 310) * Math.sin(y * 350 + 1);
const heightAt = (s) => (s < QUARTER ? TOP + HEAD.r.y * Math.cos((s / QUARTER) * Math.PI / 2) : TOP - (s - QUARTER));
export function roundTop({ root, mid, len = 0.026, taper = 0.06 }) { // the solid middle of it
  const key = 'round' + [root, mid, len, taper]; if (made[key]) return made[key];
  const N = 168, M = 60, pos = [], uv = [], col = [], idx = [], A = new THREE.Color(root), B = new THREE.Color(mid);
  for (let i = 0; i <= N; i++) { const az = (i / N) * Math.PI * 2 - Math.PI, y0 = roundRise(az) - 0.001, end = y0 > TOP ? growthAt(y0) : alongTo(y0); for (let j = 0; j <= M; j++) { const s = end * (j / M) ** 0.8, y = heightAt(s), base = scalp(az, s, 0), h = roundDepth(az, y, len, taper), p = scalp(az, s, 0.0005 + h * nap(base.x, base.y, base.z)); pos.push(p.x, p.y, p.z); uv.push(p.x / 0.075 + p.z / 0.12, p.y / 0.075 + p.z / 0.1); const c = A.clone().lerp(B, 0.35 + 0.65 * smoothstep(h, 0.004, len)); col.push(c.r, c.g, c.b); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return made[key] = g;
}
// The shaved scalp: a skin-tight copy of the head itself, solid under the crop and fading to stubble at the sides.
export function shaved(head, root, full = false, fade = false, up = 0, round = false) {
  const g = new THREE.BufferGeometry(), p = head.attributes.position.clone(), n = head.attributes.normal, col = [], c = new THREE.Color(root), keep = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), az = Math.atan2(x, -(z - 0.01)), a = Math.abs(az), edge = fade ? fadeEdge(az) : cropEdge(az), low = MID + (a < 1.35 ? lerp(0.05, -0.012, smoothstep(a, 0.85, 1.3)) : a < 1.9 ? lerp(-0.012, 0, smoothstep(a, 1.35, 1.9)) : lerp(0, -0.085, smoothstep(a, 1.9, 2.4)));
    const soft = lerp(0.0035, 0.02, smoothstep(a, 0.6, 1.05)), rough = 0.0012 * Math.sin(az * 47) + 0.0009 * Math.sin(az * 83 + 1), top = smoothstep(y + rough, edge - soft * 0.55, edge + soft * 0.6), side = 0.93 * smoothstep(y + rough * 2, edge - 0.072, edge + 0.006) ** 1.3 * smoothstep(y, low, low + 0.014) * smoothstep(a, 0.72, 1.0); p.setXYZ(i, x + n.getX(i) * 0.0009, y + n.getY(i) * 0.0009, z + n.getZ(i) * 0.0009); const all = round ? smoothstep(y + rough * (a < 0.7 ? 0.35 : 1.6), roundEdge(az) - lerp(0.0035, 0.007, smoothstep(a, 0.7, 1.4)), roundEdge(az) + lerp(0.0055, 0.03, smoothstep(a, 0.6, 1.3))) : full ? smoothstep(y + rough * 1.5, hairline(az, up) - 0.009, hairline(az, up) + 0.007) : Math.max(top, side); col.push(c.r, c.g, c.b, all); keep.push(all > 0.004);
  }
  g.setAttribute('position', p); g.setAttribute('normal', n); g.setAttribute('uv', head.attributes.uv); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); const I = head.index.array, idx = []; for (let i = 0; i < I.length; i += 3) if (keep[I[i]] || keep[I[i + 1]] || keep[I[i + 2]]) idx.push(I[i], I[i + 1], I[i + 2]); g.setIndex(idx); return g;
}
// Hair cut to a few millimetres: thin layers over the scalp, each showing only the tips of the hairs that reach it.
function bristleTexture() {
  if (textures.bristle) return textures.bristle;
  const n = 256, c = document.createElement('canvas'), r = rng(61); c.width = c.height = n; const g = c.getContext('2d'), M = g.createImageData(n, n), A = new Float32Array(n * n), T = new Float32Array(n * n).fill(200);
  for (let i = 0; i < 3400; i++) { const x = r() * n, y = r() * n, R = 1.6 + r() * 1.3, v = 185 + r() * 70; for (let j = -4; j <= 4; j++) for (let k = -4; k <= 4; k++) { const d = Math.hypot(j - (x % 1), k - (y % 1)), q = ((Math.floor(y) + k + n) % n) * n + ((Math.floor(x) + j + n) % n), a = Math.max(0, 1 - d / R); if (a > A[q]) { A[q] = a; T[q] = v; } } }
  for (let i = 0; i < n * n; i++) M.data.set([T[i], T[i], T[i], A[i] * 255], i * 4); g.putImageData(M, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return textures.bristle = t;
}
// The clipped scalp, hair by hair: a picture wrapped round the head, u the direction from the middle of the head, v the height.
const LOW = -0.125, HIGH = 0.12;
export function clipped(head, { root, tip }, skin) { // behind the ears it is solid, because the face's own paint only covers the front
  const g = new THREE.BufferGeometry(), p = head.attributes.position, n = head.attributes.normal, I = head.index.array, pos = [], nor = [], uv = [];
  for (let i = 0; i < I.length; i += 3) { const az = [0, 1, 2].map((k) => Math.atan2(p.getX(I[i + k]), -(p.getZ(I[i + k]) - 0.01))), ys = [0, 1, 2].map((k) => p.getY(I[i + k])); if (![0, 1, 2].some((k) => ys[k] > roundEdge(az[k], BUZZ) - 0.012 || Math.abs(az[k]) > 1.3)) continue; if (Math.max(...az) - Math.min(...az) > 3.2) for (let k = 0; k < 3; k++) if (az[k] < 0) az[k] += Math.PI * 2;
    for (let k = 0; k < 3; k++) { const q = I[i + k]; pos.push(p.getX(q) + n.getX(q) * 0.0007, ys[k] + n.getY(q) * 0.0007, p.getZ(q) + n.getZ(q) * 0.0007); nor.push(n.getX(q), n.getY(q), n.getZ(q)); uv.push(az[k] / (Math.PI * 2) + 0.5, (ys[k] - MID - LOW) / (HIGH - LOW)); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const W = 2048, H = 1024, c = document.createElement('canvas'), r = rng(43); c.width = W; c.height = H; const x = c.getContext('2d'), A = new THREE.Color(root), B = new THREE.Color(tip), M = x.createImageData(W, H), base = A.clone().convertLinearToSRGB(), flesh = new THREE.Color(skin).convertLinearToSRGB(), dens = (u, v) => { const az = (u - 0.5) * Math.PI * 2, Y = LOW + v * (HIGH - LOW), a = Math.abs(az), up = Y + MID - roundEdge(az, BUZZ); return smoothstep(up, -0.004, lerp(0.013, 0.03, smoothstep(a, 0.6, 1.3))) * lerp(0.5, 1, smoothstep(Y, 0.02, 0.07)); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const d = 0.72 * dens(i / W, 1 - j / H), back = smoothstep(Math.abs(i / W - 0.5) * Math.PI * 2, 1.34, 1.62), e = Math.min(1, d * 1.7), a = e + (1 - e) * back, k = Math.min(1, d * 1.18) / Math.max(a, 1e-4); M.data.set([255 * lerp(flesh.r, base.r, k), 255 * lerp(flesh.g, base.g, k), 255 * lerp(flesh.b, base.b, k), 255 * a], (j * W + i) * 4); } x.putImageData(M, 0, 0); x.lineCap = 'round';
  for (let i = 0; i < 80000; i++) { const u = r(), v = r() ** 0.8, Y = LOW + v * (HIGH - LOW), az = (u - 0.5) * Math.PI * 2, d = dens(u, v + 0.012); if (r() > d * 1.25 + 0.0) continue; const kx = 1 / Math.max(0.35, Math.sqrt(Math.max(0.05, 1 - (Y / 0.11) ** 2))), L = (2.5 + r() * 4) * (0.5 + 0.5 * d), lean = (r() - 0.5) * 3 * kx + Math.sin(az) * 2.5, col = A.clone().lerp(B, r() * 0.9).convertLinearToSRGB(); x.strokeStyle = `rgba(${col.r * 255},${col.g * 255},${col.b * 255},${0.45 + r() * 0.5})`; x.lineWidth = 0.6 + r() * 0.55; x.beginPath(); x.moveTo(u * W, (1 - v) * H); x.lineTo(u * W + lean, (1 - v) * H + L); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return [g, new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })];
}
export const bristleMaterial = () => new THREE.MeshLambertMaterial({ map: bristleTexture(), vertexColors: true, alphaTest: 0.3 });
export function bristles(head, { root, tip, len = 0.0042 }) {
  const p = head.attributes.position, n = head.attributes.normal, I = [], N = p.count, layers = 5, W = 129, // the head is a grid 129 points wide: every second line is plenty here
    skip = () => { for (let i = 0; i + 2 < N / W; i += 2) for (let j = 0; j + 2 < W; j += 2) { const a = i * W + j, b = a + 2 * W; I.push(a, a + 2, b, b, a + 2, b + 2); } }, pos = [], nor = [], col = [], uv = [], A = new THREE.Color(root), B = new THREE.Color(tip), H = new Float32Array(N);
  for (let i = 0; i < N; i++) { const y = p.getY(i), az = Math.atan2(p.getX(i), -(p.getZ(i) - 0.01)), up = y - roundEdge(az, BUZZ); H[i] = up < 0 ? 0 : smoothstep(up, 0.002, 0.03) * smoothstep(y - MID, 0.024, 0.085); }
  skip(); for (let i = 0; i < I.length; i += 3) { const q = [I[i], I[i + 1], I[i + 2]]; if (!q.some((v) => H[v] > 0.01)) continue; const m = ['getX', 'getY', 'getZ'].map((f) => Math.abs(n[f](q[0]) + n[f](q[1]) + n[f](q[2]))), way = m[1] > m[0] && m[1] > m[2] ? 1 : m[0] > m[2] ? 0 : 2; // each triangle takes the hairs from its flattest side
    for (let k = 1; k <= layers; k++) for (const v of q) { const h = 0.0011 + len * H[v] * (k / layers), x = p.getX(v), y = p.getY(v), z = p.getZ(v), c = A.clone().lerp(B, 0.6 + 0.4 * (k / layers) ** 1.4); pos.push(x + n.getX(v) * h, y + n.getY(v) * h, z + n.getZ(v) * h); nor.push(n.getX(v), n.getY(v), n.getZ(v)); col.push(c.r, c.g, c.b, (1 - 0.13 * k) * (0.3 + 0.7 * smoothstep(H[v], 0, 0.55))); uv.push((way ? x : z) / 0.034, (way === 1 ? z : y) / 0.034); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); return g;
}
// Locks with real thickness: matted ropes of hair, lumpy, each with a halo of loose hairs.
class Ropes extends Cards {
  // path: root to tip. tone(t) gives a colour, dark how much the lock sits in the shade of the ones over it.
  rope(path, radius, tone, r, shade = 1, { sides = 5, step = 0.0115, stray = 0.3, twist = 0, deep = 0.36 } = {}) {
    const curve = new THREE.CatmullRomCurve3(path), L = curve.getLength(), n = Math.max(7, Math.round(L / step)), base = this.pos.length / 3, seed = r() * 90, P = curve.getSpacedPoints(n), reps = L / 0.06, off = r(), hand = twist || r() > 0.5 ? 1 : -1;
    let side = V(1, 0, 0); for (let i = 0; i <= n; i++) {
      const t = i / n, p = P[i], T = P[Math.min(n, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize(); side.addScaledVector(T, -side.dot(T)); if (side.lengthSq() < 1e-6) side = V(0, 0, 1).addScaledVector(T, -T.z); side.normalize(); const up = T.clone().cross(side), round = p.clone().sub(HEAD.c).divide(HEAD.r).normalize(), end = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.93) / 0.07) ** 2)), c = tone(t);
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2, coil = twist ? Math.abs(Math.cos(a - (t * L * Math.PI) / twist + seed)) ** 0.75 : 1, lump = twist ? 1 - deep + deep * 1.3 * coil + 0.05 * Math.sin(t * L * 210 + seed) : 1 + 0.1 * Math.sin(t * L * 260 + seed) + 0.09 * Math.sin(t * L * 480 + seed * 2) + 0.09 * Math.sin(2 * a + hand * t * L * 210 + seed), q = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)), w = radius(t) * lump * (0.3 + 0.7 * end), m = q.clone().multiplyScalar(0.85).addScaledVector(round, 0.4).normalize(), dim = shade * (0.42 + 0.58 * smoothstep(q.dot(round), -0.7, 0.6)) * (twist ? 0.3 + 0.8 * coil : 1);
        this.pos.push(p.x + q.x * w, p.y + q.y * w, p.z + q.z * w); this.nor.push(m.x, m.y, m.z); this.col.push(c.r * dim, c.g * dim, c.b * dim); this.uv.push(0.735 * (hand > 0 ? k / sides : 1 - k / sides), off + t * reps); this.dir.push(T.x, T.y, T.z);
        if (i < n && k < sides) { const u = base + i * (sides + 1) + k, v = u + sides + 1; this.idx.push(u, v, u + 1, v, v + 1, u + 1); }
      }
    }
    // The same lock with three sides and few rings, on the same points: what the light copy of a character uses.
    const hop = Math.max(1, Math.round(0.034 / (L / n))), K = [0, Math.round(sides / 3), Math.round((2 * sides) / 3), sides]; this.lite ??= []; for (let i = 0; i < n;) { let j = Math.min(n, i + hop); if (n - j < hop / 2) j = n; for (let k = 0; k < 3; k++) { const u = base + i * (sides + 1), v = base + j * (sides + 1); this.lite.push(u + K[k], v + K[k], u + K[k + 1], v + K[k], v + K[k + 1], u + K[k + 1]); } i = j; }
    if (r() < stray) this.fuzz(P.filter((_, i) => i % 2 === 0 || i === n), radius, tone, off, reps, shade); // a few locks shed loose hairs
  }
  fuzz(path, radius, tone, off, reps, shade) {
    const base = this.pos.length / 3, n = path.length - 1;
    for (let i = 0; i <= n; i++) { const t = i / n, p = path[i], T = path[Math.min(n, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize(), round = p.clone().sub(HEAD.c).setY(0).normalize(), side = T.clone().cross(round).normalize(), w = radius(t) * 1.7, c = tone(t).multiplyScalar(0.72), m = round.clone();
      for (const s of [-1, 1]) { this.pos.push(p.x + side.x * w * s, p.y + side.y * w * s, p.z + side.z * w * s); this.nor.push(m.x, m.y, m.z); this.col.push(c.r * shade * 1.05, c.g * shade * 1.05, c.b * shade * 1.05); this.uv.push(s < 0 ? 0.765 : 0.995, off + t * reps); this.dir.push(T.x, T.y, T.z); }
      if (i < n) { const u = base + i * 2; this.idx.push(u, u + 1, u + 2, u + 2, u + 1, u + 3); } }
  }
}
// Matted hair on the left, stray hairs on the right.
function ropeTexture() {
  if (textures.rope) return textures.rope;
  const c = document.createElement('canvas'), r = rng(19), W = c.width = 512, H = c.height = 512, g = c.getContext('2d'), w = 376; g.fillStyle = '#a9a9a9'; g.fillRect(0, 0, 384, H);
  const stroke = (x, y, dx, dy, bow, col, lw) => { const X0 = Math.min(x, x + dx) - Math.abs(bow) - lw, X1 = Math.max(x, x + dx) + Math.abs(bow) + lw, Y0 = Math.min(y, y + dy) - Math.abs(bow) - lw, Y1 = Math.max(y, y + dy) + Math.abs(bow) + lw; for (const oy of [-H, 0, H]) for (const ox of [-w, 0, w]) { if (X1 + ox < 0 || X0 + ox > w || Y1 + oy < 0 || Y0 + oy > H) continue; g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + dx * 0.5 + bow, y + oy + dy * 0.5 - bow, x + ox + dx, y + oy + dy); g.stroke(); } };
  g.save(); g.beginPath(); g.rect(0, 0, w, H); g.clip(); // hair wound round the lock: every strand climbs as it goes round, in tight turns
  for (let k = 0; k < 6; k++) { const y = (k / 6) * H; for (const [lw, a] of [[34, 0.1], [14, 0.13]]) stroke(0, y, w, H / 3, (r() - 0.5) * 120, `rgba(30,30,30,${a})`, lw); stroke(0, y + H / 12, w, H / 3, (r() - 0.5) * 120, 'rgba(255,255,255,.12)', 26); }
  for (let i = 0; i < 4200; i++) { const v = Math.round(95 + r() ** 0.7 * 160), L = 26 + r() * 58; stroke(r() * w, r() * H, L, L * (0.15 + r() * 1.7), (r() - 0.5) * 34, `rgba(${v},${v},${v},${0.22 + r() * 0.4})`, 0.8 + r() * 1.5); }
  for (let i = 0; i < 1500; i++) { const L = 10 + r() * 24, v = r() > 0.4 ? 235 : 70; stroke(r() * w, r() * H, L * (r() - 0.3), L * (r() - 0.5), (r() - 0.5) * 20, `rgba(${v},${v},${v},.35)`, 1); } // matting
  g.restore();
  for (let i = 0; i < 150; i++) { const s = r() > 0.5 ? 1 : -1, x = 450 + s * (4 + r() * 26), v = Math.round(150 + r() * 105), a = s > 0 ? (r() - 0.35) * 1.5 : Math.PI - (r() - 0.35) * 1.5, L = 12 + r() * 24, y = r() * H; for (const oy of [-H, 0, H]) { g.strokeStyle = `rgba(${v},${v},${v},.95)`; g.lineWidth = 1.4 + r() * 0.6; g.beginPath(); g.moveTo(x, y + oy); g.lineTo(x + Math.cos(a) * L, y + oy + Math.sin(a) * L); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return textures.rope = t;
}
export function ropeMaterial() {
  const map = ropeTexture(), m = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 2.2, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.45 }); m.alphaToCoverage = true;
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <opaque_fragment>', `
    #if NUM_DIR_LIGHTS > 0
    { vec3 E = normalize(vViewPosition); float edge = pow(1. - saturate(abs(dot(normal, E))), 2.), behind = pow(saturate(dot(-directionalLights[0].direction, E) * .5 + .5), 2.); outgoingLight += directionalLights[0].color * diffuseColor.rgb * edge * (.18 + .7 * behind); }
    #endif
    #include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'rope'; return m;
}
const cuts = {
  // Freeform locs, each one let go from its own root: it leaves the scalp, arches over and falls the way its weight takes it, resting on the head and the locks under it.
  locs(cards, { root, kinds, tip = null, count = 104, thick = 0.0044, part = -0.12, rise = 0.95, front = -0.2, sides = -0.21, back = -0.19, ragged = 0.075, regrow = 0.16, open = 0.062, strays = [], wander = 1, drape = 1, ends = 1.2, room = 1, line = 0, even = 0, forward = 0.13, over: lie = 0, crown = 16, seed = 5, make = {} }) {
    const r = rng(seed), A = new THREE.Color(root), K = kinds.map(([c, w]) => [new THREE.Color(c), w]), all = K.reduce((s, k) => s + k[1], 0), pick = () => { let q = r() * all; for (const [c, w] of K) if ((q -= w) <= 0) return c; return K[0][0]; }, T0 = tip && new THREE.Color(tip);
    const grow = (a0, s0, over, { stray = null, back: aft = false, stop, fat = 1 } = {}) => {
      const at = scalp(a0, s0, 0.0008), n = at.clone().sub(HEAD.c).divide(HEAD.r).divide(HEAD.r).normalize(), down = scalp(a0, s0 + 0.006, 0.0008).sub(at).normalize(), off = Math.atan2(Math.sin(a0 - part), Math.cos(a0 - part)), way = Math.sign(off) || 1, face = 1 - smoothstep(Math.abs(off), 0.35, 1.15), across = V(Math.cos(a0), 0, Math.sin(a0)).multiplyScalar(way);
      const up = rise * (0.55 + r() * 0.75) * (0.45 + 0.55 * over), d = n.clone().multiplyScalar(up).addScaledVector(down, 0.5 + r() * 0.3).addScaledVector(across, stray === null ? face * (0.7 + r() * 0.8) : 0).add(V(r() - 0.5, 0, r() - 0.5).multiplyScalar(0.7)).normalize(); if (aft) d.set((r() - 0.5) * 0.9 + Math.sin(a0) * 0.35, -0.12 + r() * 0.35 * rise, 1).normalize();
      const rest = (0.005 + over * 0.013 + r() * 0.006) * room, k = 0.2 + r() * 0.24, ph = r() * 6.28, ph2 = r() * 6.28, f1 = 16 + r() * 16, f2 = 34 + r() * 26, ds = 0.0105, p = at.clone(), path = [at.clone().addScaledVector(n, -0.002)], turn = (r() - 0.5) * 2, hold = stray === null ? open * (0.92 + r() * 0.3) : 0, clear = stray === null && r() > forward ? -0.022 - r() * 0.02 : -1; let falls = 0; // most of them settle behind the cheekbone, so the face shows from the side
      for (let i = 1; i < 46; i++) {
        const s = i * ds, was = p.clone(); d.y -= k * (1 + falls * 0.4); d.x += wander * (0.1 * Math.sin(ph + s * f1) + 0.07 * Math.sin(ph2 + s * f2)); d.z += wander * (0.1 * Math.cos(ph2 + s * f1) + 0.07 * Math.cos(ph + s * f2)); d.normalize(); p.addScaledVector(d, ds);
        const lay = rest * Math.min(1, i / 5), R = V(HEAD.r.x + lay, HEAD.r.y + lay, HEAD.r.z + lay), q = p.clone().sub(HEAD.c).divide(R), m = q.length(); if (m < 1) { p.copy(q.multiplyScalar(1 / m).multiply(R).add(HEAD.c)); const N2 = p.clone().sub(HEAD.c).divide(R).divide(R).normalize(), into = d.dot(N2); if (into < 0) d.addScaledVector(N2, -into).normalize(); }
        if (p.z < 0 && p.y < MID + 0.074 + line) { const want = stray === null ? hold * smoothstep(MID + 0.08 + line - p.y, 0, 0.05) : 0, side = stray === null ? Math.sign(p.x * 40 + way) : Math.sign(stray); if (stray === null ? p.x * side < want : true) { const goal = stray === null ? side * want : stray, g = stray === null ? 0.6 : 0.16; p.x = lerp(p.x, goal, g); d.x += (goal - p.x) * 3; d.normalize(); } }
        if (p.z < clear && p.y < MID + 0.088) { const g = 0.34 * smoothstep(MID + 0.092 - p.y, 0, 0.04); d.z += (clear - p.z) * 5 * g; p.z = lerp(p.z, clear, g); d.normalize(); }
        falls = clamp(falls + (d.y < -0.8 ? 0.1 : 0), 0, 1); path.push(p.clone()); if (p.y < stop) break;
      }
      const N = path.length - 1; if (N < 4) return; const last = path[N], f0 = -Math.cos(Math.atan2(last.x, -(last.z - 0.004))) , ahead = -f0 + 0.12, f = Math.sign(ahead) * Math.max(0.34, Math.abs(ahead)) ** 0.6;
      const ease = stray === null && last.z > -0.07 ? 1 : stray === null ? lerp(1, 0, smoothstep(-last.z, 0.07, 0.1)) : 0.3; // locs that already hang in front of the face stay close to it
      path.forEach((q, i) => { const low = smoothstep(MID - 0.07 - q.y, 0, 0.12), t = i / N, hook = smoothstep(t, 0.8, 1); q.z -= drape * ease * low * (f > 0 ? 0.042 : 0.034) * f; if (lie && f < 0) q.z += lie * smoothstep(MID + 0.03 - q.y, 0, 0.13) * Math.min(1, -f * 1.6); q.x += (Math.sign(q.x) * 0.006 * low * drape + turn * 0.016 * hook * hook); q.y += Math.abs(turn) * 0.007 * hook * hook; });
      const body = pick(), w = thick * fat * lerp(0.78 + r() * 0.5, 1, even), light = lerp(0.82 + r() * 0.34, 1, even * 0.7), dark = regrow * (0.5 + r() * 1.1), L = N * ds, a = 60 + r() * 60, b = 150 + r() * 80, knob = r() < 0.7 ? ends : 1, own = T0 && r() < 0.6 ? T0 : body;
      cards.rope(path, (t) => w * (0.8 + 0.2 * smoothstep(t, 0, 0.1)) * (1 + (1 - even) * (0.13 * Math.sin(ph + t * L * a) + 0.09 * Math.sin(ph2 + t * L * b))) * (t > 0.93 ? lerp(1, knob, Math.sin(Math.min(1, (t - 0.93) / 0.05) * 1.57)) : 1 - 0.12 * t), (t) => A.clone().lerp(body, smoothstep(t, dark * 0.3, dark * 1.8)).lerp(own, smoothstep(t, 0.7, 1) * 0.7).multiplyScalar(light * (0.9 + 0.16 * Math.sin(ph2 + t * L * 90))), r, 0.62 + 0.38 * over, { sides: 5, step: 0.0125, stray: 0.4, ...make });
    };
    const rows = [0.002, 0.012, 0.026, 0.044, 0.064, 0.085, 0.107, 0.129, 0.151, 0.173], total = rows.slice(0, 8).reduce((s, a) => s + Math.sin(a / QUARTER * 1.45), 0), low = (a) => { const m = Math.abs(a); return MID + lerp(lerp(front, sides, smoothstep(m, 0.7, 1.4)), back, smoothstep(m, 1.8, 2.6)); };
    rows.forEach((s0, row) => { const n = Math.max(row ? 5 : 3, Math.round(count * Math.sin(Math.min(1.57, s0 / QUARTER * 1.45)) / total)); for (let i = 0; i < n; i++) { const a0 = ((i + 0.5 + (r() - 0.5) * 0.55 + (row % 2) * 0.5) / n) * Math.PI * 2 - Math.PI, edge = growth(a0, line) - 0.003, s = Math.min(edge, s0 + (r() - 0.5) * 0.009); if (s0 - s > 0.012) continue; grow(a0, s, Math.max(0, 1 - row / 8), { stop: low(a0) + (r() - 0.5) * 2 * ragged }); } });
    for (let i = 0; i < crown; i++) { // the crown: locs that start ahead of the whorl and lie back over it
      const a0 = ((i + 0.5) / crown - 0.5) * 2.7 + (r() - 0.5) * 0.2; grow(a0, 0.012 + r() * 0.03, 0.9, { back: true, stop: MID + back + (r() - 0.5) * 2 * ragged, fat: 1.05 }); }
    for (const [a0, x, y, fat = 0.8] of strays) grow(a0, growth(a0, line) - 0.012, 0.55, { stray: x, stop: MID + y, fat });
  },
  // Dreadlocks: rows of ropes from the crown, hanging straight once they clear the head.
  dreads(cards, { root, mid, tip, tips = [], streak = null, streaked = 0, count = 190, thick = 0.0048, make = {}, drape = 0, kinks = 1, clear = 0, scarf = false, front = 0.012, sides = -0.085, back = -0.115, split = 0.5, regrow = 0.12, ends = 0.75, seed = 5, puff = 0.014 }) {
    const r = rng(seed), A = new THREE.Color(root), B = new THREE.Color(mid), C = new THREE.Color(tip), D = tips.map((x) => new THREE.Color(x)), rows = [0.004, 0.017, 0.031, 0.046, 0.062, 0.079, 0.097, 0.115, 0.133, 0.152, 0.176], total = rows.slice(0, 9).reduce((s, a) => s + Math.sin(a / QUARTER * 1.45), 0);
    rows.forEach((s0, row) => { const n = Math.round(count * Math.sin(s0 / QUARTER * 1.45) / total) + (row < 3 ? 2 : 0); for (let i = 0; i < n; i++) {
      const a0 = ((i + 0.5 + (r() - 0.5) * 0.7 + (row % 2) * 0.5) / n) * Math.PI * 2 - Math.PI, m = Math.abs(a0), from = scarf ? Math.max(alongAt(scarfEdge(a0)) - 0.012 - r() * 0.014, Math.min(s0, growth(a0) - 0.002)) : Math.min(s0 + (r() - 0.5) * 0.014, growth(a0) - 0.002); if (scarf ? row < 3 && row % 2 : s0 - from > (row > 8 ? 0.008 : 0.03)) continue;
      const over = Math.max(0, 1 - row / 9), face = 1 - smoothstep(m, 0.45, 1.0), a1 = clear && m < clear + 0.25 ? Math.sign(a0) * (clear + (m / (clear + 0.25)) * 0.3 + r() * 0.16 - (r() < 0.1 ? 0.22 : 0)) : a0 + (m < 0.3 && r() < 0.45 ? -0.35 : 1) * Math.sign(a0) * split * face * (0.25 + r() * 0.9) + (r() - 0.5) * 0.16, stop = MID + lerp(lerp(front, sides, smoothstep(Math.abs(a1), 0.5, 1.05)), back, smoothstep(m, 1.6, 2.5)) + (r() - 0.5) * 0.05 + over * 0.012, lift = 0.0045 + over * puff + r() * 0.004, bow = (r() - 0.5) * 0.012, ph = r() * 6.28, kink = (0.0012 + r() * 0.0035) * kinks, N = 14, path = [];
      const end = alongTo(stop); if (end - from < 0.03) continue;
      for (let j = 0; j <= N; j++) { const t = j / N, s = lerp(from, end, t), az = lerp(a0, a1, smoothstep(t, clear ? 0 : 0.05, clear && m < clear + 0.25 ? 0.3 : 0.75)), hang = smoothstep(s, QUARTER * 0.85, QUARTER + 0.03), on = scalp(az, s, lift * smoothstep(t, 0, 0.22) + 0.002), out = lift + bow * t + 0.002 * Math.sin(ph + t * 9), free = V(Math.sin(az) * (HEAD.r.x + out + 0.004), on.y, HEAD.c.z - Math.cos(az) * (HEAD.r.z * (Math.cos(az) > 0 ? 1.03 : 0.97) + out)), p = on.lerp(free, hang * 0.9); p.x += kink * Math.sin(ph + t * 13) * t; p.z += kink * Math.cos(ph * 2 + t * 11) * t; if (drape) { const low = smoothstep(MID - 0.075 - p.y, 0, 0.13), f = Math.cos(az); p.z -= drape * low * (f > 0 ? 0.062 : -0.03) * Math.abs(f) ** 0.6; p.x += Math.sin(az) * drape * low * 0.022; } path.push(p); }
      const pale = streak && r() < streaked * (1 + 1.2 * face) ? new THREE.Color(streak) : null, body = pale ?? B, fat = thick * (0.8 + r() * 0.45), own = pale ?? (D.length && r() < 0.55 ? D[Math.floor(r() * D.length)] : C), light = 0.82 + r() * 0.3;
      cards.rope(path, (t) => fat * (0.72 + 0.28 * smoothstep(t, 0, 0.15)) * (1 - 0.16 * t), (t) => A.clone().lerp(body, smoothstep(t, regrow * 0.35, regrow * 1.7)).lerp(own, smoothstep(t, ends, 1)).multiplyScalar(light), r, 0.7 + 0.3 * over, make);
    } });
  },
  // Short natural curls: tight little coils standing all over a rounded shape.
  round(cards, { root, mid, tip, len = 0.026, taper = 0.06, hat = false }) {
    if (hat) return; const r = rng(71), A = new THREE.Color(root), B = new THREE.Color(mid), C = new THREE.Color(tip);
    for (let i = 0; i < 5200; i++) {
      const az = (r() * 2 - 1) * Math.PI, y0 = roundRise(az) - 0.004, end = y0 > TOP ? growthAt(y0) : alongTo(y0), s = end * Math.sqrt(r()), y = heightAt(s), h = roundDepth(az, y, len, taper); if (h < 0.0011) continue;
      const base = scalp(az, s, 0), p = scalp(az, s, h * nap(base.x, base.y, base.z) - 0.003 * smoothstep(h, 0.002, 0.011)), N = p.clone().sub(base).normalize(), d = N.clone().multiplyScalar(0.9).add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.5)).normalize(), small = lerp(0.42, 1, smoothstep(h, 0.002, 0.012)), L = (0.0085 + r() * 0.0085) * small, shade = 0.6 + r() * 0.7, n = Math.floor(r() * 3), u = 0.5 + 0.25 * (0.172 + n * 0.328), kind = r();
      cards.add([0, 0.5, 1].map((t) => p.clone().addScaledVector(d, L * t).addScaledVector(N, -0.0012 * t * t)), () => V(r() - 0.5, r() - 0.5, r() - 0.5).addScaledVector(N, 0.5).normalize(), () => (0.0046 + 0.0016 * r()) * small, kind < 0.5 ? 3 : 2, (t) => A.clone().lerp(B, clamp(0.3 + t * 0.7, 0, 1)).lerp(C, 0.6 * smoothstep(t, 0.4, 1)).multiplyScalar(shade), 0.3, kind < 0.5 ? null : [u - 0.036, u + 0.036]);
    }
    const tiny = (az, y, L, w, shade, off) => { const p = scalp(az, y > TOP ? growthAt(y) : alongTo(y), off), N = p.clone().sub(HEAD.c).divide(HEAD.r).normalize(), d = N.clone().multiplyScalar(0.55).add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.7)).normalize(); cards.add([p, p.clone().addScaledVector(d, L)], () => V(r() - 0.5, r() - 0.5, r() - 0.5).addScaledVector(N, 0.8).normalize(), () => w, r() < 0.5 ? 3 : 0, (t) => A.clone().lerp(B, 0.25 + 0.45 * t).multiplyScalar(shade), 0.3); };
    for (let i = 0; i < 520; i++) { const az = (r() * 2 - 1) * 0.6; tiny(az, roundEdge(az) - 0.0012 + r() ** 1.5 * 0.019, 0.004 + r() * 0.004, 0.0024 + r() * 0.0016, 0.6 + r() * 0.6, 0.0006 + r() * 0.0014); } // the front line: small loose coils, so it isn't a ruled edge
  },
  // A wide natural afro: a dense soft middle, tufts breaking its outline, and single ringlets at the rim and over the forehead.
  cloud(cards, { root, mid, tip, coil = tip, crown = mid, size = 1, band = null, barrels = false }) {
    const r = rng(77), A = new THREE.Color(root), B = new THREE.Color(mid), C = new THREE.Color(tip), D = new THREE.Color(coil), E = new THREE.Color(crown), jitter = (k) => V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(k);
    const spread = (N, each) => { for (let i = 0; i < N; i++) { const y = 1 - ((i + 0.5) / N) * 1.9, m = Math.sqrt(Math.max(0, 1 - y * y)), q = i * 2.39996 + r() * 0.4, d = V(Math.cos(q) * m, y, Math.sin(q) * m), az = Math.atan2(d.x, -d.z); each(d, az, Math.max(0, Math.cos(az))); } };
    const lock = (start, d, L, w, column, tone, slice, droop, wild) => { const path = [start.clone()], p = start.clone(), turn = r() * 6.28; d.normalize(); for (let s = 1; s <= 4; s++) { d.addScaledVector(DOWN, droop).add(V(Math.sin(turn + s * 1.6), Math.sin(turn * 2 + s), Math.cos(turn + s * 1.6)).multiplyScalar(wild)).normalize(); p.addScaledVector(d, L / 4); path.push(p.clone()); } const axis = jitter(1).normalize(), roll = r() * 3.14, along = d.clone(); cards.add(path, () => axis.clone().applyAxisAngle(along, roll), w, column, tone, 0.3, slice); };
    spread(1050, (d, az, front) => { // tufts
      const k = (0.7 + r() * 0.14) * lumps(d) * size, p = puffPoint(d, k); p.sub(PUFF.c).multiplyScalar(squeeze(p, band)).add(PUFF.c); const low = puffFloor(az); if (p.y < low - 0.004 + r() * 0.01) return; const over = band ? p.y - bandLine(p) : 1; if (over > -0.026 && over < 0.026) return; const rise = band && over > 0 ? 1.1 * (1 - smoothstep(over, 0.026, 0.07)) : 0;
      const side = 1 - Math.max(0, d.y), shade = 0.6 + r() * 0.55, w = (0.012 + r() * 0.008) * size, high = smoothstep(d.y + (r() - 0.5) * 0.5, 0.25, 0.95), tone = (t) => A.clone().lerp(B.clone().lerp(E, high), clamp(0.35 + t * 0.7, 0, 1) * Math.min(1, shade)).lerp(C, smoothstep(t, 0.5, 1) * 0.7 * shade);
      lock(p, d.clone().add(jitter(0.9)).addScaledVector(DOWN, side * 0.35 + front * 0.3 - rise * 1.3), (0.03 + r() * 0.016) * size, (t) => w * (0.8 + 0.4 * Math.sin(Math.min(1, t * 1.2 + 0.15) * 2.4)), r() < 0.86 ? Math.floor(r() * 2) : 3, tone, null, rise ? 0.02 : 0.12, 0.25);
    });
    spread(560, (d, az, front) => { // ringlets
      const p = puffPoint(d, (0.95 + r() * 0.12) * lumps(d) * size); p.sub(PUFF.c).multiplyScalar(squeeze(p, band)).add(PUFF.c); const low = puffFloor(az), rim = Math.exp(-(((p.y - low) / 0.03) ** 2)); if (p.y < low + 0.002 || (band && Math.abs(p.y - bandLine(p) - 0.012) < 0.042) || (rim > 0.3 && Math.abs(az) > 1.9)) return; if (r() > 0.55 + rim * 0.45 && !barrels) return; if (barrels) p.lerp(PUFF.c, 0.05);
      const n = Math.floor(r() * 3), u = 0.5 + 0.25 * (0.172 + n * 0.328), shade = 0.75 + r() * 0.5, w = (0.0062 + r() * 0.0026) * size * (barrels ? 1.25 : 1), full = r() < (barrels ? 0.45 : 0.72), tone = (t) => B.clone().lerp(D, (full && barrels ? 0.3 : 1) * (barrels ? smoothstep(t, 0, 0.25) : smoothstep(t, 0.05, 0.5))).multiplyScalar(shade);
      lock(p, d.clone().multiplyScalar(1 - 0.5 * front).add(jitter(0.7)).addScaledVector(DOWN, 0.35 + rim * 0.9), (0.024 + r() * 0.014) * size * (1 + 0.2 * rim), (t) => (full ? w * 2 : w) * (1 - 0.25 * t), full ? Math.floor(r() * 2) : 2, tone, full ? null : [u - 0.036, u + 0.036], 0.3, 0.12);
    });
    for (let i = 0; i < 70; i++) { const az = (i % 2 ? 1 : -1) * (1.62 + r() * 0.75), y = MID - 0.075 + r() * 0.085, p = scalp(az, alongTo(y), 0.004 + r() * 0.03), w = 0.013 + r() * 0.006, shade = 0.55 + r() * 0.5; lock(p, V(p.x * 6, -0.35, 0.35).add(jitter(0.7)), 0.032 + r() * 0.014, () => w, Math.floor(r() * 2), (t) => A.clone().lerp(B, clamp(0.3 + t * 0.6, 0, 1) * shade).lerp(C, smoothstep(t, 0.5, 1) * 0.6 * shade), null, 0.2, 0.25); } // behind the ears
    if (!band) for (let i = 0; i < 84; i++) { // the front row, dropping over the forehead
      const az = (r() * 2 - 1) * 0.92, p = scalp(az, growth(az) - 0.004 - r() * 0.02, 0.006 + r() * 0.026), n = Math.floor(r() * 3), u = 0.5 + 0.25 * (0.172 + n * 0.328), shade = 0.75 + r() * 0.4, w = 0.006 + r() * 0.0024;
      lock(p, V(p.x * 3, -0.75, -0.7), 0.022 + r() * 0.022 + Math.abs(az) * 0.012, () => w, 2, (t) => B.clone().lerp(D, smoothstep(t, 0, 0.45)).multiplyScalar(shade), [u - 0.036, u + 0.036], 0.42, 0.06);
    }
  },
  // Tighter curls: separate locks that each wind their own way, full at the crown and sides, broken over the forehead, longer at the back.
  loops(cards, { root, mid, tip, ring = 0.0078, pitch = 0.054, brow = 0.012, sides = -0.104, back = -0.158, lift = 1.3 }) {
    const r = rng(53), A = new THREE.Color(root), B = new THREE.Color(mid), C = new THREE.Color(tip), up = V();
    // Each lock is steered like a pencil line: it swings from side to side on its way down and rolls up into a loop at the end.
    const lock = (a, from, len, out, { sweep = 0, wide = 0.0085, swing = 1.05, roll = 4.6, column = null, tone = 1, flip = 0, fall = 0.55, sheets = 2 }) => {
      const steps = Math.max(9, Math.round(len / 0.0062)), ds = len / steps, dir = r() > 0.5 ? 1 : -1, ph = r() * 6.28, wave = pitch * (0.85 + r() * 0.4), start = 0.6 + r() * 0.12, shade = (0.74 + r() * 0.46) * tone, col = column ?? [0, 1, 0, 2][Math.floor(r() * 4)], spin = roll * (0.75 + r() * 0.5);
      for (let q = 0; q < sheets; q++) { const path = [], phase = []; let u = q * 0.0035 * dir, v = 0;
        for (let i = 0; i <= steps; i++) { const t = i / steps, w = ph + (i * ds / wave) * 6.283 + q * 0.5, turn = swing * Math.sin(w) * smoothstep(t, 0, 0.2) * (1 - smoothstep(t, start, 1)) + dir * spin * smoothstep(t, start, 1.04);
          if (i) { u += Math.sin(turn) * ds; v += Math.cos(turn) * ds; } const az = a + sweep * t ** 0.9 + u / 0.09, o = 0.002 + out * smoothstep(t, 0, 0.3) * (1 - fall * t * t) + ring * 0.55 * (1 + Math.cos(w)) * smoothstep(t, 0.04, 0.3) + flip * smoothstep(t, start - 0.1, 1) + q * 0.002;
          path.push(scalp(az, from + v, o)); phase.push(w); }
        const round = (p) => scalp(Math.atan2(p.x, -(p.z - 0.01)), 0.13).sub(HEAD.c).setY((p.y - TOP) * 0.9).normalize(), at = (t) => phase[Math.min(steps, Math.round(t * steps))];
        cards.add(path, (p, t) => { const n = round(p), side = up.set(-n.z, 0, n.x).normalize(); return n.clone().addScaledVector(side, 0.5 * Math.sin(at(t) + 0.8)).normalize(); }, (t) => wide * (0.7 + 0.3 * smoothstep(t, 0, 0.25)) * (1 - 0.6 * smoothstep(t, start - 0.15, 1)), col, (t) => A.clone().lerp(B, clamp(0.25 + t * 0.95, 0, 1)).lerp(C, 0.75 * smoothstep(t, 0.45, 1)).multiplyScalar(shade * (0.95 + 0.26 * Math.cos(at(t)))), 0.3);
      }
    };
    const end = (a) => { const m = Math.abs(a); return MID + lerp(lerp(brow, sides, smoothstep(m, 0.5, 1.0)), back, smoothstep(m, 1.15, 2.0)); };
    // close to the head: short dark locks that hide the scalp
    for (let i = 0; i < 150; i++) { const a = ((i + r()) / 150) * 6.283 - 3.1416, g0 = growth(a), from = Math.sqrt(r()) * g0 * (i % 3 ? 0.96 : 0.3), m = Math.abs(a), face = 1 - smoothstep(m, 0.45, 0.9), room = alongTo(end(a)) - from; lock(a, from, Math.min(0.14, Math.max(0.03, room * 0.95)), 0.003 + r() * 0.004, { wide: 0.013, swing: 0.6, roll: 1.5, fall: 1, tone: 0.55, sweep: Math.sign(a) * 0.22 * face, sheets: 1 }); }
    // the locks you see, from the hairline up to the crown
    for (let i = 0; i < 200; i++) {
      const a = ((i * 0.61803) % 1) * 6.283 - 3.1416 + (r() - 0.5) * 0.12, m = Math.abs(a), g0 = growth(a), h = (i + 0.5) / 200, from = g0 * (1 - h * 0.97), face = 1 - smoothstep(m, 0.45, 0.95), rear = smoothstep(m, 1.4, 2.2), low = alongTo(end(a) + (r() - 0.45) * lerp(0.075, 0.034, face)), len = Math.min(low - from, lerp(0.15 + 0.03 * rear, 0.108, face) * (0.8 + r() * 0.45)); if (len < 0.028) continue;
      lock(a, from, len * 1.24, (0.005 + 0.017 * h * (0.7 + r() * 0.5) + 0.004 * (1 - face)) * lift, { sweep: (a > -0.12 ? 1 : -1) * (0.12 + r() * 0.34) * face + (r() - 0.5) * 0.34 * (1 - face), wide: lerp(0.0105, 0.0072, face) + r() * 0.0035, swing: 0.9 + r() * 0.4, roll: lerp(5, 3.4, face), fall: lerp(0.5, 0.8, rear), flip: (0.003 + r() * r() * 0.028) * (1 - face * 0.6), tone: 0.85 + 0.25 * h });
    }
    for (let i = 0; i < 22; i++) { const a = (i / 22 - 0.5) * 1.5 + (r() - 0.5) * 0.08; lock(a, growth(a) - 0.03 - r() * 0.02, 0.055 + r() * 0.036, 0.010 + r() * 0.006, { sweep: Math.sign(a) * (r() * 0.2), wide: 0.0045 + r() * 0.002, swing: 1.1, roll: 4.4, column: r() > 0.4 ? 0 : 2, tone: 1.05, sheets: 1 }); } // broken curls over the forehead
    for (let i = 0; i < 20; i++) { const a = (r() > 0.5 ? 1 : -1) * (1 + r() * 2.14), m = Math.abs(a); lock(a, growth(a) * (0.15 + r() * 0.6), 0.075 + r() * 0.05, 0.022 + r() * 0.012, { sweep: (r() - 0.5) * 0.7, wide: 0.007, swing: 1.2, column: 3, tone: 1.1, flip: 0.012 * r(), sheets: 1 }); if (m > 3.14) break; } // flyaways
  },
  // Loose curls: separate locks that each wind their own way, full at the crown and sides, broken over the forehead, longer at the back.
  curls(cards, { root, mid, tip, ring = 0.0098, pitch = 0.068, brow = 0.016, sides = -0.084, back = -0.132, lift = 1 }) {
    const r = rng(53), A = new THREE.Color(root), B = new THREE.Color(mid), C = new THREE.Color(tip), up = V();
    const lock = (a, from, len, out, { sweep = 0, wide = 0.0085, R = ring, column = null, tone = 1, flip = 0, fall = 0.55, sheets = 2, stop = 9 }) => {
      const turns = (len / pitch) * (0.85 + r() * 0.35), dir = r() > 0.5 ? 1 : -1, ph = r() * 6.28, steps = Math.max(9, Math.round(turns * 11)), shade = (0.74 + r() * 0.46) * tone, col = column ?? [0, 1, 0, 2][Math.floor(r() * 4)];
      for (let q = 0; q < sheets; q++) { const off = q ? 0.9 : 0, path = [], twist = [];
        for (let i = 0; i <= steps; i++) { const t = i / steps, w = ph + dir * t * turns * 6.283 + off, k = R * smoothstep(t, 0.02, 0.4) * (1 + 0.35 * t), down = Math.min(from + len * t * (1 - 0.1 * t), stop) + k * 0.5 * Math.sin(w * 1 + 1.2), az = a + sweep * t ** 0.9 + (Math.cos(w) * k * 0.95) / 0.088, o = 0.002 + out * smoothstep(t, 0, 0.3) * (1 - fall * t * t) + k * (1 + Math.sin(w)) * 0.8 + flip * t ** 3;
          path.push(scalp(az, down, o)); twist.push(w); }
        const round = (p) => scalp(Math.atan2(p.x, -(p.z - 0.01)), 0.13).sub(HEAD.c).setY((p.y - TOP) * 0.9).normalize();
        cards.add(path, (p, t) => { const n = round(p), w = twist[Math.min(steps, Math.round(t * steps))], side = up.set(-n.z, 0, n.x).normalize(); return n.clone().multiplyScalar(0.8 + 0.36 * Math.sin(w)).addScaledVector(side, 0.55 * Math.cos(w)).normalize(); }, (t) => wide * (0.7 + 0.3 * smoothstep(t, 0, 0.25)) * (1 - 0.62 * t * t), col, (t) => A.clone().lerp(B, clamp(0.25 + t * 0.95, 0, 1)).lerp(C, 0.75 * smoothstep(t, 0.45, 1)).multiplyScalar(shade * (0.86 + 0.2 * Math.sin((twist[Math.min(steps, Math.round(t * steps))] ?? 0)))), 0.3);
      }
    };
    const end = (a) => { const m = Math.abs(a); return MID + lerp(lerp(brow, sides, smoothstep(m, 0.5, 1.0)), back, smoothstep(m, 1.5, 2.4)); };
    // close to the head: short dark locks that hide the scalp
    for (let i = 0; i < 150; i++) { const a = ((i + r()) / 150) * 6.283 - 3.1416, g0 = growth(a), from = Math.sqrt(r()) * g0 * (i % 3 ? 0.96 : 0.3), m = Math.abs(a), face = 1 - smoothstep(m, 0.45, 0.9), room = alongTo(end(a)) - from; lock(a, from, Math.min(0.075, Math.max(0.03, room * 0.8)), 0.003 + r() * 0.004, { wide: 0.013, R: 0.004, tone: 0.55, sweep: Math.sign(a) * 0.22 * face, sheets: 1, stop: alongTo(end(a)) }); }
    // the locks you see, from the hairline up to the crown
    for (let i = 0; i < 200; i++) {
      const a = ((i * 0.61803) % 1) * 6.283 - 3.1416 + (r() - 0.5) * 0.12, m = Math.abs(a), g0 = growth(a), h = (i + 0.5) / 200, from = g0 * (1 - h * 0.97), face = 1 - smoothstep(m, 0.45, 0.95), rear = smoothstep(m, 1.4, 2.2), low = alongTo(end(a) + (r() - 0.42) * lerp(0.05, 0.034, face)), len = Math.min(low - from, lerp(0.14, 0.1, face) * (0.8 + r() * 0.45)); if (len < 0.028) continue;
      lock(a, from, len, (0.005 + 0.017 * h * (0.7 + r() * 0.5) + 0.004 * (1 - face)) * lift, { sweep: (a > -0.12 ? 1 : -1) * (0.12 + r() * 0.34) * face + (r() - 0.5) * 0.34 * (1 - face), wide: lerp(0.0112, 0.0078, face) + r() * 0.004, R: ring * lerp(0.8 + r() * 0.5, 0.62 + r() * 0.35, face) * (1 - 0.38 * Math.exp(-(((m - 1.05) / 0.35) ** 2))), flip: (0.004 + r() * 0.016) * (1 - face * 0.7), tone: 0.85 + 0.25 * h });
    }
    for (let i = 0; i < 22; i++) { const a = (i / 22 - 0.5) * 1.5 + (r() - 0.5) * 0.08; lock(a, growth(a) - 0.03 - r() * 0.02, 0.055 + r() * 0.036, 0.010 + r() * 0.006, { sweep: Math.sign(a) * (r() * 0.2), wide: 0.0042 + r() * 0.002, R: 0.0065 + r() * 0.003, column: r() > 0.4 ? 0 : 2, tone: 1.05, sheets: 1 }); } // broken curls over the forehead
    for (let i = 0; i < 20; i++) { const a = (r() > 0.5 ? 1 : -1) * (1 + r() * 2.14), m = Math.abs(a); lock(a, growth(a) * (0.15 + r() * 0.6), 0.075 + r() * 0.05, 0.022 + r() * 0.012, { sweep: (r() - 0.5) * 0.7, wide: 0.007, R: 0.01 + r() * 0.004, column: 3, tone: 1.1, flip: 0.012 * r(), sheets: 1, stop: alongTo(end(a) - 0.012) }); if (m > 3.14) break; } // flyaways
  },
  // Buzzed on top with a hard front edge, shaved at the sides, and grown long down the back.
  skullet(cards, { root, mid, tip }) {
    const r = rng(61), A = new THREE.Color(root), B = new THREE.Color(mid), C = new THREE.Color(tip), out = (p) => p.clone().sub(HEAD.c).normalize();
    for (let i = 0; i < 2700; i++) { // the crop, brushed forward
      const a = (r() * 2 - 1) * Math.PI, y0 = cropEdge(a), low = y0 > TOP ? growthAt(y0) : alongTo(y0), s = Math.sqrt(r()) * (low + 0.004), L = 0.011 + r() * 0.006, base = scalp(a, s, 0.0012 + 0.0038 * smoothstep(-Math.abs(a), -1.5, -0.5)), fwd = V(0, 0, -1), n = out(base); fwd.addScaledVector(n, -fwd.dot(n)).normalize(); const shade = 0.6 + r() * 0.6, path = [0, 0.5, 1].map((t) => base.clone().addScaledVector(fwd, L * t).addScaledVector(n, 0.0042 * Math.sin(t * 2.2))); if (path[2].z < -0.05 && path[2].y < frontEdge(path[2].x) - r() * r() * 0.009 || Math.abs(a) < 2.1 && Math.min(path[0].y, path[2].y) < cropEdge(a) - 0.004 + r() * 0.03 * smoothstep(Math.abs(a), 0.6, 1)) continue;
      cards.add(path, out, (t) => 0.0036 * (1 - 0.35 * t), Math.floor(r() * 2), (t) => A.clone().lerp(B, 0.3 + t * 0.6).multiplyScalar(shade), 0.1);
    }
    for (let i = 0; i < 190; i++) { // the long back, in soft waves
      const group = Math.floor(r() * 26), g = (k) => { const q = Math.sin((group + 1) * 91.7 + k * 17.3) * 43758.5; return q - Math.floor(q); }, a0 = Math.PI + (g(1) - 0.5) * 1.85 + (r() - 0.5) * 0.17, from = QUARTER * (0.62 + r() * 0.8), end = alongTo(MID - 0.105 - g(2) * 0.055 - r() * 0.012 + 0.03 * Math.abs(a0 - Math.PI)), ph = g(3) * 6.28 + (r() - 0.5) * 0.7, k = 0.075 + g(4) * 0.05, lift = 0.004 + r() * 0.012 + g(5) * 0.005, shade = 0.7 + r() * 0.65, path = [], len = end - from, wave = len / 0.052 * 6.283, kick = g(6) * 0.006 - 0.003;
      for (let j = 0; j <= 20; j++) { const t = j / 20, w = ph + t * wave * 0.8; path.push(scalp(a0 + k * Math.sin(w) * smoothstep(t, 0.15, 0.7), lerp(from, end, t), 0.002 + lift * smoothstep(t, 0, 0.4) * (1 - 0.72 * smoothstep(t, 0.45, 0.85)) + 0.0045 * (1 + Math.sin(w + 1.5)) * smoothstep(t, 0.2, 0.7) + kick * t ** 4)); }
      cards.add(path, (p) => scalp(Math.atan2(p.x, -(p.z - 0.01)), 0.13).sub(HEAD.c).setY((p.y - TOP) * 0.9).normalize(), (t) => 0.0085 * (0.75 + 0.25 * smoothstep(t, 0, 0.3)) * (1 - 0.6 * t * t), Math.floor(r() * 3), (t) => A.clone().lerp(B, clamp(0.25 + t, 0, 1)).lerp(C, 0.7 * smoothstep(t, 0.35, 1)).multiplyScalar(shade), 0.25);
    }
  },
  // Short on top and brushed up into small points, faded at the sides and back.
  crop(cards, { root, mid, tip, len = 0.024, rise = 0.8, hat = false }) {
    if (hat) return; const r = rng(67), A = new THREE.Color(root), B = new THREE.Color(mid), C = new THREE.Color(tip), out = (p) => p.clone().sub(HEAD.c).normalize();
    const lay = (n, lift, long, wide, level) => { for (let i = 0; i < n; i++) {
      const a = (r() * 2 - 1) * Math.PI, y0 = fadeEdge(a), low = y0 > TOP ? growthAt(y0) : alongTo(y0), s = Math.sqrt(r()) * (low + 0.002), base = scalp(a, s, 0.0012), N = out(base), own = (k) => { const q = Math.sin((Math.round(base.x * 95) * 12.9898 + Math.round(base.z * 95) * 78.233 + k * 37.7)) * 43758.5; return q - Math.floor(q); }, edge = smoothstep(low - s, 0, 0.03), side = smoothstep(Math.abs(a), 0.8, 1.4) * smoothstep(s, 0.07, 0.12), L = long * (0.72 + r() * 0.5) * (0.42 + 0.58 * edge) * (1 - 0.55 * side), tuft = V((own(1) - 0.5) * 1.3, 0, (own(2) - 0.5) * 0.9 - 0.5), d = N.clone().multiplyScalar(lift * (0.6 + 0.4 * edge)).add(tuft.multiplyScalar(0.75)).normalize(), shade = 0.62 + r() * 0.6, path = [0, 0.33, 0.66, 1].map((t) => base.clone().addScaledVector(d, L * t).addScaledVector(V(0, -1, -0.35), L * 0.22 * t * t * (1 - level * 0.7)).addScaledVector(N, 0.001)); if (Math.abs(a) < 0.95 && base.y < fadeEdge(a) + 0.0015 * r()) continue;
      cards.add(path, () => V(r() - 0.5, r() - 0.5, r() - 0.5).addScaledVector(N, 0.8).normalize(), (t) => wide * (1 - 0.72 * t * t), Math.floor(r() * 4), (t) => A.clone().lerp(B, clamp(0.2 + t * 0.7, 0, 1) * shade).lerp(C, smoothstep(t, 0.5, 1) * 0.6 * shade), 0.15);
    } };
    lay(1500, 0.55, len * 0.62, 0.0042, 0.2); lay(1700, rise, len, 0.0036, 1);
  },
  // A grown-out shag: layers combed from the crown, a long broken fringe and pieces that frame the face.
  layers(cards, { root, mid, tip, sides = -0.066, back = -0.098, brow = -0.004, hat = false, wave = 0.07, volume = 1, curl = 0, turns = 14, spikes = 0, fine = 0 }) {
    const r = rng(41), A = new THREE.Color(root), B = new THREE.Color(mid), C = new THREE.Color(tip);
    const lay = (a, from, to, out, { sweep = 0, flick = 0, wide = 0.012, level = 0.5, steps = curl ? 18 : 10, lean = 0, phase = r() * 6.28 }) => {
      const path = [], ph = phase, shade = 0.6 + r() * 0.6; for (let i = 0; i <= steps; i++) { const t = i / steps, az = a + sweep * t ** 1.3 + wave * Math.sin(ph + t * 6) * t + curl * Math.sin(ph * 2 + t * turns) * smoothstep(t, 0.05, 0.45); path.push(scalp(az, lerp(from, to, t), out * smoothstep(t, 0, 0.25) * (1 - 0.25 * t) + flick * t * t + 0.0012 + curl * 0.032 * (1 + Math.cos(ph * 2 + t * turns)) * smoothstep(t, 0.05, 0.45))); }
      cards.add(path, (p) => scalp(Math.atan2(p.x, -(p.z - 0.01)), 0.13).sub(HEAD.c).setY((p.y - TOP) * 0.9).normalize().add(V(lean * p.z * 9, 0, -lean * p.x * 9)), (t) => wide * (0.75 + 0.25 * smoothstep(t, 0, 0.2)) * (fine ? (1 - 0.35 * t) * (1 - 0.92 * t ** 5) : 1 - 0.62 * t * t), Math.floor(r() * 4), (t) => A.clone().lerp(B, clamp(0.2 + level * 0.6 + t * 0.3, 0, 1) * shade).lerp(C, smoothstep(t, 0.35, 1) * 0.6 * shade), 0.22);
    };
    const stop = (a) => { const m = Math.abs(a); return MID + lerp(lerp(brow, sides, smoothstep(m, 0.42, 0.95)), back, smoothstep(m, 1.6, 2.5)); }, cover = hat ? alongTo(MID + 0.036) : 0;
    const each = fine ? 150 : 96; for (let layer = 0; layer < 4; layer++) for (let i = 0; i < each; i++) {
      const chunks = [22, 19, 16, 13][layer] * (fine ? 1.6 : 1) | 0, spot = ((i + r() * 0.9) / each) * chunks, own = Math.floor(spot), mine = (k) => { const q = Math.sin((own + 1) * 78.23 + layer * 37.7 + k * 12.9) * 43758.5; return q - Math.floor(q); };
      const a = ((own + 0.5 + (spot - own - 0.5) * [0.95, 0.8, 0.66, 0.58][layer] + (mine(1) - 0.5) * 0.5) / chunks) * Math.PI * 2 - Math.PI, m = Math.abs(a), edge = growth(a), from = Math.max(cover, edge * [0.9 - r() * 0.16, 0.66 - r() * 0.2, 0.42 - r() * 0.2, r() * 0.24][layer]); if (hat && (layer > 2 || m < 0.55)) continue;
      const face = 1 - smoothstep(m, 0.5, 1), end = alongTo(stop(a) + (mine(2) - 0.42) * lerp(0.062, 0.036, face) + (r() - 0.5) * (fine ? 0.03 : 0.014) + layer * lerp(0.009, 0.002, face)); if (end < from + 0.03) continue;
      lay(a, from, end, (0.0025 + layer * 0.0038 + mine(6) * 0.0035 * layer + r() * 0.003) * volume * (hat ? 0.45 : 1), { sweep: (a > -0.45 ? 1 : -1) * (0.2 + mine(3) * 0.28) * face + (mine(3) - 0.5) * 0.3 * (1 - face), flick: (mine(4) - 0.4) * 0.022 * (1 - face * 0.6), wide: (0.0095 + r() * 0.006) * (fine ? 0.62 : 1), level: layer / 3, lean: (mine(5) - 0.5) * 0.7, phase: curl ? mine(7) * 6.28 + (r() - 0.5) * 1.1 : undefined });
    }
    if (hat) return;
    for (let n = curl ? 46 : 26, i = 0; i < n; i++) lay((i / n) * 6.283, 0.001 + r() * 0.012, 0.075 + r() * 0.05, (0.013 + r() * 0.005) * volume, { sweep: 0.5, wide: curl ? 0.019 : 0.015, level: 1 }); // the whorl at the crown
    for (let i = 0; i < spikes; i++) { // backcombed pieces that stand off the crown and kick out at the ends
      const a = r() * 6.283 - 3.1416, m = Math.abs(a), s0 = r() * 0.1, base = scalp(a, s0, 0.004), n = base.clone().sub(HEAD.c).normalize(), d = n.clone().multiplyScalar(1).add(V((r() - 0.5) * 1.1 + Math.sin(a) * 0.5, 0.15, (r() - 0.5) * 0.9 - 0.15)).normalize(), L = 0.03 + r() * 0.038, fall = 0.35 + r() * 0.7, path = []; if (m < 0.5 && s0 > 0.06) continue; for (let j = 0; j <= 8; j++) { const t = j / 8; path.push(base.clone().addScaledVector(d, L * t).addScaledVector(DOWN, L * fall * t * t).add(V(Math.sin(a) * L * 0.3 * t * t, 0, 0))); }
      const shade = 0.75 + r() * 0.5; cards.add(path, () => n.clone().add(V(0, 0.4, 0)).normalize(), (t) => 0.0085 * (1 - 0.7 * t * t), Math.floor(r() * 4), (t) => A.clone().lerp(B, clamp(0.35 + t * 0.6, 0, 1) * shade).lerp(C, smoothstep(t, 0.3, 1) * 0.7 * shade), 0.25);
    }
    for (let i = 0; i < 90; i++) { const a = (r() * 2 - 1) * 1.5, e = growth(a); lay(a, e - 0.006, e + 0.012 + r() * 0.016, 0.0012, { sweep: Math.sign(a) * 0.12, wide: 0.0045, level: 0.2, steps: 4 }); } // short new hair softens the hairline
  },
};
// The solid parts under the cards: an afro's inside, or a close cap over the crown.
export function underlay(name, { root, mid, tip, crown = mid, size = 1, band = null }) {
  if (name !== 'cloud') return null;
  const key = 'puff' + JSON.stringify([root, mid, tip, crown, size, band]); if (made[key]) return made[key];
  const g = new THREE.SphereGeometry(1, 72, 48), p = g.attributes.position, uv = g.attributes.uv, col = [], d = V(), A = new THREE.Color(root), B = new THREE.Color(mid), C = new THREE.Color(tip);
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize(); const q = puffPoint(d, 0.76 * lumps(d) * size * (1 + 0.02 * Math.sin(d.x * 41 + d.y * 37) * Math.sin(d.z * 43))); q.sub(PUFF.c).multiplyScalar(squeeze(q, band)).add(PUFF.c);
    const low = puffFloor(Math.atan2(d.x, -d.z)) + 0.004, under = smoothstep(low - q.y, -0.01, 0.03); if (q.y < low) q.y = low + (low - q.y) * 0.12; q.x *= 1 - 0.5 * under; q.z = lerp(q.z, 0.02, 0.5 * under); if (band) { const k = 1 - smoothstep(Math.abs(q.y - bandLine(q)), 0.026, 0.044); if (k > 0) { const s = scalp(Math.atan2(q.x, -(q.z - HEAD.c.z)), q.y > TOP ? growthAt(q.y) : alongTo(q.y), 0.001); q.x = lerp(q.x, s.x, k); q.z = lerp(q.z, s.z, k); } } p.setXYZ(i, q.x, q.y, q.z);
    uv.setXY(i, uv.getX(i) * 7, uv.getY(i) * 4); const c = A.clone().lerp(B, clamp(0.55 + 0.35 * d.y, 0, 1) * (1 - under)).lerp(new THREE.Color(crown), 0.5 * smoothstep(d.y, 0.3, 1)); col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return made[key] = g;
}
export const underMaterial = (name) => ['skullet', 'dreads', 'locs', 'crop', 'round'].includes(name) ? new THREE.MeshLambertMaterial({ map: buzzTexture(), vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }) : new THREE.MeshLambertMaterial({ map: matTexture(), vertexColors: true, side: THREE.DoubleSide });
// A silk square tied over the top of the head: smooth over the crown, folded at its edge, knotted low at the back.
const scarfEdge = (az) => MID + lerp(0.052, -0.012, (1 - Math.cos(az)) / 2) + 0.004 * Math.sin(az * 2);
const alongAt = (y) => (y > TOP ? growthAt(y) : alongTo(y));
export function headscarf() {
  if (made.scarf) return made.scarf; const pos = [], uv = [], idx = [], N = 96, M = 26, W = M + 1;
  for (let i = 0; i <= N; i++) { const az = (i / N) * Math.PI * 2 - Math.PI, end = alongAt(scarfEdge(az)); for (let j = 0; j <= M; j++) { const t = j / M, k = Math.min(1, t / 0.94), roll = Math.max(0, (t - 0.94) / 0.06), tight = smoothstep(k, 0.72, 1), o = 0.0185 - 0.0065 * tight + 0.0022 * tight * Math.sin(az * 17 + Math.sin(az * 5) * 2) + (0.002 * Math.sin(az * 5 + k * 7) + 0.0014 * Math.sin(az * 11 - k * 9)) * k * (1 - 0.5 * tight) - 0.011 * roll, p = scalp(az, end * k - 0.004 * roll, o); pos.push(p.x, p.y, p.z); const R = (end * k) * 7.5; uv.push(0.5 + Math.sin(az) * R, 0.5 - Math.cos(az) * R); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const add = (g) => { const b = pos.length / 3; pos.push(...g.attributes.position.array); for (let i = 0; i < g.attributes.uv.count; i++) uv.push(g.attributes.uv.getX(i) * 0.3, g.attributes.uv.getY(i)); for (const k of g.index.array) idx.push(b + k); };
  const back = scalp(Math.PI, alongAt(scarfEdge(Math.PI)), 0.02), knot = new THREE.SphereGeometry(1, 16, 12); knot.scale(0.017, 0.012, 0.011); knot.translate(back.x, back.y, back.z + 0.004); add(knot);
  for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([back.clone(), V(s * 0.014, back.y - 0.02, back.z + 0.016), V(s * 0.03, back.y - 0.062, back.z + 0.012), V(s * 0.026, back.y - 0.112, back.z + 0.016)]), g = new THREE.TubeGeometry(c, 18, 0.011, 8, false), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 9) / 18, m = c.getPointAt(t), f = 0.25 + 0.3 * (1 - t); p.setZ(i, m.z + (p.getZ(i) - m.z) * f); p.setX(i, m.x + (p.getX(i) - m.x) * (0.8 + 0.9 * t)); } add(g); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return made.scarf = g;
}
// A towelling headband pressed into the hair.
export function headband() {
  if (made.band) return made.band;
  const pos = [], uv = [], idx = [], N = 96, prof = [[-0.022, -0.001], [-0.022, 0.0035], [-0.015, 0.0064], [0, 0.0074], [0.015, 0.0064], [0.022, 0.0035], [0.022, -0.001]];
  for (let i = 0; i <= N; i++) { const az = (i / N) * Math.PI * 2 - Math.PI, back = 1 - Math.max(0, Math.cos(az)), y0 = bandLine(scalp(az, QUARTER)); prof.forEach(([y, o], j) => { const q = scalp(az, y0 + y > TOP ? (QUARTER * 2 / Math.PI) * Math.acos(Math.min(1, (y0 + y - TOP) / HEAD.r.y)) : alongTo(y0 + y), o + 0.01 + back * 0.02); pos.push(q.x, q.y, q.z); uv.push((i / N) * 20, j / (prof.length - 1)); }); }
  const M = prof.length; for (let i = 0; i < N; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + M; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return made.band = g;
}
export function haircut(name, options) {
  const key = name + JSON.stringify(options); if (made[key]) return made[key]; if (name === 'buzz') return made[key] = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  const cards = ['dreads', 'locs'].includes(name) ? new Ropes() : new Cards(); cuts[name](cards, options); return made[key] = cards.geometry();
}
