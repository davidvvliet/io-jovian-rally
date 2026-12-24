// CALLISTO'S WAYS (what may stand here: routes.js). Paths of terrace, dish, knobs and rims as lab/next/routes measured them.
//   terrace   the lowest step of the hill, through the legs of the first dish
//   dish      out into the wide basin, under the great dish
//   crater    from lap 2: the bowl of the great meteor of lap 1. It came in low, so the crater is long and has no rim where it came from: that is the way in.
//             The water of the impact has frozen to a smooth floor, the far rim throws a kart over the bend. 30 to 41 m/s land on the road
//   knobs     a slalom between the ice spires. swept: half the width of the lane that is swept there, beside it lies deep dust
//   rims      three crater rims, each throws a kart to the next. floor: where he falls
// The crater wall (s 738 to 898) is the road's own ground: wall.js
import { clamp, lerp, TAU } from './mesh.js'
const ease = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
// Deep dust: takes k m/s2 for every m/s above `from`. The engine asks for a rate (routes.js: a steady d m/s2 is d/v), so it is divided by the speed here and nowhere else.
// It never brakes harder than the brakes do (routes/stop.mjs)
// The slabs of the runway, seen from the field `near` that they lie in: 1 on them. u, q: metres of that field. No dust there
const slabs = (u, q) =>
  ease((8 - Math.abs(q - 14.4 - 0.23 * (u - 45.6))) / 1.2) * ease((u - 48.3 + 0.243 * q) / 1.5)
const dust = (k, from, v) => (k * Math.max(0, v - from)) / Math.max(6, Math.abs(v))
// The dust and the slower pace of a way brake together, but never harder than a foot on the brake: at most 27 m/s2 (routes.js takes 1.22 a second of what is over the pace)
const along = (pace, d, v) =>
  Math.min(d, Math.max(0, 27 - 1.22 * Math.max(0, v - 38 * pace)) / Math.max(6, Math.abs(v)))
// [[at, value], ..] -> the value at u, evenly in between
const table = (T, u) => {
  if (u <= T[0][0]) return T[0][1]
  for (let i = 1; i < T.length; i++)
    if (u < T[i][0])
      return T[i - 1][1] + ((T[i][1] - T[i - 1][1]) * (u - T[i - 1][0])) / (T[i][0] - T[i - 1][0])
  return T[T.length - 1][1]
}
// Behind the last gap of the rims two grounds lie in one another: their strip and the floor for the fallen, on a hillside that falls away to the right. The strip leans with the hill,
// and the floor takes over its height where it runs (under.mjs shows what is left between them). RIMS, FLOOR: how long both are. LEAN: m down per m to the right, by metres of the rims. CUT: m, by metres of the floor
const RIMS = 157.94,
  FLOOR = 157.25,
  LEAN = [
    [118, 0],
    [138, 0.05],
    [142, 0.05],
    [144, 0.1],
    [146, 0.17],
    [148, 0.2],
    [150, 0.18],
    [152, 0.1],
    [154, 0.02],
    [156, 0],
  ],
  CUT = [
    [94, 0],
    [96, -0.12],
    [98, 0.2],
    [100, 0.34],
    [102, 0],
    [104, -0.46],
    [105.5, -0.72],
    [107, -0.84],
    [109, -0.8],
    [111, -0.52],
    [113, -0.2],
    [115, -0.14],
    [118, 0],
  ]
const cut = (u, q) =>
  u < 94 || u > 118 ? 0 : table(CUT, u) * Math.max(0, 1 - ((q + 3.2 + 0.135 * (u - 96)) / 8) ** 2) ** 2
