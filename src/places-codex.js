// Three fictional courses. The geysers run on the race clock alone.
import { route, swell, bowl } from './placekit.js'
const { sin, cos, abs, max, min, hypot, exp, PI } = Math
export const phase = (t) => Math.sin(Math.PI * 0.5 * (t - 0.65))
// The lift tapers out at racing speed to keep the landing on the straight.
function jet(k, t) {
  if (Math.abs(k.side) <= 0.6 || Math.sign(k.side) * phase(t) <= 0.12) return 0
  k.liftedAt = t
  k.vy += Math.max(0, Math.min(1.9, 7.5 - k.vy))
  return 0.64
}
export const places = {
  Isonoe: {
    track: 'Fountain Steps',
    place: 'jets',
    pull: 1.29,
    accent: 0xffb227,
    floor: false,
    look: { family: 'charcoal', style: 3, base: 0x536e7b },
    line: route([
      [0, 135, 60],
      [0, -263, 56],
      [178, -301, 55],
      [220, -135, 42],
      [350, -178, 49],
      [433, -38, 65],
      [413, 275, 55],
      [225, 238, 47],
      [196, 73, 44],
      [92, 170, 41],
    ]),
    jumps: [89, 923],
    jumpSide: [0, 0],
    pads: [32, 232, 434, 632, 878, 1162, 1370, 1570],
    padSide: [0, 0, 2, -2, 0, 0, 2, -2],
    road: {
      width: [
        [55, 9.4],
        [185, 9.4],
        [230, 8.5],
        [850, 8.5],
        [896, 9.4],
        [1040, 9.4],
        [1080, 8.5],
      ],
      edges: [
        [-1, 570, 644, 'apron', 6, 27],
        [1, 1400, 1468, 'apron', 6, 30],
      ],
      turns: [548, 1278, 1396],
    },
    jet,
    shape: (x, z, b) =>
      b * 0.58 + swell(x, z) * 0.6 + bowl(x, z, [200, -40, 80, 12]) + bowl(x, z, [305, 143, 62, 10]),
    mood: { dim: 0.05, size: 14 },
    aim: [0.139, 0.16, -1],
    view: 16,
    light: {
      sun: [-0.55, 0.53, -0.68],
      key: [1.9, 1.85, 1.65],
      high: [0.05, 0.15, 0.19],
      bounce: [0.22, 0.54, 0.6],
      side: [0.13, 0.32, 0.44],
      from: [0.3, 0.17, -1],
      line: [0.23, 0.35, 0.5],
      zenith: [0.005, 0.008, 0.022],
      edge: [
        [0.42, 1.7, 2.4],
        [2.5, 1.14, 0.42],
      ],
      eye: [0.12, 0.2, 0.26],
      veil: [0.03, 0.05, 0.06],
    },
  },
  Arche: {
    track: 'The Hanging Gates',
    place: 'arches',
    pull: 1.39,
    accent: 0x1de8db,
    floor: false,
    look: { family: 'iron', style: 3, base: 0x7d7e7c },
    line: route([
      [0, 164, 57],
      [0, -244, 55],
      [159, -273, 45],
      [152, -115, 43],
      [281, -90, 48],
      [317, -273, 49],
      [448, -247, 62],
      [432, 120, 60],
      [323, 205, 62],
      [199, 97, 47],
      [127, 224, 51],
    ]),
    jumps: [83, 1060],
    jumpSide: [0, 0],
    pads: [45, 280, 444, 563, 693, 845, 961, 1360, 1551, 1833],
    padSide: [0, 1.8, -3.5, 3.5, -3.5, 2, 0, -2, 2, -1],
    road: {
      width: [
        [390, 8.7],
        [430, 8],
        [725, 8],
        [752, 8.7],
        [922, 8.7],
        [975, 6.55],
        [1067, 6.55],
        [1120, 8.7],
      ],
      edges: [
        [-1, 948, 1082, 'slab'],
        [1, 948, 1082, 'slab'],
        [-1, 1490, 1560, 'apron', 6, 29],
      ],
      turns: [370, 626, 1519],
    },
    shape: (x, z, b) =>
      b * 0.82 +
      swell(x, z) * 1.16 +
      bowl(x, z, [70, -172, 52, 9]) +
      bowl(x, z, [115, 95, 55, 11]) +
      bowl(x, z, [255, -147, 36, 8]) +
      Math.exp(-(((x - 459) / 86) ** 2 + ((z + 125) / 106) ** 2)) * 11,
    mood: { dim: 0.06, size: 7 },
    aim: [-0.045, 0.113, -1],
    view: 14,
    light: {
      sun: [-0.82, 0.164, -0.53],
      key: [2.28, 2.05, 1.66],
      high: [0.06, 0.1, 0.14],
      bounce: [0.092, 0.184, 0.25],
      side: [0.12, 0.21, 0.28],
      line: [0.22, 0.37, 0.57],
      zenith: [0.004, 0.009, 0.019],
      edge: [
        [2.45, 2.15, 1.61],
        [0.43, 0.9, 1.48],
      ],
      eye: [0.15, 0.18, 0.2],
      veil: [0.02, 0.032, 0.049],
    },
  },
  Kalyke: {
    track: 'Crimson Array',
    place: 'array',
    pull: 1.22,
    accent: 0x26eaff,
    floor: false,
    look: { family: 'dust', style: 3, base: 0x895863 },
    line: route([
      [0, 148, 55],
      [0, -276, 57],
      [108, -316, 44],
      [199, -231, 83],
      [306, -304, 76],
      [436, -260, 59],
      [446, -120, 53],
      [303, -85, 50],
      [237, -9, 64],
      [117, -68, 65],
      [80, 53, 50],
      [244, 108, 58],
      [228, 253, 63],
      [56, 237, 48],
    ]),
    jumps: [99, 1863],
    jumpSide: [0, 0],
    pads: [42, 272, 480, 605, 707, 782, 859, 943, 1028, 1110, 1192, 1380, 1654],
    padSide: [0, 2, -3, 3, -5.6, -5.6, -5.6, 0, -3, 3, -3, 0, 0],
    road: {
      width: [
        [65, 8.7],
        [410, 8.7],
        [480, 9.7],
        [613, 9.7],
        [686, 10.8],
        [905, 10.8],
        [938, 9.8],
        [1238, 9.8],
        [1305, 8.7],
      ],
      edges: [
        [-1, 337, 409, 'apron', 6, 28],
        [-1, 677, 922, 'slab'],
        [1, 677, 922, 'slab'],
        [1, 1210, 1292, 'apron', 6, 30],
      ],
      turns: [369, 1258],
    },
    open: [[678, 921]],
    shape: (x, z, b) => {
      const r = Math.hypot(x - 365, z + 189),
        d = Math.min(1, Math.max(0, (r - 111) / 55)),
        k = d * d * (3 - 2 * d)
      const base = b * 0.94 + swell(x, z) + 9 * sin((x - 257) * 0.009) + 4 * cos(z * 0.021)
      const t = Math.max(0, r - 111),
        dish = 0.003 * r * r - 15 - 0.003 * t * t - (0.55 * t * t) / (t + 8)
      return k * base + (1 - k) * dish
    },
    mood: { dim: 0.07, size: 5 },
    aim: [-0.32, 0.16, -1],
    view: 12,
    light: {
      sun: [-0.66, 0.63, 0.4],
      key: [2.1, 1.92, 1.84],
      high: [0.12, 0.08, 0.09],
      bounce: [0.62, 0.1, 0.06],
      side: [0.16, 0.37, 0.65],
      from: [0.5, 0.3, -0.65],
      line: [0.52, 0.14, 0.09],
      zenith: [0.005, 0.01, 0.027],
      edge: [
        [1.95, 0.6, 0.36],
        [0.4, 1.65, 2.2],
      ],
      eye: [0.18, 0.14, 0.15],
      veil: [0.04, 0.03, 0.04],
    },
  },
}
