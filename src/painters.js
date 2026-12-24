// What the ground of each moon is painted like. Every painter takes a palette and returns a Brush; surface.js brings it
// to its brightness. Sizes in metres. Sun over open ground: from -x,+y. Over walls and roads: from above.
import { Brush, blend, cut, shift } from './brush.js'
const { sin, cos, abs, min, max, PI, floor } = Math,
  UP = [-0.5, 0.866]
const near = (v, a, b) => max(0, min(1, (v - a) / (b - a)))

// Broad strokes in three tones over the whole picture. o: {n, len, wide, a heading, turn how far they stray, alpha}
function wash(b, tones, o) {
  const d = b.drift(o.k ?? 1, o.fx ?? 1, o.fy ?? 1)
  return b.each(o.n * 1.9, (x, y) => {
    // finer than the numbers say: the eye should see ground, not a brush
    const v = d(x, y) + (b.r() - 0.5) * 0.9,
      t = v > 0.28 ? tones[1] : v < -0.28 ? tones[2] : tones[0]
    b.stroke(
      x,
      y,
      b.span(...o.len) * 0.8,
      b.span(...o.wide) * 0.62,
      (typeof o.a === 'function' ? o.a(x, y) : o.a) + (b.r() - 0.5) * o.turn,
      t,
      b.span(...o.alpha) * 0.72,
      (b.r() - 0.5) * (o.bend ?? 0.2)
    )
  })
}
// Stones in groups: a big one, a few middle ones beside it, small ones round them
function groups(b, n, c, [big, mid, small], { many = 6, reach = 2.6 } = {}) {
  b.each(n, (x, y) => {
    const R = b.span(...big),
      l = []
    for (let i = 0; i < many; i++) {
      const a = b.r() * 6.28,
        k = R * (1.05 + b.r() * reach)
      l.push([x + cos(a) * k, y + sin(a) * k * 0.8, i < many * 0.4 ? b.span(...mid) : b.span(...small)])
    }
    l.push([x, y, R])
    l.sort((p, q) => q[1] - p[1])
    for (const [X, Y, r] of l) b.pebble(X, Y, r, c)
  })
  return b
}

// Roads: 17.4 m across, 34.8 m along ------------------------------------------
// p: base hi lo, joint and lip of the seams, patch, tar, scuff (light scrapes), kind of slab: poured, or 'plate'
export function road(p, seed) {
  const W = 17.4,
    H = 34.8,
    b = new Brush(W, H, 1024, 1024, p.base, seed),
    T = [p.base, p.hi, p.lo]
  b.sun = UP
  for (let i = 0; i < 12; i++)
    b.mist(b.r() * W, b.r() * H, b.span(2.5, 5), i & 1 ? p.hi : p.lo, 0.32, 0.5, PI / 2)
  wash(b, T, {
    n: 230,
    len: [5, 12],
    wide: [0.35, 1.1],
    a: PI / 2,
    turn: 0.09,
    alpha: [0.14, 0.32],
    bend: 0.3,
    k: seed % 97,
    fx: 2,
    fy: 2,
  })
  b.each(620, (x, y) =>
    b.stroke(
      x,
      y,
      b.span(1.4, 4.4),
      b.span(0.05, 0.17),
      PI / 2 + (b.r() - 0.5) * 0.07,
      b.r() > 0.5 ? p.hi : p.lo,
      b.span(0.12, 0.28)
    )
  ) // the direction everything moves in
  b.soften(4, 0.85)
  const slab = (x, y, w, h, k) => {
    // every slab has its own shade, a light far edge and a dark near one
    const t = b.r(),
      g = 0.05,
      q = b.rough(
        [
          [x + g, y + g],
          [x + w - g, y + g],
          [x + w - g, y + h - g],
          [x + g, y + h - g],
        ],
        0.05,
        1.3
      )
    b.poly(q, t > 0.5 ? p.hi : p.lo, abs(t - 0.5) * k)
    b.bevel(
      [
        [x + g, y + g],
        [x + w - g, y + g],
        [x + w - g, y + h - g],
        [x + g, y + h - g],
      ],
      p.lip,
      p.joint,
      0.16,
      0.42
    )
  }
  if (p.kind === 'plate')
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < 4; i++) slab(i * 4.35, j * 4.35 + (i & 1) * 2.175, 4.35, 4.35, 0.5)
  else for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) slab(i * 8.7, j * 8.7, 8.7, 8.7, 0.34)
  // Repairs: a darker patch laid into the road, its rim sealed with a brush of tar
  for (const [x, y, w, h] of p.repairs ?? [
    [3.1, 6.5, 2.6, 3.9],
    [11.6, 14.6, 3.3, 2.5],
    [6.2, 24.4, 2.2, 5.2],
  ]) {
    const q = b.rough(
      [
        [x, y],
        [x + w, y + 0.2],
        [x + w - 0.15, y + h],
        [x + 0.2, y + h - 0.1],
      ],
      0.16,
      0.7
    )
    b.poly(q, p.patch, 0.62)
    for (let k = 0; k < 7; k++)
      b.stroke(
        x + w * (0.2 + b.r() * 0.6),
        y + h * (0.25 + b.r() * 0.5),
        h * 0.7,
        0.3 + b.r() * 0.3,
        PI / 2 + (b.r() - 0.5) * 0.2,
        b.r() > 0.5 ? p.lo : p.base,
        0.35
      )
    b.bevel(q, p.lip, p.joint, 0.09, 0.5)
  }
  // Seams where the slabs meet, one straight touch after the other
  if (!p.kind) {
    for (let j = 0; j < 4; j++)
      b.line(
        Array.from({ length: 14 }, (_, i) => [(i * W) / 13, j * 8.7 + (b.r() - 0.5) * 0.09]),
        0.17,
        p.joint,
        0.85,
        p.lip,
        0.45
      )
    for (let j = 0; j < 8; j++)
      b.line(
        Array.from({ length: 6 }, (_, i) => [8.7 + (b.r() - 0.5) * 0.07, j * 4.35 + i * 0.86]),
        0.13,
        p.joint,
        0.7,
        p.lip,
        0.35
      )
  }
  if (p.glow)
    for (let j = 0; j < 4; j++) {
      // light in the joints
      b.poly(
        [
          [0, j * 8.7 - 0.045],
          [W, j * 8.7 - 0.045],
          [W, j * 8.7 + 0.045],
          [0, j * 8.7 + 0.045],
        ],
        p.glow,
        0.95
      )
      b.poly(
        [
          [8.66, j * 8.7],
          [8.74, j * 8.7],
          [8.74, j * 8.7 + 8.7],
          [8.66, j * 8.7 + 8.7],
        ],
        p.glow,
        0.8
      )
    }
  if (p.stripe)
    for (let j = 0; j < 16; j++)
      for (const x of [8.52, 8.88])
        b.poly(
          b.rough(
            [
              [x - 0.07, j * 2.175 + 0.02],
              [x + 0.07, j * 2.175 + 0.02],
              [x + 0.07, j * 2.175 + 2.15],
              [x - 0.07, j * 2.175 + 2.15],
            ],
            0.03,
            0.4
          ),
          p.stripe,
          b.span(0.6, 0.92)
        ) // two worn lines down the middle
  // A few long seams of poured tar
  for (let k = 0; k < (p.seams ?? 4); k++)
    b.line(
      b.walk(b.r() * W, b.r() * H, PI / 2 + (b.r() - 0.5) * 1.2, 0.7, 9, 0.9),
      0.15,
      p.tar ?? p.joint,
      0.75,
      p.lip,
      0.25
    )
  b.each(p.scuffs ?? 22, (x, y) =>
    b.stroke(
      x,
      y,
      b.span(0.8, 2.6),
      b.span(0.03, 0.07),
      PI / 2 + (b.r() - 0.5) * 0.22,
      p.lip,
      b.span(0.12, 0.28)
    )
  )
  for (const [x, y, r] of [
    [5.6, 3.2, 1.1],
    [12.9, 21.3, 0.8],
    [7.4, 29.8, 1.4],
    [10.2, 11.1, 0.7],
  ]) {
    // oil
    b.mist(x, y, r, p.joint, 0.55, 0.8, 0.4)
    b.mist(x - r * 0.15, y + r * 0.22, r * 0.45, p.hi, 0.3, 0.6, 0.4)
  }
  return b
}

