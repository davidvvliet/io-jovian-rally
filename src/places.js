// The featured moons: routes, roads, ground and mood, by name. Numbers only, so physics, rivals and node tests can read them.
// Everything that is drawn lives in wonders.js. registerRuns() lays an entry over the moon's generated course.
//   line, jumps, pads   as in moons[]; jumps and pads above 1 are metres. jumpSide, padSide: metres from the centre line
//   road                an entry like those in ROADS
//   shape(x,z,bank)     height of the ground. Must stay cheap: the physics asks for it many times per tick
//   mood, aim, light    for sky.js, view.js and kart.js
import { bowl, ease, route, swell } from './placekit.js'
import { places as road } from './places-road.js'
import { places as codex } from './places-codex.js'
const sin = Math.sin,
  cos = Math.cos
const VALETUDO = [
  [0, -163, 73, 12],
  [165, -374, 73, 12],
  [405, -146, 75, 13],
  [232, -180, 62, 13],
  [95, -250, 38, 8],
  [300, -290, 46, 9],
  [-95, -90, 52, 11],
  [120, -110, 34, 6],
  [-110, -330, 70, 14],
  [330, -10, 30, 5],
  [505, -60, 58, 12],
  [480, -300, 44, 9],
  [210, -480, 60, 12],
  [60, -90, 20, 3],
]

// Metres from the shore of Autonoe's lake, negative on the ice: a rounded box with bays
export const shore = (x, z) => {
  const u = Math.abs(x - 188) - 170,
    v = Math.abs(z + 262) - 107
  return (
    Math.hypot(u > 0 ? u : 0, v > 0 ? v : 0) +
    Math.min(0, u > v ? u : v) -
    80 +
    9 * sin(x * 0.024 + 1) * cos(z * 0.021) +
    4 * sin(x * 0.06 + z * 0.05)
  )
}

// The road over the great crater of S/2018 J 4: a leap over the rim, once round the wall and up it, out by a second leap, home through the corners
const CRATER = { x: 105, z: -330, rim: 186, floor: 58, deep: 38 }
const bowlRoad = () => {
  const P = [],
    put = (x, z) => P.push([x, z]),
    { x: X, z: Z } = CRATER
  for (let z = 0; z > -310; z -= 20) put(0, z)
  put(0, -317)
  for (let f = 7; f <= 186; f += 7) {
    const r = 105 + 40 * ease((f - 20) / 165),
      a = f / 57.296
    put(X - r * Math.cos(a), Z - r * Math.sin(a))
  }
  for (const [x, z] of [
    [250, -300],
    [252, -280],
    [253, -260],
    [253, -240],
    [253, -220],
    [253, -200],
    [253, -180],
    [253, -160],
    [253, -140],
    [253, -120],
  ])
    put(x, z)
  // Straights and arcs, as in placekit: the loop closes far outside, and only the part from the last straight to the start is kept
  const home = route([
    [0, 142, 50],
    [0, -120, 20],
    [253, -120, 20],
    [253, -28, 38],
    [158, -34, 36],
    [150, 58, 36],
    [254, 72, 38],
    [240, 158, 40],
    [118, 132, 60],
  ])
  const from = home.findIndex(([x, z]) => x > 250 && z > -90)
  for (const [x, z] of [...home.slice(from), ...home.slice(0, 3)]) if (!(x < 1 && z < 14)) put(x, z)
  return P
}
// Ananke: a run down between banks of frost through linked corners, across the basin where the stones come down, and up again through the
// field of fragments. `falls` are those stones: [distance along the road, metres to the right, radius].
const whiteRun = () =>
  route([
    [0, 190, 54],
    [0, -285, 48],
    [148, -352, 46],
    [206, -206, 42],
    [352, -232, 46],
    [402, -62, 44],
    [290, 28, 42],
    [330, 164, 48],
    [158, 232, 44],
  ])
