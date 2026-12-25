// Who you can play as. Face tables are traced from reference photos and scaled by the distance between the pupils (6.3 cm).
// skull: height, half width, depth in front, depth behind. The jaw's lower edge is cut separately by `jaw`.
// jaw: distance from the middle, height of the edge. profile: height, distance in front of the head's axis, down the middle of the face.
// reach: how far sideways the profile applies. lips (cm): distance from the middle, top edge, line between the lips, bottom edge.
const nettFace = {
  skull: [
  // Below the nose the sides taper to the jaw corner; the jaw's edge itself is cut by JAW_EDGE.
[-0.1075, 0.0588, 0.0825, 0.06], [-0.081, 0.061, 0.0845, 0.066], [-0.064, 0.063, 0.0855, 0.072], [-0.045, 0.0662, 0.086, 0.083], [-0.02, 0.0695, 0.087, 0.096], [0.005, 0.0715, 0.088, 0.101], [0.03, 0.0735, 0.0895, 0.101],
  [0.06, 0.071, 0.083, 0.093], [0.085, 0.057, 0.064, 0.074], [0.098, 0.04, 0.044, 0.052], [0.105, 0.0225, 0.025, 0.03], [0.108, 0.002, 0.002, 0.003]],
  jaw: [[0.0000, -0.1036], [0.0092, -0.1033], [0.0162, -0.1013], [0.0230, -0.0974], [0.0288, -0.0923], [0.0344, -0.0872], [0.0417, -0.0819], [0.0481, -0.0768], [0.0546, -0.0702], [0.0598, -0.0638]],
  profile: [[0.05, 0.0888], [0.03, 0.0922], [0.018, 0.095], [0.012, 0.095], [0.005, 0.0925], [-0.0016, 0.091], [-0.007, 0.0918], [-0.012, 0.0943], [-0.0205, 0.0984], [-0.027, 0.1022], [-0.032, 0.1054],
  [-0.036, 0.107], [-0.0395, 0.1063], [-0.0423, 0.1034], [-0.0445, 0.099], [-0.0465, 0.0946], [-0.049, 0.0933], [-0.053, 0.0937], [-0.0565, 0.0949], [-0.06, 0.0955], [-0.063, 0.0942], [-0.065, 0.0922], [-0.067, 0.0926], [-0.07, 0.0932],
  [-0.073, 0.0919], [-0.076, 0.088], [-0.08, 0.0854], [-0.085, 0.085], [-0.091, 0.0857], [-0.096, 0.0848], [-0.1, 0.0815], [-0.1036, 0.077]].reverse(),
  reach: [[-0.104, 0.024], [-0.092, 0.019], [-0.078, 0.02], [-0.066, 0.024], [-0.06, 0.022], [-0.054, 0.0155], [-0.049, 0.0105], [-0.044, 0.0088], [-0.036, 0.0086], [-0.025, 0.008], [-0.01, 0.0075], [0.005, 0.008], [0.018, 0.02], [0.04, 0.03]],
  lips: [[0, -5.96, -6.5, -7.48], [0.25, -5.93, -6.5, -7.475], [0.5, -5.865, -6.47, -7.46], [0.8, -5.82, -6.41, -7.41], [1.1, -5.87, -6.375, -7.29],
  [1.4, -5.98, -6.375, -7.08], [1.7, -6.12, -6.39, -6.8], [2, -6.29, -6.42, -6.56], [2.25, -6.45, -6.45, -6.45]],
  nose: { width: 1, lift: 0 },
};

// Rounder and fuller: wide jaw with low corners, short broad nose, fuller upper lip.
const xavFace = {
  skull: [[-0.1095, 0.0615, 0.0825, 0.06], [-0.081, 0.0635, 0.0845, 0.066], [-0.064, 0.0655, 0.0855, 0.072], [-0.045, 0.0682, 0.086, 0.083], [-0.02, 0.0708, 0.087, 0.096], ...nettFace.skull.slice(5)],
  jaw: [[0, -0.1064], [0.0105, -0.1056], [0.0188, -0.1032], [0.0282, -0.0984], [0.0368, -0.0918], [0.0444, -0.086], [0.0518, -0.078], [0.0574, -0.0705], [0.0618, -0.063], [0.066, -0.056]],
  profile: [[0.05, 0.0892], [0.03, 0.0925], [0.018, 0.0945], [0.012, 0.0942], [0.005, 0.092], [-0.0016, 0.0905], [-0.007, 0.0912], [-0.012, 0.0932], [-0.0205, 0.0974], [-0.027, 0.1013], [-0.031, 0.1036],
    [-0.035, 0.1046], [-0.038, 0.1038], [-0.0405, 0.101], [-0.0425, 0.0975], [-0.0445, 0.0944], [-0.048, 0.0936], [-0.053, 0.0942], [-0.0565, 0.0957], [-0.06, 0.0965], [-0.063, 0.0953], [-0.0655, 0.0932], [-0.068, 0.0944], [-0.071, 0.0952],
    [-0.0745, 0.0938], [-0.078, 0.0905], [-0.082, 0.0888], [-0.087, 0.0884], [-0.0935, 0.0878], [-0.099, 0.0858], [-0.103, 0.082], [-0.1068, 0.0775]].reverse(),
  reach: [[-0.107, 0.028], [-0.092, 0.023], [-0.078, 0.022], [-0.066, 0.026], [-0.06, 0.024], [-0.054, 0.0165], [-0.047, 0.0115], [-0.042, 0.0105], [-0.034, 0.0102], [-0.025, 0.0092], [-0.01, 0.0075], [0.005, 0.008], [0.018, 0.02], [0.04, 0.03]],
  lips: [[0, -5.94, -6.56, -7.5], [0.25, -5.9, -6.56, -7.495], [0.5, -5.83, -6.53, -7.48], [0.8, -5.79, -6.47, -7.43], [1.1, -5.83, -6.44, -7.32], [1.4, -5.93, -6.44, -7.13], [1.7, -6.06, -6.46, -6.9], [2.05, -6.24, -6.48, -6.67], [2.5, -6.5, -6.5, -6.5]],
  nose: { width: 1.13, lift: 0.0022, round: 0.0026 },
};

// Younger and softer: full cheeks, a short chin, a small rounded nose, no creases.
const youngFace = {
  smoothCheeks: true, soft: 1,
  skull: nettFace.skull.map(([y, w, f, b]) => [y, w + (y < -0.03 && y > -0.09 ? 0.0012 : 0), f, b]),
  jaw: nettFace.jaw.map(([x, y]) => [x * 1.03, y + 0.0012 * Math.max(0, 1 - x / 0.03)]), profile: nettFace.profile, reach: nettFace.reach,
  lips: nettFace.lips.map(([x, a, b, c], i, all) => [x * 0.97, a + 0.03 * (1 - x / 2.25), b, c - 0.05 * (1 - x / 2.25)]), nose: { width: 1.03, lift: 0.0014, round: 0.0014 },
};

const CLOUD = { cut: 'cloud', root: '#150e0b', mid: '#4b3528', tip: '#8d6a51', coil: '#3a271d' };
const GREEN = { cut: 'cloud', root: '#4a9a1c', mid: '#46a62c', tip: '#1f5a26', coil: '#241b15', crown: '#8fd433', barrels: true };
const SHAG = { cut: 'layers', root: '#1a110d', mid: '#443127', tip: '#75594a' };

const AUBURN = { cut: 'curls', root: '#26140f', mid: '#5c2c1f', tip: '#96502f', shine: 0.75 }, BROWN = { cut: 'curls', root: '#2e1f17', mid: '#6b4934', tip: '#a0754f', shine: 0.75 }, DARK = { cut: 'curls', root: '#1f1611', mid: '#4a3325', tip: '#7c5a3f', shine: 0.75 };

const TAIL = { cut: 'skullet', root: '#231b17', mid: '#46362b', tip: '#6b5241', shine: 0.5 };

const HONEY = { cut: 'dreads', root: '#3a281a', mid: '#e0b468', tip: '#ecca8c', tips: ['#a8948f', '#c79d62', '#f0d6a0', '#d3aa6c', '#b98f58'], count: 215, thick: 0.0049, regrow: 0.24, back: -0.1, sides: -0.078 };

const LONGLOCS = { cut: 'locs', root: '#0c0a0a', kinds: [['#181516', 3], ['#1f1b1b', 2]], count: 104, thick: 0.0059, rise: 0.45, room: 1.0, part: 0.02, line: 0.008, even: 0.85, wander: 0.4, forward: 0.42, crown: 10, front: -0.235, sides: -0.24, back: -0.23, ragged: 0.026, open: 0.057, ends: 0.75, seed: 11, make: { twist: 0.02, deep: 0.46, sides: 7, step: 0.0058, stray: 0.3 } };