// A road of trodden dust, 17.4 x 34.8 m: soft swells, old ruts running along it, a little grit in drifts, nothing laid or poured.
// p: {base hi lo pale stone}
export function track(p, seed) {
  const W = 17.4,
    H = 34.8,
    b = new Brush(W, H, 1024, 1024, p.base, seed),
    d = b.drift(seed % 41, 2, 3),
    e = b.drift(seed % 37, 1, 2)
  b.sun = UP
  for (let i = 0; i < 16; i++)
    b.mist(b.r() * W, b.r() * H, b.span(2.2, 5), i & 1 ? p.hi : p.lo, 0.42, 0.5, PI / 2)
  wash(b, [p.base, p.hi, p.lo], {
    n: 300,
    len: [2.5, 8],
    wide: [0.3, 1],
    a: PI / 2,
    turn: 0.34,
    alpha: [0.2, 0.42],
    bend: 0.4,
    k: seed % 43,
    fx: 2,
    fy: 3,
  })
  b.soften(4, 0.85)
  b.each(130, (x, y) => {
    const l = b.span(3, 8),
      w = b.span(0.12, 0.3),
      a = PI / 2 + (b.r() - 0.5) * 0.12,
      q = (b.r() - 0.5) * 0.5
    b.stroke(x + w * 0.5, y, l, w * 0.8, a, p.lo, 0.5, q).stroke(
      x - w * 0.4,
      y,
      l,
      w * 0.45,
      a,
      p.hi,
      0.34,
      q
    )
  }) // ruts: dark bed, one lit side
  b.soften(3, 0.6)
  b.each(520, (x, y) =>
    b.stroke(
      x,
      y,
      b.span(0.5, 2.2),
      b.span(0.03, 0.1),
      PI / 2 + (b.r() - 0.5) * 0.3,
      b.r() > 0.5 ? p.hi : p.lo,
      b.span(0.15, 0.35)
    )
  )
  b.each(760, (x, y) => {
    if (d(x, y) + b.r() * 0.7 > 0.35) b.pebble(x, y, b.span(0.018, 0.05), p.stone)
  })
  b.each(120, (x, y) => {
    if (e(x, y) > 0.1) b.pebble(x, y, b.span(0.05, 0.1), p.stone)
  })
  b.each(26, (x, y) => {
    const r = b.span(0.12, 0.34)
    b.mist(x - r * 0.2, y + r * 0.4, r * 1.5, p.hi, 0.3, 0.7).mist(x, y, r, p.lo, 0.6, 0.7)
  }) // small pits
  return b
}

// Bare ice under the dust of Callisto, 17.4 x 34.8 m: old, hard, scraped along the road, full of fine cracks, dark grit frozen in.
// p: {base hi lo deep grit}
export function bare(p, seed) {
  const W = 17.4,
    H = 34.8,
    b = new Brush(W, H, 1024, 1024, p.base, seed),
    d = b.drift(seed % 53, 2, 3)
  b.sun = UP
  for (let i = 0; i < 14; i++)
    b.mist(b.r() * W, b.r() * H, b.span(2, 4.5), i % 3 ? p.lo : p.hi, 0.5, 0.6, PI / 2 + (b.r() - 0.5))
  wash(b, [p.base, p.hi, p.lo], {
    n: 260,
    len: [3, 9],
    wide: [0.25, 0.9],
    a: PI / 2,
    turn: 0.22,
    alpha: [0.2, 0.45],
    bend: 0.3,
    k: seed % 61,
    fx: 2,
    fy: 2,
  })
  b.soften(4, 0.8)
  for (let k = 0; k < 9; k++)
    b.line(b.walk(b.r() * W, b.r() * H, b.r() * 6.3, 1.1, 9, 1), b.span(0.06, 0.14), p.deep, 0.6, p.hi, 0.8) // cracks: dark, one lip in the sun
  b.each(46, (x, y) => b.line(b.walk(x, y, b.r() * 6.3, 0.32, 5, 1.3), 0.035, p.deep, 0.5, p.hi, 0.6))
  b.each(900, (x, y) =>
    b.stroke(
      x,
      y,
      b.span(0.8, 3.6),
      b.span(0.02, 0.07),
      PI / 2 + (b.r() - 0.5) * 0.1,
      b.r() > 0.42 ? p.hi : p.lo,
      b.span(0.25, 0.6)
    )
  ) // scratches of the runners
  b.each(60, (x, y) => {
    if (d(x, y) > -0.2)
      b.stroke(x, y, b.span(1, 3), b.span(0.1, 0.3), PI / 2 + (b.r() - 0.5) * 0.12, p.hi, b.span(0.35, 0.7))
  }) // polished
  b.each(700, (x, y) => {
    if (d(y, x) + b.r() * 0.6 > 0.1) b.mist(x, y, b.span(0.03, 0.09), p.grit, 0.7, 0.7, b.r() * 3)
  })
  return b
}

// How readily dirt and rubber take hold, one picture for all roads: long dry streaks, white where they do
let hold
export function streaks() {
  if (!hold) {
    const b = new Brush(17.4, 34.8, 1024, 1024, 0x808080, 4127),
      w = 0xffffff,
      k = 0
    for (let i = 0; i < 16; i++)
      b.mist(b.r() * 17.4, b.r() * 34.8, b.span(1.5, 3.4), i & 1 ? w : k, 0.5, 0.6, PI / 2)
    b.each(700, (x, y, i) =>
      b.stroke(
        x,
        y,
        b.span(1.4, 5),
        b.span(0.1, 0.5),
        PI / 2 + (b.r() - 0.5) * 0.2,
        i & 1 ? w : k,
        b.span(0.15, 0.4),
        (b.r() - 0.5) * 0.3
      )
    )
    b.soften(8, 0.8)
    b.each(900, (x, y, i) =>
      b.stroke(
        x,
        y,
        b.span(0.7, 2.4),
        b.span(0.03, 0.1),
        PI / 2 + (b.r() - 0.5) * 0.16,
        i & 1 ? w : k,
        b.span(0.1, 0.3)
      )
    )
    b.soften(4, 0.75)
    hold = b.grey()
  }
  return hold
}

