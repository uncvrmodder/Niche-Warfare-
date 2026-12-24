// Hair made of cards: strips that follow a combed path over the skull, each carrying a painted lock of strands.
// Positions are measured from the head joint. Everything about a haircut is in one merged mesh.
import * as THREE from 'three';
import { rng } from './textures.js';
import { V } from './shapes.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils, MID = 0.095, textures = {};
const HEAD = { c: V(0, MID + 0.02, 0.006), r: V(0.0755, 0.091, 0.097) }; // an ellipsoid just outside the skull
const DOWN = V(0, -1, 0);

// Four locks side by side, root at the top. Brightness is painted; the haircut supplies the colour.
function lockTexture(kind) {
  if (textures[kind]) return textures[kind];
  const c = document.createElement('canvas'), W = 1024, H = 512, r = rng(kind.length * 97); c.width = W; c.height = H; const g = c.getContext('2d'); g.lineCap = 'round'; g.lineJoin = 'round';
  for (let k = 0; k < 4; k++) {
    const cx = 128 + k * 256; g.save(); g.beginPath(); g.rect(k * 256 + 2, 0, 252, H); g.clip();
    if (kind === 'curl') {
      const groups = [0, 1, 2].map(() => ({ ph: r() * 6.28, off: (r() - 0.5) * 120, f: 4.2 + r() * 2 }));
      const strands = Array.from({ length: 74 }, (_, i) => { const q = groups[Math.floor(r() * 3)], stray = i < 12; return { ph: q.ph + (r() - 0.5) * (stray ? 6 : 1.3), off: q.off * (stray ? 1.5 : 1) + (r() - 0.5) * 40, f: q.f * (stray ? 0.8 + r() * 0.5 : 1), amp: 20 + r() * 20, end: 0.66 + r() * 0.34, w: (stray ? 1.6 : 2.2) + r() * 2, b: 0.6 + r() * 0.4 }; });
      const segs = []; // paint the far side of every coil before the near side
      for (const s of strands) for (let i = 0; i < 90; i++) { const t = (i / 90) * s.end, t2 = ((i + 1.4) / 90) * s.end, at = (q) => { const a = s.ph + q * s.f * 6.28, A = s.amp * smoothstep(q, -0.1, 0.25) * (1 - 0.45 * q); return [cx + s.off * lerp(0.75, 1, q) * (1 - 0.35 * q * q) + Math.sin(a) * A, q * H, Math.cos(a)]; }; segs.push([at(t), at(t2), s, t]); }
      segs.sort((a, b) => a[0][2] - b[0][2]);
      for (const [a, b, s, t] of segs) { const v = Math.round(255 * s.b * lerp(0.28, 1, (a[2] + 1) / 2) ** 1.2); g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = s.w * (1 - 0.5 * smoothstep(t / s.end, 0.7, 1)); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    } else {
      const tips = Array.from({ length: 5 }, (_, i) => cx + (i - 2) * 44 + (r() - 0.5) * 30), strands = Array.from({ length: 190 }, () => { const x = cx + (r() - 0.5) * 236, tip = tips.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)); return { x, tip: lerp(x, tip, 0.45 + r() * 0.4), end: 0.62 + r() * 0.38, w: 1.6 + r() * 3.4, b: r(), bow: (r() - 0.5) * 26 }; }).sort((a, b) => a.b - b.b);
      for (const s of strands) { // each strand narrows to its own end
        const v = Math.round(255 * (0.32 + 0.68 * s.b ** 0.8)), n = 7; g.strokeStyle = `rgb(${v},${v},${v})`; let px = s.x, py = -4;
        for (let i = 1; i <= n; i++) { const t = i / n, x = lerp(s.x, s.tip, t * t) + Math.sin(t * 3.14) * s.bow, y = t * s.end * H; g.lineWidth = s.w * (1 - 0.75 * t ** 3); g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke(); px = x; py = y; }
      }
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return textures[kind] = t;
}

class Cards {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.dir = []; this.idx = []; }
  // path: points from root to tip. face: which way the flat side looks. tone(t) gives a colour.
  add(path, face, width, column, tone, bulge = 0.18) {
    const base = this.pos.length / 3, n = path.length - 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = path[i], T = (path[Math.min(n, i + 1)]).clone().sub(path[Math.max(0, i - 1)]).normalize(), side = T.clone().cross(face(p, t)).normalize(), out = side.clone().cross(T).normalize(), w = width(t), c = tone(t, p), round = p.clone().sub(HEAD.c).divide(HEAD.r).normalize();
      for (const k of [-1, 0, 1]) {
        const q = p.clone().addScaledVector(side, k * w).addScaledVector(out, k ? -bulge * w : 0); this.pos.push(q.x, q.y, q.z);
        const m = round.clone().multiplyScalar(1.1).addScaledVector(out, 0.55 * Math.sign(out.dot(round) || 1)).addScaledVector(side, k * 0.45).normalize(); this.nor.push(m.x, m.y, m.z);
        this.col.push(c.r, c.g, c.b); this.uv.push((column + 0.5 + k * 0.49) / 4, t); this.dir.push(T.x, T.y, T.z);
      }
      if (i < n) for (let k = 0; k < 2; k++) { const a = base + i * 3 + k, b = a + 3; this.idx.push(a, a + 1, b, b, a + 1, b + 1); }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.col, 3], ['uv', this.uv, 2], ['strand', this.dir, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    g.setIndex(this.idx); return g;
  }
}

