// Second set of featured moons, about road and ground: same fields as places.js, by the moon's name in satellites.js.
import { route, bowl, swell, ease } from './placekit.js'
const pick = (A, k) => {
  const i = k | 0
  return A[i] + (A[i + 1] - A[i]) * (k - i)
}

// Harpalyke: x of the ridge road and of the trench road, every 10 m of z from -120 northward. Read off the route once.
const RIDGE = [
  -6.7, -9.8, -13.4, -17.6, -22.1, -26.6, -31, -35.4, -39.7, -44.1, -48.6, -53, -57.2, -60.6, -63.4, -65.5,
  -66.9, -67.8, -68.1, -67.8, -67, -65.4, -63.4, -60.6, -57.2, -53, -48.5, -44.3, -39.8,
]
const TRENCH = [
  -1.2, -3.6, -5.5, -7.9, -9.8, -12.1, -13.9, -15.7, -17.8, -19.4, -21.4, -22.8, -24.6, -25.8, -27, -28.3,
  -29.2, -30.1, -30.7, -31.3, -31.6, -31.7, -31.6, -31.2, -30.6, -29.7, -28.7, -27.2, -25.7,
]
// Amalthea's crater: a floor, a wall that is steepest half way down, a thrown-up rim
const PIT = [150, -330, 235, 44]
const plunge = (x, z) => {
  const e = Math.hypot(x - PIT[0], z - PIT[1]) / PIT[2]
  return e < 1
    ? -PIT[3] * (1 - ease((e - 0.34) / 0.62)) + 9 * ease((e - 0.72) / 0.28)
    : 9 * Math.exp(-(e - 1) * 5)
}
const THEBE = [0, -335, 72, 25, 0.26],
  PIT2 = [140, -22, 80, 30, 0.14],
  PIT3 = [262, -262, 50, 19, 0.24]

// Carme's quarry: [middle x, z, half width, half depth of the lower road, level of the lake]. Both roads run round it, the upper one 90 m
// further out and the other way about. The level climbs along the lower road, on along the upper one, and falls between them at the start.
const MINE = [122, -25, 122, 120, -7]
const quarry = (x, z) => {
  const X = x - MINE[0],
    Z = z - MINE[1],
    out = Math.max(Math.abs(X) - MINE[2], Math.abs(Z) - MINE[3]),
    a = (Math.atan2(-Z, -X) * 180) / Math.PI // 0 west, 90 north, 180 east
  const w = a < -68 ? a + 360 : a,
    low = 9 * ease((w - 42) / 215),
    high = 9 + 25 * ease(Math.pow(Math.max(0, Math.min(1, (268 - w) / 335)), 0.9)),
    t = ease((out - 22) / 50)
  const inside = low + (high - low) * t,
    west = ease((75 - x) / 60) * ease((x + 78) / 50) * ease((z - 60) / 40) // south-west: the plunge
  return inside * (1 - west) + 34 * ease((z - 86) / 118) * west
}

// Carpo's hillside rises to the right. A boulder rolled down it and left a groove right across the course: x -> z of its middle, depth
const track = (x) => -118 + 13 * ease((x - 18) / 92) - 16 * ease((x - 148) / 50) + 15 * ease((x - 234) / 78)
const groove = (x, z) => {
  const d = Math.abs(z - track(x)),
    e = ease((x + 38) / 14)
  return e * (-3.6 * Math.exp(-((d / 8.5) ** 2)) + 1.1 * Math.exp(-(((d - 15) / 5) ** 2)))
}

// Thyone's gaps, straight across the road: [middle x, z, way the road goes there, half width, depth]
const GAPS = [
  [0, -190, 0, 27, 12],
  [290, -175, 3.61, 25, 11],
  [295, 5, 2.63, 25, 11],
  [110, 255, -1.571, 27, 12],
]
const gaps = (x, z) => {
  let y = 0
  for (const [X, Z, a, w, h] of GAPS) {
    const s = Math.sin(a),
      c = -Math.cos(a),
      d = Math.abs((x - X) * s + (z - Z) * c),
      t = Math.abs((x - X) * c - (z - Z) * s)
    if (d < w + 22 && t < 75)
      y +=
        ((d < w ? -h * (1 - ease(d / w)) : 0) + 1.6 * Math.exp(-(((d - w - 3) / 8) ** 2))) *
        ease((75 - t) / 30)
  }
  return y
}