// Verge: 7 m. Trodden ground with stones lying in groups on it. p: {base hi lo stone, many}
export function verge(p, seed) {
  const b = new Brush(7, 7, 512, 512, p.base, seed),
    c = p.stone,
    d = b.drift(seed % 89, 1, 1),
    e = b.drift(seed % 71, 2, 2)
  for (let i = 0; i < 6; i++) b.mist(b.r() * 7, b.r() * 7, b.span(1, 2), i & 1 ? p.hi : p.lo, 0.5, 0.6, 0.5)
  wash(b, [p.base, p.hi, p.lo], {
    n: 170,
    len: [0.7, 2.1],
    wide: [0.16, 0.46],
    a: 0.5,
    turn: 1.3,
    alpha: [0.35, 0.6],
    k: seed % 83,
  })
  b.soften(4, 0.85)
  b.each(420, (x, y) => {
    if (e(x, y) + b.r() * 0.5 > 0.05) b.pebble(x, y, b.span(0.02, 0.055), c)
  }) // grit, in drifts
  b.each(p.loose ?? 90, (x, y) => {
    if (d(x, y) > 0.1) b.pebble(x, y, b.span(0.06, 0.13), c)
  })
  groups(
    b,
    p.big ?? 5,
    c,
    [
      [0.5, 0.92],
      [0.16, 0.34],
      [0.05, 0.11],
    ],
    { many: 11, reach: 1.1 }
  ) // a few large ones, each with its own litter
  groups(
    b,
    6,
    c,
    [
      [0.2, 0.34],
      [0.08, 0.16],
      [0.04, 0.08],
    ],
    { many: 6, reach: 1.8 }
  )
  b.each(9, (x, y) => b.mist(x, y, b.span(0.4, 1), b.r() > 0.4 ? p.hi : p.base, 0.5, 0.4, 0.5)) // dust blown over the stones
  return b
}