export const places = {
  // Metis goes round once in seven hours and crosses Jupiter's shadow every time. The ring it rides in shines on beyond the shadow.
  Metis: {
    track: 'The Long Eclipse',
    place: 'eclipse',
    night: true,
    pull: 1.1,
    accent: 0xff6a14,
    floor: false,
    look: { family: 'dust', style: 3, base: 0x74604f },
    seed: 0,
    line: route([
      [0, 140, 45],
      [0, -190, 48],
      [135, -245, 42],
      [170, -115, 42],
      [290, -95, 46],
      [310, -280, 46],
      [435, -230, 50],
      [405, 30, 60],
      [275, 70, 42],
      [225, 190, 46],
      [90, 210, 46],
    ]),
    jumps: [862, 1562],
    jumpSide: [0, 0],
    pads: [60, 262, 560, 1010, 1230, 1440],
    padSide: [0, -2.5, 2.5, 0, 2.5, -2],
    road: {
      width: [
        [80, 8.7],
        [300, 8.7],
        [330, 9.6],
        [380, 9.6],
        [420, 8.7],
        [640, 8.7],
        [668, 10],
        [760, 10],
        [790, 8.7],
        [1040, 8.7],
        [1070, 9.4],
        [1120, 9.4],
        [1150, 8.2],
        [1290, 8.2],
        [1330, 9.6],
        [1370, 9.6],
        [1410, 8.7],
      ],
      edges: [
        [-1, 330, 392, 'apron', 7, 30],
        [-1, 742, 812, 'apron', 7, 30],
        [-1, 1318, 1392, 'apron', 6.6, 34],
      ],
      turns: [322, 706, 1312],
    },
    shape: (x, z, b) =>
      b +
      swell(x, z) * 1.25 +
      bowl(x, z, [230, -10, 70, 11]) +
      bowl(x, z, [215, -330, 60, 10]) +
      bowl(x, z, [-90, -120, 66, 12]) +
      bowl(x, z, [120, 60, 52, 9]),
    // Dishes: along the road, metres to the right, radius, height of the bowl
    dishes: [
      [890, 34, 9, 12],
      [935, 46, 13, 17],
      [985, 36, 9.5, 12],
      [1040, 42, 12, 16],
    ],
    mood: { dim: 0.05, eclipse: 1, tilt: 1.05 },
    aim: [-0.13, -0.405, -1],
    view: 1628,
    light: {
      sun: [-0.3, 0.9, 0.2],
      key: [0.13, 0.11, 0.1],
      high: [0.03, 0.032, 0.05],
      bounce: [0.05, 0.035, 0.025],
      side: [0.95, 0.4, 0.15],
      from: [-0.1, 0.1, -1],
      zenith: [0.004, 0.005, 0.01],
      line: [0.45, 0.17, 0.05],
      edge: [
        [2.4, 1.0, 0.34],
        [2.4, 1.0, 0.34],
      ],
      eye: [0.085, 0.08, 0.085],
      veil: [0.02, 0.02, 0.03],
      shade: 0.2,
    },
  },

  // Valetudo: about a kilometre across, and the only small moon out there that runs against the traffic.
  Valetudo: {
    track: 'Free Fall',
    place: 'float',
    pull: 0.7,
    accent: 0x2fc4ff,
    floor: false,
    look: { family: 'charcoal', style: 3, base: 0x9c7a52 },
    seed: 0,
    line: route([
      [0, 207, 60],
      [0, -338, 72],
      [370, -398, 72],
      [430, 52, 64],
      [300, 112, 46],
      [225, 22, 42],
      [115, 67, 44],
    ]),
    jumps: [76, 405, 784],
    jumpSide: [0, 0, 0],
    pads: [36, 362, 690, 742, 1090, 1330, 1560],
    padSide: [0, 0, 0, 0, 2.5, -2.5, 0],
    road: {
      width: [
        [80, 8.7],
        [250, 9.6],
        [330, 9.6],
        [380, 8.7],
        [560, 9.6],
        [680, 9.6],
        [730, 8.7],
        [930, 9.6],
        [1010, 9.6],
        [1060, 8.7],
      ],
      edges: [[1, 1128, 1206, 'apron', 7, 30]],
      turns: [1105, 1452],
    },
    shape: (x, z, b) => {
      let y = b + swell(x, z) * 0.8
      for (const q of VALETUDO) y += bowl(x, z, q)
      return y
    },
    mood: { dim: 0.03, size: 17 },
    aim: [-0.4, 0.045, -1],
    view: 14,
    light: {
      sun: [-0.8, 0.3, 0.43],
      key: [2.5, 2.0, 1.35],
      high: [0.04, 0.07, 0.17],
      bounce: [0.4, 0.26, 0.13],
      side: [0.03, 0.028, 0.025],
      line: [0.3, 0.27, 0.24],
      zenith: [0.004, 0.005, 0.01],
      edge: [
        [2.2, 1.6, 0.9],
        [0.35, 0.6, 1.3],
      ],
      eye: [0.14, 0.16, 0.22],
      veil: [0.03, 0.03, 0.04],
    },
  },

  // Themisto keeps to itself, alone between the big moons and the small ones. Two bodies resting on each other: the shape is our guess.
  Themisto: {
    track: 'Between Two Worlds',
    place: 'binary',
    pull: 1.02,
    accent: 0xffa21a,
    floor: false,
    look: { family: 'tan', style: 3, base: 0x6a5d42 },
    seed: 0,
    line: route([
      [0, 167, 50],
      [0, -143, 260],
      [-34, -323, 260],
      [20, -523, 62],
      [205, -558, 75],
      [385, -473, 70],
      [405, -243, 62],
      [150, -198, 52],
      [95, -53, 60],
      [170, 57, 46],
      [105, 172, 46],
    ]),
    jumps: [408, 1152, 1884],
    jumpSide: [0, 0, 0],
    pads: [62, 196, 372, 655, 842, 1010, 1500, 1700],
    padSide: [0, 0, 0, 2.5, 0, -2.5, 0, 2],
    road: {
      width: [
        [80, 8.7],
        [190, 8.7],
        [225, 8.2],
        [400, 8.2],
        [425, 8.7],
        [880, 8.7],
        [905, 9.6],
        [960, 9.6],
        [990, 8.7],
        [1370, 8.7],
        [1395, 9.4],
        [1430, 9.4],
        [1460, 8.7],
      ],
      edges: [
        [-1, 545, 622, 'apron', 7, 32],
        [-1, 900, 985, 'apron', 7, 34],
        [1, 1392, 1462, 'apron', 6.6, 30],
      ],
      turns: [532, 1086, 1640],
    },
    shape: (x, z, b) =>
      b +
      swell(x, z) * 1.1 +
      3.4 * sin(x * 0.013 + 1) * cos(z * 0.012 + 0.4) +
      bowl(x, z, [110, -330, 76, 13]) +
      bowl(x, z, [75, 20, 56, 10]) +
      bowl(x, z, [250, -230, 34, 6]) +
      bowl(x, z, [-130, 40, 60, 12]),
    lobe: [-22, 54, -318, 96, 84, 112],
    bore: [233, 403],
    // Pale fragments: along the road, metres to the right, radius, height of the foot under it (as a share of the radius)
    fallen: [
      [726, 31, 8],
      [752, 48, 13],
      [790, -40, 14],
      [812, -66, 19],
      [838, 32, 7],
      [862, 54, 20],
      [884, -33, 8],
      [916, -52, 17],
      [934, 34, 10],
      [968, 58, 22],
      [978, -32, 8],
      [1010, -46, 14, 0.7],
      [1044, 33, 9],
      [1072, 54, 16],
      [1108, -36, 10],
      [1140, -58, 18],
      [1462, -33, 9],
      [1490, 46, 16, 0.7],
      [1520, -52, 15],
      [1752, 33, 9],
      [1780, -44, 16],
      [1812, 52, 17],
      [1842, -34, 8],
      [1880, -54, 17],
    ],
    mood: { dim: 0.03, size: 7 },
    aim: [0.5, 0.26, -1],
    view: 20,
    light: {
      sun: [0.46, 0.56, 0.62],
      key: [2.1, 1.95, 1.75],
      high: [0.05, 0.05, 0.07],
      bounce: [0.31, 0.28, 0.21],
      side: [0.05, 0.045, 0.035],
      line: [0.32, 0.29, 0.22],
      zenith: [0.004, 0.005, 0.01],
      edge: [
        [1.5, 1.35, 1.2],
        [1.0, 0.9, 0.85],
      ],
      eye: [0.17, 0.16, 0.16],
      veil: [0.03, 0.03, 0.04],
    },
  },
  // Leda: one of the Himalia fragments. The crack and the works in it are ours.
  Leda: {
    track: 'The Black Crack',
    place: 'chasm',
    pull: 1.05,
    accent: 0xffc21f,
    floor: false,
    look: { family: 'charcoal', style: 3, base: 0x71626c },
    line: route([
      [0, 150, 48],
      [0, -350, 60],
      [165, -350, 50],
      [165, -172, 42],
      [345, -172, 44],
      [345, 95, 52],
      [215, 95, 42],
      [215, -10, 40],
      [105, -10, 40],
      [105, 150, 46],
    ]),
    jumps: [212, 861],
    jumpSide: [0, 0],
    pads: [52, 168, 420, 590, 744, 1412, 1640],
    padSide: [0, 0, 2, -2, 0, 0, 2],
    road: {
      width: [
        [30, 8.7],
        [46, 8.2],
        [98, 8.2],
        [113, 6.2],
        [153, 6.2],
        [176, 8.7],
        [650, 8.7],
        [664, 8.2],
        [720, 8.2],
        [734, 8.7],
        [836, 8.7],
        [857, 6.4],
        [895, 6.4],
        [916, 8.7],
      ],
      edges: [
        [-1, 44, 157, 'slab'],
        [1, 108, 157, 'slab'],
        [1, 656, 728, 'slab'],
        [-1, 855, 899, 'slab'],
        [1, 855, 899, 'slab'],
      ],
      turns: [345, 1500],
    },
    open: [[862, 893]],
    cable: [
      [-1, 48, 104],
      [1, 672, 728],
    ],
    derrick: [30, -179],
    shape: (x, z, b) =>
      b * 0.8 +
      swell(x, z) +
      bowl(x, z, [-110, -260, 66, 12]) +
      bowl(x, z, [250, -300, 58, 11]) +
      bowl(x, z, [80, -240, 40, 7]) +
      bowl(x, z, [430, 30, 56, 10]),
    // The crack: [x, z, half its width], from its tip beside the start line to its far end
    crack: [
      [-62, 72, 1.5],
      [-45, 30, 5],
      [-33, -10, 9.5],
      [-26, -50, 13.5],
      [-24.5, -88, 13.5],
      [-9, -126, 15],
      [28, -150, 16],
      [80, -160, 15],
      [140, -153, 14],
      [200, -147, 13],
      [250, -147, 13],
      [288, -136, 12.5],
      [317, -110, 12],
      [347, -82, 12.5],
      [395, -60, 13],
      [450, -50, 9],
      [510, -48, 3],
    ],
    // Three arms of it, beside the road only: same rows. The ground on their right hand is thrown up
    clefts: [
      [
        [200, -215, 1.5],
        [190, -245, 6],
        [190, -290, 8],
        [186, -335, 8],
        [165, -368, 8],
        [125, -377, 8],
        [70, -376, 7],
        [28, -367, 6],
        [-1, -343, 5],
        [-19, -306, 1.5],
      ],
      [
        [188, 26, 1.5],
        [185, 54, 6],
        [188, 92, 8],
        [222, 125, 8],
        [288, 127, 8],
        [350, 122, 8],
        [377, 72, 7],
        [378, 20, 5],
        [376, -10, 1.5],
      ],
      [
        [-31, 100, 1.5],
        [-24, 146, 6],
        [20, 179, 8],
        [70, 182, 8],
        [114, 167, 8],
        [136, 122, 7],
        [136, 74, 5],
        [134, 52, 1.5],
      ],
    ],
    // The works: a belt carries what is dug from one arm over the road to a heap. From, to: [x, height over the road, z]
    belt: [
      [219, 10, -272],
      [121, 23.5, -246],
    ],
    mood: { dim: 0.05, size: 6 },
    aim: [-0.42, 0.2, -1],
    view: 30,
    light: {
      sun: [0.55, 0.3, -0.78],
      key: [2.0, 1.65, 1.9],
      high: [0.05, 0.04, 0.08],
      bounce: [0.3, 0.2, 0.3],
      side: [0.05, 0.04, 0.05],
      line: [0.32, 0.25, 0.34],
      zenith: [0.004, 0.004, 0.01],
      edge: [
        [2.2, 1.8, 2.1],
        [1.2, 0.7, 0.35],
      ],
      eye: [0.16, 0.14, 0.18],
      veil: [0.03, 0.02, 0.04],
    },
  },

  // Adrastea, near the outer edge of the main ring. Jupiter in its true size.
  Adrastea: {
    track: 'Inside the Ring',
    place: 'ring',
    pull: 0.82,
    accent: 0x16d6c4,
    floor: false,
    look: { family: 'dust', style: 3, base: 0xb9ad9c },
    line: route([
      [0, 150, 55],
      [0, -160, 90],
      [62, -255, 80],
      [-8, -355, 80],
      [64, -470, 58],
      [225, -470, 58],
      [300, -345, 80],
      [228, -235, 80],
      [306, -120, 80],
      [250, 30, 75],
      [290, 150, 52],
    ]),
    jumps: [62, 1395],
    jumpSide: [0, 0],
    pads: [22, 200, 420, 600, 800, 1000, 1250, 1640],
    padSide: [0, 2, 0, 0, -2, 0, 0, 0],
    road: {
      width: [
        [80, 8.7],
        [600, 8.7],
      ],
      edges: [],
      turns: [1290],
    },
    shape: (x, z, b) =>
      b * 0.8 +
      swell(x, z) * 1.2 +
      bowl(x, z, [140, -60, 80, 13]) +
      bowl(x, z, [140, -350, 56, 10]) +
      bowl(x, z, [-110, -240, 60, 11]) +
      bowl(x, z, [420, -240, 66, 12]),
    mood: { dim: 0.04 },
    aim: [-0.16, 0.15, -1],
    view: 10,
    light: {
      sun: [-0.78, 0.4, 0.12],
      key: [2.3, 2.15, 1.95],
      high: [0.1, 0.05, 0.03],
      bounce: [0.5, 0.28, 0.14],
      side: [0.75, 0.34, 0.13],
      from: [-0.16, 0.15, -1],
      line: [0.5, 0.3, 0.18],
      zenith: [0.004, 0.005, 0.01],
      edge: [
        [1.8, 1.7, 1.5],
        [1.6, 0.75, 0.3],
      ],
      eye: [0.2, 0.15, 0.12],
      veil: [0.04, 0.03, 0.03],
    },
  },

  // Autonoe: a frozen lake, smooth as glass, and one long slide over it. The ice is our invention.
  Autonoe: {
    track: 'Mirror Ice',
    place: 'mirror',
    pull: 1.0,
    accent: 0x2fe0a8,
    floor: false,
    look: { family: 'charcoal', style: 1, base: 0xab938e },
    line: route([
      [0, 60, 55],
      [0, -380, 66],
      [132, -380, 66],
      [132, -136, 62],
      [256, -136, 62],
      [256, -390, 60],
      [376, -390, 60],
      [376, 60, 60],
      [270, 108, 60],
      [150, 52, 60],
    ]),
    jumps: [62, 1250],
    jumpSide: [0, 0],
    pads: [26, 190, 560, 860, 1100, 1340, 1640],
    padSide: [0, 0, 0, 0, 0, 0, 0],
    road: {
      width: [
        [60, 8.7],
        [130, 9.8],
        [1360, 9.8],
        [1410, 8.7],
      ],
      edges: [
        [-1, 70, 1396, 'slab'],
        [1, 70, 1396, 'slab'],
      ],
      turns: [430, 720, 1040],
    },
    open: [[79, 1398]],
    lake: shore,
    shape: (x, z, b) => {
      const d = shore(x, z)
      if (d <= 0) return 0
      const e = ease(d / (x < 90 ? 15 : 66))
      return e * (6.2 + Math.min(d, 90) * 0.045 + swell(x, z) * 0.8 + b) + bowl(x, z, [90, -20, 40, 6])
    },
    mood: { dim: 0.05, size: 11 },
    aim: [-0.3, 0.2, -1],
    view: 112,
    light: {
      sun: [0.8, 0.34, -0.42],
      key: [2.3, 2.05, 1.9],
      high: [0.03, 0.09, 0.08],
      bounce: [0.1, 0.34, 0.28],
      side: [0.04, 0.1, 0.09],
      line: [0.2, 0.42, 0.36],
      zenith: [0.004, 0.006, 0.01],
      edge: [
        [2.0, 1.8, 1.7],
        [0.3, 1.0, 0.8],
      ],
      eye: [0.12, 0.17, 0.16],
      veil: [0.02, 0.04, 0.04],
    },
  },

  // Ersa, a fragment of the Himalia group, under a low sun. Fine dust hangs in the hollows like a sea, and the road goes from ridge
  // to ridge: down through it by the marker lamps, or over it by the ramps. The dust and the blades of rock are ours.
  Ersa: {
    track: 'The Silver Sea',
    place: 'dusk',
    pull: 1.0,
    accent: 0xf2dcb4,
    floor: false,
    look: { family: 'charcoal', style: 3, base: 0x565c5e },
    line: route([
      [0, 150, 52],
      [0, -520, 58],
      [128, -520, 52],
      [128, -395, 46],
      [262, -395, 50],
      [262, -190, 60],
      [190, -90, 60],
      [262, 20, 60],
      [262, 150, 52],
    ]),
    jumps: [118, 1130],
    jumpSide: [0, 0],
    pads: [40, 250, 480, 700, 900, 1040, 1330, 1560],
    padSide: [0, 0, 0, 0, 0, 0, 0, 0],
    road: {
      width: [
        [80, 8.7],
        [600, 8.7],
      ],
      edges: [],
      turns: [590, 760, 900],
    },
    ridge: [118, 10.5],
    sea: -4.6,
    shape: (x, z, b) => {
      const q = ((z + 9 * Math.sin(x * 0.017) * Math.min(1, Math.abs(x) / 60)) * Math.PI * 2) / 118
      return b + 10.5 * (0.5 * Math.cos(q) - 0.5) + swell(x, z) * 0.35
    },
    mood: { dim: 0.05, size: 7 },
    aim: [0.2, 0.145, 1],
    view: 152,
    light: {
      sun: [0.2, 0.16, -1],
      key: [2.5, 2.0, 1.4],
      high: [0.07, 0.1, 0.12],
      bounce: [0.15, 0.2, 0.22],
      side: [0.07, 0.1, 0.12],
      from: [0.2, 0.1, -1],
      line: [0.45, 0.42, 0.36],
      zenith: [0.012, 0.018, 0.024],
      edge: [
        [2.9, 2.2, 1.4],
        [0.6, 0.9, 1.0],
      ],
      eye: [0.14, 0.16, 0.17],
      veil: [0.06, 0.08, 0.09],
    },
  },

  // S/2018 J 4 circles Jupiter on a steep orbit all of its own. The banded crater, the ice in it and the comet over it are ours.
  'S/2018 J 4': {
    track: 'The Great Bowl',
    place: 'comet',
    great: CRATER,
    pull: 1.05,
    accent: 0xdfe6e2,
    floor: false,
    look: { family: 'charcoal', style: 3, base: 0x86837c },
    line: bowlRoad(),
    jumps: [158, 830],
    jumpSide: [0, 0],
    pads: [40, 330, 470, 610, 1010, 1180, 1330],
    padSide: [0, 2, -3, 3, 0, 0, 0],
    road: {
      width: [
        [60, 8.7],
        [260, 9.6],
        [700, 9.6],
        [760, 8.7],
      ],
      edges: [],
      turns: [980, 1090, 1290],
    },
    shape: (x, z, b) => {
      const C = CRATER,
        r = Math.hypot(x - C.x, z - C.z),
        t = (r - C.floor) / (C.rim - C.floor),
        k = t < 0 ? 0 : t > 1 ? 1 : t
      return (
        b +
        swell(x, z) * (0.25 + 0.75 * ease((r - C.rim) / 70)) -
        C.deep * (1 - (ease(k) * 7 + k) / 8) +
        5 * ease((r - 144) / 46) * (1 - ease((r - C.rim) / 75)) +
        bowl(x, z, [78, 48, 38, 8]) +
        bowl(x, z, [-96, 60, 60, 10])
      )
    },
    mood: { dim: 0.05, size: 7 },
    aim: [0.02, 0.21, 1],
    view: 60,
    light: {
      sun: [0.24, 0.5, 0.83],
      key: [2.6, 2.35, 1.95],
      high: [0.06, 0.09, 0.14],
      bounce: [0.24, 0.22, 0.2],
      side: [0.42, 0.68, 1.05],
      from: [0.03, 0.27, -0.96],
      line: [0.34, 0.36, 0.4],
      zenith: [0.004, 0.006, 0.01],
      edge: [
        [0.7, 1.0, 1.5],
        [1.7, 1.5, 1.2],
      ],
      eye: [0.15, 0.17, 0.2],
      veil: [0.03, 0.035, 0.045],
    },
  },

  // Ananke's group is thought to be the debris of one parent body, with some doubt. That the parent still hangs there in pieces is ours.
  Ananke: {
    track: 'The White Run',
    place: 'shards',
    pull: 1.0,
    accent: 0x9fd0ee,
    floor: false,
    look: { family: 'charcoal', style: 3, base: 0x7d8790 },
    line: whiteRun(),
    chute: [196, 700],
    falls: [
      [770, -31, 7],
      [826, -33, 9],
      [872, 36, 6],
      [942, -34, 8],
      [1008, -35, 10],
    ],
    jumps: [118, 1230],
    jumpSide: [0, 0],
    pads: [40, 230, 430, 640, 860, 1090, 1380],
    padSide: [0, 2, -2, 2, 0, -2, 0],
    road: {
      width: [
        [60, 8.7],
        [250, 9.4],
        [1300, 9.4],
        [1400, 8.7],
      ],
      edges: [],
      turns: [290, 450, 590, 740, 900, 1030, 1160, 1330],
    },
    shape: (x, z, b) => b * 1.12 + swell(x, z) * 0.5 - 34 * ease((x + 6) / 330),
    mood: { dim: 0.05, size: 7 },
    aim: [-1, 0.22, 0.12],
    view: 60,
    light: {
      sun: [0.27, 0.165, -0.95],
      key: [3.0, 2.55, 1.95],
      high: [0.1, 0.16, 0.28],
      bounce: [0.42, 0.48, 0.6],
      side: [1.2, 0.95, 0.62],
      from: [0.27, 0.165, -0.95],
      line: [0.55, 0.64, 0.8],
      zenith: [0.004, 0.007, 0.014],
      edge: [
        [1.6, 1.3, 0.9],
        [0.6, 0.9, 1.4],
      ],
      eye: [0.18, 0.21, 0.26],
      veil: [0.06, 0.066, 0.08],
    },
  },

  // Dia, found in 2000 and then lost for ten years. The survey ship that went looking for it is ours. It broke in two; the road follows
  // the furrow it ploughed, goes through its hold and leaves by the tear.
  Dia: {
    track: 'The Wreck',
    place: 'wreck',
    pull: 0.95,
    accent: 0xff4a22,
    floor: false,
    look: { family: 'charcoal', style: 3, base: 0x66788f },
    line: route([
      [0, 150, 55],
      [0, -270, 55],
      [130, -270, 50],
      [130, -440, 55],
      [380, -440, 65],
      [380, 50, 60],
      [220, 50, 50],
      [220, 150, 45],
    ]),
    jumps: [116, 1028],
    jumpSide: [0, 0],
    pads: [40, 250, 420, 620, 860, 1120, 1420, 1620],
    padSide: [0, 0, 2, 0, 0, 0, 0, 0],
    road: {
      width: [
        [80, 8.7],
        [870, 8.7],
        [910, 9.2],
        [1050, 9.2],
        [1090, 8.7],
      ],
      edges: [
        [-1, 918, 1044, 'slab'],
        [1, 918, 1044, 'slab'],
      ],
      turns: [372, 740, 1204],
    },
    hull: { x: 380, z: -240, len: 114, rx: 17, ry: 15, up: 5 },
    shape: (x, z, b) => {
      const w = Math.abs(x - 380)
      let y =
        b * 0.8 +
        swell(x, z) * (w < 75 ? 1 - ease((75 - w) / 40) * ease((z + 430) / 60) * ease((-60 - z) / 40) : 1) +
        bowl(x, z, [0, -150, 34, 9, 0.1]) +
        bowl(x, z, [70, -370, 52, 8]) +
        bowl(x, z, [250, -250, 64, 12]) +
        bowl(x, z, [300, -90, 40, 7])
      if (w < 75 && z > -420 && z < -70) {
        const g = ease((z + 410) / 80) * ease((-98 - z) / 24)
        y +=
          6 * g * ease((75 - w) / 45) +
          9.5 * g * ease((z + 390) / 60) * ease((w - 13) / 15) * ease((62 - w) / 30)
      }
      return y
    },
    mood: { dim: 0.05, size: 7 },
    aim: [0.36, 0.23, -1],
    view: 868,
    light: {
      sun: [0.62, 0.6, 0.42],
      key: [1.75, 1.95, 2.35],
      high: [0.1, 0.03, 0.03],
      bounce: [0.24, 0.16, 0.18],
      side: [0.06, 0.03, 0.03],
      line: [0.3, 0.3, 0.38],
      zenith: [0.004, 0.004, 0.01],
      edge: [
        [1.6, 1.9, 2.4],
        [1.3, 0.4, 0.25],
      ],
      eye: [0.15, 0.14, 0.17],
      veil: [0.03, 0.02, 0.03],
    },
  },
}
Object.assign(places, road, codex)
import { places as far } from './places-far.js'
Object.assign(places, far)
for (const k in places) delete places[k].seed
// Four plain moons where drifting did not pay. One corner each now tightens on the way out. Nothing else changes there.
for (const [k, s] of [
  ['Euanthe', 442],
  ['Helike', 100],
  ['S/2017 J 13', 125],
  ['S/2017 J 1', 222],
])
  places[k] = {
    road: {
      width: [
        [80, 8.7],
        [600, 8.7],
      ],
      edges: [],
      turns: [s],
    },
  }