export const places = {
  // Two ways, one start: the ridge is wide and has the strip, the trench is narrow and a little shorter.
  Harpalyke: {
    track: 'High or Low',
    place: 'split',
    pull: 1.2,
    accent: 0xd0913a,
    floor: false,
    look: { family: 'tan', style: 3, base: 0xa07a50 },
    line: route([
      [0, 170, 55],
      [0, -110, 190],
      [-84, -300, 170],
      [0, -490, 190],
      [20, -610, 66],
      [190, -620, 64],
      [240, -430, 80],
      [330, -290, 70],
      [300, -70, 70],
      [190, -20, 55],
      [170, 120, 60],
      [90, 215, 52],
    ]),
    jumps: [985, 1585],
    jumpSide: [0, 0],
    pads: [60, 300, 560, 780, 1300, 1470],
    padSide: [0, -5.5, 0, 2, -2, 0],
    road: {
      width: [
        [60, 8.7],
        [120, 9.4],
        [190, 7.2],
        [380, 7.2],
        [430, 9.4],
        [500, 8.7],
      ],
      edges: [],
      turns: [640, 1190],
      fork: { from: 110, to: 490, side: 5, pull: 0.34, lo: 4.6, hi: 5.4, flare: [2, 2], rub: 0 },
    },
    // Both roads leave level ground, part by 18 m and meet again. The rock between them ends in a wall.
    shape: (x, z, b) => {
      const y = b + swell(x, z) * 0.8,
        k = (-z - 120) / 10
      if (k <= 7 || k >= 24.5) return y
      const m = pick(RIDGE, k),
        q = pick(TRENCH, k),
        u = ease((k - 7) / 5.5) * ease((24.5 - k) / 5.5),
        t = ease((x - q + 10.5) / 4.5),
        l = Math.max(0, m - 10 - x),
        r = ease((x - q - 6) / 4.5)
      return (
        y +
        u *
          ((1 - t) * 13 * (1 - 0.85 * ease(l / 20)) * Math.exp(-l / 60) -
            t * (1 - r) * 8 +
            r * 8 * Math.exp(-Math.max(0, x - q - 22) / 34))
      )
    },
    ridge: RIDGE,
    lowway: TRENCH,
    mood: { dim: 0.05, size: 25 },
    aim: [-0.075, 0.235, -1],
    view: 70,
    light: {
      sun: [-0.72, 0.42, 0.3],
      key: [2.4, 2.05, 1.35],
      high: [0.03, 0.09, 0.11],
      bounce: [0.4, 0.32, 0.16],
      side: [0.03, 0.12, 0.13],
      line: [0.34, 0.32, 0.22],
      zenith: [0.004, 0.006, 0.01],
      edge: [
        [2.0, 1.7, 1.0],
        [0.25, 1.0, 1.1],
      ],
      eye: [0.14, 0.17, 0.17],
      veil: [0.03, 0.04, 0.04],
    },
  },

  // Thebe: true size of Jupiter from there. The crater is ours; the real moon's largest is called Zethus.
  Thebe: {
    track: 'Rim to Rim',
    place: 'rim',
    pull: 1.0,
    accent: 0xcf9a4c,
    floor: false,
    look: { family: 'tan', style: 3, base: 0x84523c },
    line: route([
      [0, 190, 60],
      [0, -590, 62],
      [150, -650, 60],
      [262, -590, 66],
      [262, 60, 62],
      [150, 112, 62],
      [96, 215, 52],
    ]),
    jumps: [250, 1131],
    jumpSide: [0, 0],
    pads: [60, 192, 500, 720, 900, 1070, 1500],
    padSide: [0, 0, 0, 2, -2, 0, 2],
    road: {
      width: [
        [80, 8.7],
        [170, 8.7],
        [230, 10.4],
        [480, 10.4],
        [530, 8.7],
      ],
      edges: [],
      turns: [560, 1480],
    },
    open: [
      [264, 398],
      [1143, 1229],
    ],
    shape: (x, z, b) =>
      b * (1 - ease((90 - Math.hypot(x, z + 335)) / 20) * 0.8) +
      swell(x, z) * 0.8 +
      bowl(x, z, THEBE) +
      bowl(x, z, [-150, -120, 64, 12]) +
      bowl(x, z, PIT3) +
      bowl(x, z, PIT2) +
      bowl(x, z, [90, -430, 44, 9]) +
      bowl(x, z, [-120, -520, 60, 12]),
    crater: THEBE,
    second: PIT2,
    third: PIT3,
    mood: { dim: 0.04 },
    aim: [-0.2, 0.235, -1],
    view: 100,
    light: {
      sun: [0.55, 0.34, 0.66],
      key: [2.5, 1.8, 1.3],
      high: [0.06, 0.05, 0.1],
      bounce: [0.42, 0.21, 0.12],
      side: [0.26, 0.15, 0.09],
      from: [-0.2, 0.23, -1],
      line: [0.4, 0.28, 0.26],
      zenith: [0.005, 0.004, 0.012],
      edge: [
        [2.1, 1.5, 1.1],
        [0.55, 0.5, 0.9],
      ],
      eye: [0.17, 0.14, 0.16],
      veil: [0.04, 0.03, 0.035],
    },
  },

  // Amalthea: over the rim of a red crater, down its wall and round its floor, then up the far side along the wall.
  Amalthea: {
    track: 'The Red Plunge',
    place: 'plunge',
    pull: 1.15,
    accent: 0xc9b08a,
    floor: false,
    look: { family: 'tan', style: 3, base: 0x6e3a2b },
    line: route([
      [0, 190, 60],
      [0, -60, 70],
      [62, -205, 120],
      [78, -420, 72],
      [205, -452, 66],
      [262, -330, 62],
      [196, -232, 60],
      [262, -130, 80],
      [405, -150, 80],
      [420, 60, 75],
      [210, 85, 60],
      [130, 225, 58],
    ]),
    jumps: [1290, 1690],
    jumpSide: [0, 0],
    pads: [112, 330, 620, 790, 1010, 1190, 1500],
    padSide: [0, 0, 2, 0, -2, 0, 2],
    road: {
      width: [
        [80, 8.7],
        [600, 8.7],
      ],
      edges: [],
      turns: [480, 740, 1130],
    },
    shape: (x, z, b) => b * 0.7 + swell(x, z) * 0.8 + plunge(x, z) + bowl(x, z, [-130, -60, 70, 13]),
    crater: PIT,
    mood: { dim: 0.04 },
    aim: [0.3, 0.3, -1],
    view: 40,
    light: {
      sun: [0.3, 0.62, -1],
      key: [2.0, 1.42, 0.86],
      high: [0.15, 0.1, 0.06],
      bounce: [0.26, 0.12, 0.07],
      side: [0.36, 0.24, 0.14],
      from: [0.3, 0.3, -1],
      line: [0.45, 0.26, 0.1],
      zenith: [0.006, 0.004, 0.004],
      edge: [
        [2.4, 2.1, 1.8],
        [1.1, 0.68, 0.36],
      ],
      eye: [0.17, 0.12, 0.08],
      veil: [0.045, 0.026, 0.012],
    },
  },

  // Himalia: flat out along the floor of a canyon. Broad bends, a wide road, and one narrow part where the walls stand at the rail.
  Himalia: {
    track: 'Canyon Run',
    place: 'canyon',
    pull: 1.25,
    accent: 0x6d9db8,
    floor: false,
    look: { family: 'tan', style: 3, base: 0xa87748 },
    line: route([
      [0, 230, 95],
      [0, -420, 130],
      [150, -640, 120],
      [390, -600, 125],
      [430, -330, 120],
      [262, -190, 58],
      [300, 30, 100],
      [440, 190, 100],
      [330, 370, 72],
      [110, 340, 90],
    ]),
    jumps: [330, 1690],
    jumpSide: [0, 0],
    pads: [70, 250, 560, 800, 875, 950, 1025, 1140, 1290, 1480, 1900, 2140],
    padSide: [0, 0, 2.5, 0, 3, 3, 0, -2.5, 2.5, 0, -2.5, 0],
    road: {
      width: [
        [60, 8.7],
        [130, 10.4],
        [800, 10.4],
        [850, 8.4],
        [1040, 8.4],
        [1100, 10.4],
        [2100, 10.4],
        [2180, 8.7],
      ],
      edges: [],
      turns: [880, 1350, 2230],
    },
    // In the slot the road leans into its bend: the bank of the plain road, four times over
    shape: (x, z, b) => b * (0.6 + 3 * ease((x - 270) / 60) * ease((-430 - z) / 70)) + swell(x, z) * 1.1,
    narrow: [825, 1060],
    mood: { dim: 0.06, size: 12 },
    aim: [0.06, 0.3, -1],
    view: 40,
    light: {
      sun: [0.6, 0.62, 0.42],
      key: [2.6, 2.2, 1.55],
      high: [0.06, 0.08, 0.14],
      bounce: [0.55, 0.38, 0.22],
      side: [0.3, 0.2, 0.12],
      line: [0.4, 0.3, 0.2],
      zenith: [0.004, 0.006, 0.012],
      edge: [
        [2.0, 1.6, 1.1],
        [0.4, 0.6, 1.0],
      ],
      eye: [0.19, 0.17, 0.17],
      veil: [0.05, 0.04, 0.04],
    },
  },

  // Iocaste: along the crest of a ridge of ice with black depth on both sides. Corner after corner, so a drift is always on.
  Iocaste: {
    track: 'The Knife Edge',
    place: 'blade',
    pull: 1.1,
    accent: 0x8fb4cc,
    floor: false,
    look: { family: 'pack ice', style: 3, base: 0xb9cad6 },
    line: route([
      [0, 295, 62],
      [0, -215, 58],
      [135, -215, 56],
      [135, -405, 60],
      [300, -405, 58],
      [300, -195, 58],
      [430, -120, 60],
      [430, 170, 60],
      [240, 170, 56],
      [240, 295, 62],
    ]),
    jumps: [990, 1830],
    jumpSide: [0, 0],
    pads: [80, 360, 535, 690, 860, 1240, 1480, 1640],
    padSide: [0, 2, -2, 0, 2, -2, 2, 0],
    road: {
      width: [
        [80, 8.7],
        [600, 8.7],
      ],
      edges: [
        [-1, 70, 1925, 'slab'],
        [1, 70, 1925, 'slab'],
      ],
      turns: [160, 570, 1240],
    },
    shape: (x, z, b) =>
      b * 0.8 +
      swell(x, z) * 0.6 +
      13 *
        ease((Math.hypot(x, z - 20) - 130) / 200) *
        (Math.sin(x * 0.012 + 0.4) * Math.cos(z * 0.0105 + 0.5)),
    needles: 104,
    horn: [-150, -430],
    mood: { dim: 0.05, size: 9 },
    aim: [-0.01, 0.19, -1],
    view: 20,
    light: {
      sun: [-0.8, 0.42, 0.3],
      key: [2.9, 2.75, 2.5],
      high: [0.05, 0.09, 0.18],
      bounce: [0.2, 0.28, 0.4],
      side: [0.14, 0.22, 0.34],
      line: [0.3, 0.4, 0.5],
      zenith: [0.003, 0.006, 0.014],
      edge: [
        [2.2, 2.1, 1.9],
        [0.35, 0.6, 1.1],
      ],
      eye: [0.14, 0.18, 0.24],
      veil: [0.03, 0.05, 0.08],
    },
  },

  // Carme: an open quarry. Round the lake, up a hairpin, all the way round again on the upper level, and down over the steps to the line.
  Carme: {
    track: 'The Quarry',
    place: 'mine',
    pull: 1.5,
    accent: 0xb98a55,
    floor: false,
    look: { family: 'iron', style: 3, base: 0x5c5049 },
    line: route([
      [0, 268, 47],
      [0, -145, 62],
      [244, -145, 62],
      [244, 95, 58],
      [128, 95, 42],
      [128, 180, 42],
      [334, 180, 62],
      [334, -235, 64],
      [-95, -235, 64],
      [-95, 268, 47],
    ]),
    jumps: [1290, 1700],
    jumpSide: [0, 0],
    pads: [80, 300, 520, 640, 860, 1010, 1190, 1560, 1900, 2080],
    padSide: [0, 2, 2, 0, 0, -2, 0, 0, -2, 0],
    road: {
      width: [
        [80, 8.7],
        [600, 8.7],
      ],
      edges: [],
      turns: [160, 600, 1400, 2160],
    },
    shape: (x, z, b) => b * 0.7 + quarry(x, z),
    quarry: MINE,
    mood: { dim: 0.04, size: 22 },
    aim: [0.24, 0.27, -1],
    view: 20,
    light: {
      sun: [0.6, 0.52, 0.46],
      key: [2.3, 2.1, 1.7],
      high: [0.05, 0.08, 0.08],
      bounce: [0.34, 0.22, 0.13],
      side: [0.3, 0.2, 0.12],
      line: [0.36, 0.3, 0.24],
      zenith: [0.004, 0.006, 0.007],
      edge: [
        [2.0, 1.8, 1.5],
        [0.9, 0.6, 0.3],
      ],
      eye: [0.17, 0.15, 0.14],
      veil: [0.04, 0.034, 0.03],
    },
  },

  // Carpo: a course on a slope. Up in two steps, along the hill, and straight down again. The road crosses the boulder's groove four times.
  Carpo: {
    track: 'The Long Slope',
    place: 'slope',
    pull: 1.2,
    accent: 0xb9a888,
    floor: false,
    look: { family: 'slate', style: 3, base: 0x64707f },
    line: route([
      [0, 240, 62],
      [0, -215, 62],
      [130, -215, 60],
      [130, -10, 49],
      [230, -10, 49],
      [230, -300, 56],
      [345, -300, 56],
      [345, 240, 62],
    ]),
    jumps: [1150, 1830],
    jumpSide: [0, 0],
    pads: [60, 210, 470, 620, 860, 1020, 1300, 1500, 1690],
    padSide: [0, 2, 0, -2, 0, 0, 0, 2, 0],
    road: {
      width: [
        [80, 8.7],
        [600, 8.7],
      ],
      edges: [],
      turns: [180, 560, 960],
    },
    shape: (x, z, b) =>
      b * 1.3 + swell(x, z) * 0.5 + 0.195 * x * ease((Math.hypot(x, z) - 76) / 90) + groove(x, z),
    rolled: track,
    mood: { dim: 0.05, size: 34, tilt: 0.94 },
    aim: [0.34, 0.33, -1],
    view: 20,
    light: {
      sun: [-0.5, 0.4, 0.55],
      key: [2.8, 2.4, 1.75],
      high: [0.04, 0.07, 0.16],
      bounce: [0.24, 0.23, 0.22],
      side: [0.16, 0.2, 0.28],
      line: [0.34, 0.33, 0.32],
      zenith: [0.004, 0.006, 0.014],
      edge: [
        [2.2, 1.9, 1.4],
        [0.35, 0.5, 0.95],
      ],
      eye: [0.16, 0.17, 0.19],
      veil: [0.035, 0.042, 0.058],
    },
  },

  // Thyone: a moon that broke apart. The road leaps from slab to slab over four gaps; slow karts drive down through the rubble in between.
  Thyone: {
    track: 'The Broken Moon',
    place: 'broken',
    pull: 1.0,
    accent: 0x8fb0c4,
    floor: false,
    look: { family: 'charcoal', style: 3, base: 0x5a5c60 },
    line: route([
      [0, 255, 62],
      [0, -300, 64],
      [175, -385, 70],
      [335, -265, 66],
      [245, -85, 66],
      [345, 95, 66],
      [215, 255, 62],
    ]),
    jumps: [165, 1010],
    jumpSide: [0, 0],
    pads: [60, 330, 500, 700, 900, 1290, 1480, 1610],
    padSide: [0, 0, 2, -2, 0, 2, 0, -2],
    road: {
      width: [
        [80, 8.7],
        [600, 8.7],
      ],
      edges: [],
      turns: [300, 740, 1160],
    },
    shape: (x, z, b) => b * 1.1 + swell(x, z) * 0.7 + gaps(x, z),
    cracks: GAPS,
    mood: { dim: 0.05, size: 40 },
    aim: [-0.3, 0.2, -1],
    view: 20,
    light: {
      sun: [0.62, 0.44, 0.42],
      key: [2.9, 2.65, 2.25],
      high: [0.05, 0.09, 0.15],
      bounce: [0.18, 0.24, 0.3],
      side: [0.16, 0.22, 0.3],
      line: [0.33, 0.36, 0.4],
      zenith: [0.004, 0.007, 0.013],
      edge: [
        [2.3, 2.1, 1.7],
        [0.35, 0.6, 0.9],
      ],
      eye: [0.16, 0.17, 0.19],
      veil: [0.034, 0.046, 0.058],
    },
  },
}