// Open ground: 20 m ------------------------------------------------------------
const field = (p, seed, m = 20) => new Brush(m, m, 512, 512, p.base, seed)
// Sand: long swells, combed by the wind, dark stones in groups. p: {base hi lo pale deep stone}
export function sand(p, seed) {
  const b = field(p, seed),
    dir = 0.55,
    d = b.drift(5),
    e = b.drift(11, 2, 2)
  for (let i = 0; i < 9; i++) {
    b.mist(b.r() * 20, b.r() * 20, b.span(3, 5.5), p.lo, 0.42, 0.5, dir)
    b.mist(b.r() * 20, b.r() * 20, b.span(2.5, 5), p.hi, 0.42, 0.5, dir)
  }
  wash(b, [p.base, p.hi, p.lo], {
    n: 260,
    len: [1.4, 4],
    wide: [0.3, 0.8],
    a: (x, y) => dir + d(x, y) * 0.4,
    turn: 0.35,
    alpha: [0.22, 0.45],
    bend: 0.35,
    k: 3,
  })
  b.each(110, (x, y) => {
    // ripples: a light crest and the dark hollow behind it
    if (e(x, y) < -0.05) return
    const a = dir + PI / 2 + d(x, y) * 0.5,
      l = b.span(2, 4.6),
      w = b.span(0.2, 0.42),
      q = (b.r() - 0.5) * 0.7,
      s = b.span(0.26, 0.46) * (p.comb ?? 1)
    b.stroke(x + w * 0.8, y - w * 0.85, l, w * 1.5, a, p.lo, s * 0.8, q).stroke(
      x,
      y,
      l * 0.92,
      w,
      a,
      p.pale,
      s,
      q
    )
  })
  b.soften(4, 0.75)
  b.each(9, (x, y) => {
    if (e(x, y) < 0)
      for (let k = 0; k < 5; k++)
        b.stroke(
          x + (b.r() - 0.5) * 2,
          y + (b.r() - 0.5) * 1.4,
          b.span(1, 2.4),
          b.span(0.25, 0.6),
          dir + (b.r() - 0.5) * 0.5,
          p.pale,
          0.3
        )
  })
  b.soften(2, 0.6)
  if (p.crust)
    b.each(9, (x, y) => {
      b.mist(x, y, b.span(0.8, 1.8), p.crust, 0.5, 0.6, dir)
      for (let k = 0; k < 6; k++)
        b.stroke(
          x + (b.r() - 0.5) * 2.4,
          y + (b.r() - 0.5) * 1.6,
          b.span(0.7, 1.9),
          b.span(0.16, 0.5),
          dir + (b.r() - 0.5) * 0.8,
          p.crust,
          b.span(0.4, 0.75)
        )
    })
  return groups(
    b,
    p.stones ?? 7,
    p.stone,
    p.sizes ?? [
      [0.22, 0.42],
      [0.1, 0.2],
      [0.05, 0.1],
    ],
    { many: 7, reach: p.reach ?? 3.2 }
  )
}
// p.floor: colour of the dust that has gathered in the hollow.
// A crater: rays thrown out, bright rim, the wall on the sun's side in shadow, the far one lit. k: how fresh, 0..1
function crater(b, x, y, r, p, k) {
  const [X, Y] = b.sun,
    a0 = Math.atan2(Y, X),
    ring = (s, from, to, wide, n = 9) => {
      // a crescent, thick in the middle
      const o = [],
        q = []
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          a = from + (to - from) * t,
          e = s * r * (0.95 + b.r() * 0.1),
          w = wide * r * sin(PI * t) * (0.8 + b.r() * 0.4),
          E = 1 + 0.07 * sin(a * 2 + x) + 0.05 * sin(a * 3 + y)
        o.push([x + cos(a) * e * E, y + sin(a) * e * E * 0.93])
        q.push([x + cos(a) * (e - w) * E, y + sin(a) * (e - w) * E * 0.93])
      }
      return [...o, ...q.reverse()]
    }
  if (k > 0.3) {
    b.mist(x, y, r * 2.6, p.pale, 0.5 * k, 0.8, b.r() * 3)
    if (r > 0.6)
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + b.r() * 0.6,
          l = r * b.span(0.7, 2.4)
        b.stroke(
          x + cos(a) * (r * 0.95 + l * 0.5),
          y + sin(a) * (r * 0.95 + l * 0.5),
          l,
          r * b.span(0.25, 0.6),
          a,
          p.pale,
          b.span(0.12, 0.34) * k,
          (b.r() - 0.5) * r * 0.5
        )
      }
  }
  b.poly(ring(1.16, a0 - PI * 0.95, a0 + PI * 0.95, 0.2, 16), blend(p.hi, p.pale, k * 0.8), 0.85) // rim
  b.poly(ring(1.2, a0 + PI * 0.35, a0 + PI * 1.65, 0.2), p.lo, 0.65) // its slope away from the sun
  b.poly(ring(1.01, 0, 6.283, 1, 18), blend(p.base, p.lo, 0.55), 0.9)
  b.poly(ring(0.99, a0 - PI * 0.72, a0 + PI * 0.72, 0.62), p.stone.dark, 0.62).poly(
    ring(0.97, a0 + PI * 0.45, a0 + PI * 1.55, 0.42),
    blend(p.hi, p.pale, k * 0.7),
    0.8
  )
  if (p.floor) b.mist(x - X * r * 0.12, y - Y * r * 0.12, r * 0.62, p.floor, 0.6, 0.7, a0 + PI / 2)
}
// Old ground of a moon without air. p: {base hi lo pale stone, craters: [[radius, how many],...], fresh 0..1, grooves}
export function regolith(p, seed) {
  const b = field(p, seed),
    d = b.drift(seed % 67),
    dir = p.dir ?? 0.9
  if (p.sun) b.sun = p.sun
  for (let i = 0; i < 9; i++)
    b.mist(b.r() * 20, b.r() * 20, b.span(3, 5.5), i % 3 ? p.lo : p.hi, 0.45, 0.6, dir)
  wash(b, [p.base, p.hi, p.lo], {
    n: 240,
    len: [1.2, 3.6],
    wide: [0.25, 0.75],
    a: dir,
    turn: 0.7,
    alpha: [0.22, 0.48],
    bend: 0.3,
    k: seed % 59,
  })
  for (let k = 0; k < (p.grooves ?? 0); k++) {
    // furrows side by side, all swinging the same way
    const x = b.r() * 20,
      y = b.r() * 20,
      n = 3 + floor(b.r() * 4),
      w = b.span(0.35, 0.7),
      q = b.span(-0.8, 0.8),
      l = b.span(6, 11)
    for (let i = 0; i < n; i++) {
      const u = x - sin(dir) * i * w * 1.7,
        v = y + cos(dir) * i * w * 1.7,
        e = b.span(0.7, 1)
      b.stroke(u + w * 0.5, v - w * 0.5, l * e, w, dir, p.lo, 0.6, q).stroke(
        u,
        v,
        l * e,
        w * 0.7,
        dir,
        blend(p.hi, p.pale, 0.35),
        0.62,
        q
      )
    }
  }
  b.soften(4, 0.7)
  for (const [r, n] of p.craters)
    b.each(n, (x, y) =>
      crater(b, x, y, r * b.span(0.75, 1.3), p, b.r() < 0.45 ? (p.fresh ?? 0.6) * b.span(0.6, 1) : 0.12)
    )
  b.each(p.grit ?? 130, (x, y) => {
    if (d(x, y) > -0.3) b.pebble(x, y, b.span(0.05, 0.14), p.stone)
  })
  return groups(
    b,
    p.stones ?? 4,
    p.stone,
    [
      [0.3, 0.6],
      [0.12, 0.26],
      [0.06, 0.12],
    ],
    { many: 6, reach: 2.4 }
  )
}
// Deep dust that has gathered in the low places, 40 m: paler than the ground round it and softly swelling, but as sharp: pocked by countless small strikes, with stones that rolled down into it
// and lie half sunk. The sun stands low, so every one of them throws a long shadow. p: {base hi lo pale stone sun}
export function silt(p, seed) {
  const W = 40,
    b = new Brush(W, W, 1024, 1024, p.base, seed),
    d = b.drift(seed % 61, 2, 2),
    e = b.drift(seed % 47, 3, 3),
    [X, Y] = (b.sun = p.sun),
    to = Math.atan2(-Y, -X)
  for (let i = 0; i < 16; i++)
    b.mist(b.r() * W, b.r() * W, b.span(3.5, 7), i & 1 ? p.hi : p.lo, 0.34, 0.6, to + PI / 2)
  wash(b, [p.base, p.hi, p.lo], {
    n: 620,
    len: [1.4, 4.2],
    wide: [0.3, 0.9],
    a: to + PI / 2,
    turn: 0.8,
    alpha: [0.12, 0.28],
    bend: 0.3,
    k: seed % 53,
  })
  b.soften(4, 0.8)
  // Hollows: the wall towards the sun in shadow, the far one bright, the crest a thin light line. Old ones flat and soft, a few fresh and deep
  const pock = (x, y, r, k) => {
    if (k > 0.6) b.mist(x, y, r * 2.4, p.pale, 0.34 * k, 0.9, b.r() * 3)
    b.mist(x, y, r * 1.32, p.hi, 0.42 + 0.3 * k)
      .mist(x - X * r * 0.28, y - Y * r * 0.28, r * 1.02, blend(p.hi, p.pale, 0.5 * k), 0.5 + 0.35 * k)
      .mist(x + X * r * 0.34, y + Y * r * 0.34, r * 0.86, p.lo, 0.55 + 0.3 * k)
    b.poly(
      Array.from({ length: 12 }, (_, i) => {
        const t = i / 11,
          a = to + PI - 1.35 + 2.7 * t,
          q = t * (1 - t) * 4
        return [x + cos(a) * r * (0.98 - 0.0 * q), y + sin(a) * r * 0.98]
      }).concat(
        Array.from({ length: 12 }, (_, i) => {
          const t = 1 - i / 11,
            a = to + PI - 1.35 + 2.7 * t,
            q = t * (1 - t) * 4
          return [
            x + cos(a) * r * (0.98 - (0.34 + 0.34 * k) * q),
            y + sin(a) * r * (0.98 - (0.34 + 0.34 * k) * q),
          ]
        })
      ),
      blend(p.lo, p.stone.dark, 0.35 + 0.5 * k),
      0.45 + 0.4 * k
    )
    b.poly(
      Array.from({ length: 10 }, (_, i) => {
        const t = i / 9,
          a = to - 1.2 + 2.4 * t
        return [x + cos(a) * r * 1.04, y + sin(a) * r * 1.04]
      }).concat(
        Array.from({ length: 10 }, (_, i) => {
          const t = 1 - i / 9,
            a = to - 1.2 + 2.4 * t,
            q = t * (1 - t) * 4
          return [x + cos(a) * r * (1.04 - 0.26 * q), y + sin(a) * r * (1.04 - 0.26 * q)]
        })
      ),
      blend(p.hi, p.pale, 0.4 + 0.5 * k),
      0.4 + 0.4 * k
    )
  }
  for (const [r, n, f] of [
    [1.75, 4, 0.7],
    [1.0, 12, 0.6],
    [0.55, 44, 0.5],
    [0.3, 130, 0.45],
    [0.16, 340, 0.35],
  ])
    b.each(n, (x, y) => {
      if (r < 0.3 && d(x, y) < b.r() * 1.2 - 0.95) return
      pock(x, y, r * b.span(0.75, 1.3), b.r() < f ? b.span(0.55, 1) : b.span(0.1, 0.35))
    })
  // A stone: its long shadow first, then the lit side of the drift it lies in
  const rock = (x, y, r) => {
    const l = r * b.span(3.2, 5)
    b.stroke(x - X * l * 0.5, y - Y * l * 0.5, l, r * 1.55, to, blend(p.lo, p.stone.dark, 0.75), 0.72)
    b.mist(x + X * r * 1.1, y + Y * r * 1.1, r * 1.5, p.pale, 0.4)
    b.pebble(x, y, r, p.stone)
  }
  const lie = (n, fn) =>
    b.each(n, (x, y) => {
      if (e(x, y) + b.r() * 0.8 > 0.15) fn(x, y)
    })
  b.each(900, (x, y) => {
    if (d(y, x) + b.r() * 0.9 > 0.2) rock(x, y, b.span(0.03, 0.075))
  })
  lie(150, (x, y) => rock(x, y, b.span(0.08, 0.17)))
  lie(18, (x, y) => {
    for (let i = 0; i < 7; i++) {
      const a = b.r() * 6.3,
        k = b.span(0.6, 2.4)
      rock(x + cos(a) * k, y + sin(a) * k, b.span(0.05, 0.16))
    }
    rock(x, y, b.span(0.24, 0.46))
  })
  return b
}
// Broken sheets lying over each other. p: {base hi lo dark pale stone, rows, dents: thumb marks as on iron, rust}
export function slabs(p, seed) {
  const b = field(p, seed),
    dir = p.dir ?? 0.35
  b.chisel(
    p.rows ?? [
      [46, 6, 3.4],
      [60, 3, 1.6],
      [60, 1.3, 0.7],
    ],
    { ...p, dark: p.stone.dark },
    { a: dir, turn: p.turn ?? 0.9, edge: 0.12 }
  )
  wash(b, [p.base, p.hi, p.lo], {
    n: 120,
    len: [1.2, 3.6],
    wide: [0.1, 0.4],
    a: dir,
    turn: 0.4,
    alpha: [0.2, 0.45],
    k: seed % 47,
  })
  b.soften(2, 0.7)
  if (p.dents)
    b.each(p.dents, (x, y) => {
      const r = b.span(0.2, 0.55),
        [X, Y] = b.sun
      b.mist(x + X * r * 0.35, y + Y * r * 0.35, r, p.stone.dark, 0.55, 0.8, 0.6).mist(
        x - X * r * 0.45,
        y - Y * r * 0.45,
        r * 0.7,
        p.pale,
        0.42,
        0.7,
        0.6
      )
    })
  if (p.rust)
    b.each(14, (x, y) => {
      b.mist(x, y, b.span(0.6, 1.6), p.rust, 0.4, 0.6, dir)
      b.stroke(x, y, b.span(1, 2.6), b.span(0.15, 0.45), dir + (b.r() - 0.5) * 0.5, p.rust, 0.5)
    })
  b.each(p.grit ?? 110, (x, y) => b.pebble(x, y, b.span(0.05, 0.14), p.stone))
  return b
}
// Ice plates: large, a little apart, blue in the gaps, snow blown across. p: {base hi lo deep rust}
export function plates(p, seed) {
  const b = new Brush(20, 20, 512, 512, p.deep, seed),
    dir = 0.35
  for (const c of b.cells(p.count ?? 4, p.count ?? 4, {
    gap: (a) => 0.12 + a * a * (p.gap ?? 0.34),
    jitter: 0.95,
  })) {
    const q = b.rough(c.p, 0.12, 0.9)
    b.poly(shift(q, 0.1, -0.1), blend(p.deep, p.lo, 0.45)).poly(
      q,
      blend(p.base, c.a > 0.5 ? p.hi : p.lo, abs(c.a - 0.5) * 0.9)
    )
    const t = c.b * 6.28
    b.poly(cut(c.p, cos(t), sin(t), cos(t) * c.x + sin(t) * c.y), c.b > 0.5 ? p.hi : p.lo, 0.3)
    b.bevel(q, p.hi, p.lo, 0.26, 0.9)
  }
  wash(b, [p.hi, p.hi, p.base], {
    n: 170,
    len: [1.5, 4.5],
    wide: [0.2, 0.7],
    a: dir,
    turn: 0.5,
    alpha: [0.2, 0.5],
    bend: 0.3,
    k: 4,
  })
  b.soften(4, 0.55)
  for (let k = 0; k < 5; k++)
    b.line(b.walk(b.r() * 20, b.r() * 20, b.r() * 6.3, 1.1, 8, 0.8), 0.13, p.deep, 0.7, p.hi, 0.8)
  for (let k = 0; k < (p.scars ?? 3); k++) {
    const w = b.walk(b.r() * 20, b.r() * 20, 0.8 + k * 1.9, 1.4, 11, 0.35)
    b.line(w, 0.75, p.rust, 0.32).line(w, 0.26, p.rust, 0.6, p.hi, 0.6)
  }
  b.each(26, (x, y) =>
    b.stroke(x, y, b.span(1.2, 3.4), b.span(0.1, 0.22), dir + (b.r() - 0.5) * 0.5, p.hi, 0.45)
  )
  return b.soften(2, 0.35)
}