// Hair catches light in bands across the strands, not in round spots.
export function hairMaterial(kind, shine = 0.3, tip = 1) {
  const m = new THREE.MeshStandardMaterial({ map: lockTexture(kind), vertexColors: true, alphaTest: 0.36, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.6 }); m.alphaToCoverage = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.shine = { value: new THREE.Vector2(shine, tip) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 strand; varying vec3 vStrand;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvStrand = normalMatrix * strand;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vStrand; uniform vec2 shine;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);') // both faces of a card are lit as the outside of the hair
      .replace('#include <opaque_fragment>', `outgoingLight = totalDiffuse + totalEmissiveRadiance;
      #if NUM_DIR_LIGHTS > 0
      { vec3 T = normalize(vStrand), E = normalize(vViewPosition); float bright = diffuseColor.r + diffuseColor.g + diffuseColor.b;
        #pragma unroll_loop_start
        for (int i = 0; i < NUM_DIR_LIGHTS; i++) { { vec3 L = directionalLights[i].direction, h = normalize(L + E); float a = dot(T, h) + .12, b = dot(T, h) - .1, lit = saturate(dot(normal, L) * .8 + .3);
          outgoingLight += directionalLights[i].color * lit * shine.x * (pow(max(0., 1. - a * a), 90.) * .055 + diffuseColor.rgb * pow(max(0., 1. - b * b), 22.) * .5) * saturate(bright * 6.); } }
        #pragma unroll_loop_end
      }
      #endif
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'hair'; return m;
}

const onHead = (az, pol, out = 0) => V(Math.sin(pol) * Math.sin(az) * (HEAD.r.x + out), Math.cos(pol) * (HEAD.r.y + out), -Math.sin(pol) * Math.cos(az) * (HEAD.r.z + out)).add(HEAD.c);
// How far down from the crown hair grows at each angle round the head: forehead, temple, over the ear, nape.
const hairline = (az) => { const a = Math.abs(az); return a < 0.7 ? 1.02 : a < 1.25 ? lerp(1.02, 1.62, smoothstep(a, 0.7, 1.25)) : a < 1.75 ? lerp(1.62, 1.72, smoothstep(a, 1.25, 1.75)) : lerp(1.72, 2.2, smoothstep(a, 1.75, 2.5)); };

// Walks a lock down the head from its root: along the scalp, then falling, never through the skull.
function comb(root, dir, length, { lift = 0.006, fall = 0.3, sweep = null, wave = 0, seed = 0, steps = 8 }) {
  const path = [root.clone()], p = root.clone(), d = dir.clone().normalize(), h = length / steps;
  for (let i = 0; i < steps; i++) {
    const t = i / steps, n = p.clone().sub(HEAD.c).divide(HEAD.r), tang = DOWN.clone().addScaledVector(n.clone().normalize(), n.y).normalize();
    d.lerp(tang, 0.4).addScaledVector(DOWN, fall * (0.3 + t)); if (sweep) d.addScaledVector(sweep(p, t), 1);
    if (wave) d.addScaledVector(V(Math.sin(seed + t * 7), 0, Math.cos(seed * 1.7 + t * 6)), wave);
    d.normalize(); p.addScaledVector(d, h);
    const q = p.clone().sub(HEAD.c), k = q.clone().divide(HEAD.r.clone().addScalar(lift * smoothstep(t, 0, 0.3) + 0.002)).length(); if (k < 1 && p.y > MID - 0.055) p.copy(q.divideScalar(k).add(HEAD.c));
    path.push(p.clone());
  }
  return path;
}

const cuts = {
  // A wide natural afro: soft coiled clumps of uneven length, falling onto the forehead and over the ears.
  cloud(cards, { root, mid, tip, size = 1 }) {
    const r = rng(77), A = new THREE.Color(root), B = new THREE.Color(mid), C = new THREE.Color(tip), N = 900;
    for (let i = 0; i < N; i++) {
      const y = 1 - ((i + 0.5) / N) * 1.62, az = i * 2.39996 + r() * 0.35, pol = Math.acos(clamp(y, -1, 1)), a = Math.atan2(Math.sin(az), Math.cos(az)); if (pol > hairline(a) + (r() - 0.6) * 0.1) continue;
      const outer = r() < 0.55, start = onHead(a, pol, outer ? 0.012 + r() * 0.03 : -0.002), n = start.clone().sub(HEAD.c).divide(HEAD.r).normalize(), front = Math.max(0, Math.cos(a)) * smoothstep(pol, 0.45, 0.95), side = smoothstep(pol, 0.9, 1.5);
      const lump = 0.92 + 0.12 * Math.sin(a * 3 + 1.3) * Math.sin(pol * 5) + (r() - 0.5) * 0.22, L = size * lump * (outer ? 0.056 : 0.07) * (1 + 0.2 * side) * (1 + 0.1 * front), d = n.clone().add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.75)).addScaledVector(DOWN, 0.05 + side * 0.55 + front * (0.9 + r() * 0.8)), path = [start.clone()], p = start.clone();
      d.normalize(); const twist = r() * 6.28; for (let s = 1; s <= 5; s++) { d.addScaledVector(DOWN, 0.14 + 0.12 * front).add(V(Math.sin(twist + s * 1.6), Math.sin(twist * 2 + s), Math.cos(twist + s * 1.6)).multiplyScalar(0.3)).normalize(); p.addScaledVector(d, L / 5); path.push(p.clone()); }
      const w = (0.013 + r() * 0.007) * size, shade = 0.55 + r() * 0.6, deep = outer ? 0.55 : 0.12, roll = r() * 3.14, axis = V(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
      const tone = (t, q) => A.clone().lerp(B, clamp(deep + t * 0.8, 0, 1) * shade).lerp(C, smoothstep(t, 0.55, 1) * 0.55 * shade * clamp(0.5 + n.y, 0.2, 1));
      for (const o of [0, 1.57]) cards.add(path, (_, t) => axis.clone().applyAxisAngle(d, roll + o), (t) => w * (0.62 + 0.55 * Math.sin(Math.min(1, t * 1.3 + 0.12) * 2.4)), Math.floor(r() * 4), tone, 0.3);
    }
  },
  // A grown-out shag: layers combed from the crown, a long broken fringe and pieces that frame the face.
  layers(cards, { root, mid, tip, length = 1, fringe = 1, part = 0.012, hat = false, wave = 0.12, volume = 1 }) {
    const r = rng(41), A = new THREE.Color(root), B = new THREE.Color(mid), C = new THREE.Color(tip);
    for (const [layer, count, low, high] of hat ? [[0, 120, 0.8, 1], [1, 90, 0.7, 0.95]] : [[0, 130, 0.62, 1], [1, 120, 0.32, 0.72], [2, 96, 0.06, 0.4]]) for (let i = 0; i < count; i++) {
      const chunks = 26 - layer * 4, spot = ((i + r() * 0.9) / count) * chunks, own = Math.floor(spot), mine = (k) => { const q = Math.sin((own + 1) * 78.23 + layer * 37.7 + k * 12.9) * 43758.5; return q - Math.floor(q); }, a = ((own + 0.5 + (spot - own - 0.5) * 0.62 + (mine(1) - 0.5) * 0.4) / chunks) * Math.PI * 2 - Math.PI, edge = hairline(a), pol = edge * lerp(low, high, r()), m = Math.abs(a), start = onHead(a, pol, -0.001), away = onHead(a, pol + 0.12).sub(onHead(a, pol)).normalize();
      if (hat && m < 0.5) continue;
      const face = 1 - smoothstep(m, 0.55, 1.15), ear = smoothstep(m, 0.6, 1.1) * (1 - smoothstep(m, 1.5, 2)), ends = lerp(lerp(MID - 0.076, MID - 0.105, smoothstep(m, 1.7, 2.6)), MID - 0.004, face) - (mine(2) - 0.45) * lerp(0.05, 0.046, face) - (r() - 0.5) * 0.014; // where the lock should stop
      const L = Math.max(0.05, (start.y - ends) * (1.12 + 0.3 * (1 - pol / edge) + layer * 0.06)) * length * (face ? lerp(1, fringe, face) : 1), s = Math.sign(start.x - part) || 1;
      const path = comb(start, away, L, { lift: (0.002 + layer * 0.0045 + r() * 0.004) * volume * (1 - 0.5 * ear) - 0.004 * ear, fall: 0.24, wave, seed: r() * 6.28, steps: 9, sweep: (p, t) => V(s * ((0.42 * (0.15 + t) + (mine(3) - 0.5) * 0.5 * t) * face * (1 - smoothstep(Math.abs(p.x), 0.04, 0.066)) - (0.34 * ear + 0.2 * (1 - face)) * smoothstep(t, 0.25, 0.7) + (mine(4) - 0.4) * 0.12 * t * (1 - face)), 0, -0.2 * ear * t + 0.05) });
      const w = (0.0085 + r() * 0.0075), shade = 0.55 + r() * 0.65, tone = (t) => A.clone().lerp(B, clamp(0.15 + layer * 0.24 + t * 0.35, 0, 1) * shade).lerp(C, smoothstep(t, 0.45, 1) * 0.6 * shade);
      const lean = (mine(5) - 0.5) * 1.1; cards.add(path, (p, t) => p.clone().sub(HEAD.c).divide(HEAD.r).setY((p.y - HEAD.c.y) / HEAD.r.y * 0.5).normalize().add(V(lean * p.z * 9, 0, -lean * p.x * 9)), (t) => w * (1 - 0.35 * t), Math.floor(r() * 4), tone);
    }
  },
};
const made = {};
export function haircut(name, options) {
  const key = name + JSON.stringify(options); if (made[key]) return made[key];
  const cards = new Cards(); cuts[name](cards, options); return made[key] = cards.geometry();
}