const GOLDTIP = { cut: 'dreads', root: '#1a120d', mid: '#b07f3e', tip: '#ecc878', tips: ['#e0b866', '#c99a4e', '#edcf90'], count: 165, thick: 0.0048, regrow: 0.24, ends: 0.45, front: -0.1, sides: -0.15, back: -0.15, clear: 0.62, drape: 0.7, kinks: 1.4, scarf: true, make: { stray: 0.15 }, seed: 23 };
const GINGER = { cut: 'dreads', root: '#24150d', mid: '#a4632c', tip: '#c47f3c', tips: ['#c47f3c', '#ab6a30', '#d6954c'], count: 190, thick: 0.0049, regrow: 0.2, front: 0.004, sides: -0.085, back: -0.1, split: 0.8, kinks: 1.2, seed: 31 };
const JET = { ...GINGER, root: '#120d0b', mid: '#2c1f17', tip: '#392920', tips: ['#392920', '#2c1f17'], seed: 37 };

const SHAGLOCS = { cut: 'locs', root: '#0d0b0b', kinds: [['#191516', 3], ['#221c1b', 2]], count: 158, thick: 0.0046, rise: 0.6, room: 1.8, part: 0.05, line: 0.002, even: 0.55, wander: 0.7, forward: 0.5, crown: 26, front: -0.19, sides: -0.2, back: -0.2, ragged: 0.04, open: 0.053, ends: 0.8, seed: 47, strays: [[-0.66, -0.05, 0.034, 0.6], [-0.55, -0.045, 0.05, 0.56], [-0.45, -0.036, 0.046, 0.6], [-0.35, -0.03, 0.054, 0.54], [-0.26, -0.022, 0.049, 0.6], [-0.17, -0.014, 0.057, 0.55], [-0.08, -0.007, 0.05, 0.6], [0.01, 0.001, 0.056, 0.54], [0.1, 0.008, 0.049, 0.6], [0.19, 0.016, 0.057, 0.56], [0.28, 0.023, 0.05, 0.6], [0.37, 0.031, 0.055, 0.54], [0.46, 0.038, 0.047, 0.6], [0.56, 0.045, 0.051, 0.56], [0.66, 0.05, 0.034, 0.6]], make: { twist: 0.016, deep: 0.4, sides: 5, step: 0.0078, stray: 0.95 } };
const RAVEN = { cut: 'layers', root: '#131010', mid: '#312a29', tip: '#655a56', brow: 0.036, sides: -0.05, back: -0.112, wave: 0.06, curl: 0.08, turns: 9, volume: 0.9, shine: 0.8, fine: 1 };
const WOLF = { cut: 'layers', root: '#17100f', mid: '#453a31', tip: '#96826f', brow: 0.022, sides: -0.07, back: -0.128, wave: 0.055, volume: 1.02, fine: 1, turns: 9, shine: 0.7, curl: 0.1 };
const SPECS = { kind: 'specs', clear: true, lens: 0xdfe6ea, frame: 0x0b0b0d, down: 0.004 };
const PICKED = { cut: 'round', root: '#17110e', mid: '#46352b', tip: '#8a6e5b', len: 0.026 };

const BLEACHED = { cut: 'round', root: '#8d7a5a', mid: '#fff4dc', tip: '#ffffff', len: 0.015, lift: 4.6 }, SHORTCURL = { cut: 'round', root: '#0f0b0a', mid: '#2a201c', tip: '#4d3d35', len: 0.02 };
const CLIPPED = { cut: 'buzz', root: '#2c1f17', mid: '#2c1f17', tip: '#5f4836', len: 0.0036 };
const TINTED = { kind: 'rimless', clear: true, lens: 0x3f6390, low: 0xcfd8da, frame: 0x9c7a45, down: 0.003 }, GREY = { kind: 'clear', clear: true, lens: 0xe4e9ec, frame: 0x8d9198, down: 0.003 };