// Ledges: rows of short touches at one height, dark below, light on top
function ledges(b, n, p, top) {
  b.each(n, (x, y) => {
    const a = (b.r() - 0.5) * 0.24
    let X = x
    for (let k = 1 + floor(b.r() * 4); k--;) {
      const w = b.span(0.5, 2.2),
        h = b.span(0.12, 0.3)
      b.stroke(X, y - h * 0.7, w, h, a, p.dark ?? p.deep, 0.7).stroke(
        X,
        y + h * 0.25,
        w * 0.95,
        h * 0.85,
        a,
        top,
        b.span(0.55, 0.95)
      )
      X += w * b.span(0.6, 1.1)
      y += (b.r() - 0.5) * 0.35
    }
  })
}

// Walls: 16 m ---------------------------------------------------------------------
// Upright columns, broken at their own heights, light on one side, dark on the other. p: {base hi lo dark warm cap}
export function columns(p, seed) {
  const b = new Brush(16, 16, 512, 512, p.base, seed)
  b.sun = UP
  for (let i = 0; i < 8; i++)
    b.mist(b.r() * 16, b.r() * 16, b.span(2.5, 4.5), i & 1 ? p.warm : p.lo, 0.5, 0.5, PI / 2)
  b.chisel(
    p.rows ?? [
      [34, 6.5, 2.6],
      [60, 3.6, 1.3],
      [70, 1.7, 0.6],
    ],
    p,
    { turn: p.turn ?? 0.34, edge: p.edge ?? 0.13 }
  )
  b.each(120, (x, y) =>
    b.stroke(
      x,
      y,
      b.span(0.8, 2.8),
      b.span(0.08, 0.3),
      PI / 2 + (b.r() - 0.5) * 0.2,
      b.pick([p.hi, p.lo, p.base, p.warm]),
      b.span(0.2, 0.45)
    )
  )
  b.soften(2, 0.7)
  for (let k = 0; k < (p.clefts ?? 7); k++)
    b.line(
      b.walk(b.r() * 16, b.r() * 16, PI / 2 + (b.r() - 0.5) * 0.3, 0.7, b.pick([5, 7, 9]), 0.45),
      b.span(0.18, 0.36),
      p.dark,
      0.85,
      p.hi,
      0.45
    )
  ledges(b, p.breaks ?? 9, p, p.cap ?? p.hi)
  return b
}
// Layer on layer, each broken off at its own place, some of them pale. p: {base hi lo dark warm pale, icy: how many pale beds}
export function beds(p, seed) {
  const b = new Brush(16, 16, 512, 512, p.base, seed)
  b.sun = UP
  for (let j = 0; j < 7; j++) {
    const y = ((j + b.r() * 0.6) * 16) / 7,
      c = b.pick([p.hi, p.lo, p.warm, p.lo])
    b.line(
      Array.from({ length: 12 }, (_, i) => [(i * 16) / 11, y + (i % 11 ? (b.r() - 0.5) * 0.5 : 0)]),
      b.span(0.7, 1.9),
      c,
      0.55
    )
  }
  b.chisel(
    [
      [44, 6, 1.7],
      [70, 3.2, 0.9],
      [70, 1.5, 0.5],
    ],
    p,
    { a: 0, turn: 0.2, edge: 0.12 }
  )
  for (let j = 0; j < (p.icy ?? 2); j++) {
    let x = b.r() * 16
    const y = ((j + 0.2 + b.r() * 0.6) * 16) / (p.icy ?? 2)
    for (let k = 0; k < 7; k++) {
      const w = b.span(1, 2.8)
      b.stroke(x, y - 0.24 + (b.r() - 0.5) * 0.3, w, 0.36, 0, p.dark, 0.55).stroke(
        x,
        y + (b.r() - 0.5) * 0.3,
        w,
        b.span(0.3, 0.62),
        (b.r() - 0.5) * 0.1,
        p.pale,
        b.span(0.55, 0.9)
      )
      x += w * 0.9
    }
  }
  b.each(90, (x, y) =>
    b.stroke(
      x,
      y,
      b.span(0.8, 2.6),
      b.span(0.07, 0.24),
      (b.r() - 0.5) * 0.16,
      b.pick([p.hi, p.lo, p.base, p.warm]),
      b.span(0.2, 0.45)
    )
  )
  b.soften(2, 0.6)
  for (let k = 0; k < (p.clefts ?? 5); k++)
    b.line(
      b.walk(b.r() * 16, b.r() * 16, PI / 2 + (b.r() - 0.5) * 0.4, 0.6, b.pick([4, 6, 8]), 0.8),
      b.span(0.16, 0.34),
      p.dark,
      0.85,
      p.hi,
      0.45
    )
  ledges(b, p.breaks ?? 10, p, p.cap ?? p.hi)
  return b
}
// Lobes of lava that cooled under water, one bulging over the last. p: {base hi lo dark warm cap}
export function pillows(p, seed) {
  const b = new Brush(16, 16, 512, 512, p.dark, seed)
  b.sun = UP
  const oval = (x, y, a, c, t, f = 1, g = 0) =>
    Array.from({ length: 18 }, (_, i) => {
      const u = (i / 18) * 6.283,
        k = 1 + 0.07 * sin(u * 3 + t * 9),
        v = cos(u) * a * k * f,
        w = sin(u) * c * k * f + g
      return [x + v * cos(t) - w * sin(t), y + v * sin(t) + w * cos(t)]
    })
  b.each(62, (x, y) => {
    const a = b.span(1.1, 2.3),
      c = a * b.span(0.58, 0.8),
      t = (b.r() - 0.5) * 0.7,
      body = blend(blend(p.lo, p.base, b.r()), p.warm, b.r() > 0.7 ? 0.35 : 0)
    b.poly(oval(x + 0.1, y - 0.24, a, c, t, 1.06), p.dark, 0.85)
      .poly(oval(x, y, a, c, t), body)
      .poly(oval(x, y, a, c, t, 0.8, c * 0.16), blend(body, p.hi, 0.35), 0.8)
      .poly(oval(x, y, a, c, t, 0.5, c * 0.36), blend(body, p.hi, 0.75), 0.65)
    for (let k = 0; k < 4; k++)
      b.stroke(
        x + (b.r() - 0.5) * a,
        y - c * (0.1 + b.r() * 0.5),
        a * b.span(0.5, 1.2),
        b.span(0.08, 0.24),
        t + (b.r() - 0.5) * 0.5,
        k & 1 ? p.lo : p.dark,
        b.span(0.25, 0.5),
        -0.18
      )
  })
  b.each(20, (x, y) =>
    b.stroke(x, y, b.span(0.5, 1.5), b.span(0.12, 0.3), (b.r() - 0.5) * 0.8, p.cap, b.span(0.3, 0.6))
  )
  return b
}
// Sheets of ice leaning on each other. p: {base hi lo deep rust}
export function shards(p, seed) {
  const b = new Brush(16, 16, 512, 512, p.base, seed),
    c = { ...p, dark: p.deep }
  b.sun = UP
  for (let i = 0; i < 8; i++)
    b.mist(b.r() * 16, b.r() * 16, b.span(2.5, 5), i & 1 ? p.lo : p.deep, 0.5, 0.5, PI / 2)
  b.chisel(
    [
      [30, 7.5, 3.2],
      [44, 4.2, 1.6],
      [36, 2, 0.8],
    ],
    c,
    { a: PI / 2 - 0.22, turn: 0.42, edge: 0.13 }
  )
  b.each(120, (x, y) =>
    b.stroke(
      x,
      y,
      b.span(1, 3.6),
      b.span(0.08, 0.34),
      PI / 2 - 0.22 + (b.r() - 0.5) * 0.3,
      b.pick([p.hi, p.base, p.lo, p.lo]),
      b.span(0.2, 0.45)
    )
  )
  b.soften(2, 0.7)
  for (let k = 0; k < 5; k++)
    b.line(
      b.walk(b.r() * 16, b.r() * 16, PI / 2 + (b.r() - 0.5) * 0.8, 1, 7, 0.5),
      0.2,
      p.deep,
      0.75,
      p.hi,
      0.6
    )
  b.each(p.stains ?? 7, (x, y) =>
    b.stroke(
      x,
      y,
      b.span(1.6, 3.8),
      b.span(0.2, 0.5),
      PI / 2 + (b.r() - 0.5) * 0.1,
      p.rust,
      b.span(0.25, 0.45)
    )
  )
  ledges(b, 9, p, p.snow ?? p.hi)
  return b
}