// The great one: where it strikes, which way it flew (heading), half its length and width, s of race time
export const GREAT = { x: -25.5, z: -82, a: -0.455, long: 27, wide: 14.5, t: 2.6 }
export function callisto(c) {
  // Along the axis of the great crater: d metres behind its middle, y above the land, or h on the map's own scale
  const G = GREAT,
    on = (d, y = 0, x = 0) => [
      G.x + d * Math.sin(G.a) + x * Math.cos(G.a),
      G.z - d * Math.cos(G.a) + x * Math.sin(G.a),
      y,
    ],
    at = (d, h) => {
      const p = on(d)
      p[2] = h - c.land(p[0], p[1])
      return p
    },
    up = (x, z, h) => [x, z, h - c.land(x, z)]
  // Its metres of the lap at given places, so that they agree with the ways beside it. With `lap` on the strip the engine leaves them alone
  const metres = (r, at) => {
    for (let i = 0, k = 0; i < r.n; i++) {
      const u = Math.min(r.long, i * r.h)
      while (k < at.length - 2 && u > at[k + 1][0]) k++
      const [a, s] = at[k],
        [b, t] = at[k + 1]
      r.S[i] = s + ((t - s) * (u - a)) / (b - a)
    }
    r.from = r.S[0]
    r.to = r.S[r.n - 1]
    r.mid = (r.from + r.to) / 2
    r.reach = Math.max(r.reach, (r.to - r.from) / 2 + 40)
  }
  // The throw crosses the way under the dish. Whoever changes from one to the other may not jump along the lap, so sky, valley and landing places count as that way does
  const throws = (r) => {
    const u = r.gaps[0][0]
    metres(r, [
      [0, 392],
      [69, 460],
      [u, 560],
      [u + 24, 593],
      [u + 42, 621],
      [u + 57, 646],
      [u + 69, 664],
      [u + 181, 865],
      [u + 188, 873],
      [u + 216, 921],
      [u + 248, 967],
      [u + 264, 986],
      [u + 278, 1001],
      [u + 292, 1016],
      [r.long, 1052],
    ])
  }
  // It winds between the knobs: a path [x,z,y] that swings by `far` metres to both sides, one swing and back every `long` metres, from share a to share b
  // The swept line between the knobs, metres from its middle: a funnel out of the mouth, then as wide as a good hand needs. Beside it the dust is deep at once: whoever leaves the line crawls until he is back on it.
  // On its left there is firm ground as long as the road lies beside it: whoever was carried in here finds his way out again. Further in, where the rail cuts him off from it, the dust slows him less (mouth: m/s), or he would crawl for five seconds. On the outside of the mouth it begins at once, beyond the edge of the road: the rail that somebody slides along who comes too wide out of the hairpin leads into the way here, so he is slowed before it takes him in (astray.mjs). There the dust slows him and lets him steer; from share `grip` on it holds a wheel. Behind share `free`, where the last knob is passed and the road lies beside it again, the line is firm ground: that is what he wins who came through
  const LINE = {
      pace: 0.63,
      half: 2.1,
      k: 6,
      from: 6,
      mouth: 9.5,
      hold: 0.9,
      loose: 0.4,
      edge: 0.35,
      left: 0.22,
      grip: 0.36,
      turn: 0.2,
      free: 0.69,
    },
    OUTER = [
      [0.02, 9],
      [0.035, 5.8],
      [0.07, 4.8],
      [0.105, 3.5],
      [0.14, 3],
      [0.25, 3],
      [0.32, LINE.half],
      [1, LINE.half],
    ]
  const swath = (x, q) => {
    if (!(q > 0)) return lerp(9, LINE.half, ease((x - LINE.left) / 0.1))
    if (x <= 0.02) return 9
    let i = 0
    while (i < OUTER.length - 2 && x > OUTER[i + 1][0]) i++
    const [a, m] = OUTER[i],
      [b, n] = OUTER[i + 1]
    return m + (n - m) * clamp((x - a) / (b - a))
  }
  const weave = (path, far, long, a, b) => {
    const D = [0]
    for (let i = 1; i < path.length; i++)
      D.push(D[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
    const L = D.at(-1),
      n = Math.round(L / 4.5),
      out = [],
      spot = (d) => {
        let i = 0
        while (i < path.length - 2 && d > D[i + 1]) i++
        const f = (d - D[i]) / (D[i + 1] - D[i]),
          P = path[Math.max(0, i - 1)],
          A = path[i],
          B = path[i + 1],
          C = path[Math.min(path.length - 1, i + 2)]
        return [0, 1, 2].map((k) => {
          const p = P[k] ?? 0,
            a = A[k] ?? 0,
            b = B[k] ?? 0,
            c = C[k] ?? 0
          return a + 0.5 * f * (b - p + f * (2 * p - 5 * a + 4 * b - c + f * (3 * a - 3 * b + c - p)))
        })
      }
    for (let i = 0; i <= n; i++) {
      const d = (i / n) * L,
        o = spot(d),
        p = spot(Math.max(0, d - 1)),
        q = spot(Math.min(L, d + 1)),
        w = Math.hypot(q[0] - p[0], q[1] - p[1]),
        t = d / L,
        k = ease((t - a) / 0.1) * ease((b - t) / 0.1) * far * Math.sin((TAU * (d - a * L)) / long)
      out.push([o[0] - ((q[1] - p[1]) / w) * k, o[1] + ((q[0] - p[0]) / w) * k, o[2]])
    }
    return out
  }
  // Beside the new crater: how far right of the middle of `ejecta` the tarmac begins (mouth.mjs). There nothing brakes
  const shore = [
      [0.26, 7.5],
      [0.33, 5],
      [0.4, 3],
      [0.47, 1],
      [0.53, 0],
      [0.8, -1],
      [1, -4],
    ],
    tarmac = (u) => {
      if (u <= 0.26) return 9
      let i = 0
      while (i < shore.length - 2 && u > shore[i + 1][0]) i++
      const [a, x] = shore[i],
        [b, y] = shore[i + 1]
      return x + ((y - x) * (u - a)) / (b - a)
    }
  // How far the foot of the broken ice beside the new crater stands inside of its right edge, by the metre of the way (face.mjs --table). It begins where the floor lies .2 m below the road
  const ICE = [
      [48, 0],
      [54, 1.65],
      [58, 1.85],
      [62, 1.9],
      [66, 1.8],
      [70, 1.2],
      [74, 0.75],
      [78, 0.35],
      [80, 0],
    ],
    foot = (u) => {
      if (u <= 48 || u >= 80) return 0
      let i = 0
      while (u > ICE[i + 1][0]) i++
      const [a, x] = ICE[i],
        [b, y] = ICE[i + 1]
      return x + ((y - x) * (u - a)) / (b - a)
    }
  // No strip at all: the ground as it is
  const wild = (r) => {
    r.O.fill(0)
    r.J?.fill(0)
    r.box = r.box.map((v, i) => v + (i % 2 ? 28 : -28))
  } // (its box only reckons with 14 m beside the middle)
  return [
    {
      id: 'step',
      kind: 'normal',
      from: 146,
      to: 346,
      width: 8,
      enter: 'lane',
      leave: 'lane',
      pace: 0.93,
      path: [
        [-29.5, -135.3],
        [-36.1, -142.8, 0.19],
        [-41.7, -151, 0.26],
        [-46.3, -159.8, 0.55],
        [-49.9, -169.1, 1.12],
        [-52.4, -178.8, 1.1],
        [-53.8, -188.6, 0.61],
        [-54.3, -198.6, 0.76],
        [-53.7, -208.5, 1.05],
        [-52.1, -218.4, 0.95],
        [-49.3, -227.9, 0.45],
        [-45, -236.7],
        [-39.7, -245],
        [-34.4, -253],
        [-28.1, -261],
        [-19.9, -266.6],
        [-10.8, -270.8],
        [-7.1, -272.1],
      ],
    },
    {
      id: 'dish',
      kind: 'normal',
      from: 545,
      to: 1012,
      width: 9,
      enter: 'lane',
      leave: 'lane',
      pace: 0.84,
      path: [
        [175.8, -219.3],
        [183.1, -212.3, 0.12],
        [190.1, -205.2, 0.05],
        [196.9, -197.8, -0.37],
        [203.4, -190.2, -1.12],
        [209.8, -182.5, -1.62],
        [216.1, -174.7, -0.5],
        [222.2, -166.7],
        [228.3, -158.8],
        [234.2, -150.7, -0.3],
        [240.1, -142.6, -0.75],
        [245.8, -134.3, -1.03],
        [251.4, -126, -1.09],
        [256.7, -117.5, -0.84],
        [261.8, -108.9, -0.35],
        [266.6, -100.1, 0.23],
        [270.9, -91, 0.72],
        [275, -81.6, 1.03],
        [278.6, -72, 1.19],
        [280.8, -62.1, 1.27],
        [278, -51.4, 1.24],
        [272.6, -42.6, 1.07],
        [264.8, -36.2, 0.78],
        [255.9, -31.6, 0.52],
        [246.5, -28.3, 0.2],
        [236.8, -25.5],
        [227.3, -22.5],
        [218.1, -18.5],
        [210, -12.7],
        [203.8, -4.8],
        [199.4, 4.2],
        [196.5, 13.8],
        [194.4, 23.6],
        [192.9, 33.5],
        [192.5, 43.4],
        [192.2, 53.4],
        [191.2, 63.4],
        { s: 1007, x: -3.9 },
        { s: 1012, x: -2.7 },
      ],
    },
    {
      id: 'crater',
      own: true,
      kind: 'normal',
      roll: true,
      rise: (x, q) =>
        q < 6.5 || x < 0.21 || x > 0.34
          ? 0
          : Math.min(0.7, 0.2 * (q - 6.5)) * ease((x - 0.21) / 0.06) * (1 - ease((x - 0.3) / 0.04)), // up to the gravel of the road, which lies over the ice there (lanes.js draws the ice without it)
      step: foot, // the broken ice between this floor and the road, half a metre to two metres high (lanes.js): nobody drives up through it
      from: 12,
      to: 212,
      widths: [
        [0, 9],
        [0.24, 12],
        [0.34, 21],
        [0.47, 21],
        [0.57, 16],
        [0.7, 11.5],
        [1, 7.4],
      ],
      enter: 'lane',
      leave: 'leap',
      opens: (t, course, lap) => lap >= 1,
      pace: (u) => (u > 0.14 && u < 0.68 ? 1.2 : 1),
      hold: (u) => (u > 0.24 && u < 0.5 ? 0.7 : u > 0.68 ? 1.1 : 1),
      ice: (u) => (u > 0.24 && u < 0.5 ? 0.4 : 0),
      /* the length is chosen so that the cell of 2 m at the lip is not cut: otherwise its last 3 m lose a fifth of their slope and everybody comes down 6 m short (lip: .141) */ lap: () =>
        0,
      laid: (r) =>
        metres(r, [
          [0, 12],
          [32, 47],
          [61, 81],
          [90, 118],
          [99, 129],
          [121, 151],
          [138, 167],
          [150, 178],
          [168, 195],
          [r.long, 212],
        ]),
      path: [
        { s: 12, x: -1.2 },
        [-0.6, -24.1],
        [-3.7, -35.7],
        on(-39.2, -0.45),
        at(-32, -7.9),
        at(-12, -10.3),
        at(1, -9.84),
        at(10, -9),
        at(18.5, -7.8),
        at(G.long, -6.6),
        on(50),
        { s: 166, x: -10.6 },
        { s: 180, x: -7.2 },
        { s: 195, x: -5.2 },
        { s: 212, x: -4.2 },
      ],
      gap: [[on(G.long).slice(0, 2), on(47).slice(0, 2)]],
    }, // no wider: rivals leave a leap alone that asks for more than 43.7 m/s

    {
      id: 'knobs',
      kind: 'risky',
      soft: true,
      walls: [[[0.26, 0.365]], [[0, 0.27]]],
      from: 1270,
      to: 1446,
      swept: LINE.half,
      pace: (u) => (u > 0.06 && u < LINE.free ? LINE.pace : 1),
      hold: (u, q) =>
        u > (q > 0 ? LINE.grip : LINE.turn) && u < 0.92
          ? lerp(LINE.hold, LINE.loose, ease((Math.abs(q) - swath(u, q)) / LINE.edge))
          : 1,
      widths: [
        [0, 9],
        [0.25, 7],
        [0.36, 6.6],
        [0.85, 6.6],
        [1, 5],
      ],
      enter: 'lane',
      leave: 'lane',
      swath,
      drag: (u, q, t, v) => {
        const o = Math.abs(q) - swath(u, q)
        return o > 0 && u < 0.9
          ? along(
              LINE.pace,
              ease(o / LINE.edge) * dust(LINE.k, lerp(LINE.from, LINE.mouth, ease((u - 0.42) / 0.14)), v),
              v
            )
          : 0
      },
      lap: () => 0,
      laid: (r) =>
        metres(r, [
          [0, 1270],
          [15, 1282],
          [24, 1291],
          [33, 1302],
          [39, 1314],
          [77, 1404],
          [86, 1416],
          [r.long, 1446],
        ]),
      path: weave(
        [
          [4.1, 111.8],
          [-5.9, 111.6, -0.11],
          [-15.8, 110, 0.08],
          [-25.4, 106.7, 0.83],
          [-34.1, 101.8, 0.9],
          [-41.5, 95, 0.17],
          [-46.3, 86.3, -0.33],
          [-47.1, 76.3, 0.27],
          [-44.5, 66.6, 0.17],
          [-40, 57.6, 0.29],
          [-34.4, 49.3, 0.4],
          [-26.6, 40],
        ],
        1.6,
        36,
        0.2,
        0.92
      ),
    },
    {
      id: 'rims',
      kind: 'master',
      roll: true,
      rise: (x, q) =>
        x > 0.6
          ? -table(LEAN, x * RIMS) * clamp(q, -6, 6)
          : q > -3.4 || x < 0.18 || x > 0.31
            ? 0
            : Math.min(1.2, 0.24 * (-3.4 - q)) * ease((x - 0.18) / 0.045) * (1 - ease((x - 0.262) / 0.045)), // beside its driving width the ground climbs with the bank of the road, so that one can still turn back up there
      from: 1018,
      to: 1284,
      widths: [
        [0, 8],
        [0.14, 5.5],
        [0.3, 4.2],
        [1, 4.2],
      ],
      walls: ['open', [[0.27, 1]]],
      soft: true,
      enter: 'lane',
      leave: 'drop',
      pace: 1.1,
      gap: [
        [
          [140.6, 117.6],
          [93.9, 122.75],
        ],
        [
          [81.2, 121.8],
          [53.4, 118.1],
        ],
      ],
      // It rises evenly to its edge: over a rounded rim it would be luck who lifts off. More than .04 up throws a kart over everything in this gravity
      lap: () => 0,
      laid: (r) =>
        metres(r, [
          [0, 1018],
          [15, 1034],
          [24, 1046],
          [36, 1062],
          [45, 1077],
          [150, 1229],
          [r.long, 1243],
        ]),
      path: [
        [178.7, 82],
        [174.4, 91],
        [168.7, 99.3],
        up(165, 103.2, -6.88),
        up(161.6, 106.3, -6.8),
        up(158.4, 108.6, -6.69),
        up(155.1, 110.9, -6.55),
        up(151.6, 112.9, -6.41),
        up(148, 114.6, -6.27),
        up(144.4, 116.2, -6.13),
        up(140.6, 117.6, -5.99),
        up(93.9, 122.75, -6.95),
        up(89.2, 122.5, -6.88),
        up(85.2, 122.2, -6.81),
        up(81.2, 121.8, -6.74),
        up(53.4, 118.1, -7.4),
        up(49.5, 117.4, -6.4),
        up(45.5, 116.8, -5.3),
        up(41.6, 116.1, -4.4),
        [35.6, 115.1],
        [25.7, 113.5],
        [15.8, 112.2],
        [5.8, 111.9],
        [-4.1, 113.3],
        [-9.9, 114.9],
      ],
    },
    // The catapult of the old launch base (flight.js): straight on where the road bends right, up the rail, 6 to 7 s over the crater rings, and down in one of three places.
    // `base` itself comes down on the old landing strip. near: wide, just let go. far: a narrow bank, for who comes with a boost
    {
      id: 'base',
      kind: 'risky',
      rise: (x, q) => (x < 0.81 ? 0 : 0.05 * ease((x - 0.812) / 0.004) * (1 - ease((x - 0.9) / 0.02))), // its front lies flush on the ground: who comes down short rolls onto the slabs. For ten metres its left half leans on the hillside
      soft: true,
      sky: true,
      roll: true,
      from: 392,
      to: 1052,
      widths: [
        [0, 9],
        [0.12, 8],
        [0.26, 7],
        [0.33, 4.8],
        [0.42, 4.8],
        [0.8, 13],
        [0.9, 11.4],
        [1, 9],
      ],
      lap: () => 0,
      laid: throws,
      walls: [[[0.8, 0.823]], [[0.8, 0.823]]],
      enter: 'lane',
      leave: 'lane',
      goal: [0.86, 0, 1.05], // whoever comes down on the strip stays on it: the ploughs have left a bank on both sides
      pace: (u) => (u < 0.12 ? 1 - 1.9 * u : u < 0.31 ? 0.82 : u > 0.825 && u < 0.93 ? 1.1 : 1),
      haul: (x) => (x > 0.28 && x < 0.425 ? lerp(30, 37, ease((x - 0.28) / 0.07)) : 0), // the rail takes hold of a kart: it pulls him to 37 m/s and lets nobody go faster than 44
      path: [
        { s: 392, x: -1 },
        [52, -278],
        [72, -279],
        [92, -281],
        [112, -284, 0.2],
        [132, -287.5, 0.5],
        up(150, -290, 6.6),
        up(166, -291, 5.8),
        up(180, -290, 5.4),
        up(195.3, -287, 5.3),
        up(208.3, -278.3, 5.7),
        up(217, -265.3, 6.8),
        up(220.5, -250, 8.9),
        up(220.4, -238, 11.4),
        up(220.2, -226, 14.5),
        up(220, -212, 18.6),
        [208, 22],
        [208, 38],
        [208.6, 45],
        [208.6, 52],
        [207.3, 66],
        [203.8, 78],
        [195.6, 94],
        { s: 1052, x: -4.4 },
      ],
      gap: [
        [220, -212],
        [208, 22],
      ],
    },
    {
      id: 'near',
      kind: 'catch',
      lands: true,
      fill: 1,
      goal: [0.36, 0, 0],
      from: 890,
      to: 1098,
      widths: [
        [0, 90],
        [0.1, 116],
        [0.22, 120],
        [0.28, 92],
        [0.35, 56],
        [0.395, 31],
        [0.42, 22.6],
        [0.46, 23.2],
        [0.5, 24],
        [0.58, 32],
        [0.68, 28],
        [0.75, 21],
        [0.87, 13],
        [1, 10],
      ],
      enter: 'fall',
      leave: 'lane',
      pace: 0.82,
      drag: (u, q, t, v) =>
        u < 0.36
          ? ease((Math.abs(q) - 6.5) / 2.5) *
            dust(0.8, 13, v) *
            (1 - ease((u - 0.31) / 0.03)) *
            (1 - slabs(u * 218.6, q))
          : 0,
      walls: [
        'wall',
        [
          [0.15, 0.39],
          [0.55, 0.68],
          [0.86, 1],
        ],
      ],
      path: [
        [212.5, -26],
        [213.8, -10],
        [217, 4],
        [221.8, 18],
        [225.2, 32],
        [226.5, 46],
        [224.3, 62],
        [221.8, 78],
        [214.3, 94],
        [203.5, 114],
        [189.8, 131.2],
        [175, 142.5],
        { s: 1098, x: -5 },
      ],
      lap: () => 0,
      wild: true,
      laid: (r) =>
        wild(r) ||
        metres(r, [
          [0, 873],
          [28, 921],
          [60, 968],
          [82, 992],
          [104, 1010],
          [124, 1026],
          [144, 1042],
          [164, 1058],
          [182, 1073],
          [r.long, 1098],
        ]),
    },
    {
      id: 'far',
      kind: 'catch',
      lands: true,
      ground: (u, t, r) => (u > 0.19 * r.long && u < 0.57 * r.long ? 'rail' : 'rubble'),
      goal: [0.17, 0, 2.6],
      from: 1010,
      to: 1132,
      widths: [
        [0, 8],
        [0.6, 7],
        [1, 9],
      ],
      enter: 'fall',
      leave: 'lane',
      pace: (u) => (u > 0.17 && u < 0.6 ? 1.36 : 1.24),
      hold: (u) => 1 + 0.35 * ease((u - 0.17) / 0.04) * (1 - ease((u - 0.57) / 0.05)),
      haul: (x) => (x > 0.19 && x < 0.57 ? lerp(45, 52, ease((x - 0.19) / 0.09)) : 0), // the rest of the old rail lies in it: it pulls once more, and it holds a kart in the bend
      path: [
        up(243, 68, 4.2),
        up(242.5, 84, 4.9),
        up(239, 100, 5.7),
        up(232, 115, 6.3),
        up(221.5, 129.5, 6.7),
        up(207, 142, 6.7),
        up(190.5, 151.5, 5.8),
        up(171, 158.5, 4.1),
        up(150, 163, 2.6),
        { s: 1132, x: -5.4 },
      ],
      lap: () => 0,
      laid: (r) =>
        metres(r, [
          [0, 998],
          [33, 1021],
          [45, 1029],
          [60, 1040],
          [78, 1055],
          [87, 1062],
          [132, 1093],
          [150, 1108],
          [168, 1125],
          [r.long, 1132],
        ]),
    },
    {
      id: 'outer',
      kind: 'catch',
      walls: ['wall', [[0, 0.155]]],
      lands: true,
      end: 'far',
      from: 955,
      widths: [
        [0, 30],
        [0.12, 26],
        [0.195, 21.8],
        [0.35, 16],
        [0.55, 13.6],
        [0.7, 13.2],
        [0.84, 9],
        [1, 5.6],
      ],
      enter: 'fall',
      leave: 'lane',
      pace: 0.7,
      path: [
        [268, 30],
        [265.5, 48],
        [262.5, 64],
        [260.3, 80],
        [257, 98.7],
        [250.2, 118],
        [237.2, 137.2],
        [217, 152.9],
        [193, 158.6],
        { in: 'far', s: 1092 },
      ],
      lap: () => 0,
      wild: true,
      laid: (r) =>
        wild(r) ||
        metres(r, [
          [0, 963],
          [19, 986],
          [35, 998],
          [51, 1008],
          [67, 1018],
          [87, 1030],
          [105, 1041],
          [122, 1053],
          [141, 1064],
          [r.long, r.S[r.n - 1]],
        ]),
    },
    // Under the whole flight, for who rolls over the lip without speed: down the valley and into the way under the great dish
    {
      id: 'valley',
      kind: 'catch',
      lands: true,
      end: 'dish',
      from: 640,
      widths: [
        [0, 24],
        [0.3, 24],
        [0.5, 36],
        [0.62, 40],
        [0.82, 38],
        [0.92, 14],
        [1, 7],
      ],
      enter: 'fall',
      leave: 'lane',
      pace: 0.76,
      drag: (u, q, t, v) => dust(0.7, 13, v) * ease((u - 0.22) / 0.04) * (1 - ease((u - 0.88) / 0.1)),
      path: [
        [222, -221],
        [223, -200],
        [224, -175],
        [223, -150],
        [221, -125],
        [220.5, -100],
        [222, -80],
        [224, -62],
        [223, -46],
        [217.5, -31],
        { in: 'dish', s: 906 },
      ],
      walls: ['wall', 'wall'],
      lap: () => 0,
      wild: true,
      laid: (r) =>
        wild(r) ||
        metres(r, [
          [0, 551],
          [33, 593],
          [51, 621],
          [66, 646],
          [78, 664],
          [190, 865],
          [r.long, 906],
        ]),
    },
    {
      id: 'floor',
      kind: 'catch',
      rise: (x, q) => cut(x * FLOOR, q),
      from: 1084,
      to: 1278,
      widths: [
        [0, 21],
        [0.2, 21],
        [0.5, 22],
        [0.66, 16],
        [1, 10],
      ],
      enter: 'fall',
      leave: 'lane',
      pace: 0.56,
      drag: (u, q, t, v) =>
        along(0.56, dust(0.75, u < 0.5 ? 18 : 15, v), v) *
        ease((u - 0.02) / 0.05) *
        (1 - ease((u - 0.86) / 0.12)),
      lap: () => 0,
      laid: (r) =>
        metres(r, [
          [0, 1076],
          [9, 1090],
          [30, 1120],
          [60, 1163],
          [99, 1222],
          [111, 1239],
          [129, 1256],
          [r.long, 1278],
        ]),
      // It begins a hand below the ground before the first edge, and climbs the outside of the second and the third rim: a crater rim is a ridge, there is no way through it
      path: [
        [151, 117.2, -0.25],
        [142, 119.3, -0.2],
        [133.1, 120.6, 0.35],
        [123.2, 121, 0.7],
        [113.3, 120.5, 0.7],
        [106, 120.1, 0.9],
        [100, 119.8, 1.8],
        [94, 119.5, 2.75],
        [88, 119.2, 3],
        [81.5, 118.9, 3.15],
        [75.5, 118.5, 2.1],
        [69, 117.8, 1.35],
        [62, 116.7, 1.2],
        [54.7, 115, 1.05],
        [50, 113.6, 0.9],
        [44.8, 112, -0.25],
        [34.8, 109, -0.7],
        [24.9, 108.3, -0.5],
        [15, 108.8, -0.1],
        [5.3, 110.2, 0.1],
        [-4.2, 112.4],
      ],
    },
    {
      id: 'ejecta',
      own: true,
      kind: 'catch',
      from: 100,
      to: 192,
      width: 13,
      enter: 'fall',
      leave: 'lane',
      pace: 0.68,
      drag: (u, q, t, v) =>
        dust(0.58, 14, v) *
        ease((u - 0.14) / 0.08) *
        (1 - ease((u - 0.8) / 0.18)) *
        ease((tarmac(u) - q) / 1.4),
      lap: () => 0,
      laid: (r) =>
        metres(r, [
          [0, 137],
          [18, 156],
          [36, 169],
          [48, 180],
          [r.long, 192],
        ]),
      path: [on(G.long + 3), on(38), on(48), on(61), { s: 180, x: -8 }, { s: 192, x: -5 }],
    },
    // The field inside of the hairpin: whoever hops off the outside of the bend at s 1235 flies over the floor and comes down here. Deep dust, and it leads him round into the way between the knobs
    // Below the hairpin, for who flies off its outside: in front of the peaks it leads back up to the road
    {
      id: 'yard',
      kind: 'catch',
      lands: true,
      ground: 'rubble',
      from: 1236,
      to: 1297,
      widths: [
        [0, 30],
        [0.15, 42],
        [0.35, 46],
        [0.49, 37],
        [0.58, 28],
        [0.68, 22],
        [0.8, 15],
        [0.92, 10],
        [1, 8],
      ],
      enter: 'fall',
      leave: 'lane',
      pace: 0.68,
      drag: (u, q, t, v) => along(0.68, dust(0.6, 15, v), v) * ease(u / 0.06) * (1 - ease((u - 0.8) / 0.1)),
      walls: ['wall', 'wall'],
      path: [[48, 83], [37, 79], [25, 77.5], [13, 79], [3, 84.5], [-5, 93], [-12, 102], { s: 1297, x: 5 }],
      lap: () => 0,
      wild: true,
      laid: (r) =>
        wild(r) ||
        metres(r, [
          [0, 1236],
          [24, 1254],
          [48, 1271],
          [70, 1284],
          [r.long, 1297],
        ]),
    },
  ]
}