export const LOOKS = {
  nettspend: {
    name: 'Nettspend', gun: 'goldie', face: nettFace, skin: 0xdcb9a4, tattoos: true, lipStud: true, freckles: true, ears: false,
    iris: ['#8a9490', '#8ea0a4', '#4a5a60'],
    paint: { base: '#dfbca8', neck: '#dcb9a4', under: '255,196,170,0.95', shine: '255,236,224,0.6', lipTop: '#bd837e', lipLow: '#da8d92', lipEnd: '196,146,128,0.8', lipEndLow: '214,160,144,0.7', brow: [112, 84, 66], browWidth: 1, neckLight: { tone: 0.96, strength: 0.35 } },
    fits: [
      { name: 'Early life crisis', hair: 'long', top: { color: '#212124', art: 'crisis' }, pants: { kind: 'jeans' }, belt: true, shoes: 'boots', chain: 'gold' },
      { name: 'Grain leather', hair: 'long', eyewear: { kind: 'slab', lens: 0x09090b, frame: 0x0a0a0c }, top: { color: '#141416', art: 'open', biker: {}, under: '#3a3a3f', sleeves: true, slim: 0.97, slimArm: 0.8, cut: 'knit', weave: 'jersey', leather: true, roughness: 0.46 }, pants: { kind: 'jeans', wash: 'grey' }, shoes: { color: 0x141416, stripe: 0xa3202a, sole: 0xe8e4da, lace: 0x141416 } },
      { name: 'Black fur', hair: 'long', hood: true, watch: 'steel', top: { color: '#121214', art: 'open', under: '#141417', print: 'letters', sleeves: true, bulk: 0.012, check: { kind: 'fur', ground: '#121214', bars: '#08080a', light: '#3a3a40' } }, pants: { kind: 'sweats', color: '#17171a' }, shoes: { color: 0x17171a, stripe: 0x2e2e33, sole: 0x141416, lace: 0x141416 } },
    ],
  },
  xavier: {
    name: 'xaviersobased', slim: 0.022, narrow: 0.93, gun: 'pump', 
    face: { // a smooth oval: straight heavy brows close over sleepy eyes, a long broad nose with a round end, a wide rounded chin
      ...xavFace, smoothCheeks: true, soft: 0.55, build: { bone: 0.7, hollow: 0.6, ridge: 0.7, brow: 1, hood: 1.4, corner: 0.2 },
      form: { forehead: 2, nose: 2.8, lip: -0.6, chin: 1.5, temple: -0.03, cheek: -0.045, jaw: -0.07, chinW: -0.02, noseW: 0.06, bridgeW: 0.14, bridge: 1.4, tip: 2, tipUp: -0.5, mouthW: 0.08, lips: -0.04, pout: 0.6, eyes: 0, apart: 0, tilt: -0.1, brow: 1.4, chinOut: 0.6, fat: 0.4 },
    },
    skin: 0xc79a7e, ears: true, facialHair: 'light', studs: true,
    iris: ['#3a2417', '#35211a', '#1d120d'],
    paint: { base: '#c9997b', neck: '#c08f72', under: '176,108,80,0.4', shine: '238,196,164,0.42', flush: 0.35, lipTop: '#a2685f', lipLow: '#c07b74', lipEnd: '160,104,84,0.8', lipEndLow: '176,118,98,0.7', brow: [38, 27, 21], browWidth: 1.25, eyeShine: 0.4, brows: { y: 1.62, arch: 0.24, drop: 0.2, from: 1.1, thick: 0.44, long: 4.0, soft: true }, eyes: 'almond', heavy: 0.55, planes: 0.4, socket: 0.65, eyeWidth: 0.98, eyeHeight: 1.0 },
    fits: [
      { name: 'Moth tee', hair: CLOUD, top: { color: '#5fc440', art: 'arch' }, pants: { kind: 'jeans', wash: 'grey' }, chain: 'chunky', shoes: { color: 0x17181a, stripe: 0xf0efea } },
      { name: 'Green curls', hair: GREEN, top: { color: '#1b1c1f', art: 'pocket', sleeves: true, weave: 'jersey' }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x17181a, stripe: 0xf0efea } },
      { name: 'Lime jersey', hair: { ...CLOUD, band: ['#eff1ea', '#17904a'] }, top: { color: '#7fc42b', art: 'jersey', under: '#eeeeea', edge: '#0f7a44' }, pants: { kind: 'jeans', wash: 'grey' }, shoes: { color: 0x17181a, stripe: 0xf0efea } },
      { name: 'Navy zip', hair: CLOUD, top: { color: '#1b2140', art: 'open', under: '#33483f', sleeves: true, bulk: 0.012 }, hood: true, pants: { kind: 'jeans', wash: 'grey' }, shoes: { color: 0x17181a, stripe: 0xf0efea } },
      { name: 'Cover tee', hair: CLOUD, top: { color: '#8d9095', art: 'heather' }, pants: { kind: 'jeans', wash: 'light', low: { color: '#223c82', band: '#223c82', check: 'rgba(0,0,0,0)' } }, belt: { color: 0x213a7c }, shoes: { color: 0x17181a, stripe: 0xf0efea, sole: 0xf2efe8 } },
      { name: 'Halftone', hair: CLOUD, top: { color: '#c9a24a', art: 'halftone', sleeves: true, cut: 'jacket', trim: '#8a8d92' }, pants: { kind: 'jeans', wash: 'grey' }, shoes: { color: 0x7a5341, stripe: 0xe9e1d3, sole: 0xf0ebe0 } },
      { name: 'Blue hood', hair: CLOUD, top: { color: '#2b4660', art: 'track', sleeves: true, bulk: 0.012 }, hood: true, watch: true, pants: { kind: 'jeans', wash: 'grey' }, shoes: { color: 0x17181a, stripe: 0xf0efea } },
    ],
  },
  vesper: {
    name: 'Vesper', gun: 'stitch', skin: 0x88513a, ears: true, shades: true,
    face: { // a long narrow face: high cheekbones, a straight strong nose, a square chin
      smoothCheeks: true, soft: 0.25, build: { bone: 2, hollow: 1.8, ridge: 1.2, brow: 1.2, hood: 1, corner: 0.9 },
      form: { forehead: 2, nose: 1.6, chin: 4, temple: -0.02, cheek: 0.01, jaw: -0.05, chinW: 0.02, bridge: 1.2, tip: 0.6, lips: 0.16, pout: 1.2, tilt: 0.6, brow: 1.4, chinOut: 1.2, fat: -1.6 },
      skull: nettFace.skull.map(([y,w,f,b]) => [y, w * (y < -0.045 ? 0.96 : 1.02), f, b]),
      jaw: nettFace.jaw.map(([x,y]) => [x * 0.96, y + 0.002]),
      reach: xavFace.reach, profile: nettFace.profile,
      lips: xavFace.lips.map(([x,a,b,c]) => [x * 0.96, a + 0.11, b, c - 0.09]),
      nose: { width: 1.21, lift: 0.001, round: 0.002 },
    },
    iris: ['#663419', '#442313', '#1f100e'],
    paint: { base: '#8a5a41', neck: '#82533c', under: '128,68,46,0.38', shine: '224,162,122,0.4', flush: 0.3, lipTop: '#6a3f37', lipLow: '#b07266', lipEnd: '112,66,52,0.8', lipEndLow: '140,84,68,0.7', brow: [24, 16, 13], browWidth: 1.15, eyeShine: 0.35, brows: { y: 1.78, arch: 0.36, drop: 0.16, from: 1.15, thick: 0.38, long: 4.0, soft: true }, eyes: 'almond', heavy: 0.45, planes: 0.7, socket: 0.6, eyeWidth: 0.96, eyeHeight: 1.0 },
    fits: [
      { name: 'Night shift', hair: 'twists', top: { color: '#22232a', art: 'racer', sleeves: true }, pants: { kind: 'jeans', wash: 'black' }, belt: true, shoes: 0x18181e, chain: 'tags' },
      { name: 'Sundial', hair: 'twists', top: { color: '#ede4d1', art: 'sun', crew: true }, pants: { kind: 'jeans', wash: 'light' }, sweater: '#512540', shoes: 0xeee8d7, chain: 'gold' },
      { name: 'Oxblood', hair: 'beanie', hat: 0x19181d, top: { color: '#861b32', art: 'gothic', sleeves: true }, pants: { kind: 'jeans', wash: 'indigo' }, hood: true, shoes: 'boots', chain: 'tags' },
    ],
  },
  lucy: {
    name: 'Lucy Bedroque', gun: 'wheel', skin: 0x704837, ears: true, facialHair: 'thin', piercings: true,
    face: { // a round high forehead over straight low brows, wide eyes, a broad nose and full lips above a small round chin
      smoothCheeks: true, soft: 0.45, build: { bone: 1.3, hollow: 0.6, ridge: 0.4, brow: 1, hood: 0.8, corner: 0.2 },
      form: { forehead: 5, front: 2, nose: -0.6, lip: 0.2, chin: 1, temple: 0.03, cheek: 0.015, jaw: -0.05, chinW: -0.08, noseW: 0.1, bridgeW: 0.12, bridge: -0.6, tip: 0.6, mouthW: 0.04, lips: 0.22, pout: 1.6, eyes: 0.04, apart: 0.6, tilt: 0.5, brow: 1, chinOut: 0.4, fat: 0.8 },
      skull: [
        [-0.108,0.059,0.082,0.059], [-0.08,0.063,0.084,0.069], [-0.06,0.065,0.086,0.079],
        [-0.04,0.066,0.087,0.086], [-0.022,0.07,0.088,0.096], [0,0.071,0.088,0.101],
        [0.03,0.073,0.091,0.102], [0.06,0.071,0.085,0.096], [0.085,0.057,0.065,0.077],
        [0.098,0.04,0.045,0.052], [0.105,0.022,0.025,0.03], [0.108,0.002,0.002,0.003]
      ],
      jaw: [[0,-0.103],[0.012,-0.102],[0.023,-0.099],[0.033,-0.094],[0.043,-0.087],[0.054,-0.077],[0.062,-0.061],[0.066,-0.053]],
      profile: [[-0.104,0.078],[-0.095,0.088],[-0.089,0.09],[-0.08,0.089],[-0.073,0.096],
        [-0.068,0.099],[-0.064,0.097],[-0.059,0.1],[-0.053,0.098],[-0.047,0.095],[-0.043,0.101],
        [-0.039,0.107],[-0.035,0.108],[-0.03,0.105],[-0.021,0.099],[-0.012,0.095],
        [0,0.092],[0.011,0.095],[0.021,0.096],[0.03,0.093],[0.05,0.089]],
      reach: [[-0.104,0.023],[-0.08,0.021],[-0.068,0.026],[-0.055,0.021],[-0.047,0.012],[-0.036,0.011],[-0.018,0.009],[0,0.008],[0.02,0.023],[0.05,0.03]],
      lips: [[0,-5.49,-6.35,-7.62],[0.28,-5.43,-6.33,-7.6],[0.59,-5.37,-6.29,-7.57],
        [0.95,-5.49,-6.25,-7.38],[1.38,-5.66,-6.26,-7.17],[1.8,-5.97,-6.34,-6.81],
        [2.15,-6.23,-6.42,-6.58],[2.42,-6.51,-6.51,-6.51]],
      nose: { width: 1.24, lift: 0.001, round: 0.003 },
    },
    iris: ['#452514','#321b13','#150f0d'],
    paint: { base: '#74503d', neck: '#6d4937', under: '86,46,32,0.35', shine: '205,146,110,0.42', flush: 0.3, lipTop: '#5f3a33', lipLow: '#b17a70', lipEnd: '92,52,42,0.8', lipEndLow: '118,70,60,0.7', brow: [19, 13, 11], browWidth: 1.2, eyeShine: 0.35, brows: { y: 1.66, arch: 0.24, drop: 0.12, from: 1.15, thick: 0.38, long: 3.9, soft: true }, eyes: 'almond', heavy: 0.35, planes: 0.4, socket: 0.6, eyeWidth: 0.98, eyeHeight: 1.08 },
    fits: [
      { name: 'Backstage braid', hair: BLEACHED, aviators: true, lipStud: true, chain: 'tags', wristband: true, belt: { color: 0x17171a, studs: 46 }, tucked: true, top: { color: '#15151a', art: 'open', biker: { braid: '#eceae2' }, under: '#101013', sleeves: true, slim: 0.95, slimArm: 0.78, cut: 'knit', weave: 'jersey', roughness: 0.94 }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x141416, stripe: 0x26262a, sole: 0x1b1b1e, lace: 0x1b1b1e } },
      { name: 'Burgundy metal', hair: BLEACHED, lipStud: true, chain: 'silver', belt: { color: 0x7c1f22, studs: 40 }, tucked: true, top: { color: '#17151a', art: 'open', biker: {}, under: '#6a2b38', underRough: 0.42, sleeves: true, slim: 0.95, slimArm: 0.74, cut: 'knit', weave: 'jersey', leather: true, roughness: 0.38 }, pants: { kind: 'jeans', wash: 'leather', slim: 0.86 }, shoes: { color: 0x141416, stripe: 0x26262a, sole: 0x1b1b1e, lace: 0x1b1b1e } },
      { name: 'Tour hoodie', hair: SHORTCURL, chain: 'fine', hood: true, top: { color: '#3a3f3f', art: 'open', under: '#45434a', plain: true, sleeves: true, bulk: 0.012 }, pants: { kind: 'jeans', wash: 'sand' }, shoes: { color: 0x17181a, stripe: 0xe6e2d8 } },
      { name: 'Studio stone', hair: BLEACHED, lipStud: true, chain: 'silver', wristband: true, top: { color: '#968d80', art: 'plain', sleeves: true, weave: 'jersey' }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x17181a, stripe: 0xe6e2d8 } },
      { name:'Cross zip', hair:'locs', top:{ color:'#211e21', art:'zip', sleeves:true, bulk:0.009, roughness:0.41 }, pants:{ kind:'jeans', wash:'black' }, shoes:0x19171a },
      { name:'Cassette', hair:'crop', top:{ color:'#faf9f5', art:'tape', crew:true }, pants:{ kind:'jeans', wash:'grey' }, shoes:0xf2f0e9, chain:'fine', cuffs:true },
      { name:'Pearl', hair:'crop', top:{ color:'#efe7dc', crew:true }, drape:true, pants:{ kind:'jeans', wash:'sand' }, shoes:0xe1d9cc, chain:'pearls' },
    ],
  },
  overtonight: {
    name: 'Over Tonight', gun: 'nightshift', skin: 0xdab2a6, ears: true,
    face: {
      smoothCheeks: true, soft: 0.7, build: { bone: 0.8, hollow: 0.5, ridge: 0.7, brow: 0.6, hood: 0.9, corner: 0.1 },
      form: { forehead: 2, nose: 0.8, chin: 1.5, cheek: 0.01, jaw: -0.03, chinW: -0.05, noseW: 0.04, bridge: 0.4, tip: 0.8, mouthW: 0.02, lips: 0.1, pout: 1, eyes: 0.03, tilt: 0.3, brow: 0.5 },
      skull: [[-0.108,0.056,0.083,0.06],[-0.083,0.058,0.084,0.066],[-0.06,0.061,0.085,0.078],
        [-0.043,0.064,0.086,0.085],[-0.018,0.068,0.087,0.097],[0.005,0.07,0.089,0.101],
        [0.03,0.073,0.09,0.101],...nettFace.skull.slice(7)],
      jaw: [[0,-0.108],[0.012,-0.107],[0.022,-0.103],[0.031,-0.097],[0.04,-0.089],[0.05,-0.078],[0.058,-0.067],[0.064,-0.052]],
      profile: [[-0.108,0.079],[-0.103,0.085],[-0.096,0.0875],[-0.086,0.086],[-0.08,0.086],
        [-0.073,0.093],[-0.069,0.094],[-0.065,0.093],[-0.061,0.096],[-0.056,0.095],
        [-0.05,0.094],[-0.046,0.1],[-0.042,0.106],[-0.038,0.109],[-0.033,0.108],
        [-0.022,0.103],[-0.012,0.098],[0,0.094],[0.013,0.095],[0.022,0.096],[0.038,0.091],[0.05,0.089]],
      reach: [[-0.108,0.021],[-0.092,0.02],[-0.078,0.022],[-0.066,0.025],[-0.057,0.02],[-0.048,0.011],
        [-0.038,0.009],[-0.023,0.008],[-0.008,0.0075],[0.005,0.009],[0.019,0.023],[0.04,0.03]],
      lips: [[0,-6.05,-6.56,-7.43],[0.31,-5.99,-6.56,-7.42],[0.63,-5.94,-6.54,-7.37],[1,-6.02,-6.49,-7.29],
        [1.41,-6.12,-6.45,-7.12],[1.83,-6.31,-6.48,-6.81],[2.28,-6.57,-6.57,-6.57]],
      nose: { width: 1.02, lift: -0.002, round: 0.0013 },
    },
    iris: ['#76492d','#54342a','#231512'],
    paint: { base:'#dcb4a8', neck:'#dab2a6', under:'162,83,66,0.58', shine:'255,233,212,0.53', lipTop:'#b87070', lipLow:'#d88989', lipEnd:'187,118,109,0.8', lipEndLow:'206,141,132,0.7', brow:[56,34,28], browWidth:1.12, eyeWidth:0.8, eyeHeight:0.84 },
    fits: [
      { name:'Front Row', hair:SHAG, top:{ color:'#141518' }, pants:{ kind:'jeans', wash:'black' }, shoes:{ color:0x1b1c20, stripe:0xd9d7d0 }, wristband:0xcfd3dc },
      { name:'After Hours', hair:SHAG, hat:0x15161b, top:{ color:'#17181d', sleeves:true }, pants:{ kind:'jeans', wash:'black' }, shoes:{ color:0x1b1c20, stripe:0xd9d7d0 } },
      { name:'Skate Ramp', hair:SHAG, hat:0x111216, top:{ color:'#16171b', sleeves:true, bulk:0.012 }, hood:true, pants:{ kind:'sweats', color:'#45464c' }, shoes:{ color:0xd9cfbd, stripe:0xefe9dc, sole:0xe9dfca } },
      { name:'Rooftop', hair:SHAG, top:{ color:'#e9e4da' }, pants:{ kind:'jeans', wash:'black' }, shoes:0xefe9dc },
      { name:'Alley', hair:SHAG, top:{ color:'#1d3529' }, pants:{ kind:'jeans', wash:'sand' }, shoes:{ color:0x26272b, stripe:0xe6e2d8 } },
    ],
  },
  bunii: {
    name: 'Bunii', gun: 'hopper', skin: 0xd0a68b, ears: true, facialHair: 'thin', handInk: { L: 'clef' }, slim: 0.028, narrow: 0.92, 
    face: { // a long flat-cheeked face: hooded eyes, a broad nose with a round end, very full lips, a square jaw
      ...youngFace, soft: 0.6, build: { bone: 1.2, hollow: 0.9, ridge: 0.7, brow: 0.8, hood: 1.8, corner: 0.7 },
      form: { forehead: 3, nose: 1.8, lip: 0.2, chin: 3.5, temple: -0.01, cheek: 0.01, jaw: -0.01, chinW: -0.02, noseW: 0.2, bridgeW: 0.16, bridge: -0.2, tip: 1.6, tipUp: 0.2, mouthW: 0.04, lips: 0.34, pout: 2.6, eyes: -0.05, apart: 0.5, tilt: 0.7, brow: 1.2, chinOut: 0.6, fat: -0.4 },
    },
    septum: { color: 0x08080a }, lipStud: true, browStud: [-0.0465, 0.0265],
    iris: ['#3c261a', '#38241b', '#1b110d'],
    paint: { base: '#cfa184', neck: '#c89a7d', under: '184,114,86,0.4', shine: '244,206,176,0.42', flush: 0.4, lipTop: '#b0706a', lipLow: '#d18a86', lipEnd: '168,108,92,0.8', lipEndLow: '188,126,110,0.7', brow: [40, 27, 23], browWidth: 1.25, eyeShine: 0.4, brows: { y: 1.7, arch: 0.3, drop: 0.06, from: 1.1, thick: 0.46, long: 4.0, soft: true }, eyes: 'almond', heavy: 0.6, planes: 0.45, socket: 0.7, eyeWidth: 0.94, eyeHeight: 0.96 },
    fits: [
      { name: 'Backyard', hair: AUBURN, top: { color: '#3b2238', art: 'henley', sleeves: true, weave: 'jersey', lines: ['#1c1e38', '#b04a52', '#d8b2a8'], trim: '#1a1d33' }, pants: { kind: 'jeans', wash: 'black' }, belt: true, shoes: { color: 0x17181a, stripe: 0xe6e2d8 } },
      { name: 'Red curtain', hair: DARK, top: { color: '#14181d', art: 'college', sleeves: true }, chain: 'charms', pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0xe6e2da, stripe: 0x17181a, sole: 0xf0ece2 } },
      { name: 'Flannel', hair: BROWN, top: { color: '#d9d0bd', art: 'open', under: '#141518', sleeves: true, bulk: 0.012, check: { ground: '#e4dccb', wide: '#4c4a4a', thin: '#7d2f33', line: '#8c3a3c' } }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x17181a, stripe: 0xe6e2d8 } },
      { name: 'White waffle', septum: 0xd5d8dc, hair: BROWN, top: { color: '#e9e6df', art: 'faded', sleeves: true, weave: 'waffle' }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x17181a, stripe: 0xe6e2d8 } },
    ],
  },
  fakemink: {
    name: 'Fakemink', earSize: 0.92, gun: 'twobit', skin: 0xcdab8d, ears: true, facialHair: 'trimmed', slim: 0.03, narrow: 0.92, mole: [-2.4, 4.7],
    face: { // a long oval: high cheekbones, flat cheeks, a narrow chin, a long straight nose
      smoothCheeks: true, soft: 0.35, build: { bone: 1.9, hollow: 2.6, ridge: 2.4, brow: 0.7, hood: 1.5, corner: 1 },
      skull: [[-0.1115, 0.0535, 0.0825, 0.06], [-0.084, 0.058, 0.0842, 0.066], [-0.066, 0.0608, 0.0852, 0.072], [-0.045, 0.0635, 0.086, 0.083], [-0.02, 0.0676, 0.087, 0.096], [0.005, 0.0698, 0.088, 0.101], ...nettFace.skull.slice(6)],
      jaw: [[0, -0.1092], [0.0098, -0.1088], [0.0176, -0.107], [0.0245, -0.1034], [0.0308, -0.0984], [0.037, -0.0926], [0.0436, -0.0862], [0.0492, -0.0794], [0.0546, -0.0708], [0.0588, -0.0625]],
      profile: [[0.05, 0.089], [0.03, 0.0922], [0.018, 0.0952], [0.012, 0.0956], [0.005, 0.0942], [-0.0016, 0.0942], [-0.007, 0.0962], [-0.012, 0.0988], [-0.0205, 0.1032], [-0.027, 0.1064], [-0.032, 0.109], [-0.0365, 0.1104], [-0.0405, 0.1096], [-0.0436, 0.1062], [-0.0458, 0.1006], [-0.0478, 0.0954], [-0.05, 0.0938],
        [-0.0535, 0.094], [-0.057, 0.0954], [-0.0605, 0.0962], [-0.0634, 0.0949], [-0.0655, 0.0928], [-0.068, 0.0938], [-0.0715, 0.0946], [-0.075, 0.0932], [-0.0785, 0.0896], [-0.083, 0.0874], [-0.088, 0.0872], [-0.0945, 0.0874], [-0.1005, 0.0858], [-0.105, 0.0822], [-0.1092, 0.0775]].reverse(),
      reach: [[-0.109, 0.022], [-0.094, 0.018], [-0.078, 0.02], [-0.066, 0.024], [-0.06, 0.022], [-0.054, 0.0155], [-0.049, 0.0105], [-0.044, 0.0088], [-0.036, 0.0084], [-0.025, 0.0074], [-0.01, 0.0068], [0.005, 0.0076], [0.018, 0.02], [0.04, 0.03]],
      lips: [[0, -5.9, -6.52, -7.62], [0.25, -5.86, -6.52, -7.615], [0.5, -5.77, -6.49, -7.62], [0.8, -5.74, -6.43, -7.58], [1.1, -5.8, -6.4, -7.45], [1.4, -5.92, -6.39, -7.22], [1.7, -6.07, -6.39, -6.92], [2, -6.24, -6.4, -6.6], [2.25, -6.42, -6.42, -6.42]],
      nose: { width: 0.97, lift: -0.0012, round: 0.0012 },
    },
    iris: ['#2f1b11', '#29170e', '#130a06'],
    paint: { base: '#d0ae90', neck: '#cdab8d', under: '186,136,106,0.4', shine: '246,224,200,0.5', flush: 0.3, lipTop: '#b9766f', lipLow: '#d98f8c', lipEnd: '190,130,110,0.8', lipEndLow: '206,148,130,0.7', brow: [22, 16, 13], browWidth: 1.45, brows: { y: 1.36, arch: 0.26, thick: 0.4, long: 3.75, nick: -1 }, eyes: 'almond', eyeWidth: 0.9, eyeHeight: 1.0 },
    fits: [
      { name: 'Wave knit', hair: TAIL, top: { color: '#15505a', art: 'waves', trim: '#131215', inner: '#efeeea', sleeves: true }, belt: { color: 0x121214 }, pants: { kind: 'jeans', wash: 'leather' }, shoes: { color: 0x141416, stripe: 0x26262a, sole: 0x1b1b1e, lace: 0x1b1b1e } },
      { name: 'Night service', hair: TAIL, hood: true, top: { color: '#182050', art: 'piped', edge: '#111216', bulk: 0.012, sleeves: true, roughness: 0.72, sleeve: { color: '#111216', roughness: 0.72 } }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x141416, stripe: 0xe9e6df, sole: 0x1b1b1e } },
      { name: 'Green parka', hair: TAIL, hood: true, ruff: { color: '#a98a62', dark: '#5d4731', light: '#e2cfa9' }, top: { color: '#1f3b35', art: 'open', under: '#121214', stars: true, sleeves: true, bulk: 0.012 }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x141416, stripe: 0xe9e6df, sole: 0x1b1b1e } },
      { name: 'Red fur', hair: TAIL, top: { color: '#8c1420', art: 'open', under: '#121215', sleeves: true, bulk: 0.012, check: { kind: 'fur', ground: '#8c1420', bars: '#120b0d', light: '#c4303a' } }, pants: { kind: 'jeans', wash: 'black' }, chain: 'spark', shoes: { color: 0x141416, stripe: 0xe9e6df, sole: 0x1b1b1e } },
      { name: 'Blue jumper', hair: TAIL, top: { color: '#79bdd4', art: 'baroque', edge: '#5f7680', sleeves: true }, pants: { kind: 'jeans', wash: 'leather', low: { color: '#e9e9ea', band: '#141416' } }, shoes: { color: 0x3a2418, panel: 0x8a5a34, sole: 0x141414 } },
      { name: 'Silk roses', hair: TAIL, top: { color: '#ebe0c8', art: 'open', under: '#efece6', sleeves: true, bulk: 0.012, trim: '#ece5d4', check: { kind: 'floral', ground: '#ebe0c8', petals: ['#7d5136', '#a07a5a', '#b89aa6', '#c7a98b', '#8f6a72'], leaf: ['#b7a075', '#9c8a62', '#c9b48e'] } }, pants: { kind: 'jeans', wash: 'black' }, belt: { color: 0x3b2117 }, shoes: { color: 0x4a2318, panel: 0x5d2d1f, sole: 0x24130d, lace: 0x4a2318 } },
      { name: 'Red shell', hair: TAIL, hood: true, top: { color: '#5a1219', art: 'zip', cut: 'jacket', sleeves: true, roughness: 0.42 }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x141416, stripe: 0xe9e6df, sole: 0x1b1b1e } },
    ],
  },
  bleood: {
    name: 'Bleood', gun: 'redwood', skin: 0x694734, ears: true, facialHair: 'thin', handInk: { R: 'star', L: 'clef' }, slim: 0.026, narrow: 0.93,
    face: {
      smoothCheeks: true, soft: 0.35, build: { bone: 1.8, hollow: 1.4, hood: 1, corner: 0.6 },
      form: { forehead: 2, nose: 2.4, chin: 4.5, cheek: 0.035, jaw: -0.05, chinW: -0.07, noseW: 0.12, bridge: 0.6, mouthW: 0.05, lips: 0.14, pout: 1.2, brow: 1, chinOut: 1.4, eyes: -0.03, tilt: 0.7, fat: -1.4 },
      skull: xavFace.skull.map(([y, w, f, b]) => [y, w * (y < -0.05 ? 0.975 : 1), f, b]),
      jaw: xavFace.jaw.map(([x, y]) => [x * 0.95, y + 0.0006]), profile: xavFace.profile, reach: xavFace.reach,
      lips: xavFace.lips.map(([x, a, b, c]) => [x * 1.02, a + 0.05 * (1 - x / 2.5), b, c - 0.06 * (1 - x / 2.5)]), nose: { width: 1.16, lift: 0.001, round: 0.002 },
    },
    iris: ['#2c1a12', '#28170f', '#140b08'],
    paint: { base: '#6f4c39', neck: '#694734', under: '96,60,44,0.3', shine: '166,122,96,0.38', lipTop: '#6d4238', lipLow: '#95615a', lipEnd: '104,66,52,0.8', lipEndLow: '122,80,66,0.7', brow: [20, 14, 11], browWidth: 1.1, eyeWidth: 0.98, eyeHeight: 0.92 },
    fits: [
      { name: 'Silver sleeves', hair: HONEY, top: { color: '#17161a', art: 'varsity', bulk: 0.012, sleeves: true, roughness: 0.42, sleeve: { color: '#83858c', roughness: 0.32, metalness: 0.85 }, trim: '#111114' }, pants: { kind: 'jeans', wash: 'black', slim: 0.74 }, shoes: { kind: 'sheepskin', color: 0x1a1a1d, wool: 0x2a2a2e, sole: 0x141416 } },
      { name: 'Blackout tee', hair: HONEY, watch: 'steel', top: { color: '#17171a', art: 'blackout' }, pants: { kind: 'jeans', wash: 'black', slim: 0.74 }, shoes: { kind: 'sheepskin', color: 0x1a1a1d, wool: 0x2a2a2e, sole: 0x141416 } },
      { name: 'Work shirt', hair: HONEY, watch: 'steel', top: { color: '#34383e', art: 'work', sleeves: true, bulk: 0.012 }, pants: { kind: 'jeans', wash: 'black', slim: 0.74 }, shoes: { kind: 'sheepskin', color: 0x1a1a1d, wool: 0x2a2a2e, sole: 0x141416 } },
    ],
  },
  che: {
    name: 'Che', shrug: 0.009, gun: 'deadweight', skin: 0xb1846a, ears: true, earIce: true, handInk: { R: 'star', L: 'clef' }, slim: 0.03, narrow: 0.94,
    moles: [[1.1, 4.0, 0.032], [4.3, -3.4, 0.03]],
    face: { // a long slim oval: high forehead, straight nose, full lips, a clean jaw running to a narrow chin
      smoothCheeks: true, soft: 0.7, build: { bone: 1.7, hollow: 1.6, ridge: 0.6, brow: 0.4, hood: 1.2, corner: 0.3 },
      form: { forehead: 2, nose: -6, lip: 2.4, chin: 4, temple: -0.06, cheek: -0.08, jaw: 0, chinW: -0.02, noseW: 0, bridgeW: 0.06, bridge: 0.2, tip: 0.2, tipUp: 0.3, mouthW: -0.05, pout: 1.6, eyes: 0, apart: 0, tilt: 0.6, brow: 0.6, chinOut: 0.6, fat: -1 },
      skull: nettFace.skull, jaw: nettFace.jaw, profile: nettFace.profile, reach: nettFace.reach,
      lips: [[0, -5.74, -6.48, -7.66], [0.25, -5.68, -6.49, -7.66], [0.5, -5.6, -6.47, -7.64], [0.8, -5.6, -6.42, -7.55], [1.1, -5.72, -6.4, -7.4], [1.4, -5.88, -6.41, -7.18], [1.7, -6.05, -6.43, -6.95], [2.05, -6.25, -6.47, -6.72], [2.4, -6.51, -6.51, -6.51]], nose: { width: 1.03, lift: 0.0006, round: 0.0018 },
    },
    iris: ['#4a4a3e', '#5c5c4d', '#22221c'],
    paint: { base: '#be8f71', neck: '#ad8166', under: '172,116,84,0.3', shine: '222,170,140,0.25', lipTop: '#98635a', lipLow: '#bd8176', lipEnd: '150,98,82,0.8', lipEndLow: '166,106,92,0.7', brow: [34, 25, 21], browWidth: 1.25, brows: { y: 1.74, arch: 0.34, drop: 0.22, from: 1.25, thick: 0.4, long: 3.8, soft: true }, eyes: 'almond', heavy: 0.62, planes: 0.8, flush: 0.14, lit: 0.55, socket: 0.5, rough: 0.74, eyeWidth: 0.92, eyeHeight: 1.02 },
    fits: [
      { name: 'Open bomber', hair: { ...LONGLOCS, over: 0.066 }, chain: 'cuban', eyewear: { kind: 'rect', up: true }, hood: { color: '#131315' }, top: { color: '#100f0f', art: 'open', wide: true, crop: 0.76, under: '#121214', print: 'strokes', cut: 'jacket', sleeves: true, leather: true, roughness: 0.6 }, pants: { kind: 'jeans', wash: 'dusty', stack: 0.8 }, shoes: { color: 0xd6d2cb, panel: 0x6d6966, sole: 0xe2ded4, lace: 0xdcd9d2 } },
      { name: 'Washed green', hair: LONGLOCS, chain: 'moon', top: { color: '#6a9563', art: 'cracked', sleeves: true }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x17181a, stripe: 0x2a2b2e, sole: 0x1b1b1e, lace: 0x1d1e21 } },
      { name: 'Black stage', hair: LONGLOCS, chain: 'curb', shades: {}, wristband: 0x101012, top: { color: '#141416', art: 'numb' }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x17181a, stripe: 0x2a2b2e, sole: 0x1b1b1e, lace: 0x1d1e21 } },
      { name: 'Purple cowboy', hair: LONGLOCS, shades: { lens: 0x3a1210, frame: 0x24100e }, chain: 'collar', tucked: true, belt: { color: 0xe6e2d8, studs: 46 }, top: { color: '#19181b', art: 'western', edge: '#e4e1d9', sleeves: true, slim: 0.78, slimArm: 0.7, leather: true, roughness: 0.42 }, pants: { kind: 'jeans', wash: 'purple', slim: 0.74 }, shoes: { kind: 'knee', color: 0x151417, wool: 0xd9ccb0 } },
      { name: 'Silver velvet', hair: LONGLOCS, chain: 'collar', top: { color: '#5b5d66', art: 'open', under: '#242428', print: 'crow', sleeves: true, slim: 0.9, roughness: 0.5 }, pants: { kind: 'jeans', wash: 'black', slim: 0.86 }, shoes: { color: 0x17181a, stripe: 0x2a2b2e, sole: 0x1b1b1e, lace: 0x1d1e21 } },
    ],
  },
  osamason: {
    name: 'OsamaSon', gun: 'drumline', skin: 0x775340, ears: true, handInk: { R: 'star', L: 'clef' }, slim: 0.024, narrow: 0.93,
    face: { // a longer face with firm cheekbones
      smoothCheeks: true, soft: 0.1, build: { bone: 2.4, hollow: 2, ridge: 0.2, brow: 1.2, hood: 1.1, corner: 1.4 },
      form: { forehead: 3, nose: 3.2, lip: 0.8, chin: 6, temple: -0.02, cheek: 0.02, jaw: -0.06, chinW: 0.02, noseW: 0.1, tip: 0.8, mouthW: 0.02, lips: 0.12, pout: 1.6, brow: 1.8, chinOut: 1, eyes: -0.06, apart: -0.4, tilt: 0.4, fat: -2.4 },
      skull: xavFace.skull.map(([y, w, f, b]) => [y, w * (y < -0.05 ? 0.945 : y < 0 ? 0.985 : 1), f, b]),
      jaw: xavFace.jaw.map(([x, y]) => [x * 0.93, y - 0.0016 * Math.max(0, 1 - x / 0.04)]), profile: xavFace.profile, reach: xavFace.reach,
      lips: xavFace.lips.map(([x, a, b, c]) => [x * 1.04, a + 0.08 * (1 - x / 2.5), b, c - 0.1 * (1 - x / 2.5)]), nose: { width: 1.18, lift: 0.0006, round: 0.0024 },
    },
    iris: ['#29180f', '#25150d', '#120a07'],
    paint: { base: '#7e5945', neck: '#775340', under: '104,68,50,0.28', shine: '176,132,104,0.36', flush: 0.3, lipTop: '#6a4139', lipLow: '#8d5c55', lipEnd: '98,62,50,0.8', lipEndLow: '114,76,62,0.7', brow: [16, 11, 9], browWidth: 1.1, brows: { y: 1.55, arch: 0.32, thick: 0.27, long: 3.6 }, eyes: 'almond', eyeWidth: 0.94, eyeHeight: 0.98 },
    fits: [
      { name: 'Leather puffer', hair: GOLDTIP, hood: true, top: { color: '#141417', zip: true, cut: 'jacket', sleeves: true, leather: true, quilt: true, roughness: 0.4 }, pants: { kind: 'jeans', wash: 'ripped', slim: 0.74 }, shoes: { kind: 'sheepskin', color: 0x966a3a, wool: 0xbfa47c, sole: 0xa58658 } },
      { name: 'Rose puffer', hair: GINGER, hood: true, chain: 'silver', top: { color: '#a3919a', art: 'open', under: '#131316', spikes: true, cut: 'jacket', sleeves: true, quilt: true, roughness: 0.62 }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x141416, stripe: 0x26262a, sole: 0xd9d6cc, lace: 0x1b1b1e } },
      { name: 'Patch parka', hair: JET, hood: true, chain: 'curb', top: { color: '#4b4a30', art: 'open', under: '#1f2338', plain: true, patch: true, sleeves: true, bulk: 0.012 }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x141416, stripe: 0x26262a, sole: 0x1b1b1e, lace: 0x1b1b1e } },
    ],
  },
  cuffem: {
    name: 'Cuffem', gun: 'headliner', skin: 0x744d38, ears: true, facialHair: 'strap', earIce: true, slim: 0.004, narrow: 1.09, deep: 1.12, hips: 1.05, shrug: 0.012,
    face: { // a broad round face: wide cheeks, a tall square forehead, a short wide nose, full lips
      smoothCheeks: true, soft: 0.5, build: { bone: 0.8, hollow: 0, ridge: 0.4, brow: 0.8, hood: 1.2, corner: 0 },
      form: { forehead: 4.5, nose: 0, lip: 0.5, chin: 0, temple: 0.04, cheek: 0.12, jaw: 0.11, chinW: 0.11, noseW: 0.3, bridgeW: 0.25, bridge: -1.4, tip: 0.8, mouthW: 0.12, lips: 0.4, pout: 3.2, eyes: 0.03, apart: 1, tilt: 0.4, brow: 0.8, fat: 5.5 },
      skull: xavFace.skull, jaw: xavFace.jaw, profile: xavFace.profile, reach: xavFace.reach,
      lips: xavFace.lips.map(([x, a, b, c]) => [x * 1.08, a + 0.12 * (1 - x / 2.5), b, c - 0.16 * (1 - x / 2.5)]), nose: { width: 1.22, lift: 0.0012, round: 0.0028 },
    },
    iris: ['#150c08', '#120a07', '#070403'],
    paint: { base: '#7d5640', neck: '#744d38', under: '92,54,36,0.32', shine: '196,138,100,0.42', flush: 0.35, lipTop: '#774a42', lipLow: '#b97b74', lipEnd: '106,64,50,0.8', lipEndLow: '134,84,72,0.7', brow: [18, 12, 9], browWidth: 1.1, eyeShine: 0.3, brows: { y: 1.86, arch: 0.5, drop: 0.16, from: 1.3, thick: 0.25, long: 3.8, soft: true, nick: 1 }, eyes: 'almond', heavy: 0.5, planes: 0.35, eyeWidth: 0.9, eyeHeight: 1.0 },
    fits: [
      { name: 'Night crew', hair: PICKED, eyewear: { kind: 'slab', lens: 0x15181d, frame: 0xf1f1ee, down: 0.002 }, chain: 'plate', top: { color: '#121214', art: 'open', wide: true, panels: { mesh: '#6d696f', pipe: '#efeff2' }, under: '#101012', cut: 'jacket', sleeves: true }, pants: { kind: 'jeans', wash: 'lined' }, shoes: { kind: 'sheepskin', clog: true, color: 0xb07d3e, wool: 0x9a6a34, sole: 0xa85424 } },
      { name: 'Moonset hoodie', hair: PICKED, eyewear: SPECS, chain: 'plate', hood: true, top: { color: '#15161a', art: 'outline', sleeves: true, bulk: 0.012 }, pants: { kind: 'jeans', wash: 'scribble' }, shoes: { color: 0xe9e6df, panel: 0xcfcbc2, sole: 0xf0ede4, lace: 0xf0ede4 } },
      { name: 'Crochet shirt', hair: PICKED, eyewear: SPECS, chain: 'tennis', top: { color: '#e4d9c4', art: 'open', under: '#121214', sleeves: true, bulk: 0.012, check: { kind: 'crochet', ground: '#e6dac6', dark: '#1d1815', mid: '#a78e74' } }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x17181a, stripe: 0xe6e2d8, sole: 0xe9e6df } },
      { name: 'Leaf camo', hair: PICKED, hat: '#17171a', eyewear: SPECS, chain: 'tennis', top: { color: '#5d7a34', art: 'open', under: '#121214', sleeves: true, bulk: 0.012, check: { kind: 'camo', ground: '#46602b', leaf: ['#7f9a42', '#a3b455', '#3a5226', '#c0c169'], dark: '#1c2614', bark: '#5c4a2e' } }, pants: { kind: 'jeans', wash: 'black' }, shoes: { kind: 'sheepskin', clog: true, color: 0xb07d3e, wool: 0x9a6a34, sole: 0xa85424 } },
    ],
  },
  jshock: {
    name: 'Jshock', gun: 'loudmouth', skin: 0xe4bba2, ears: true, earSize: 1.06, facialHair: 'thin', hoops: 1, slim: 0.02, narrow: 0.94, shrug: 0.002,
    face: { // a tall oval head: a high smooth forehead, a straight nose with a rounded tip, a wide mouth, a narrow chin
      smoothCheeks: true, soft: 0.8, build: { bone: 0.45, hollow: 0, ridge: 0.75, brow: 0.6, hood: 0.4, corner: 0 },
      form: { forehead: 8, nose: 2.2, lip: -0.4, chin: -2.5, temple: -0.015, cheek: -0.01, jaw: -0.09, chinW: -0.13, noseW: 0.13, bridgeW: 0.12, bridge: 0.6, tip: 3, tipUp: -1.9, mouthW: 0.14, lips: 0.2, pout: 0.5, eyes: -0.02, apart: 0, eyeY: 0.4, tilt: -0.5, brow: 0.6, fat: 0.5, front: 4.5 },
      skull: nettFace.skull, jaw: nettFace.jaw, profile: nettFace.profile, reach: nettFace.reach, lips: nettFace.lips.map(([x, a, b, c]) => { const k = (x / 2.25) ** 2; return [x * 1.04, a + 0.09 * k, b + 0.09 * k, c + 0.09 * k - 0.1 * (1 - k)]; }), nose: { width: 1.08, lift: 0, round: 0.0034 },
    },
    iris: ['#2c1b12', '#24160f', '#120a07'],
    paint: { base: '#ebc6ae', neck: '#e4bba2', under: '236,168,138,0.55', shine: '250,222,200,0.5', flush: 0.35, lipTop: '#c5847a', lipLow: '#dd9a92', lipEnd: '196,136,114,0.8', lipEndLow: '212,152,132,0.7', brow: [88, 64, 50], browWidth: 1.05, eyeShine: 0.22, brows: { y: 2.12, arch: 0.42, drop: 0.2, from: 1.15, thick: 0.33, long: 3.9, soft: true }, eyes: 'almond', heavy: 0.15, planes: 0.12, socket: 0.5, eyeWidth: 0.98, eyeHeight: 1.16 },
    moles: [[1.7, 5.6, 0.05], [-0.7, 6.6, 0.045], [2.9, 4.1, 0.04], [-3.9, -3.6, 0.04]],
    fits: [
      { name: 'Race day', hair: CLIPPED, eyewear: TINTED, chain: 'rope', watch: 'steel', top: { color: '#f1efe9', art: 'race' }, pants: { kind: 'jeans', wash: 'light' }, shoes: { color: 0xe9e6df, panel: 0xcfcbc2, sole: 0xf0ede4, lace: 0xf0ede4 } },
      { name: 'Hawk shirt', hair: CLIPPED, eyewear: TINTED, watch: 'steel', belt: { color: 0x17181b }, top: { color: '#1b1c20', art: 'rodeo', sleeves: true, cut: 'knit', weave: 'jersey' }, pants: { kind: 'jeans', wash: 'khaki' }, shoes: { color: 0x17181a, panel: 0x232427, sole: 0xe0a02a, lace: 0x17181a, stripe: 0xe0a02a } },
      { name: 'Blue polo', hair: CLIPPED, eyewear: TINTED, chain: 'cross', watch: 'steel', top: { color: '#8fb0dc', art: 'polo', tip: '#f4f4ef' }, pants: { kind: 'jeans', wash: 'khaki' }, shoes: { color: 0xe9e6df, panel: 0xcfcbc2, sole: 0xf0ede4, lace: 0xf0ede4 } },
      { name: 'Island shirt', hair: CLIPPED, eyewear: GREY, chain: 'rope', watch: 'steel', top: { color: '#b3261f', art: 'open', under: '#f0eee8', plain: true, check: { kind: 'hibiscus', ground: '#4a1512', petals: ['#d5362a', '#e2571f', '#f0b23c'], leaf: '#8e211b' } }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x17181a, stripe: 0xe6e2d8, sole: 0xe9e6df } },
    ],
  },
  jaydes: {
    name: 'Jaydes', gun: 'heartthrob', skin: 0xc28f6e, ears: true, facialHair: 'thin', slim: 0.026, narrow: 0.94,
    studsAt: [[0.0475, -0.0125, 0.0014], [0.0535, -0.0055, 0.0014], [-0.0475, -0.0125, 0.0014], [-0.0535, -0.0055, 0.0014], [0.0145, -0.0775, 0.0013], [-0.0145, -0.0775, 0.0013]],
    face: { // broad flat cheekbones running down to a neat pointed chin, a soft round nose, full lips
      smoothCheeks: true, soft: 0.6, build: { bone: 1.5, hollow: 0.5, ridge: 0.5, brow: 0.8, hood: 1.5, corner: 0.1 },
      form: { forehead: 2, nose: 0.6, lip: 0, chin: 2, temple: 0, cheek: 0.045, jaw: -0.055, chinW: -0.09, noseW: 0.1, bridgeW: 0.12, bridge: -0.6, tip: 1, tipUp: 0.3, mouthW: 0.05, lips: 0.24, pout: 1.6, eyes: 0.03, apart: 0.6, tilt: 0.5, brow: 0.6, chinOut: 0.6, fat: 0 },
      skull: nettFace.skull, jaw: nettFace.jaw, profile: nettFace.profile, reach: nettFace.reach,
      lips: xavFace.lips.map(([x, a, b, c]) => [x * 0.98, a + 0.08 * (1 - x / 2.5), b, c - 0.14 * (1 - x / 2.5)]), nose: { width: 1.12, lift: 0.0012, round: 0.0026 },
    },
    iris: ['#2b1910', '#23140d', '#0f0805'],
    paint: { base: '#cd9c79', neck: '#c28f6e', under: '176,112,82,0.35', shine: '232,180,146,0.4', flush: 0.3, lipTop: '#ad6a62', lipLow: '#d98f8a', lipEnd: '156,100,82,0.8', lipEndLow: '174,112,96,0.7', brow: [28, 19, 15], browWidth: 1.2, eyeShine: 0.3, brows: { y: 1.78, arch: 0.26, drop: 0.1, from: 1.2, thick: 0.4, long: 3.9, soft: true }, eyes: 'almond', heavy: 0.55, planes: 0.45, socket: 0.6, eyeWidth: 0.96, eyeHeight: 1.0 },
    fits: [
      { name: 'Miami red', hair: SHAGLOCS, chain: 'collar', top: { color: '#a5121f', art: 'button', neckline: '#c28f6e', sleeves: true, cut: 'knit', weave: 'jersey', slim: 0.9, roughness: 0.5 }, pants: { kind: 'jeans', wash: 'dusty' }, shoes: { color: 0x17181a, stripe: 0x2a2b2e, sole: 0x1b1b1e, lace: 0x1d1e21 } },
      { name: 'Fur coat', hair: SHAGLOCS, harness: true, ruff: { color: '#7b5f3e', dark: '#4a3520', light: '#c2a272' }, chain: 'collar', top: { color: '#6d5233', art: 'open', under: '#c28f6e', net: true, sleeves: true, bulk: 0.012, check: { kind: 'fur', ground: '#7b5f3e', bars: '#5c4429', light: '#b8996a' } }, pants: { kind: 'jeans', wash: 'black', slim: 0.8 }, shoes: { color: 0x141416, stripe: 0x26262a, sole: 0x1b1b1e, lace: 0x1b1b1e } },
      { name: 'Patched tweed', hair: SHAGLOCS, top: { color: '#5a4636', art: 'open', under: '#eceae5', placket: true, patches: true, sleeves: true, cut: 'knit', weave: 'jersey', check: { kind: 'tweed', ground: '#7a6048', dark: '#2c211b' } }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x17181a, stripe: 0xe6e2d8, sole: 0xe9e6df } },
      { name: 'Red scarf', hair: SHAGLOCS, scarf: '#7c1a22', top: { color: '#19191c', art: 'open', under: '#e6e2da', print: 'choir', knitted: true, sleeves: true, bulk: 0.012 }, pants: { kind: 'jeans', wash: 'grey' }, shoes: { color: 0x17181a, stripe: 0xe6e2d8, sole: 0xe9e6df } },
    ],
  },
  sematary: {
    name: 'Sematary', gun: 'nightowl', skin: 0xe6c4b4, ears: true, neckInk: { word: 'NOCTURN' }, slim: 0.014, narrow: 0.97, shrug: 0.004,
    face: { // long and pale: straight brows low over the eyes, a straight nose with a round tip, full lips, a long square chin
      smoothCheeks: true, soft: 0.55, build: { bone: 0.8, hollow: 0.5, ridge: 1.0, brow: 1.6, hood: 0.6, corner: 0.2 },
      form: { forehead: 2, nose: 1.6, lip: 0.6, chin: 3, temple: -0.01, cheek: -0.015, jaw: 0.0, chinW: 0.03, noseW: 0, bridgeW: 0, bridge: 2, tip: 1.2, tipUp: 0.6, mouthW: 0.02, lips: 0.22, pout: 1.6, eyes: -0.04, apart: 0, tilt: 0.1, brow: 2.4, chinOut: 1.2, fat: 0 },
      skull: nettFace.skull, jaw: nettFace.jaw, profile: nettFace.profile, reach: nettFace.reach, lips: nettFace.lips.map(([x, a, b, c]) => [x * 1.02, a, b, c - 0.1 * (1 - x / 2.25)]), nose: { width: 1.06, lift: 0.0006, round: 0.0022 },
    },
    iris: ['#6d7f8c', '#5c6f7e', '#26313a'],
    paint: { base: '#ecccbd', neck: '#e6c4b4', under: '206,120,104,0.35', shine: '255,234,222,0.45', flush: 0.55, lipTop: '#c0706e', lipLow: '#dc8f90', lipEnd: '196,122,114,0.8', lipEndLow: '212,140,134,0.7', brow: [40, 29, 25], browWidth: 1.15, eyeShine: 0.6, brows: { y: 1.62, arch: 0.18, drop: 0.12, from: 1.05, thick: 0.4, long: 4.0, soft: true }, eyes: 'almond', heavy: 0.22, planes: 0.35, socket: 0.8, eyeWidth: 0.96, eyeHeight: 1.12 },
    fits: [
      { name: 'White thread', hair: RAVEN, chain: 'silver', watch: 'steel', top: { color: '#141416', art: 'open', stitched: { ink: '#eceae4' }, knitted: true, under: '#121214', print: 'roots', sleeves: true, cut: 'knit', weave: 'jersey' }, pants: { kind: 'jeans', wash: 'stitched', slim: 0.86 }, shoes: { color: 0x141416, stripe: 0x26262a, sole: 0x1b1b1e, lace: 0x1b1b1e } },
      { name: 'Boiler night', hair: RAVEN, chain: 'silver', eyewear: { kind: 'shield', lens: 0x0a0a0c, frame: 0x0b0b0d }, tucked: true, belt: { color: 0xe9e6de, studs: 50 }, watch: 'steel', top: { color: '#131315', art: 'briar', slim: 0.86, slimArm: 0.86 }, pants: { kind: 'jeans', wash: 'leather', slim: 0.84 }, shoes: { color: 0x141416, stripe: 0x26262a, sole: 0x1b1b1e, lace: 0x1b1b1e } },
      { name: 'Brown cord', hair: RAVEN, chain: 'silver', top: { color: '#33241e', art: 'open', stitched: { ink: '#cfc0a8', w: 3.4, cord: true }, knitted: true, collar: '#4b4534', under: '#121214', print: 'crow', sleeves: true, cut: 'knit', weave: 'jersey' }, pants: { kind: 'jeans', wash: 'black' }, shoes: { color: 0x17181a, stripe: 0xe6e2d8, sole: 0xe9e6df } },
      { name: 'Late graves', hair: RAVEN, chain: 'chunky', eyewear: { kind: 'rimless', lens: 0x0a0a0c, frame: 0xc9ccd2 }, watch: 'steel', top: { color: '#4b2a78', art: 'club', neckline: '#e6c4b4' }, pants: { kind: 'jeans', wash: 'leather' }, shoes: { color: 0x141416, stripe: 0x26262a, sole: 0x1b1b1e, lace: 0x1b1b1e } },
    ],
  },
  phreshboyswag: {
    name: 'Phreshboyswag', gun: 'afterparty', skin: 0xecccc0, ears: true, slim: 0.03, narrow: 0.91, shrug: 0.002, septum: { color: 0xc9ccd2, size: 0.55 },
    face: { // a long pale oval: straight nose with a round end, wide full mouth, soft jaw running to a narrow chin
      smoothCheeks: true, soft: 0.6, build: { bone: 0.7, hollow: 0.6, ridge: 0.8, brow: 0.9, hood: 1.0, corner: 0.2 },
      form: { forehead: 2, nose: 2, lip: 0.4, chin: 3.5, temple: -0.02, cheek: -0.025, jaw: -0.045, chinW: -0.05, noseW: 0.02, bridgeW: 0.02, bridge: 2.2, tip: 1.6, tipUp: 0.2, mouthW: 0.05, lips: 0.22, pout: 1.4, eyes: 0, apart: 0, tilt: -0.1, brow: 1.2, chinOut: 0.4, fat: 0 },
      skull: nettFace.skull, jaw: nettFace.jaw, profile: nettFace.profile, reach: nettFace.reach, lips: nettFace.lips.map(([x, a, b, c]) => [x * 1.02, a, b, c - 0.1 * (1 - x / 2.25)]), nose: { width: 1.02, lift: 0.0004, round: 0.0022 },
    },
    iris: ['#6b6a55', '#55543f', '#26241a'],
    paint: { base: '#f0d4c8', neck: '#ecccc0', under: '214,140,128,0.3', shine: '255,242,234,0.45', flush: 0.45, lipTop: '#c67a7c', lipLow: '#e39ca0', lipEnd: '204,136,130,0.8', lipEndLow: '220,154,150,0.7', brow: [84, 60, 50], browWidth: 1.0, eyeShine: 0.5, brows: { y: 1.8, arch: 0.24, drop: 0.2, from: 1.25, thick: 0.28, long: 3.9, soft: true }, eyes: 'almond', heavy: 0.42, planes: 0.3, socket: 1.0, eyeWidth: 0.98, eyeHeight: 1.06 },
    fits: [
      { name: 'Plum velvet', hair: WOLF, chain: 'fine', eyewear: { kind: 'square', lens: 0x4a0f1a, low: 0xa8485a, frame: 0x3a1c14 }, wristband: true, top: { color: '#3b1f2b', art: 'open', biker: { velvet: true, bead: 0x55525a }, knitted: false, under: '#efedec', print: 'neon', sleeves: true, slim: 0.95, slimArm: 0.74, cut: 'knit', weave: 'jersey', roughness: 0.96 }, pants: { kind: 'jeans', wash: 'black', slim: 0.74 }, shoes: { color: 0x141416, stripe: 0x26262a, sole: 0x1b1b1e, lace: 0x1b1b1e } },
      { name: 'Leopard tie', hair: WOLF, ruff: { color: '#131214', dark: '#060607', light: '#242327', size: 0.82 }, tie: { kind: 'leopard', ground: '#c79a62', mid: '#9a6632', dark: '#1d120b' }, top: { color: '#17161a', art: 'open', biker: {}, under: '#e9e8ec', placket: true, sleeves: true, slim: 0.95, slimArm: 0.74, cut: 'knit', weave: 'jersey', leather: true, roughness: 0.46 }, pants: { kind: 'jeans', wash: 'black', slim: 0.74 }, shoes: { color: 0x141416, stripe: 0x26262a, sole: 0x1b1b1e, lace: 0x1b1b1e } },
      { name: 'Cream leather', hair: WOLF, chain: 'fine', eyewear: { kind: 'slab', lens: 0x09090b, frame: 0x0a0a0c }, top: { color: '#beb497', art: 'open', biker: {}, under: '#d8c9b4', underCheck: { kind: 'leopard', ground: '#dfd2bf', mid: '#8a6a52', dark: '#1c1412' }, placket: true, neckline: '#ecccc0', sleeves: true, slim: 0.95, slimArm: 0.74, cut: 'knit', weave: 'jersey', leather: true, roughness: 0.55 }, pants: { kind: 'jeans', wash: 'black', slim: 0.74 }, shoes: { color: 0x141416, stripe: 0x26262a, sole: 0x1b1b1e, lace: 0x1b1b1e } },
      { name: 'Interview fur', hair: WOLF, ruff: { color: '#805a35', dark: '#432b18', light: '#b98d5a', size: 0.86 }, eyewear: { kind: 'slab', lens: 0x09090b, frame: 0x0a0a0c }, wristband: true, top: { color: '#ddd2cb', art: 'open', biker: { velvet: true }, under: '#26242a', underCheck: { kind: 'leopard', ground: '#c9c5c6', mid: '#4a464c', dark: '#121114' }, sleeves: true, slim: 0.95, slimArm: 0.74, cut: 'knit', weave: 'jersey', roughness: 0.92 }, pants: { kind: 'jeans', wash: 'black', slim: 0.8 }, shoes: { color: 0x141416, stripe: 0x26262a, sole: 0x1b1b1e, lace: 0x1b1b1e } },
    ],
  },
};