// Hot ground: 9 m ---------------------------------------------------------------
// Plates of crust over what glows underneath. p: {crust hi lo glow:[outer .. core], wide}
export function molten(p, seed) {
  const g = p.glow,
    b = new Brush(9, 9, 512, 512, g[3], seed),
    wide = p.wide ?? 0.62
  const l = b.cells(p.n ?? 4, p.n ?? 4, { gap: 0, jitter: 1.05 }),
    d = b.drift(7),
    width = (c) => wide * (0.12 + 1.1 * near(d(c.x, c.y) + (c.a - 0.5) * 0.5, -0.35, 0.9) ** 1.6)
  const inset = (c, w) => {
    let q = c.p
    for (let i = 0; i < c.p.length; i++) {
      const u = c.p[i],
        v = c.p[(i + 1) % c.p.length],
        X = v[0] - u[0],
        Y = v[1] - u[1],
        n = Math.hypot(X, Y)
      if (n > 1e-4) q = cut(q, Y / n, -X / n, (Y / n) * u[0] - (X / n) * u[1] - w)
    }
    return q
  }
  // Where little crust would be left there is none: an open pool, its skin just starting to darken
  const size = (q) => {
      let s = 0
      for (let i = 0; i < q.length; i++) {
        const u = q[i],
          v = q[(i + 1) % q.length]
        s += u[0] * v[1] - v[0] * u[1]
      }
      return abs(s) / 2
    },
    open = new Set(l.filter((c) => size(inset(c, width(c))) < size(c.p) * 0.34))
  for (const c of open) {
    b.poly(b.rough(inset(c, width(c) * 0.2), 0.18, 0.3), g[2], 0.9)
    for (let k = 0; k < 9; k++)
      b.stroke(
        c.x + (b.r() - 0.5) * 1.3,
        c.y + (b.r() - 0.5) * 1.3,
        b.span(0.5, 1.5),
        b.span(0.1, 0.32),
        c.b * 3 + (b.r() - 0.5) * 0.6,
        g[k % 3 ? 1 : 3],
        b.span(0.35, 0.7),
        b.span(-0.25, 0.25)
      )
  }
  for (const [k, col] of [
    [0.16, g[2]],
    [0.42, g[1]],
    [0.72, g[0]],
  ])
    for (const c of l) {
      if (open.has(c)) continue
      const q = inset(c, width(c) * k)
      if (q.length > 2) b.poly(b.rough(q, width(c) * 0.3, 0.35), col, 0.94)
    }
  for (const c of l) {
    const q = inset(c, width(c))
    if (q.length < 3 || open.has(c)) continue
    const o = b.rough(q, 0.12, 0.3)
    b.poly(o, blend(p.lo, p.crust, 0.4 + c.a * 0.6)).bevel(q, blend(p.hi, g[0], 0.35), p.lo, 0.13, 0.7)
    for (let k = 0; k < 7; k++)
      b.stroke(
        c.x + (b.r() - 0.5) * 1.1,
        c.y + (b.r() - 0.5) * 1.1,
        b.span(0.5, 1.2),
        b.span(0.08, 0.24),
        c.b * 3 + (b.r() - 0.5) * 0.7,
        k & 1 ? p.hi : p.lo,
        b.span(0.25, 0.55),
        b.span(-0.2, 0.2)
      )
  }
  return b
}
// Old lava, one flow over the other, 32 m: each 1 to 3 m thick, its upper edge caught by the light, dark runs and drips
// under it, some split from top to bottom, one or two cooled into short columns. p: {base hi lo dark warm cold cap}
export function* flows(p, seed) {
  // in bites: surface.js asks for the next one
  const W = 32,
    b = new Brush(W, W, 1024, 1024, p.base, seed),
    L = []
  b.sun = UP
  let y = 0
  while (y < W - 1.6) {
    L.push({ y })
    y += b.span(1, 3.1)
  }
  const n = L.length,
    cols = [floor(n * 0.3), floor(n * 0.72)]
  L.forEach((l, i) => {
    // the upper edge of a flow: slow waves and lumps that close over the picture
    const w = [1, 2, 3, 5, 8, 13, 21, 37].map((k, j) => [
      k,
      [0.42, 0.34, 0.26, 0.17, 0.12, 0.085, 0.06, 0.035][j] * (0.4 + b.r()),
      b.r() * 6.28,
    ])
    l.at = (x) => l.y + w.reduce((s, [k, a, q]) => s + a * sin((x / W) * 6.2832 * k + q), 0)
    l.tone = blend(b.pick([p.base, p.lo, p.hi, p.base, p.cold, p.warm]), p.base, b.r() * 0.5)
  })
  const X = Array.from({ length: 129 }, (_, i) => i / 4),
    top = (i) => (i < 0 ? (x) => L[n - 1].at(x) - W : L[i].at)
  for (let i = n - 1; i >= 0; i--) {
    // from above down, so that each one lies on the shadow of its roof
    const l = L[i],
      lo = top(i - 1),
      h = (x) => l.at(x) - lo(x)
    const strip = (from, to, c, a) =>
      b.poly(
        [...X.map((x) => [x, lo(x) + h(x) * to]), ...X.map((x) => [x, lo(x) + h(x) * from]).reverse()],
        c,
        a
      )
    b.poly([...X.map((x) => [x, l.at(x)]), ...X.map((x) => [x, lo(x) - 0.4]).reverse()], l.tone)
    for (const f of [0.62, 0.45, 0.3, 0.17]) strip(-0.05, f, p.dark, 0.17)
    for (const f of [0.55, 0.72, 0.86]) strip(f, 1, p.hi, 0.13) // its face is round: light above, dark towards the foot
    for (let k = 0; k < 58; k++) {
      const x = b.r() * W,
        t = b.r(),
        y = lo(x) + h(x) * (0.06 + t * 0.84)
      b.stroke(
        x,
        y,
        b.span(0.7, 3.4),
        b.span(0.08, 0.36),
        ((l.at(x + 0.6) - l.at(x - 0.6)) / 1.2) * t + (b.r() - 0.5) * 0.3,
        t + (b.r() - 0.5) * 0.7 > 0.5 ? p.hi : b.r() < 0.6 ? p.lo : p.dark,
        b.span(0.18, 0.5),
        (b.r() - 0.5) * 0.4
      )
    }
  }
  yield
  b.soften(4, 0.6)
  yield
  L.forEach((l, i) => {
    const lo = top(i - 1)
    if (cols.includes(i)) {
      // columns: each its own shade, a light and a dark side
      let x = 0
      const xs = []
      while (x < W - 0.5) {
        xs.push(x)
        x += b.span(0.5, 1.05)
      }
      xs.forEach((x, k) => {
        const X = xs[k + 1] ?? W,
          y0 = lo(x) + 0.1,
          y1 = l.at(x) - b.span(0.12, 0.4),
          q = [
            [x + 0.04, y0],
            [X - 0.04, y0 + (b.r() - 0.5) * 0.1],
            [X - 0.04 - b.r() * 0.1, y1 + (b.r() - 0.5) * 0.16],
            [x + 0.04 + b.r() * 0.1, y1],
          ]
        b.poly(q, blend(l.tone, b.pick([p.hi, p.lo, p.cold]), b.span(0.1, 0.55)), 0.9).bevel(
          q,
          p.hi,
          p.dark,
          0.1,
          0.75
        )
        if (b.r() < 0.4) {
          const z = y0 + (y1 - y0) * b.span(0.3, 0.7)
          b.stroke((x + X) / 2, z, X - x, 0.09, (b.r() - 0.5) * 0.3, p.dark, 0.8)
        }
      })
    } else if (b.r() < 0.75)
      for (let k = 2 + floor(b.r() * 4); k--;) {
        // cracks through this flow only
        let x = b.r() * W,
          y = l.at(x) - 0.05
        const e = [[x, y]],
          h = l.at(x) - lo(x),
          m = 5
        for (let j = 0; j < m; j++) e.push([(x += (b.r() - 0.5) * 0.34), (y -= h / m)])
        b.line(e, b.span(0.1, 0.22), p.dark, 0.9, p.hi, 0.4)
      }
    for (let x = 0; x < W;) {
      // the shadow of the roof above the edge, then the lit edge itself, along every lump of it
      const w = b.span(2.4, 6),
        e = Array.from({ length: Math.ceil(w / 0.28) + 1 }, (_, k) => [
          x + k * 0.28,
          l.at(x + k * 0.28) + (b.r() - 0.5) * 0.05,
        ])
      b.line(shift(e, 0, 0.12), b.span(0.2, 0.42), p.dark, 0.92).line(
        shift(e, 0, -0.07),
        b.span(0.1, 0.22),
        b.r() < 0.35 ? p.cap : p.hi,
        b.span(0.65, 1)
      )
      x += w * b.span(0.82, 1)
    }
    for (let k = 9 + floor(b.r() * 7); k--;) {
      // it ran over the edge and froze there: a dark run, a light drop at its side
      const x = b.r() * W,
        h = l.at(x) - lo(x),
        d = h * b.span(0.25, 0.7),
        w = b.span(0.09, 0.24)
      b.stroke(x + w * 0.6, l.at(x) - d * 0.5 - 0.1, d, w * 1.5, PI / 2, p.dark, b.span(0.4, 0.75)).stroke(
        x,
        l.at(x) - d * 0.5 + 0.04,
        d * 0.9,
        w,
        PI / 2,
        blend(l.tone, p.hi, b.span(0.3, 0.8)),
        0.8
      )
    }
  })
  yield
  b.soften(2, 0.35)
  yield
  b.each(900, (x, y) =>
    b.pebble(x, y, b.span(0.03, 0.12), { rock: p.base, hi: p.hi, lo: p.lo, dark: p.dark })
  ) // blisters
  return b
}
// The flank of a small moon, 32 m: craters of three sizes, faint beds between them, pale dust in the hollows. p: as regolith, and dust
export function flank(p, seed) {
  const W = 32,
    b = new Brush(W, W, 1024, 1024, p.base, seed),
    d = b.drift(seed % 67),
    wave = b.drift(seed % 31, 1, 1),
    q = { ...p, floor: p.dust }
  b.sun = UP
  for (let i = 0; i < 14; i++)
    b.mist(b.r() * W, b.r() * W, b.span(3, 7), i % 3 ? p.lo : p.hi, 0.42, 0.55, 0.15)
  b.each(520, (x, y) =>
    b.stroke(
      x,
      y,
      b.span(1, 2.8),
      b.span(0.4, 1.1),
      b.r() * 3.14,
      d(x, y) + (b.r() - 0.5) > 0 ? p.hi : p.lo,
      b.span(0.1, 0.24),
      (b.r() - 0.5) * 0.6
    )
  ) // blotches without a direction: old dust, not wood
  for (let j = 0; j < 7; j++) {
    const y = ((j + b.r() * 0.7) * W) / 7,
      c = j & 1 ? p.lo : p.hi
    for (let x = 0; x < W;) {
      const w = b.span(3, 7)
      if (b.r() < 0.6)
        b.stroke(
          x + w / 2,
          y + wave(x, y) * 1.6,
          w,
          b.span(0.7, 1.7),
          (b.r() - 0.5) * 0.3,
          c,
          b.span(0.16, 0.32),
          (b.r() - 0.5) * 0.7
        )
      x += w * 0.8
    }
  } // faint beds
  b.soften(8, 0.7)
  for (let j = 0; j < 5; j++) {
    const y = ((j + b.r() * 0.8) * W) / 5
    for (let x = 0; x < W;) {
      const w = b.span(0.9, 2.6)
      if (b.r() < 0.3) {
        const z = y + wave(x, y) * 1.6
        b.stroke(
          x + w / 2,
          z - 0.1,
          w,
          b.span(0.08, 0.2),
          (b.r() - 0.5) * 0.35,
          p.stone.dark,
          0.42,
          (b.r() - 0.5) * 0.3
        ).stroke(
          x + w / 2,
          z + 0.05,
          w * 0.9,
          b.span(0.05, 0.12),
          (b.r() - 0.5) * 0.35,
          p.pale,
          0.4,
          (b.r() - 0.5) * 0.3
        )
      }
      x += w
    }
  }
  const [X, Y] = b.sun,
    a0 = Math.atan2(Y, X)
  for (const [r, n] of p.craters) {
    b.each(n, (x, y) => {
      const R = r * b.span(0.72, 1.35),
        k = b.r() < 0.5 ? (p.fresh ?? 0.6) * b.span(0.6, 1) : 0.12
      crater(b, x, y, R, q, k)
      if (r < 1) return
      for (let i = 0; i < R * 16; i++) {
        const a = b.r() * 6.283,
          s = cos(a - a0),
          e = R * b.span(0.62, 0.94),
          l = R * b.span(0.14, 0.34)
        b.stroke(
          x + cos(a) * e,
          y + sin(a) * e * 0.93,
          l,
          R * b.span(0.03, 0.09),
          a,
          s > 0 ? (b.r() < 0.6 ? p.stone.dark : p.lo) : b.r() < 0.6 ? p.hi : p.base,
          b.span(0.25, 0.6)
        )
      } // rock slid down the wall
      for (let i = 0; i < R * 9; i++) {
        const a = b.r() * 6.283,
          e = R * b.span(1.02, 1.5)
        b.stroke(
          x + cos(a) * e,
          y + sin(a) * e * 0.93,
          R * b.span(0.12, 0.4),
          R * b.span(0.05, 0.14),
          a + (b.r() - 0.5) * 0.8,
          b.r() < 0.5 ? p.hi : p.lo,
          b.span(0.2, 0.45)
        )
      } // and thrown out over the rim
      for (let i = 0; i < R * 7; i++) {
        const a = b.r() * 6.283,
          e = R * b.span(0.1, 0.6)
        b.pebble(x + cos(a) * e, y + sin(a) * e * 0.8, b.span(0.05, 0.15), p.stone)
      }
    })
    if (r >= 1) b.soften(2, 0.65)
  }
  b.each(300, (x, y) => {
    if (d(x, y) > -0.2) b.pebble(x, y, b.span(0.05, 0.16), p.stone)
  })
  return groups(
    b,
    6,
    p.stone,
    [
      [0.35, 0.75],
      [0.16, 0.34],
      [0.07, 0.14],
    ],
    { many: 7, reach: 2.2 }
  )
}
