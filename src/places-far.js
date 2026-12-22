// Three outer moons: Megaclite, Sinope and Pasiphae. Numbers only, same fields as places.js. What stands on them is our invention.
// They are drawn in wonders-far.js.
import { route, bowl, swell, ease } from './placekit.js'
const { abs, min } = Math,
  lerp = (a, b, t) => a + (b - a) * t

// Pasiphae's decks: slabs of crust, each heeled to one side like a ship, one after the other along two straights.
//   x: middle of the road, dir: -1 northward, 1 southward, lips: distance along that direction where a deck breaks off,
//   from: where the first deck starts. heel: rise per metre towards the driver's right, deck by deck. high: how far a deck climbs to its lip
export const FLEETS = [
  {
    x: 0,
    dir: -1,
    from: -62,
    lips: [128, 316, 504],
    end: 560,
    heel: [-0.17, 0.17, -0.17, 0],
    high: [7, 6.5, 6.5],
  },
  { x: 318, dir: 1, from: -505, lips: [-352, -158], end: -60, heel: [0.17, -0.17, 0], high: [7, 6.5] },
]
export const CHUTE = 22,
  ROLL = 40 // metres from a lip down to the next deck, and until the road has rolled over to its heel
// Height of one deck at d metres along the fleet and q metres to the driver's right
export const deck = (f, i, d, q) => {
  const a = i ? f.lips[i - 1] : f.from,
    b = f.lips[i] ?? f.end,
    u = (d - a) / (b - a)
  return (f.high[i] ?? 0) * ease((u - 0.04) / 0.68) + f.heel[i] * q * (i ? 1 : ease((d - a) / 42))
}
const fleet = (f, x, z) => {
  const d = z * f.dir,
    q = (x - f.x) * -f.dir // northward the right hand is +x
  if (d < f.from || d > f.end + 40 || abs(q) > 120) return null
  let i = 0
  while (i < f.lips.length && d > f.lips[i]) i++
  const c = min(q > 0 ? q : -q, 64) * (q < 0 ? -1 : 1),
    x0 = i ? d - f.lips[i - 1] : 99,
    mid = deck(f, i, d, 0),
    up = x0 < CHUTE ? lerp(deck(f, i - 1, f.lips[i - 1], 0), mid, ease(x0 / CHUTE)) : mid
  const now = deck(f, i, d, c) - mid,
    h = up + (x0 < ROLL ? lerp(f.heel[i - 1] * c, now, ease(x0 / ROLL)) : now)
  return [h, ease((d - f.from) / 30) * (1 - ease((d - f.end + 10) / 50)) * (1 - ease((abs(q) - 78) / 40))]
}

export const places = {
  // Megaclite: a field of colossal standing stones of black glass, sun low behind them. The road is a slalom and every stone is an apex.
  Megaclite: {
    track: 'The Standing Stones',
    place: 'stones',
    pull: 1.3,
    accent: 0xb8803f,
    floor: false,
    look: { family: 'slate', style: 3, base: 0xb4aea2 },
    line: route([
      [0, 150, 52],
      [0, -120, 58],
      [58, -204, 55],
      [-2, -288, 55],
      [58, -372, 55],
      [-2, -456, 55],
      [88, -582, 56],
      [262, -582, 56],
      [262, -300, 58],
      [204, -216, 55],
      [264, -132, 55],
      [264, 40, 52],
      [140, 52, 46],
      [128, 150, 46],
    ]),
    jumps: [58, 1010],
    jumpSide: [0, 0],
    pads: [22, 800, 960, 1500],
    padSide: [0, 0, 0, 0],
    road: {
      width: [
        [80, 8.7],
        [600, 8.7],
      ],
      edges: [],
      turns: [395, 1165, 1620],
    },
    shape: (x, z, b) => b + swell(x, z) * 0.9 + 3 * Math.sin(z * 0.013 + 1) * Math.cos(x * 0.01),
    mood: { dim: 0.05, size: 9 },
    aim: [-0.42, 0.2, -1],
    view: 96,
    light: {
      sun: [0.8, 0.33, -0.46],
      key: [2.6, 1.95, 1.25],
      high: [0.06, 0.075, 0.11],
      bounce: [0.3, 0.23, 0.16],
      side: [0.05, 0.065, 0.09],
      line: [0.4, 0.37, 0.33],
      zenith: [0.004, 0.005, 0.01],
      edge: [
        [0.5, 0.52, 0.6],
        [2.6, 1.9, 1.1],
      ],
      eye: [0.15, 0.145, 0.14],
      veil: [0.03, 0.03, 0.035],
    },
  },

  // Pasiphae: a crust broken into slabs that lie tilted like the decks of sinking ships. High side: the ramp. Low side: the chute.
  Pasiphae: {
    track: 'The Tilted Decks',
    place: 'decks',
    pull: 1.8,
    accent: 0xc9cfd0,
    floor: false,
    look: { family: 'charcoal', style: 3, base: 0x7c5a4c },
    line: route([
      [0, 150, 55],
      [0, -640, 60],
      [130, -668, 58],
      [318, -600, 62],
      [318, 70, 58],
      [210, 90, 48],
      [180, 175, 48],
      [80, 190, 46],
    ]),
    jumps: [128, 316, 504, 1193, 1387],
    jumpSide: [-4.3, 4.3, -4.3, 4.3, -4.3],
    pads: [46, 206, 394, 582, 790, 1040, 1271, 1465, 1660, 1960],
    padSide: [0, 4.2, -4.2, 4.2, 0, 0, -4.2, 4.2, 0, 0],
    road: {
      width: [
        [80, 8.7],
        [600, 8.7],
      ],
      edges: [
        [-1, 92, 548, 'slab'],
        [1, 92, 548, 'slab'],
        [-1, 1080, 1450, 'slab'],
        [1, 1080, 1450, 'slab'],
      ],
      turns: [625, 940, 1600],
    },
    open: [
      [129.5, 145],
      [317.5, 333],
      [505.5, 521],
      [1194.5, 1210],
      [1388.5, 1404],
    ],
    shape: (x, z, b) => {
      const y = b + swell(x, z),
        f = fleet(FLEETS[x < 160 ? 0 : 1], x, z)
      return f ? y * (1 - f[1]) + (f[0] + 2) * f[1] : y
    },
    mood: { dim: 0.05, size: 10 },
    aim: [0.3, 0.22, -1],
    view: 60,
    light: {
      sun: [0.66, 0.5, 0.56],
      key: [2.2, 2.02, 1.75],
      high: [0.05, 0.08, 0.085],
      bounce: [0.3, 0.16, 0.11],
      side: [0.1, 0.11, 0.13],
      line: [0.36, 0.27, 0.22],
      zenith: [0.004, 0.006, 0.01],
      edge: [
        [0.7, 0.8, 1.0],
        [2.1, 1.8, 1.5],
      ],
      eye: [0.15, 0.15, 0.14],
      veil: [0.03, 0.035, 0.035],
    },
  },
}
