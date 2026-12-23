// The six karts of the game as things: a body, an engine and a driver each, that you know as a black shape at 60 m.
//
// Axes: +z is the nose, y=0 the road, metres. The hubs sit at x +-1.31, z +-1.334 on every kart, because the
// physics, the dust and the skid marks know them there. Everything else is a kart's own: tyres, seat, engines.
//   kits[id]          data: colours, tyres {R,w}, seat, where flames and lamps are
//   build(id,fine)    the filled Kit. fine: the kart you drive and the garage. The rivals carry fewer corners
import * as T from 'three'
import { TAU, random, clamp, lerp } from './mesh.js'
import {
  Kit,
  M,
  mat,
  stain,
  V,
  round,
  facet,
  cells,
  foil,
  plane,
  sides,
  sin,
  cos,
  abs,
  X,
} from './kartforge.js'

// seat: hip [y,z], lean of the back (+ forward), length of it, shoulders, wheel [y,z] and its tilt, size of the helmet
// soft: how much the body moves on its springs, 1 is a normal kart.
// fit: tail and nose drawn in from z 1.95 on, by this factor: in the rules every kart is a box of 5.0 by 3.3 m (rivals.js), and nothing may stand out further than a hand's width
// exits: [x,y,z,radius,flattening] of every flame. lamps: brake lights. heads: head lamps
const both = (x, ...a) => [
  [-x, ...a],
  [x, ...a],
]
export const kits = [
  {
    name: 'KESTREL',
    tow: [0, 0.62, -2.2],
    num: '07',
    fit: [0.98, 0.82],
    soft: 0.85,
    a: 0xf5460c,
    b: 0xe9e0cc,
    lid: 'swift',
    grime: 1,
    lacquer: 0.85,
    suit: 0xb7b1a4,
    visor: 0xffb040,
    front: { R: 0.54, w: 0.27 },
    rear: { R: 0.59, w: 0.33 },
    seat: { hip: [0.74, -0.02], lean: -0.2, len: 0.88, wide: 1, wheel: [1.22, 0.6], tilt: -0.42, head: 1.18 },
    exits: both(0.57, 1.2, -2.52, 0.45, 1),
    lamps: both(0.84, 0.62, -2.2),
    heads: both(0.37, 0.655, 2.25),
  },
  {
    name: 'VANTAGE',
    tow: [0, 0.44, -2.64],
    num: '22',
    fit: [0.75, 1],
    soft: 0.5,
    a: 0x0b68bb,
    b: 0xd9dbda,
    lid: 'crest',
    grime: 1.1,
    lacquer: 1.0,
    suit: 0x1d3f78,
    visor: 0xff8440,
    front: { R: 0.51, w: 0.2 },
    rear: { R: 0.53, w: 0.24 },
    steer: 0.3,
    seat: {
      hip: [0.42, -0.02],
      lean: -0.45,
      len: 0.84,
      wide: 0.95,
      wheel: [0.98, 0.56],
      tilt: -0.5,
      head: 1.14,
    },
    exits: [...both(0.3, 0.68, -2.72, 0.155, 1), ...both(0.66, 0.68, -2.72, 0.155, 1)],
    lamps: [...both(1.25, 0.7, -2.7), [0, 0.965, -2.7]],
    heads: both(1.22, 0.66, 2.46),
  },
  {
    name: 'DRAYMAN',
    tow: [0, 0.55, -2.42],
    num: '41',
    fit: [1, 0.84],
    soft: 1.25,
    a: 0xe2a010,
    b: 0x222326,
    lid: 'brim',
    grime: 1,
    lacquer: 0.6,
    suit: 0x3a3a3b,
    visor: 0x7fb0ff,
    front: { R: 0.56, w: 0.27 },
    rear: { R: 0.6, w: 0.17, twin: 0.19 },
    seat: {
      hip: [0.8, -0.12],
      lean: -0.03,
      len: 0.92,
      wide: 1.22,
      wheel: [1.4, 0.44],
      tilt: -0.95,
      head: 1.14,
      rest: -1,
    },
    exits: both(0.5, 0.64, -2.52, 0.3, 0.58),
    lamps: both(0.86, 0.92, -2.16),
    heads: both(0.84, 1.02, 2.3),
  },
  {
    name: 'MANTIS',
    tow: [0, 1.15, -1.9],
    num: '88',
    fit: [1, 0.7],
    soft: 1.35,
    a: 0x086a49,
    b: 0x2b3035,
    lid: 'tail',
    wall: 0x77786f,
    grime: 1.15,
    lacquer: 0.75,
    suit: 0xa9b0a6,
    visor: 0xffc040,
    front: { R: 0.54, w: 0.22 },
    rear: { R: 0.59, w: 0.29 },
    seat: {
      hip: [1.04, -0.52],
      lean: 0.8,
      len: 0.82,
      wide: 0.92,
      wheel: [1.16, 0.72],
      tilt: -0.2,
      head: 1.14,
      ride: 1,
    },
    exits: both(0.86, 1.6, -2.26, 0.25, 1),
    lamps: [[0, 1.62, -2.44]],
    heads: both(0.2, 0.92, 2.12),
  },
  {
    name: 'CORSAIR',
    tow: [0, 0.44, -2.35],
    num: '13',
    soft: 1,
    a: 0xb01230,
    b: 0x1d1e21,
    lid: 'stripe',
    grime: 0.6,
    lacquer: 1.25,
    suit: 0x26262b,
    visor: 0xb4d4ee,
    front: { R: 0.43, w: 0.17 },
    rear: { R: 0.67, w: 0.38 },
    seat: {
      hip: [0.58, -0.74],
      lean: -0.34,
      len: 0.86,
      wide: 1.06,
      wheel: [1.1, -0.1],
      tilt: -0.6,
      head: 1.18,
    },
    exits: [[0, 0.74, -2.62, 0.43, 1]],
    lamps: both(0.34, 1.12, -2.2),
    heads: both(0.52, 0.86, 2.12),
  },
  {
    name: 'HALCYON',
    tow: [0, 0.5, -2.2],
    num: '56',
    soft: 1.1,
    wall: 0xe6e2d6,
    a: 0x1d0b43,
    b: 0x8b909a,
    metal: 1,
    lid: 'bubble',
    grime: 0.45,
    lacquer: 1.3,
    suit: 0xc9c6d6,
    visor: 0x58dcff,
    front: { R: 0.54, w: 0.21 },
    rear: { R: 0.59, w: 0.25 },
    seat: {
      hip: [0.64, -0.12],
      lean: -0.14,
      len: 0.8,
      wide: 0.9,
      wheel: [1.08, 0.46],
      tilt: -0.5,
      head: 1.1,
    },
    exits: [
      [0, 1.6, -2.36, 0.19, 1],
      [-0.23, 1.2, -2.36, 0.19, 1],
      [0.23, 1.2, -2.36, 0.19, 1],
    ],
    lamps: [
      [0, 2.46, -2.5],
      [-0.98, 1.46, -2.5],
      [0.98, 1.46, -2.5],
    ],
    heads: [[0, 0.78, 2.5]],
  },
]
export const HUBS = [
  [-1, -1.334],
  [1, -1.334],
  [-1, 1.334],
  [1, 1.334],
] // side, z. Index matches travel in the shader

// ---- Tools ----
// A smooth curve through rows of numbers, n steps between two of them
const curve = (rows, n) => {
  const out = [],
    at = (i) => rows[clamp(i, 0, rows.length - 1)]
  for (let j = 0; j < rows.length - 1; j++)
    for (let k = 0; k < n; k++) {
      const t = k / n,
        [p, a, b, q] = [at(j - 1), at(j), at(j + 1), at(j + 2)]
      out.push(
        a.map(
          (x, i) =>
            x +
            0.5 *
              t *
              (b[i] - p[i] + t * (2 * p[i] - 5 * x + 4 * b[i] - q[i] + t * (3 * (x - b[i]) + q[i] - p[i])))
        )
      )
    }
  out.push(rows.at(-1))
  return out
}
// A body along z through rows of [z, half width, bottom, top, squareness, x]. m(a,z) gets the place on the
// section in turns: 0 the right flank, .25 the top, .5 the left flank, .75 the belly
function skin(b, m, rows, K, n = 1, o = {}) {
  rows = curve(
    rows.map((r) => [r[0], r[1], r[2], r[3], r[4] ?? 2.5, r[5] ?? 0]),
    n
  )
  b.sheet(
    typeof m === 'function' ? (i, j) => m(((i + 1) / K) % 1, (rows[j][0] + rows[j + 1][0]) / 2) : m,
    K,
    rows.length - 1,
    (i, j) => {
      const [z, w, lo, hi, e, x] = rows[j],
        a = ((i + 0.5) / K) * TAU,
        f = (q) => Math.sign(q) * abs(q) ** (2 / e)
      return [x + f(cos(a)) * w, lerp(lo, hi, f(sin(a)) * 0.5 + 0.5), z]
    },
    { crease: 0.45, cap: M.matte, ...o }
  )
}
// Sheet metal: a box along z with bevelled edges, rows of [z, half width, bottom, top, x]. m(face,z): r t l b, or c for the bevels
// The bands beside the bevels only carry worn paint, so a rival goes without
const PLAIN = ['r', 'c', 't', 'c', 'l', 'c', 'b', 'c'],
  FACE = ['r', 'c', 'c', 't', 't', 'c', 'c', 'l', 'l', 'c', 'c', 'b', 'b', 'c', 'c', 'r']
function slab(b, m, rows, q = 0.04, o = {}) {
  const w = 0.14,
    R = [],
    one = (z, h, lo, hi, x, k, band) => (b.plain && band) || R.push([z, h - k, lo + k, hi - k, x])
  rows.forEach(([z, h, lo, hi, x = 0], j) => {
    const d = j ? -1 : 1
    if (j === 0) {
      one(z, h, lo, hi, x, q)
      one(z - q, h, lo, hi, x, 0)
      one(z - w, h, lo, hi, x, 0, 1)
    } else if (j === rows.length - 1) {
      one(z + w, h, lo, hi, x, 0, 1)
      one(z + q, h, lo, hi, x, 0)
      one(z, h, lo, hi, x, q)
    } else one(z, h, lo, hi, x, 0)
  })
  if (b.plain)
    return b.sheet(
      typeof m === 'function' ? (i, j) => m(PLAIN[i], (R[j][0] + R[j + 1][0]) / 2) : m,
      8,
      R.length - 1,
      (i, j) => {
        const [z, h, lo, hi, x] = R[j],
          p = [
            [h, lo + q],
            [h, hi - q],
            [h - q, hi],
            [q - h, hi],
            [-h, hi - q],
            [-h, lo + q],
            [q - h, lo],
            [h - q, lo],
          ][i]
        return [x + p[0], p[1], z]
      },
      { crease: 0.55, cap: typeof m === 'function' ? m('c', rows[0][0]) : m, ...o }
    )
  b.sheet(
    typeof m === 'function' ? (i, j) => m(FACE[(i + 1) % 16], (R[j][0] + R[j + 1][0]) / 2) : m,
    16,
    R.length - 1,
    (i, j) => {
      const [z, h, lo, hi, x] = R[j],
        g = Math.min(w, h * 0.6),
        v = Math.min(w, (hi - lo) * 0.3)
      const p = [
        [h, lo + v],
        [h, hi - v],
        [h, hi - q],
        [h - q, hi],
        [h - g, hi],
        [g - h, hi],
        [q - h, hi],
        [-h, hi - q],
        [-h, hi - v],
        [-h, lo + v],
        [-h, lo + q],
        [q - h, lo],
        [g - h, lo],
        [h - g, lo],
        [h - q, lo],
        [h, lo + q],
      ][i]
      return [x + p[0], p[1], z]
    },
    { crease: 0.55, cap: typeof m === 'function' ? m('c', rows[0][0]) : m, ...o }
  )
}
// Rivets from one point to another, each a small dome that faces along d. A rival is never close enough for them
const rivets = (b, m, p, q, n, d, r = 0.024) =>
  b.plain ||
  b.fine(() => {
    const D = V(...d),
      A = V(d[1], d[2], d[0]),
      B = D.clone().cross(A),
      w = V()
    for (let j = 0; j < n; j++) {
      const c = V(...p.map((x, i) => lerp(x, q[i], n > 1 ? j / (n - 1) : 0.5))),
        put = (o, h, nn) => b.put(m, w.copy(c).add(o).addScaledVector(D, h).applyMatrix4(b.base), nn)
      const tip = put(V(), r * 0.7, D),
        ring = Array.from({ length: 5 }, (_, k) => {
          const o = A.clone()
            .multiplyScalar(cos((k * TAU) / 5) * r)
            .addScaledVector(B, sin((k * TAU) / 5) * r)
          return put(o, -0.004, o.clone().normalize().add(D).normalize())
        })
      for (let k = 0; k < 5; k++) b.tri(tip, ring[k], ring[(k + 1) % 5])
    }
  })
const top = (a) => abs(a - 0.25),
  low = (a) => a > 0.62 && a < 0.88
// A wing blade along points of [x,y,z of the leading edge,chord], thick across its own direction
const SEC = [
  [0, 0],
  [0.22, 0.5],
  [0.65, 0.45],
  [1, 0.1],
  [1, -0.1],
  [0.65, -0.45],
  [0.22, -0.5],
]
// pitch turns its broad side back and up, towards the chase camera. thin: how much thinner it is at the end
const FIN = [
  [0, 0],
  [0.09, 0.5],
  [0.68, 0.5],
  [1, 0.14],
  [1, -0.14],
  [0.68, -0.5],
  [0.09, -0.5],
]
function blade(b, m, pts, t0 = 0.07, n = 3, { pitch = 0, thin = 0, sec = SEC, ...o } = {}) {
  const P = curve(pts, n),
    N = P.length - 1,
    cp = cos(pitch),
    sp = sin(pitch)
  b.sheet(
    typeof m === 'function' ? (i, j) => m(i, j / N) : m,
    sec.length,
    N,
    (i, j) => {
      const t = t0 * (1 - (thin * j) / N),
        [x, y, z, c] = P[j],
        p = P[Math.max(0, j - 1)],
        q = P[Math.min(N, j + 1)],
        l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
        [u, h] = sec[i]
      const g = (q[0] < p[0] ? -1 : 1) / l,
        nx = -(q[1] - p[1]) * g,
        ny = (q[0] - p[0]) * g,
        up = h * t * cp - u * c * sp
      return [x + nx * up, y + ny * up, z - u * c * cp - h * t * sp]
    },
    { crease: 0.5, cap: typeof m === 'function' ? m(0, 1) : m, ...o }
  )
}
// A mudguard: an arc round a hub, angles from the nose upwards
function guard(b, m, x0, x1, cy, cz, R, a0, a1, N, t = 0.06) {
  const S = [
    [x0, 0],
    [x0, t * 0.6],
    [lerp(x0, x1, 0.14), t],
    [lerp(x0, x1, 0.86), t],
    [x1, t * 0.6],
    [x1, 0],
  ]
  b.sheet(
    m,
    6,
    N,
    (i, j) => {
      const a = lerp(a0, a1, j / N),
        r = R + S[i][1]
      return [S[i][0], cy + sin(a) * r, cz + cos(a) * r]
    },
    { crease: 0.6, cap: typeof m === 'function' ? m(0, 0) : m }
  )
}
// A mark on any face: its middle, which way is right and up for whoever reads it, and its size
// nx, ny: cut into a net and laid onto the paint below it, for bent panels
function stamp(b, m, cell, c, r, u, w, h, nx = 1, ny = 1) {
  const at = (p, q) => c.map((x, i) => x + (r[i] * p * w) / 2 + (u[i] * q * h) / 2)
  if (nx === 1 && ny === 1) return b.decal(m, cell, at(-1, 1), at(1, 1), at(1, -1), at(-1, -1))
  const N = V(...r)
      .cross(V(...u))
      .normalize()
      .transformDirection(b.base),
    D = N.clone().negate(),
    ray = new T.Ray(),
    A = V(),
    B = V(),
    C = V(),
    hit = V(),
    w3 = V(),
    x = b.xyz,
    near = [],
    mid = V(...c).applyMatrix4(b.base),
    R = Math.hypot(w, h) / 2 + 0.5
  const P = (o, i) => o.set(x[i * 3], x[i * 3 + 1], x[i * 3 + 2])
  for (let t = 0; t < b.index.length; t += 3) {
    const i = b.index[t]
    if (b.surf[i * 4 + 3] === 1 && P(A, i).distanceTo(mid) < R + 0.8) near.push(t)
  }
  const ink = { ...m, glow: m.c.g > 0.35 ? 5 : 4 },
    id = [],
    on = []
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const p = V(...at((i / nx) * 2 - 1, 1 - (j / ny) * 2)).applyMatrix4(b.base)
      ray.set(p.clone().addScaledVector(N, 0.35), D)
      let best = 0.7,
        q = p.clone(),
        nn = N.clone(),
        under = null
      for (const t of near) {
        const [e, f, g] = [b.index[t], b.index[t + 1], b.index[t + 2]]
        P(A, e)
        P(B, f)
        P(C, g)
        if (!ray.intersectTriangle(A, B, C, false, hit)) continue
        const d = hit.distanceTo(ray.origin)
        if (d >= best) continue
        best = d
        q.copy(hit)
        T.Triangle.getBarycoord(hit, A, B, C, w3)
        under = [e, f, g, w3.x, w3.y, w3.z]
        const k = b.norm
        nn.fromArray(
          [0, 1, 2].map((a) => k[e * 3 + a] * w3.x + k[f * 3 + a] * w3.y + k[g * 3 + a] * w3.z)
        ).normalize()
        if (nn.dot(N) < 0) nn.negate()
      }
      id.push(
        b.put(ink, q.addScaledVector(N, 0.013), nn, undefined, [
          (cell[0] + (cell[2] * i) / nx) / 512,
          1 - (cell[1] + (cell[3] * j) / ny) / 512,
        ])
      )
      on.push(under)
      if (under) (b.lay ??= []).push([id.at(-1), ...under]) // colour, shade and wear come from the paint it lies on
    }
  b.fine(() => {
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i
        if (!on[a] || !on[a + 1] || !on[a + nx + 1] || !on[a + nx + 2]) continue
        b.tri(id[a], id[a + 1], id[a + nx + 2])
        b.tri(id[a], id[a + nx + 2], id[a + nx + 1])
      }
  })
}
const BACK = [-1, 0, 0],
  UP = [0, 1, 0]
// For the left side, where a mark is read from tail to nose: turn it round, so that it still begins at the nose
const turned = (c, i) => (i > 0 ? c : [c[0] + c[2], c[1], -c[2], c[3]])
const flank = (b, i, m, cell, x, y, z, w, h) => stamp(b, m, cell, [i * x, y, z], [0, 0, -i], UP, w, h, 6, 2)
// Along z from high to low, turned to stand up: for chimneys, drums and lamps
const upright = (b, p, r, fn) => b.at(p, [-X + r[0], r[1], r[2]], fn)
const lampOn = (b, i, x, y, z, r, fine, m = M.steel) =>
  b.at([i * x, y, z], [0, 0, 0], () => {
    b.lathe(
      (j) => (j === 0 ? M.lamp : j === 1 ? m : M.matte),
      [
        [0, 0.02],
        [r * 0.8, 0.02],
        [r, 0.05],
        [r, -0.04],
        [r * 0.55, -0.18],
        [0, -0.2],
      ],
      fine ? 16 : 9
    )
  })

// ---- Wheels: woven alloy tyres, for ground with no air. The shader cuts the tread ----
function wheel(b, side, kit, id, P, fine, rear) {
  const { R, w, twin = 0 } = rear ? kit.rear : kit.front,
    K = fine ? 30 : 18,
    q = id === 4 ? (rear ? 0.4 : 0.27) : R - 0.155
  const tyre = (z0, out) => {
    const tread = [
      [q, w * 0.86],
      [q + 0.07, w],
      [R - 0.05, w],
      [R - 0.012, w * 0.8],
      [R + 0.004, 0],
      [R - 0.012, -w * 0.8],
      [R - 0.05, -w],
      [q, -w * 0.95],
    ]
    // u runs round the tyre. v is 0 at the outer bead, .25 to .75 over the tread, 1 at the inner bead
    const at = tread.map(([r, z]) =>
      r > R - 0.045
        ? 0.5 - (0.25 * z) / (w * 0.8)
        : z > 0
          ? (0.22 * (r - q)) / (R - q - 0.05)
          : 1 - (0.22 * (r - q)) / (R - q - 0.05)
    )
    b.lathe(
      M.rubber,
      tread.map(([r, z]) => [r, z + z0]),
      K,
      { crease: 0.5, uv: (u, j) => [u, at[j]] }
    )
    // Blocks that stand off the tyres, seen in their outline
    if ((id === 2 || id === 0 || id === 3) && fine)
      b.fine(() => {
        for (let j = 0; j < 18; j++)
          for (const s of sides) {
            const g = ((j + (s > 0 ? 0 : 0.5)) / 18) * TAU
            b.sheet(
              M.lug,
              3,
              1,
              (i, k) => {
                const [e, y] = [
                    [R - 0.02, -0.058],
                    [R + 0.028, -0.042],
                    [R + 0.028, 0.042],
                    [R - 0.02, 0.058],
                  ][i],
                  t = g + y / R + k * 0.12
                return [e * cos(t), e * sin(t), z0 + s * (0.01 + k * w * 0.92)]
              },
              { loop: false, crease: 0.9, flip: s }
            )
          }
      })
    if (!out)
      b.lathe(
        M.matte,
        [
          [q, z0 + w * 0.86],
          [0, z0 + w * 0.6],
        ],
        10,
        { flip: 1 }
      )
    b.lathe(
      M.matte,
      [
        [0, z0 - w * 0.7],
        [q, z0 - w * 0.8],
      ],
      10,
      { flip: 1 }
    )
  }
  b.at([0, 0, 0], [0, side * X, 0], () => {
    // local +z now points outboard
    if (twin) {
      tyre(-twin, false)
      tyre(twin, true)
    } else tyre(0, true)
    const z = twin + w * 0.86,
      face = { flip: 1 },
      N = fine ? 26 : 14 // the faces run inward, so their outside is on the other hand
    if (id === 5) {
      // one polished disc, a ring in team colour
      b.lathe(
        (j) => [M.silver, P.B, P.A, P.B, M.silver][j],
        [
          [q, z],
          [q - 0.02, z + 0.03],
          [q * 0.72, z + 0.075],
          [q * 0.5, z + 0.085],
          [q * 0.18, z + 0.1],
          [0, z + 0.13],
        ],
        N,
        { ...face, crease: 0.35 }
      )
      return
    }
    if (id === 1) {
      // a flat cover with cooling slots
      b.lathe(
        (j) => (j < 1 ? P.B : P.A),
        [
          [q, z],
          [q - 0.05, z + 0.03],
          [0, z + 0.05],
        ],
        N,
        face
      )
      return
    }
    const deep = id === 4 ? (rear ? 0.3 : 0.1) : id === 2 ? (rear ? 0.24 : 0.05) : rear ? 0.17 : 0.1,
      lip = [M.steel, 0, P.A, M.iron, M.silver][id] || P.A
    b.lathe(
      (j) => (j < 2 ? (id ? lip : P.A) : j < 3 ? M.iron : M.matte),
      [
        [q + 0.005, z + 0.02],
        [q - 0.018, z + 0.035],
        [q - 0.045, z + 0.01],
        [q - 0.07, z - deep],
        [0, z - deep - 0.04],
      ],
      N,
      face
    )
    const arm = (n, m, r0, r1, w0, w1, h0, h1, twist = 0) => {
      for (let j = 0; j < n; j++)
        b.at([0, 0, 0], [0, 0, ((j + 0.5) * TAU) / n], () =>
          b.sheet(
            m,
            4,
            fine ? 3 : 2,
            (i, s) => {
              const k = fine ? s / 3 : s / 2,
                r = lerp(r0, r1, k),
                h = lerp(w0, w1, k),
                d = lerp(h0, h1, k * k),
                e = (i === 0 || i === 3 ? -1 : 1) * h,
                t = twist * k * k
              return [r * cos(t) - e * sin(t), r * sin(t) + e * cos(t), d - (i < 2 ? 0 : 0.06)]
            },
            { crease: 0.9 }
          )
        )
    }
    const c = z - deep
    if (id === 0) arm(7, M.dull, 0.07, q - 0.02, 0.055, 0.04, c + 0.09, z)
    if (id === 2) arm(6, P.A, 0.1, q - 0.03, 0.105, 0.085, c + 0.05, c + 0.1)
    if (id === 3) arm(3, M.dull, 0.05, q - 0.02, 0.09, 0.05, c + 0.1, z, 0.75)
    if (id === 4) arm(5, M.silver, 0.06, q - 0.02, 0.085, 0.045, c + 0.07, c + 0.1)
    b.lathe(
      (j) => (j < 2 || id === 3 ? M.steel : P.A),
      [
        [0.13, c],
        [0.12, c + 0.09],
        [0.075, c + 0.13],
        [0, c + 0.13],
      ],
      fine ? 14 : 8,
      face
    )
    if (id === 2)
      for (let j = 0; j < 8; j++)
        b.fine(() =>
          b.at([0, 0, 0], [0, 0, (j * TAU) / 8], () =>
            b.box(M.steel, [0.17, 0, c + 0.09], [0.045, 0.045, 0.06])
          )
        )
  })
}

// ---- Drivers: pressure race suit, collar ring, harness, hoses and backpack, each in a posture of their own ----
function pilot(b, kit, P, fine) {
  const s = kit.seat,
    suit = mat(kit.suit, 0.1),
    L = s.len / 0.9,
    W = s.wide,
    [hy, hz] = s.hip
  const up = V(0, cos(s.lean), sin(s.lean)),
    neck = V(0, hy, hz).addScaledVector(up, s.len)
  const head = neck.clone().add(V(0, 0.265 * s.head, 0.03 + 0.05 * sin(s.lean)))
  const K = fine ? 16 : 10,
    H = fine ? 9 : 6,
    out = {
      hip: [0, hy + 0.08, hz],
      neck: neck.toArray(),
      head: head.toArray(),
      column: [0, ...s.wheel],
      tilt: s.tilt,
    }
  const local = (x, y, z) =>
    V(x, hy, hz)
      .addScaledVector(up, y)
      .add(V(0, -up.z * z, up.y * z))
  b.bone(2, 0, () =>
    b.at([0, hy, hz], [s.lean, 0, 0], () => {
      const rows = [
          [0, 0.27, 0.21],
          [0.2, 0.29, 0.2],
          [0.4, 0.34, 0.215],
          [0.56, 0.385, 0.225],
          [0.68, 0.4, 0.21],
          [0.77, 0.33, 0.18],
          [0.83, 0.2, 0.15],
          [0.9, 0.16, 0.14],
        ],
        q = round(K, 2.3)
      b.sheet(
        (i, j) => (j > 3 && j < 6 ? P.yoke : abs(q[i][0]) > 0.86 && j < 4 ? M.seam : suit),
        K,
        rows.length - 1,
        (i, j) => [q[i][0] * rows[j][1] * W, rows[j][0] * L, (q[i][1] * 2 - 1) * rows[j][2]]
      )
      b.ring(M.steel, [0, 0.87 * L, 0], 0.215, 0.035, [X, 0, 0], fine ? 18 : 10)
      for (const i of sides)
        b.belt(
          M.strap,
          [
            [0.2, 0.62, -0.29],
            [0.215, 0.78, -0.18],
            [0.215, 0.815, -0.04],
            [0.19, 0.755, 0.13],
            [0.15, 0.61, 0.21],
            [0.09, 0.38, 0.215],
            [0.03, 0.23, 0.2],
          ].map(([x, y, z]) => [i * x * W, y * L, z]),
          0.095
        )
      b.tube(M.steel, [0, 0.24 * L, 0.215], 0.06, 0.06, 0.03, [X, 0, 0], 8)
      // Life support: off-white shell, dark radiator back, two ribbed hoses to the helmet
      b.at([0, 0.46 * L, -0.36], [0, 0, 0], () => {
        b.loft(
          (i, j) => (i > 0 && i < 5 ? P.B : M.matte),
          [
            [-0.15, 0.2, -0.24, 0.24],
            [-0.13, 0.27, -0.29, 0.28],
            [0.06, 0.28, -0.3, 0.29],
            [0.1, 0.25, -0.28, 0.27],
          ],
          facet,
          { cap: M.matte, seams: [1] }
        )
        for (let j = 0; j < 3; j++) b.box(M.iron, [0, -0.15 + j * 0.1, -0.16], [0.32, 0.05, 0.03])
        b.decal(
          M.matte,
          cells.hazard,
          [0.14, 0.24, -0.152],
          [-0.14, 0.24, -0.152],
          [-0.14, 0.17, -0.152],
          [0.14, 0.17, -0.152]
        )
      })
      for (const i of sides)
        b.pipe(
          M.seam,
          [
            [i * 0.17, 0.68 * L, -0.42],
            [i * 0.27, 0.83 * L, -0.36],
            [i * 0.31, 0.92 * L, -0.19],
            [i * 0.24, 0.94 * L, 0.02],
          ],
          0.045,
          fine ? 6 : 5,
          fine ? 10 : 6
        )
    })
  )
  const [wy, wz] = s.wheel,
    wheelC = V(0, wy, wz)
  for (const i of sides) {
    const sh = local(i * 0.39 * W, 0.67 * L, 0.01),
      root = local(i * 0.29 * W, 0.71 * L, 0)
    if (s.rest === i) {
      // the elbow lies on the door
      b.bone(2, 0, () => {
        b.pipe(
          (q, j) => (j < 2 ? P.yoke : j > 7 ? M.glove : suit),
          [root.toArray(), sh.toArray(), [i * 0.72, 1.43, 0.0], [i * 0.8, 1.45, 0.3], [i * 0.79, 1.47, 0.42]],
          [0.13, 0.15, 0.12, 0.1, 0.08],
          H,
          10
        )
        b.ball(M.glove, [i * 0.79, 1.47, 0.48], [0.085, 0.06, 0.12], undefined, 0, 7)
      })
      continue
    }
    const wr = V(i * 0.31, wy - 0.01, wz - 0.13),
      el = sh
        .clone()
        .lerp(wr, 0.52)
        .add(V(i * (s.ride ? 0.2 : 0.17), s.ride ? 0.05 : -0.13, -0.03)),
      d = wr.clone().sub(sh),
      dd = d.lengthSq()
    b.bone(
      2,
      (p) => 0.99 * clamp(p.clone().sub(sh).dot(d) / dd) ** 1.4,
      () => {
        b.pipe(
          (q, j) => (j < 2 ? P.yoke : j === 4 ? P.B : j > 8 ? M.glove : suit),
          [root, sh, sh.clone().lerp(el, 0.55), el, el.clone().lerp(wr, 0.5), wr].map((p) => p.toArray()),
          [0.13, 0.15, 0.13, 0.108, 0.1, 0.082],
          H,
          fine ? 12 : 10
        )
      }
    )
    b.bone(2, 0.99, () =>
      b.ball(M.glove, [i * 0.265, wy + 0.02, wz - 0.02], [0.08, 0.1, 0.095], undefined, 0, fine ? 10 : 7)
    ) // weight 1 is the wheel itself
  }
  b.bone(2, 1, () =>
    b.at(wheelC.toArray(), [s.tilt, 0, 0], () => {
      if (s.ride)
        for (const i of sides)
          b.pipe(
            M.matte,
            [
              [i * 0.05, -0.05, 0],
              [i * 0.2, 0.02, -0.02],
              [i * 0.36, 0.03, -0.1],
            ],
            0.032,
            6,
            5
          )
      else
        b.pipe(
          M.matte,
          [
            [-0.1, 0.17, 0],
            [-0.24, 0.14, 0],
            [-0.27, 0, 0],
            [-0.22, -0.15, 0],
            [0, -0.17, 0],
            [0.22, -0.15, 0],
            [0.27, 0, 0],
            [0.24, 0.14, 0],
            [0.1, 0.17, 0],
          ],
          0.034,
          fine ? 6 : 4,
          fine ? 18 : 9
        )
      b.box(M.carbon, [0, -0.02, 0], [0.42, 0.15, 0.045])
      b.box(M.lamp, [0, 0.03, -0.03], [0.14, 0.05, 0.012])
    })
  )
  b.bone(0, 1, () => {
    for (const i of sides) {
      if (s.ride) {
        // astride: knees out on both flanks, boots back
        b.pipe(
          (q, j) => (j > 6 ? M.glove : suit),
          [
            [i * 0.18, hy + 0.02, hz + 0.02],
            [i * 0.4, hy - 0.02, hz + 0.42],
            [i * 0.43, hy - 0.3, hz + 0.3],
            [i * 0.4, hy - 0.42, hz - 0.06],
          ],
          [0.15, 0.135, 0.11, 0.09],
          H,
          9
        )
        b.box(M.glove, [i * 0.4, hy - 0.46, hz - 0.02], [0.13, 0.12, 0.32])
      } else
        b.pipe(
          suit,
          [
            [i * 0.15, hy + 0.08, hz],
            [i * 0.2, hy + 0.24, hz + 0.42],
            [i * 0.2, hy + 0.06, hz + 0.9],
          ],
          [0.14, 0.125, 0.1],
          H,
          5
        )
    }
  })
  b.bone(3, 0, () => b.at(out.head, [0.05, 0, 0], () => helmet(b, kit, P, fine), [s.head, s.head, s.head]))
  return out
}
// One shell in one livery. u runs round from the back, v from neck to crown.
function helmet(b, kit, P, fine) {
  const gold = mat(0xd39a2c, 0.7, 0, 0, 1) // the crown, all that is seen of Corsair's driver from behind
  const nu = fine ? 28 : 18,
    nv = fine ? 14 : 9,
    lid = kit.lid,
    wide = lid === 'bubble' ? 1.1 : 1
  const shell = (a, q, g = 0) => {
    // a: longitude, 0 at the face. q: latitude
    const f = cos(a),
      c = cos(q) ** 0.86,
      y = sin(q)
    let x = sin(a) * c * (0.272 * wide + g),
      z = f * c * ((f > 0 ? 0.335 : 0.355) + g),
      h = y * (0.3 * wide + g)
    if (f > 0 && y < 0) z += 0.05 * f * c * Math.min(1, y * y * 4) // chin bar
    if (f < -0.3 && lid === 'tail') z -= 0.36 * (-f - 0.3) * clamp(1 - abs(y - 0.18) * 1.5) // teardrop
    if (f < -0.4 && lid === 'swift') z -= 0.1 * (-f - 0.4) * clamp(1 - abs(y + 0.05) * 2)
    if (lid === 'brim' && y > 0.5) h = 0.15 + (h - 0.15) * 0.72
    return [x, h, z]
  }
  const lat = (j) => lerp(-0.83, X, j / nv)
  b.sheet(
    (i, j) => {
      const a = 1 - abs(((i + 0.5) / nu) * 2 - 1),
        q = lat(j + 0.5),
        back = 1 - a // a: 0 at the back, 1 at the face
      if (q < -0.5) return M.carbon
      if (lid === 'swift') return q > 0.1 && q < 0.42 && a < 0.74 ? P.B : q < -0.42 ? P.B : P.A
      if (lid === 'crest') return q > 0.75 ? P.B : q < -0.3 ? P.B : P.A
      if (lid === 'brim') return q > 0.42 ? P.A : q > 0.2 ? P.B : P.A
      if (lid === 'tail') return a < 0.3 && q < 0.6 ? P.B : P.A
      if (lid === 'stripe') return q > 0.42 || a < 0.09 ? gold : P.A
      return q < -0.2 ? P.B : P.A
    },
    nu,
    nv,
    (i, j) => shell(Math.PI + (i / nu) * TAU, lat(j)),
    { crease: 0.4 }
  )
  // Visor: one smoked piece, proud of the shell, with a thin gasket behind it
  const vis = (m, x, lo, hi, g, uu, vv) =>
    b.sheet(
      m,
      uu,
      vv,
      (i, j) => {
        const a = lerp(-x, x, i / uu),
          e = Math.sqrt(Math.max(0, 1 - (a / x) ** 4))
        return shell(
          a,
          lerp(lerp(lo, hi, 0.5), j / vv < 0.5 ? lo : hi, abs((j / vv) * 2 - 1) * (0.35 + 0.65 * e)),
          g
        )
      },
      { loop: false, flip: 1, crease: 0.3 }
    )
  const big = lid === 'bubble',
    N = fine ? 18 : 12
  vis(M.rubber, big ? 1.62 : 1.42, big ? -0.34 : -0.3, big ? 0.78 : 0.5, 0.008, N, 2)
  vis(M.glass, big ? 1.55 : 1.34, big ? -0.27 : -0.235, big ? 0.7 : 0.42, 0.024, N, fine ? 8 : 4)
  for (const i of sides) {
    b.tube(M.iron, [i * 0.278 * wide, 0.05, 0.03], 0.065, 0.065, 0.04, [0, 0, X], fine ? 10 : 6)
    b.tube(M.carbon, [i * 0.2, -0.17, 0.17], 0.055, 0.05, 0.05, [X, i * 0.5, 0], fine ? 8 : 6)
  }
  if (lid === 'crest')
    b.plate(
      P.B,
      [
        [-0.4, 0.02],
        [-0.46, 0.24],
        [-0.26, 0.44],
        [0.08, 0.42],
        [0.26, 0.26],
        [0, 0.27],
        [-0.24, 0.18],
      ],
      0.07,
      P.B
    )
  if (lid === 'brim') {
    b.sheet(
      P.B,
      4,
      14,
      (i, j) => {
        const a = (j / 14 - 0.5) * TAU,
          p = shell(a, 0.44, i === 1 || i === 2 ? 0.085 : -0.01)
        return [p[0], p[1] + (i < 2 ? 0.022 : -0.02), p[2]]
      },
      { crease: 0.9 }
    )
    b.box(M.lamp, [0, 0.21, 0.33], [0.12, 0.08, 0.05])
  }
  if (lid === 'stripe')
    for (const i of sides)
      b.plate(
        P.B,
        [
          [-0.5, -0.02],
          [-0.34, 0.22],
          [-0.1, 0.2],
          [-0.22, -0.02],
        ].map(([z, y]) => [z, y]),
        0.025
      )
  if (big)
    for (const i of sides) {
      b.pipe(
        M.steel,
        [
          [i * 0.31, 0.05, 0.02],
          [i * 0.33, 0.26, -0.06],
          [i * 0.3, 0.36, -0.12],
        ],
        [0.024, 0.018, 0.016],
        5,
        4
      )
      b.ball(M.brake, [i * 0.3, 0.37, -0.12], [0.035, 0.035, 0.035], undefined, 0, 7)
    }
}

// ---- Engines: a bell whose lip lies at z, stained by heat, dark inside but for a hot ring at the throat ----
function bell(b, x, y, z, r, L, fine, K = fine ? 24 : 14) {
  const q = (l) => l.map(([a, s]) => [a * r, z + s * L])
  b.at([x, y, 0], [0, 0, 0], () => {
    b.lathe(
      (j) => (j < 6 ? stain[j + 1] : M.dull),
      q([
        [0.42, 1],
        [0.46, 0.86],
        [0.6, 0.7],
        [0.76, 0.5],
        [0.89, 0.3],
        [0.97, 0.12],
        [1.02, 0],
        [0.93, 0],
      ]),
      K,
      { crease: 0.5 }
    )
    const eye = V().applyMatrix4(b.base)
    b.tint = (p) => {
      const a = Math.hypot(p.x - eye.x, p.y - eye.y) / r
      return a < 0.34
        ? 0.12 + 0.88 * clamp((a - 0.16) / 0.16) ** 2
        : (clamp(1 - (a - 0.34) / 0.55) ** 2.6 * 0.62 + 0.1 * (a > 0.5)) *
            (0.66 + 0.34 * cos((Math.atan2(p.y - eye.y, p.x - eye.x) * K) / 2))
    } // cooling ribs, every second corner darker
    b.lathe(
      M.hot,
      q([
        [0.93, 0],
        [0.84, 0.24],
        [0.68, 0.5],
        [0.46, 0.74],
        [0.26, 0.9],
        [0.14, 0.93],
        [0, 0.93],
      ]),
      K
    )
    b.tint = null
    b.ring(M.dull, [0, 0, z + 0.62 * L], r * 0.7, 0.022, undefined, fine ? 18 : 10)
  })
}
// A flat, square thruster
function slot(b, x, y, z, w, h, L, fine) {
  b.at([x, y, 0], [0, 0, 0], () => {
    b.loft(
      (q, j) => stain[Math.min(7, j * 2 + 1)],
      [
        [z + L, w * 0.6, -h * 0.9, h * 0.9],
        [z + L * 0.66, w * 0.9, -h * 0.95, h * 0.95],
        [z + L * 0.3, w, -h, h],
        [z, w, -h, h],
      ],
      facet,
      { cap: M.matte }
    )
    b.loft(
      M.hot,
      [
        [z - 0.005, w * 0.86, -h * 0.76, h * 0.76],
        [z - 0.01, w * 0.85, -h * 0.74, h * 0.74],
      ],
      facet
    )
    for (const e of [-0.45, 0, 0.45]) b.box(stain[6], [0, e * h, z - 0.02], [w * 1.8, 0.03, 0.08])
    for (const e of sides) b.box(M.iron, [0, e * h * 1.08, z + L * 0.35], [w * 1.5, 0.045, L * 0.6])
  })
}

// ---- Links from tub to hub. Weight 0 stays with the body, 1 goes with the wheel ----
const link = (b, m, pts, r, k, n, x0 = 0.42, x1 = 0.98) =>
  b.bone(
    1,
    (p) => clamp((abs(p.x) - x0) / (x1 - x0)),
    () => b.pipe(m, pts, r, k, n)
  )
function knuckle(b, P, i, z, R, fine) {
  b.bone(1, 1, () => {
    b.box(M.iron, [i * 0.97, 0.55, z], [0.09, 0.4, 0.18])
    b.tube(M.dull, [i * 1.02, 0.55, z], R * 0.5, R * 0.5, 0.05, [0, 0, X], fine ? 18 : 9)
  })
}
function arms(b, P, fine, x0 = 0.42, yTop = 0.74) {
  // drawn for a hub at .55; front and rear tyres sit within .05 of it
  const k = fine ? 7 : 5
  for (const i of sides)
    for (const j of sides) {
      const z = j * 1.334
      for (const [y, yi, d] of [
        [0.4, 0.42, 0.27],
        [0.7, yTop, 0.2],
      ])
        for (const s of sides)
          link(
            b,
            y > 0.5 ? M.iron : M.dull,
            [
              [i * x0, yi, z + s * d],
              [(i * (x0 + 0.96)) / 2, lerp(yi, y, 0.5), z + s * d * 0.55],
              [i * 0.98, y, z + s * 0.04],
            ],
            0.042,
            k,
            2,
            x0
          )
      if (j < 0)
        link(
          b,
          M.iron,
          [
            [i * x0 * 0.7, 0.6, z],
            [i * 0.98, 0.56, z],
          ],
          0.055,
          k,
          1,
          x0
        )
      knuckle(b, P, i, z, 0.54, fine)
      // Coil-over: foot on the lower arm, head on the tub
      const foot = [i * 0.86, 0.46, z - j * 0.1],
        head = [i * (x0 + 0.05), 1.02, z - j * 0.16]
      b.bone(
        1,
        (p) => 0.8 * (1 - (p.y - 0.46) / 0.56),
        () => {
          b.pipe(M.steel, [foot, head], 0.035, k, 1)
          const N = fine ? 5 : 3
          for (let q = 0; q < N; q++) {
            const t = 0.28 + (q * 0.6) / N
            b.fine(() =>
              b.ring(
                P.spring,
                foot.map((a, u) => lerp(a, head[u], t)),
                0.078,
                0.022,
                [X, 0, 0],
                7
              )
            )
          }
        }
      )
    }
}
const cockpit = (b, x, y, z0, z1, r, fine, m = M.strap) => {
  // a padded lip round the opening
  const N = fine ? 28 : 14,
    mz = (z0 + z1) / 2,
    h = (z0 - z1) / 2
  b.sheet(
    m,
    fine ? 6 : 4,
    N,
    (i, j) => {
      const a = (j / N) * TAU,
        k = (i / (fine ? 6 : 4)) * TAU,
        f = (q) => Math.sign(q) * abs(q) ** 0.75,
        e = 1 + (cos(k) * r) / Math.max(x, h)
      return [
        f(cos(a)) * x * e,
        (typeof y === 'function' ? y(sin(a)) : y) + sin(k) * r,
        mz + f(sin(a)) * h * e,
      ]
    },
    { crease: 0.2, flip: 0 }
  )
}

const bodies = [
  // KESTREL 07, a bird of prey, if you know it: a short steel ram, slits under a brow, two huge bells high at the back, wings of three feathers a side
  (b, P, id, F) => {
    const K = F ? 20 : 12,
      n = F ? 3 : 1
    const soot = (z0, z1, k) => (p) => 1 - k * clamp((z0 - p.z) / (z0 - z1)) // blacker towards the bells
    b.tint = soot(-1.2, -2.1, 0.62)
    skin(
      b,
      (a, z) =>
        low(a)
          ? M.carbon
          : z > 2.36
            ? M.ram
            : top(a) < 0.17 && z < 0.72 && z > -0.62
              ? M.matte
              : top(a) < 0.2 && z < -0.62
                ? M.black
                : top(a) < 0.075 && z > 0.7
                  ? P.B
                  : P.A,
      [
        [2.71, 0.1, 0.17, 0.33, 3.6],
        [2.65, 0.175, 0.17, 0.5, 3.6],
        [2.52, 0.225, 0.27, 0.69, 3.4],
        [2.34, 0.25, 0.34, 0.77, 3.2],
        [2.1, 0.28, 0.36, 0.84, 2.8],
        [1.5, 0.38, 0.3, 0.95, 2.8],
        [0.85, 0.52, 0.28, 1.1, 3.2],
        [0.2, 0.61, 0.27, 1.12, 3.4],
        [-0.5, 0.62, 0.28, 1.16, 3.2],
        [-1.0, 0.44, 0.3, 1.26, 2.8],
        [-1.6, 0.28, 0.36, 1.18, 2.6],
        [-2.15, 0.24, 0.42, 0.84, 2.8],
      ],
      K,
      n,
      { seams: [3 * n, 5 * n, 6 * n, 8 * n, 9 * n] }
    )
    b.tint = null
    // The ram: a welded ridge, cheek plates, bolted on behind a collar
    b.plate(
      M.block,
      [
        [2.32, 0.79],
        [2.5, 0.735],
        [2.66, 0.555],
        [2.755, 0.34],
        [2.765, 0.12],
        [2.68, 0.2],
        [2.58, 0.44],
        [2.34, 0.62],
      ],
      0.07,
      M.steel
    )
    for (const i of sides)
      b.fine(() => {
        b.pipe(
          M.dull,
          [
            [i * 0.25, 0.55, 2.38],
            [i * 0.225, 0.44, 2.54],
            [i * 0.165, 0.31, 2.67],
          ],
          0.018,
          5,
          6
        )
        rivets(b, M.dull, [i * 0.235, 0.63, 2.42], [i * 0.195, 0.47, 2.62], 4, [i, 0.2, 0.1], 0.02)
        stamp(
          b,
          M.ram,
          turned(cells.scratch, i),
          [i * 0.23, 0.46, 2.5],
          [i * 0.25, 0, -i * 0.97],
          UP,
          0.42,
          0.44,
          6,
          5
        )
      })
    for (let j = 0; j < (F ? 9 : 5); j++) {
      const a = lerp(-0.35, Math.PI + 0.35, j / ((F ? 9 : 5) - 1))
      b.ball(
        M.steel,
        [cos(a) * 0.252, 0.565 + sin(a) * 0.205, 2.345],
        [0.028, 0.028, 0.05],
        undefined,
        0,
        F ? 7 : 5
      )
    }
    if (F) stamp(b, M.ram, cells.scratch, [0, 0.6, 2.58], [1, 0, 0], [0, 0.8, -0.6], 0.4, 0.36, 6, 4)
    cockpit(b, 0.5, (s) => 1.15 + (s < 0 ? -0.13 * s : 0.0), 0.76, -0.62, 0.075, F)
    stamp(b, P.B, cells.num(id), [0, 0.97, 1.36], [1, 0, 0], [0, 0.18, -0.983], 0.36, 0.34, 4, 3)
    for (const i of sides) {
      // two short feathers beside the beak
      blade(
        b,
        (q, t) => (t > 0.7 ? P.B : P.A),
        [
          [i * 0.22, 0.52, 2.36, 0.46],
          [i * 0.62, 0.5, 2.22, 0.4],
          [i * 1.12, 0.6, 1.98, 0.26],
          [i * 1.34, 0.72, 1.86, 0.14],
        ],
        0.06,
        F ? 3 : 1
      )
      blade(
        b,
        M.carbon,
        [
          [i * 0.24, 0.38, 2.2, 0.4],
          [i * 0.66, 0.34, 2.1, 0.34],
          [i * 1.1, 0.36, 1.94, 0.22],
        ],
        0.05,
        F ? 2 : 1
      )
      b.at([i * 0.375, 0.665, 2.17], [0.1, i * 0.42, i * 0.2], () => {
        b.box(M.black, [0, 0, -0.03], [0.3, 0.1, 0.16])
        b.box(M.lamp, [0, -0.012, 0.052], [0.25, 0.036, 0.02])
        b.box(P.A, [0, 0.062, 0.012], [0.36, 0.045, 0.24], [0.16, 0, 0])
        b.box(M.steel, [0, -0.058, 0.02], [0.3, 0.022, 0.13])
      })
      // Flank intakes
      skin(
        b,
        (a, z) => (low(a) ? M.carbon : top(a) < 0.09 ? P.B : P.A),
        [
          [0.74, 0.2, 0.36, 0.84, 3.4, i * 0.8],
          [0.35, 0.27, 0.31, 0.95, 3.2, i * 0.84],
          [-0.25, 0.26, 0.3, 1.0, 3, i * 0.84],
          [-0.72, 0.13, 0.4, 0.98, 2.6, i * 0.74],
        ],
        F ? 14 : 9,
        F ? 2 : 1,
        { cap: M.black }
      )
      flank(b, i, P.A, cells.name(id), 1.113, 0.66, 0.05, 0.86, 0.17)
      // The engines ride high on pylons over the axle: cowl, straps, a chamber with its plumbing
      b.at([i * 0.57, 1.2, 0], [0, 0, 0], () => {
        const S = F ? 20 : 12
        b.tint = soot(-1.05, -1.75, 0.7)
        b.lathe(
          (j) => {
            const k = F ? j : j * 2
            return k < 2 ? M.block : k < 3 ? P.B : k < 6 ? P.A : M.iron
          },
          (F ? (q) => q : (q) => q.filter((_, i) => i % 2 === 0))([
            [0.0, -0.34],
            [0.1, -0.42],
            [0.26, -0.55],
            [0.335, -0.72],
            [0.37, -0.9],
            [0.385, -1.1],
            [0.385, -1.3],
            [0.37, -1.48],
            [0.345, -1.6],
            [0.3, -1.68],
            [0.22, -1.7],
            [0.22, -1.76],
          ]),
          S,
          { crease: 0.4, seams: F ? [4, 6, 8] : [2, 3] }
        )
        b.tint = null
        for (const z of [-1.0, -1.42])
          b.lathe(
            M.steel,
            [
              [0.386, z + 0.026],
              [0.402, z + 0.018],
              [0.402, z - 0.018],
              [0.38, z - 0.026],
            ],
            S
          )
        for (let j = 0; j < (F ? 8 : 5); j++)
          b.at([0, 0, 0], [0, 0, (j * TAU) / (F ? 8 : 5) + 0.2], () =>
            b.box(M.steel, [0.29, 0, -1.74], [0.05, 0.07, 0.12])
          )
        b.pipe(
          M.copper,
          [
            [-i * 0.22, 0.26, -1.5],
            [-i * 0.33, 0.3, -1.72],
            [-i * 0.27, 0.18, -1.98],
          ],
          0.035,
          6,
          6
        )
        b.pipe(
          M.dull,
          [
            [i * 0.1, 0.34, -1.5],
            [i * 0.16, 0.38, -1.72],
            [i * 0.1, 0.25, -1.98],
          ],
          0.028,
          5,
          6
        )
        if (F)
          for (let j = 0; j < 3; j++)
            rivets(
              b,
              M.dull,
              [-0.12 + j * 0.12, 0.385, -1.12],
              [-0.12 + j * 0.12, 0.385, -1.12],
              1,
              [0, 1, 0]
            )
      })
      bell(b, i * 0.57, 1.2, -2.52, 0.45, 0.8, F)
      b.box(M.block, [i * 0.34, 1.06, -1.12], [0.26, 0.24, 0.5], [0, 0, i * 0.35])
      // What moves the tail: a bracket on the shoulder of the engine, three hinges on it, a ram for each fin
      b.box(M.block, [i * 0.845, 1.36, -1.36], [0.09, 0.44, 0.74], [0.42, 0, i * 0.32])
      b.pipe(
        M.steel,
        [
          [i * 0.08, 1.36, -1.2],
          [i * 0.16, 1.55, -1.22],
          [i * 0.3, 1.6, -1.28],
          [i * 0.42, 1.53, -1.32],
        ],
        0.04,
        F ? 7 : 4,
        F ? 6 : 3
      )
      b.pipe(
        M.copper,
        [
          [i * 0.05, 1.24, -1.62],
          [i * 0.13, 1.38, -1.72],
          [i * 0.28, 1.42, -1.8],
          [i * 0.36, 1.33, -1.92],
        ],
        0.034,
        F ? 7 : 4,
        F ? 8 : 4
      )
      b.pipe(
        M.iron,
        [
          [i * 0.22, 1.29, -0.76],
          [i * 0.205, 1.24, -1.35],
          [i * 0.18, 0.98, -2.12],
        ],
        0.036,
        F ? 6 : 4,
        F ? 4 : 2
      ) // the frame, one rail a side
      if (F)
        b.pipe(
          M.seam,
          [
            [i * 0.21, 1.27, -0.8],
            [i * 0.13, 1.42, -0.92],
            [i * 0.09, 1.42, -1.04],
          ],
          0.03,
          6,
          6
        )
      b.box(M.black, [i * 0.86, 0.985, 0.12], [0.2, 0.03, 0.42], [0.03, 0, 0])
      for (let k = 0; k < 3; k++)
        b.box(P.A, [i * 0.86, 1.012, 0.0 + k * 0.13], [0.22, 0.035, 0.05], [0.6, 0, 0])
      rivets(b, M.dull, [i * 0.3, 1.075, 1.3], [i * 0.46, 1.17, 0.84], F ? 6 : 3, [0, 1, 0])
      rivets(b, M.dull, [i * 1.105, 0.88, 0.34], [i * 1.11, 0.9, -0.24], F ? 6 : 3, [1, 0.2, 0])
      flank(b, i, P.A, cells.stencil, 1.11, 0.5, -0.42, 0.2, 0.13)
      // The lowest pair stays inside the wheels: another kart may be alongside.
      // Three steel fins, swept far back: thick at the hinge, a knife at the tip. The flap along the back edge is bare and burnt
      b.tint = (p) =>
        1 - 0.8 * clamp((-1.45 - p.z) / 0.75) * clamp(1.75 - Math.hypot(abs(p.x) - 0.57, p.y - 1.2) / 0.55)
      ;[
        [
          [0.8, 1.52, -0.98, 0.66],
          [1.36, 2.18, -2.16, 0.17],
        ],
        [
          [0.87, 1.37, -1.2, 0.62],
          [1.5, 1.83, -2.44, 0.16],
        ],
        [
          [0.92, 1.21, -1.42, 0.56],
          [1.36, 1.36, -2.66, 0.15],
        ],
      ].forEach(([r, e], k) => {
        const N = F ? 10 : 5,
          at = (t, c = 0, up = 0) => {
            const l = Math.hypot(e[0] - r[0], e[1] - r[1])
            return [
              i * (lerp(r[0], e[0], t) - (up * (e[1] - r[1])) / l),
              lerp(r[1], e[1], t) + (up * (e[0] - r[0])) / l,
              lerp(r[2], e[2], t) - c * lerp(r[3], e[3], t),
            ]
          }
        blade(
          b,
          (q, t) =>
            t < 0.09
              ? M.block
              : q === 0 || q === 6
                ? M.steel
                : q === 2 || q === 4
                  ? M.iron
                  : t >= 0.88
                    ? M.carbon
                    : t >= 0.68 && t < 0.79
                      ? P.B
                      : P.A,
          [
            [i * r[0], r[1], r[2], r[3]],
            [i * e[0], e[1], e[2], e[3]],
          ],
          0.105,
          N,
          { pitch: 0.2, thin: 0.88, sec: FIN, crease: 0.25, seams: F ? [4] : [2] }
        )
        b.pipe(M.block, [at(0, -0.05), at(0, 1.02)], 0.058, F ? 8 : 5, 1)
        for (const c of F ? [0.08, 0.48, 0.88] : [0.48])
          b.pipe(M.steel, [at(0, c - 0.07), at(0, c + 0.07)], 0.072, F ? 8 : 5, 1)
        const foot = [i * (0.6 + 0.09 * k), 1.6 - 0.07 * k, r[2] - 0.14],
          end = at(0.4, 0.3, 0.05),
          mid = foot.map((x, a) => lerp(x, end[a], 0.55))
        b.pipe(M.block, [foot, mid], 0.036, F ? 7 : 4, 1)
        b.pipe(M.steel, [mid, end], 0.019, F ? 6 : 3, 1)
        const l = Math.hypot(e[0] - r[0], e[1] - r[1]),
          nn = [(-i * (e[1] - r[1])) / l, (e[0] - r[0]) / l, 0.15]
        rivets(b, M.dull, at(0.13, 0.16, 0.05), at(0.13, 0.62, 0.05), F ? 4 : 2, nn)
        rivets(b, M.dull, at(0.22, 0.17, 0.045), at(0.8, 0.17, 0.02), F ? 6 : 3, nn)
      })
      b.tint = null
      b.box(M.brake, [i * 0.84, 0.6, -2.235], [0.2, 0.08, 0.02])
      b.box(M.lens, [i * 0.84, 0.6, -2.225], [0.27, 0.14, 0.02])
    }
    // Between the engines: a fuel pump, its motor, cross members, and the number where the bells leave room
    b.at([0, 1.35, 0], [-0.07, 0, 0], () => {
      const S = F ? 16 : 9
      b.lathe(
        (j) => [M.copper, M.steel, M.dull, M.steel, M.dull, M.block][j] || M.block,
        [
          [0, -0.98],
          [0.09, -0.98],
          [0.155, -1.01],
          [0.185, -1.05],
          [0.185, -1.09],
          [0.165, -1.1],
          [0.165, -1.34],
          [0, -1.36],
        ].map(([r, z]) => [r, z]),
        S,
        { crease: 0.4 }
      )
      b.lathe(
        (j) => (j % 2 ? M.iron : M.block),
        [
          [0.1, -1.36],
          [0.13, -1.38],
          [0.13, -1.43],
          [0.1, -1.44],
          [0.13, -1.46],
          [0.13, -1.51],
          [0.1, -1.52],
          [0.13, -1.54],
          [0.13, -1.6],
          [0.05, -1.64],
          [0, -1.64],
        ],
        S,
        { crease: 0.4 }
      )
      if (F)
        for (let j = 0; j < 8; j++) {
          const a = (j / 8) * TAU
          b.ball(M.steel, [cos(a) * 0.15, sin(a) * 0.15, -1.005], [0.02, 0.02, 0.018], undefined, 0, 5)
        }
    })
    for (const [y, z, w] of F
      ? [
          [1.285, -0.86, 0.44],
          [1.15, -1.72, 0.4],
          [1.03, -2.02, 0.36],
        ]
      : [[1.15, -1.72, 0.4]])
      b.pipe(
        M.iron,
        [
          [-w / 2, y, z],
          [w / 2, y, z],
        ],
        0.03,
        F ? 6 : 4,
        1
      )
    b.box(M.dull, [0, 0.6, -2.18], [1.9, 0.06, 0.09])
    b.box(M.black, [0, 0.72, -2.26], [0.56, 0.33, 0.06])
    b.box(M.steel, [0, 0.895, -2.26], [0.5, 0.025, 0.07])
    stamp(b, M.black, cells.num(id), [0, 0.715, -2.295], BACK, UP, 0.46, 0.31)
    arms(b, P, F, 0.4)
  },
  // VANTAGE 22, built for a day and a night: wide, flat, wheels under covers, a long tail with two fins
  (b, P, id, F) => {
    const K = F ? 22 : 14,
      n = F ? 2 : 1
    b.tint = (p) =>
      1 - 0.78 * clamp((-1.75 - p.z) / 0.85) * clamp(1.6 - abs(p.x)) - 0.3 * clamp((p.z - 2.1) / 0.4) // soot at the exhausts, dirt at the nose
    skin(
      b,
      (a, z) =>
        low(a)
          ? M.carbon
          : top(a) < 0.16 && z < 0.62 && z > -0.45
            ? M.matte
            : top(a) < 0.05 && z > 0.6
              ? P.B
              : P.A,
      [
        [2.52, 0.86, 0.2, 0.32, 3.4],
        [2.2, 0.92, 0.2, 0.48, 3.6],
        [1.5, 0.9, 0.22, 0.7, 4],
        [0.8, 0.9, 0.22, 0.88, 4],
        [0, 0.92, 0.22, 0.94, 4],
        [-0.8, 0.95, 0.22, 0.98, 4],
        [-1.6, 0.98, 0.26, 1.0, 4],
        [-2.3, 0.94, 0.34, 0.98, 4],
        [-2.62, 0.88, 0.44, 0.94, 4],
      ],
      K,
      n,
      { seams: [1 * n, 3 * n, 5 * n, 7 * n] }
    )
    b.tint = null
    if (F) {
      stamp(b, P.B, cells.chips, [0, 0.46, 2.2], [1, 0, 0], [0, 0.36, -0.933], 0.84, 0.62, 5, 5)
      for (const i of sides)
        stamp(b, P.A, cells.chips, [i * 0.66, 0.46, 2.2], [1, 0, 0], [0, 0.36, -0.933], 0.4, 0.62, 4, 5)
    }
    // Doors, joints and vents in the deck
    for (const i of sides) {
      b.box(M.black, [i * 0.6, 0.805, 0.98], [0.34, 0.03, 0.4], [0.19, 0, 0])
      for (let j = 0; j < 3; j++)
        b.box(P.A, [i * 0.6, 0.835, 0.86 + j * 0.12], [0.34, 0.035, 0.045], [0.6, 0, 0])
      b.box(M.black, [i * 0.62, 0.995, -1.15], [0.3, 0.03, 0.62])
      for (let j = 0; j < 5; j++)
        b.box(P.A, [i * 0.62, 1.02, -0.9 - j * 0.125], [0.3, 0.035, 0.055], [-0.6, 0, 0])
      // Rubber and dirt thrown up behind the wheels
      b.tint = (p) =>
        1 -
        0.62 * clamp(1 - Math.hypot((p.z - 0.72) * 1.5, (p.y - 0.42) * 1.6)) -
        0.55 * clamp(1 - Math.hypot((p.z + 2.05) * 1.5, (p.y - 0.5) * 1.6)) -
        0.42 * clamp((-1.9 - p.z) / 0.75) -
        0.35 * clamp((p.z - 2.2) / 0.4) * clamp(1.2 - p.y * 1.6)
      skin(
        b,
        (a, z) => (low(a) ? M.carbon : abs(a - 0.25) < 0.055 ? P.B : P.A),
        [
          [2.52, 0.1, 0.34, 0.46, 2.2, i * 1.21],
          [2.42, 0.24, 0.24, 0.62, 2.6, i * 1.22],
          [2.12, 0.34, 0.2, 0.87, 3, i * 1.235],
          [1.72, 0.37, 0.2, 1.06, 3, i * 1.235],
          [1.3, 0.38, 0.2, 1.11, 3, i * 1.235],
          [0.75, 0.35, 0.2, 1.0, 3, i * 1.235],
          [0.1, 0.31, 0.2, 0.86, 3, i * 1.235],
          [-0.45, 0.33, 0.2, 0.92, 3, i * 1.235],
          [-0.95, 0.38, 0.2, 1.12, 3, i * 1.235],
          [-1.4, 0.39, 0.2, 1.21, 3, i * 1.235],
          [-1.95, 0.36, 0.24, 1.14, 3, i * 1.235],
          [-2.4, 0.3, 0.32, 1.0, 3, i * 1.22],
          [-2.66, 0.24, 0.44, 0.9, 3, i * 1.21],
        ],
        F ? 20 : 12,
        F ? 3 : 1,
        { cap: P.A, seams: F ? [6, 12, 18, 27, 33] : [2, 4, 6, 9, 11] }
      )
      b.tint = null
      rivets(b, M.dull, [i * 1.455, 0.98, 0.78], [i * 1.455, 0.8, 0.1], F ? 6 : 3, [0.8 * i, 0.6, 0])
      rivets(b, M.dull, [i * 0.7, 0.93, 0.7], [i * 0.72, 0.8, 1.42], F ? 6 : 3, [0, 1, 0])
      for (const z of [1.334, -1.334])
        b.at([i * 1.595, 0.56, z], [0, i * X, 0], () => {
          // the covers you see instead of wheels
          b.lathe(
            (j) => [M.steel, P.A, M.carbon, M.steel, P.A][j],
            [
              [0.425, -0.05],
              [0.415, 0.015],
              [0.375, 0.03],
              [0.22, 0.045],
              [0.12, 0.06],
              [0, 0.07],
            ],
            F ? 24 : 12,
            { flip: 1 }
          )
          if (F)
            b.fine(() => {
              for (let j = 0; j < 8; j++)
                b.at([0, 0, 0], [0, 0, (j * TAU) / 8], () =>
                  b.box(M.black, [0.3, 0, 0.042], [0.12, 0.035, 0.012])
                )
            })
        })
      for (let j = 0; j < 4; j++)
        b.fine(() =>
          b.box(M.black, [i * 1.235, 1.112 - 0.01 * j * j, 1.5 - j * 0.14], [0.4, 0.05, 0.06], [0.35, 0, 0])
        )
      // Two lamps under one cover, two round lights at the back
      b.at([i * 1.22, 0.655, 2.43], [-0.62, i * 0.1, 0], () => {
        b.box(M.steel, [0, 0, -0.02], [0.5, 0.2, 0.1])
        b.box(M.black, [0, 0, 0.012], [0.46, 0.16, 0.08])
        for (const x of [-0.115, 0.115]) b.box(M.lamp, [x, 0, 0.045], [0.17, 0.085, 0.035])
      })
      for (const [x, q] of [
        [1.12, 0.115],
        [1.38, 0.115],
      ])
        b.at([i * x, 0.7, -2.665], [0, 0, 0], () => {
          b.lathe(
            (j) => (j < 1 ? M.lens : j < 2 ? M.steel : M.matte),
            [
              [0, -0.035],
              [q * 0.86, -0.03],
              [q, -0.045],
              [q, 0.04],
            ]
              .map(([r, z]) => [r, z])
              .reverse(),
            F ? 16 : 9
          )
          b.tube(M.brake, [0, 0, -0.045], q * 0.6, q * 0.6, 0.02, [X, 0, 0], F ? 14 : 8)
        })
      // Intake behind the door, outlet ahead of it, a sill of bare weave, a fuel cap, tow eyes
      b.at([i * 1.54, 0.66, -0.56], [0, i * -0.05, 0], () => {
        b.box(M.black, [0, 0, 0], [0.1, 0.3, 0.34], [0.18, 0, 0])
        for (let j = 0; j < (F ? 4 : 2); j++)
          b.box(P.A, [i * 0.035, -0.1 + j * (F ? 0.068 : 0.2), 0], [0.05, 0.022, 0.35], [0.18, 0, i * 0.35])
      })
      b.box(M.black, [i * 1.55, 0.62, 0.73], [0.06, 0.24, 0.13], [-0.3, 0, 0])
      b.box(M.carbon, [i * 1.51, 0.265, -0.1], [0.14, 0.085, 1.72])
      b.at([i * 1.45, 1.02, -0.66], [0, 0, 0], () =>
        b.ball(M.steel, [0, 0, 0], [0.075, 0.045, 0.075], undefined, 0, F ? 12 : 7)
      )
      b.pipe(
        M.copper,
        [
          [i * 1.05, 0.5, -2.7],
          [i * 1.05, 0.4, -2.78],
          [i * 1.15, 0.4, -2.78],
          [i * 1.15, 0.5, -2.7],
        ],
        0.02,
        5,
        F ? 6 : 3
      )
      // Tail fins
      b.at([i * 1.5, 0, 0], [0, 0, -i * 0.06], () =>
        b.plate(
          P.A,
          [
            [-1.75, 1.02],
            [-2.2, 1.66],
            [-2.78, 1.74],
            [-2.7, 0.92],
            [-2.3, 0.9],
          ],
          0.12,
          P.B
        )
      )
      flank(b, i, P.A, cells.num(id), 1.68, 1.34, -2.4, 0.44, 0.4)
      flank(b, i, P.A, cells.name(id), 1.62, 0.7, 0.1, 0.84, 0.19)
      if (F) {
        // rubber thrown back along both sills, stones against the front of both wings, rubs along the doors
        stamp(b, P.A, turned(cells.scuff, i), [i * 1.6, 0.43, 0.34], [0, 0, -i], UP, 1.0, 0.4, 9, 4)
        stamp(b, P.A, turned(cells.scuff, i), [i * 1.6, 0.62, -2.18], [0, 0, -i], UP, 1.0, 0.56, 9, 4)
        stamp(b, P.A, cells.scuff, [i * 0.58, 1.0, -1.86], [0, 0, -1], [-1, 0, 0], 1.1, 0.56, 8, 4) // soot behind the vents
        rivets(b, M.dull, [i * 0.86, 1.0, -0.95], [i * 0.86, 1.0, -1.55], 5, [0, 1, 0])
        rivets(b, M.dull, [i * 0.3, 1.01, -1.72], [i * 0.8, 1.01, -1.72], 5, [0, 1, 0])
        stamp(b, P.A, cells.chips, [i * 1.22, 0.88, 2.2], [1, 0, 0], [0, 0.62, -0.785], 0.62, 0.62, 6, 6)
        stamp(b, P.A, turned(cells.scratch, i), [i * 1.6, 0.46, -0.22], [0, 0, -i], UP, 1.0, 0.26, 8, 3)
      }
    }
    skin(
      b,
      (a, z) => (top(a) < 0.06 ? P.B : P.A),
      [
        [-0.4, 0.36, 0.8, 1.42, 2.4],
        [-0.6, 0.4, 0.8, 1.5, 2.4],
        [-1.1, 0.33, 0.8, 1.4, 2.4],
        [-1.7, 0.2, 0.8, 1.2, 2.4],
        [-2.3, 0.07, 0.84, 1.0, 2.4],
      ],
      F ? 16 : 10,
      n,
      { cap: M.strap }
    )
    b.sheet(
      M.screen,
      F ? 20 : 12,
      F ? 3 : 2,
      (i, j) => {
        const a = lerp(-1.95, 1.95, i / (F ? 20 : 12)),
          t = j / (F ? 3 : 2)
        return [
          sin(a) * (0.66 - 0.13 * t),
          0.9 + 0.4 * t - (1 - cos(a)) * 0.02,
          -0.02 + cos(a) * (0.92 - 0.22 * t),
        ]
      },
      { loop: false, flip: 1, crease: 0.2 }
    )
    b.pipe(
      M.steel,
      Array.from({ length: 9 }, (_, j) => {
        const a = lerp(-1.95, 1.95, j / 8)
        return [sin(a) * 0.53, 1.31 - (1 - cos(a)) * 0.02, -0.02 + cos(a) * 0.7]
      }),
      0.026,
      F ? 6 : 4,
      F ? 20 : 10
    )
    plane(
      b,
      (i, j) => (i > 2 ? M.carbon : j === 0 || j === 7 ? P.A : P.B),
      8,
      (s) => [s * 1.5, 1.56, -2.3, 0.46, 0.16],
      { seams: [1, 7] }
    )
    b.box(P.B, [0, 1.665, -2.775], [2.94, 0.17, 0.045], [0.2, 0, 0])
    stamp(b, P.B, cells.name(id), [0, 1.665, -2.803], BACK, [0, 0.98, 0.2], 1.0, 0.16)
    for (const i of sides)
      b.at([i * 0.52, 0, 0], [0, 0, 0], () =>
        b.plate(
          M.carbon,
          [
            [-1.95, 1.0],
            [-2.24, 1.56],
            [-2.6, 1.6],
            [-2.5, 1.0],
          ],
          0.05,
          M.steel
        )
      )
    stamp(b, P.B, cells.num(id), [0, 0.66, 1.62], [1, 0, 0], [0, 0.29, -0.957], 0.5, 0.44, 4, 3)
    b.box(M.black, [0, 0.7, -2.63], [1.7, 0.42, 0.05])
    b.box(M.lens, [0, 0.965, -2.655], [2.4, 0.11, 0.05])
    b.box(M.brake, [0, 0.965, -2.685], [2.32, 0.05, 0.02])
    for (const [x, y, z, r] of kits[1].drawn) bell(b, x, y, z, r, 0.34, F, F ? 16 : 9)
    stamp(b, M.black, cells.num(id), [0, 0.7, -2.66], BACK, UP, 0.26, 0.22)
    for (let j = -3; j <= 3; j++)
      b.at([j * 0.3, 0, 0], [0, 0, 0], () =>
        b.plate(
          M.carbon,
          [
            [-1.9, 0.18],
            [-1.9, 0.26],
            [-2.62, 0.44],
            [-2.68, 0.24],
          ],
          0.035
        )
      )
    slab(
      b,
      M.carbon,
      [
        [2.62, 0.9, 0.17, 0.22],
        [2.3, 1.44, 0.17, 0.22],
        [1.9, 1.44, 0.17, 0.22],
      ],
      0.012
    )
  },
  // DRAYMAN 41, an ore hauler somebody made fast: cab, bull bar, hopper, chimneys, winch, six tyres
  (b, P, id, F) => {
    const K = F ? 16 : 12
    slab(
      b,
      M.matte,
      [
        [2.2, 0.51, 0.31, 0.61],
        [-2.2, 0.51, 0.31, 0.61],
      ],
      0.03
    )
    // Bonnet and radiator
    slab(
      b,
      (f, z) => (f === 't' && abs(z - 1.5) < 0.32 ? P.B : P.A),
      [
        [2.24, 0.6, 0.48, 1.27],
        [1.95, 0.64, 0.46, 1.34],
        [1.82, 0.65, 0.46, 1.345],
        [1.18, 0.67, 0.45, 1.385],
        [0.88, 0.7, 0.44, 1.41],
      ],
      0.05
    )
    slab(
      b,
      P.B,
      [
        [2.36, 0.57, 0.5, 1.3],
        [2.22, 0.6, 0.47, 1.33],
      ],
      0.045
    )
    b.box(M.black, [0, 0.9, 2.355], [0.92, 0.62, 0.03])
    for (let j = -2; j <= 2; j++) b.box(M.steel, [j * 0.185, 0.9, 2.385], [0.085, 0.64, 0.08])
    stamp(b, P.A, cells.num(id), [0, 1.372, 1.02], [-1, 0, 0], [0, 0.997, -0.06], 0.4, 0.24)
    for (const i of sides) {
      rivets(b, M.dull, [i * 0.6, 1.33, 1.88], [i * 0.63, 1.385, 0.98], F ? 7 : 3, [0, 1, 0])
      rivets(b, M.dull, [i * 0.655, 1.22, 1.88], [i * 0.695, 1.28, 0.98], F ? 7 : 3, [1, 0, 0])
      for (let j = 0; j < 5; j++)
        b.box(M.black, [i * 0.665, 0.98, 1.78 - j * 0.1], [0.03, 0.3, 0.05], [0, 0, i * 0.02])
    }
    // Bull bar and bumper
    for (const y of [0.7, 1.18])
      b.pipe(
        M.iron,
        [
          [-1.04, y, 2.22],
          [-0.82, y, 2.58],
          [0, y, 2.63],
          [0.82, y, 2.58],
          [1.04, y, 2.22],
        ],
        0.07,
        F ? 9 : 5,
        F ? 14 : 6
      )
    slab(
      b,
      P.A,
      [
        [2.58, 1.14, 0.27, 0.54],
        [2.36, 1.18, 0.27, 0.54],
      ],
      0.035
    )
    stamp(b, P.A, cells.hazard, [0.72, 0.405, 2.582], [1, 0, 0], UP, 0.74, 0.24)
    stamp(b, P.A, cells.hazard, [-0.72, 0.405, 2.582], [1, 0, 0], UP, 0.74, 0.24)
    b.box(M.matte, [0, 0.4, 2.59], [0.52, 0.2, 0.04])
    for (const i of sides)
      b.pipe(
        M.steel,
        [
          [i * 0.16, 0.36, 2.6],
          [i * 0.16, 0.36, 2.72],
          [i * 0.1, 0.44, 2.72],
          [i * 0.1, 0.44, 2.62],
        ],
        0.028,
        5,
        5
      )
    for (const i of sides) {
      b.pipe(
        M.iron,
        [
          [i * 0.46, 0.5, 2.55],
          [i * 0.46, 1.3, 2.61],
          [i * 0.44, 1.45, 2.44],
          [i * 0.42, 1.4, 2.16],
        ],
        0.07,
        F ? 9 : 5,
        F ? 8 : 4
      )
      // Head lamps in drums
      lampOn(b, i, 0.85, 1.04, 2.26, 0.19, F, M.steel)
      b.box(M.iron, [i * 0.72, 0.94, 2.06], [0.24, 0.1, 0.12])
      guard(
        b,
        (q, j) => (q === 4 || q === 0 ? P.B : P.A),
        i * 0.95,
        i * 1.69,
        0.57,
        1.334,
        0.65,
        0.05,
        2.85,
        F ? 12 : 7,
        0.085
      )
      rivets(b, M.dull, [i * 1.6, 1.31, 1.334], [i * 1.6, 1.31, 1.334], 1, [0, 1, 0])
      // Running board, tank with straps, battery box
      slab(
        b,
        P.A,
        [
          [0.78, 0.24, 0.8, 0.88, i * 0.92],
          [0.36, 0.24, 0.8, 0.88, i * 0.92],
        ],
        0.025
      )
      b.box(M.dull, [i * 0.96, 0.56, 0.28], [0.52, 0.06, 1.0])
      b.box(M.black, [i * 1.215, 0.56, 0.28], [0.02, 0.05, 0.9])
      b.at([i * 0.93, 0.63, -0.16], [0, 0, 0], () => {
        b.lathe(
          M.silver,
          [
            [0, 0.44],
            [0.17, 0.43],
            [0.225, 0.38],
            [0.225, -0.38],
            [0.17, -0.43],
            [0, -0.44],
          ],
          F ? 18 : 9,
          { crease: 0.5 }
        )
        for (const z of [0.2, -0.2])
          b.lathe(
            P.B,
            [
              [0.228, z + 0.04],
              [0.245, z + 0.035],
              [0.245, z - 0.035],
              [0.228, z - 0.04],
            ],
            F ? 18 : 9
          )
        b.tube(M.brake, [i * 0.02, 0.24, 0.3], 0.05, 0.05, 0.06, undefined, 8)
      })
      // Door: a sheet with a frame, a handle and the number
      slab(
        b,
        P.A,
        [
          [0.74, 0.035, 0.62, 1.33, i * 0.735],
          [-0.58, 0.035, 0.62, 1.33, i * 0.735],
        ],
        0.03
      )
      flank(b, i, P.A, cells.num(id), 0.775, 1.0, 0.12, 0.66, 0.5)
      b.box(M.steel, [i * 0.785, 1.2, -0.4], [0.03, 0.045, 0.18])
      rivets(b, M.dull, [i * 0.768, 0.69, 0.66], [i * 0.768, 0.69, -0.5], F ? 8 : 4, [1, 0, 0])
      // Cab posts, all a little out of true
      b.pipe(
        P.A,
        [
          [i * 0.69, 1.36, 0.86],
          [i * 0.67, 1.9, 0.74],
          [i * 0.63, 2.52, 0.56],
        ],
        0.085,
        F ? 6 : 4,
        2,
        { crease: 0.8 }
      )
      b.pipe(
        P.A,
        [
          [i * 0.69, 1.36, -0.72],
          [i * 0.7, 1.95, -0.8],
          [i * 0.66, 2.5, -0.78],
        ],
        0.095,
        F ? 6 : 4,
        2,
        { crease: 0.8 }
      )
      b.pipe(
        M.iron,
        [
          [i * 0.8, 1.4, 0.78],
          [i * 1.04, 1.52, 0.76],
          [i * 1.06, 2.0, 0.74],
          [i * 0.72, 2.08, 0.7],
        ],
        0.032,
        F ? 6 : 4,
        F ? 9 : 4
      )
      b.box(M.matte, [i * 1.06, 1.75, 0.75], [0.26, 0.46, 0.09])
      b.box(M.silver, [i * 1.06, 1.75, 0.695], [0.2, 0.38, 0.012])
      // Chimneys: a shield below, a stained pipe, black mouths that lean out
      upright(b, [i * 0.93, 0.72, -0.88], [0.05, 0, -i * 0.06], () => {
        b.tint = (p) => clamp(1.15 - 0.62 * clamp((p.y - 1.9) / 0.95), 0.3, 1.15)
        b.lathe(
          (j) =>
            [M.black, M.dull, stain[2], stain[3], stain[2], stain[4], M.steel, M.iron, M.iron, M.iron][j] ||
            M.dull,
          [
            [0, 1.62],
            [0.105, 2.13],
            [0.15, 2.17],
            [0.165, 2.12],
            [0.128, 1.98],
            [0.118, 1.8],
            [0.118, 1.7],
            [0.175, 1.68],
            [0.18, 1.62],
            [0.18, 0.66],
            [0.12, 0.58],
            [0.12, 0],
          ],
          F ? 16 : 8,
          { crease: 0.6 }
        )
        b.tint = null
        if (F)
          b.fine(() => {
            for (let j = 0; j < 6; j++)
              for (const s of [-1, 0, 1])
                b.box(
                  M.black,
                  [s * 0.075, -0.176 + abs(s) * 0.012, 0.78 + j * 0.145],
                  [0.045, 0.03, 0.085],
                  [0, 0, s * 0.45]
                )
          })
        for (const z of [0.8, 1.52]) b.ring(M.steel, [0, 0, z], 0.185, 0.022, undefined, F ? 16 : 9)
      })
      b.pipe(
        M.iron,
        [
          [i * 0.7, 1.3, -0.8],
          [i * 0.9, 1.3, -0.88],
        ],
        0.055,
        6,
        1
      )
      b.pipe(
        M.iron,
        [
          [i * 0.66, 2.2, -0.78],
          [i * 0.92, 2.18, -0.92],
        ],
        0.04,
        6,
        1
      )
      // Mud flaps with a painted hem
      b.at([i * 1.31, 0.64, -2.05], [-0.1, 0, 0], () => {
        b.box(M.matte, [0, 0, 0], [0.76, 0.5, 0.05])
        b.box(M.steel, [0, -0.24, -0.01], [0.76, 0.05, 0.055])
        stamp(b, M.matte, cells.hazard, [0, -0.13, -0.028], BACK, UP, 0.7, 0.15)
      })
      b.box(M.matte, [i * 0.88, 0.92, -2.1], [0.4, 0.24, 0.08])
      b.box(M.lens, [i * 0.88, 0.92, -2.145], [0.34, 0.18, 0.03])
      b.box(M.brake, [i * 0.88, 0.92, -2.165], [0.27, 0.11, 0.02])
    }
    // Tub, open cab, roof with a peak and four lamps
    slab(
      b,
      (f) => (f === 't' ? M.matte : P.A),
      [
        [0.93, 0.7, 0.44, 1.4],
        [-0.82, 0.7, 0.46, 1.45],
      ],
      0.04
    )
    for (const i of sides)
      b.pipe(
        M.strap,
        [
          [i * 0.69, 1.43, 0.8],
          [i * 0.72, 1.42, 0.2],
          [i * 0.71, 1.45, -0.7],
        ],
        0.07,
        F ? 7 : 5,
        3
      )
    b.pipe(
      M.strap,
      [
        [-0.6, 1.5, -0.7],
        [0, 1.54, -0.74],
        [0.6, 1.5, -0.7],
      ],
      0.075,
      F ? 7 : 5,
      4
    )
    b.pipe(
      P.A,
      [
        [-0.64, 2.4, 0.6],
        [0, 2.45, 0.62],
        [0.64, 2.4, 0.6],
      ],
      0.06,
      5,
      3
    )
    slab(
      b,
      (f) => (f === 'b' ? M.matte : P.A),
      [
        [1.04, 0.68, 2.46, 2.53],
        [0.8, 0.76, 2.47, 2.62],
        [0.2, 0.78, 2.5, 2.67],
        [-0.45, 0.78, 2.5, 2.67],
        [-0.9, 0.75, 2.46, 2.61],
      ],
      0.035
    )
    for (const x of [-0.42, 0, 0.42]) b.box(P.A, [x, 2.655, -0.12], [0.07, 0.05, 1.0])
    for (const i of sides)
      rivets(b, M.dull, [i * 0.72, 2.655, 0.55], [i * 0.72, 2.655, -0.6], F ? 8 : 4, [0, 1, 0])
    b.box(M.matte, [0, 2.7, 0.4], [1.46, 0.07, 0.12])
    for (const x of [-0.54, -0.18, 0.18, 0.54]) lampOn(b, 1, x, 2.83, 0.5, 0.135, F, M.steel)
    slab(
      b,
      P.B,
      [
        [-0.9, 0.7, 2.47, 2.71],
        [-0.97, 0.7, 2.47, 2.71],
      ],
      0.02
    )
    stamp(b, P.B, cells.name(id), [0, 2.59, -0.973], BACK, [0, 1, 0], 1.1, 0.2)
    // Hopper: wide mouth, ribs, ore heaped over the rim
    const rim = (y, w, z0, z1, q = 0.05) => [
      [w, y, z0 - q],
      [w - q, y, z0],
      [q - w, y, z0],
      [-w, y, z0 - q],
      [-w, y, z1 + q],
      [q - w, y, z1],
      [w - q, y, z1],
      [w, y, z1 + q],
    ]
    const H = [
      rim(0.74, 0.42, -1.02, -1.58),
      rim(0.8, 0.45, -1.02, -1.62),
      rim(1.4, 0.78, -0.98, -1.88),
      rim(1.41, 0.85, -0.93, -1.95),
      rim(1.6, 0.88, -0.92, -1.98),
      rim(1.61, 0.76, -1.04, -1.86),
      rim(1.36, 0.7, -1.06, -1.8),
    ]
    b.sheet(
      (i, j) => (j > 1 && j < 4 ? P.B : j > 3 ? M.iron : P.A),
      8,
      6,
      (i, j) => H[j][i],
      { crease: 0.6 }
    )
    for (const i of sides) {
      for (const z of [-1.14, -1.45, -1.72])
        b.box(P.B, [i * 0.655, 1.1, z], [0.075, 0.7, 0.085], [0, 0, -i * 0.5])
      b.box(P.B, [i * 0.57, 1.1, -1.775], [0.085, 0.7, 0.075], [-0.41, 0, -i * 0.5])
      rivets(b, M.steel, [i * 0.72, 1.505, -1.985], [i * 0.12, 1.505, -1.985], F ? 5 : 3, [0, 0, 1])
    }
    // Ore: dark rock with a crust of sulphur on what faces up
    const r = random(41),
      ore = [mat(0x3a2b22, 0.25), mat(0x4a3526, 0.25)],
      crust = mat(0x9a7420, 0.2)
    for (let j = 0; j < (F ? 13 : 8); j++) {
      const a = j * 2.4,
        q = Math.sqrt(j / 13),
        s = 0.2 + r() * 0.09,
        n = F ? 9 : 5,
        k = F ? 6 : 3,
        o = [r() * 6, r() * 6, r() * 6],
        c = [cos(a) * q * 0.6, 1.56 + 0.26 * (1 - q) + r() * 0.05, -1.45 + sin(a) * q * 0.34],
        rock = ore[j % 2]
      b.at(c, [(r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7], () =>
        b.sheet(
          (u, w) => (w > k * 0.62 + ((u % 3) - 1) * 0.7 ? crust : rock),
          n,
          k,
          (u, w) => {
            const h = (w / k - 0.5) * 3.0,
              a = (u / n) * TAU,
              e =
                s *
                (1 +
                  0.22 * sin(a * 2 + o[0]) * cos(h) +
                  0.18 * sin(a * 3 + o[1] + h * 2) +
                  0.13 * cos(h * 3 + o[2]))
            return [cos(a) * cos(h) * e, sin(h) * e * 0.75, sin(a) * cos(h) * e]
          },
          { crease: 0.55 }
        )
      )
    }
    stamp(b, P.A, cells.num(id), [0, 1.19, -1.793], BACK, [0, 0.918, -0.397], 0.56, 0.4)
    // Winch
    for (const i of sides)
      b.at([i * 0.46, 0, 0], [0, 0, 0], () =>
        b.plate(
          P.B,
          [
            [-1.66, 0.5],
            [-1.76, 0.86],
            [-1.95, 0.98],
            [-2.2, 0.96],
            [-2.36, 0.82],
            [-2.32, 0.5],
          ],
          0.085,
          M.dull
        )
      )
    b.tube(M.dull, [0, 0.79, -2.12], 0.12, 0.12, 0.86, [0, 0, X], F ? 16 : 8)
    for (let j = 0; j < (F ? 11 : 5); j++)
      b.ring(
        M.copper,
        [-0.36 + (j * 0.72) / ((F ? 11 : 5) - 1), 0.79, -2.12],
        0.135 + 0.012 * (j % 2),
        F ? 0.04 : 0.075,
        [0, X, 0],
        F ? 16 : 9
      )
    b.pipe(
      M.copper,
      [
        [0.06, 0.7, -2.25],
        [0.05, 0.6, -2.36],
        [0.03, 0.5, -2.44],
      ],
      0.026,
      5,
      3
    )
    b.pipe(
      M.steel,
      [
        [0.03, 0.52, -2.44],
        [0.03, 0.38, -2.46],
        [-0.07, 0.3, -2.46],
        [-0.14, 0.38, -2.46],
        [-0.12, 0.45, -2.46],
      ],
      [0.05, 0.045, 0.04, 0.035, 0.015],
      7,
      8
    )
    for (const i of sides) slot(b, i * 0.5, 0.64, -2.52, 0.3, 0.175, 0.62, F)
    // Solid axles on leaf springs
    for (const j of sides) {
      const z = j * 1.334
      b.bone(
        1,
        (p) => clamp((abs(p.x) - 0.3) / 0.68),
        () => {
          b.pipe(
            M.iron,
            [
              [-0.98, 0.56, z],
              [0, 0.5, z],
              [0.98, 0.56, z],
            ],
            0.11,
            F ? 9 : 5,
            4
          )
          b.ball(M.iron, [0, 0.5, z], [0.24, 0.24, 0.22], undefined, 0, F ? 12 : 7)
        }
      )
      for (const i of sides) {
        b.bone(
          1,
          (p) => clamp((abs(p.x) - 0.45) / 0.5),
          () => {
            for (const q of [0, 1, 2])
              b.box(M.dull, [i * 0.68, 0.62 + q * 0.05, z], [0.13, 0.042, 1.05 - q * 0.26])
          }
        )
        knuckle(b, P, i, z, 0.56, F)
      }
    }
  },
  // MANTIS 88, an insect: a narrow body hung high between long bent legs, engines on the knees
  (b, P, id, F) => {
    const K = F ? 18 : 10,
      n = F ? 3 : 1
    skin(
      b,
      (a, z) =>
        low(a)
          ? M.carbon
          : top(a) < 0.1 && z < 0.9 && z > -0.8
            ? M.strap
            : top(a) < 0.06 && z > 0.9
              ? P.B
              : P.A,
      [
        [2.92, 0.03, 0.7, 0.76, 2],
        [2.45, 0.1, 0.68, 0.88, 2.2],
        [1.8, 0.2, 0.66, 1.04, 2.3],
        [1.1, 0.29, 0.66, 1.14, 2.4],
        [0.4, 0.32, 0.68, 1.06, 2.5],
        [-0.4, 0.3, 0.72, 1.04, 2.5],
        [-0.95, 0.26, 0.78, 1.16, 2.4],
      ],
      K,
      n,
      { seams: [1 * n, 2 * n, 3 * n, 4 * n] }
    )
    // Tail in overlapping rings, curling up
    const T0 = curve(
        [
          [-0.8, 0.98, 0.25],
          [-1.25, 1.05, 0.27],
          [-1.65, 1.2, 0.245],
          [-2.0, 1.42, 0.19],
          [-2.28, 1.66, 0.11],
          [-2.42, 1.84, 0.03],
        ],
        F ? 4 : 2
      ),
      N = T0.length - 1
    b.sheet(
      (i, j) => {
        const k = Math.floor(j / (F ? 2 : 1))
        return i > K * 0.6 && i < K * 0.9 ? M.carbon : k % 2 ? P.B : P.A
      },
      K,
      N,
      (i, j) => {
        const [z, y, r] = T0[j],
          p = T0[Math.max(0, j - 1)],
          q = T0[Math.min(N, j + 1)],
          l = Math.hypot(q[0] - p[0], q[1] - p[1]),
          a = ((i + 0.5) / K) * TAU,
          h = sin(a) * r * 0.9 * (F && j % 2 ? 0.92 : 1.04)
        return [
          cos(a) * r * (F && j % 2 ? 0.92 : 1.04),
          y - ((q[0] - p[0]) / l) * h,
          z + ((q[1] - p[1]) / l) * h,
        ]
      },
      { crease: 0.5, cap: M.carbon }
    )
    b.box(M.brake, [0, 1.62, -2.36], [0.09, 0.22, 0.03], [-0.65, 0, 0])
    stamp(b, P.A, cells.num(id), [0, 1.12, 1.12], [1, 0, 0], [0, 0.13, -0.991], 0.26, 0.26, 4, 2)
    for (const i of sides) {
      flank(b, i, P.A, cells.name(id), 0.318, 0.9, 0.36, 0.62, 0.14)
      blade(
        b,
        M.carbon,
        [
          [i * 0.06, 1.6, -2.02, 0.3],
          [i * 0.3, 1.86, -2.22, 0.26],
          [i * 0.46, 2.06, -2.4, 0.12],
        ],
        0.05,
        F ? 2 : 1
      )
      // Lamps set like long eyes, feelers, folded blades
      b.ball(M.lens, [i * 0.17, 0.9, 2.0], [0.09, 0.08, 0.26], [0.12, i * -0.2, 0], 0, F ? 12 : 7)
      b.box(M.lamp, [i * 0.205, 0.92, 2.12], [0.03, 0.055, 0.24], [0.12, i * -0.2, 0])
      b.pipe(
        M.carbon,
        [
          [i * 0.1, 0.95, 2.05],
          [i * 0.34, 1.36, 2.3],
          [i * 0.66, 1.62, 2.16],
          [i * 0.88, 1.62, 1.82],
        ],
        [0.032, 0.026, 0.022, 0.016],
        5,
        F ? 10 : 5
      )
      b.pipe(
        M.iron,
        [
          [i * 0.22, 0.84, 1.55],
          [i * 0.5, 1.06, 1.92],
          [i * 0.62, 1.02, 2.22],
        ],
        [0.085, 0.095, 0.07],
        F ? 8 : 5,
        F ? 6 : 3
      )
      b.ball(M.iron, [i * 0.62, 1.02, 2.22], [0.09, 0.09, 0.09], undefined, 0, F ? 10 : 6)
      blade(
        b,
        (q, t) => (q === 0 || q === 6 ? M.steel : P.B),
        [
          [i * 0.62, 1.06, 2.3, 0.22],
          [i * 0.56, 0.74, 2.62, 0.26],
          [i * 0.44, 0.36, 2.8, 0.1],
        ],
        0.06,
        F ? 3 : 2
      )
      for (const j of sides) {
        // legs
        const z = j * 1.334,
          ky = j < 0 ? 1.46 : 1.32,
          knee = [i * 0.98, ky, z + j * 0.02],
          w = (p) => clamp((abs(p.x) - 0.35) / 0.6) * clamp((1.75 - p.y) / 0.45)
        b.bone(1, w, () => {
          b.pipe(
            (q, k) => (k < 1 ? M.iron : M.dull),
            [[i * 0.24, 0.96, z * 0.52], [i * 0.56, 1.2, z * 0.78], knee],
            [0.15, 0.13, 0.1],
            F ? 10 : 6,
            F ? 7 : 3,
            { crease: 0.3 }
          )
          b.ball(M.iron, knee, [0.135, 0.135, 0.135], undefined, 0, F ? 12 : 7)
          b.pipe(
            M.block,
            [knee, [i * 1.03, 1.0, z + j * 0.1], [i * 0.99, 0.56, z]],
            [0.095, 0.1, 0.065],
            F ? 8 : 5,
            F ? 5 : 3
          )
          b.pipe(
            M.dull,
            [
              [i * 0.3, 0.78, z * 0.6],
              [i * 0.72, 0.92, z * 0.86],
              [i * 0.96, 0.7, z],
            ],
            0.045,
            F ? 6 : 5,
            4
          )
        })
        b.bone(1, w, () => {
          // a cylinder under each thigh, a hose that follows the shin, a collar where the paint ends
          b.pipe(
            M.steel,
            [
              [i * 0.4, 0.88, z * 0.66],
              [i * 0.86, ky - 0.18, z * 0.94],
            ],
            0.038,
            F ? 7 : 4,
            1
          )
          b.pipe(
            M.block,
            [
              [i * 0.38, 0.86, z * 0.65],
              [i * 0.64, (ky + 0.7) / 2, z * 0.8],
            ],
            0.062,
            F ? 8 : 4,
            1
          )
          b.ball(M.block, [i * 0.56, 1.2, z * 0.78], [0.155, 0.155, 0.13], undefined, 0, F ? 11 : 6)
          b.ball(
            M.steel,
            [knee[0] + i * 0.115, knee[1], knee[2]],
            [0.05, 0.065, 0.065],
            undefined,
            0,
            F ? 8 : 5
          )
          b.pipe(
            M.seam,
            [
              [i * 0.3, 1.06, z * 0.6],
              [i * 0.62, 1.36, z * 0.86],
              [i * 0.9, ky + 0.12, z * 1.02],
              [i * 1.1, 1.05, z * 1.05],
              [i * 1.02, 0.7, z],
            ],
            0.026,
            F ? 5 : 3,
            F ? 12 : 5
          )
          b.pipe(
            M.copper,
            [
              [i * 0.86, ky - 0.08, z + j * 0.13],
              [i * 0.92, 1.0, z + j * 0.2],
              [i * 0.97, 0.66, z + j * 0.1],
            ],
            0.022,
            F ? 5 : 3,
            F ? 6 : 3
          )
        })
        if (j > 0)
          b.at(knee, [0, 0, 0], () =>
            blade(
              b,
              M.carbon,
              [
                [0, 0.05, 0.1, 0.26],
                [i * 0.05, 0.2, -0.06, 0.2],
                [i * 0.09, 0.34, -0.2, 0.06],
              ],
              0.05,
              1
            )
          )
        knuckle(b, P, i, z, 0.52, F)
      }
      // Engines on the rear knees
      b.at([i * 0.86, 1.6, 0], [0, 0, 0], () =>
        b.lathe(
          (j) => [M.black, P.B, P.A, P.A, P.B, M.iron, M.iron][j] || M.iron,
          [
            [0, -0.86],
            [0.17, -0.8],
            [0.22, -0.86],
            [0.255, -1.1],
            [0.255, -1.45],
            [0.235, -1.68],
            [0.17, -1.76],
            [0.15, -1.84],
          ],
          F ? 18 : 10,
          { crease: 0.45 }
        )
      )
      bell(b, i * 0.86, 1.6, -2.26, 0.25, 0.46, F, F ? 18 : 11)
      b.box(M.block, [i * 0.9, 1.4, -1.32], [0.16, 0.24, 0.36])
      for (const z of [-1.14, -1.5])
        b.at([i * 0.86, 1.6, 0], [0, 0, 0], () =>
          b.lathe(
            M.steel,
            [
              [0.256, z + 0.025],
              [0.272, z + 0.018],
              [0.272, z - 0.018],
              [0.256, z - 0.025],
            ],
            F ? 18 : 10
          )
        )
      b.pipe(
        M.copper,
        [
          [i * 0.18, 1.1, -0.9],
          [i * 0.4, 1.42, -1.0],
          [i * 0.64, 1.62, -1.2],
        ],
        0.038,
        F ? 6 : 4,
        F ? 8 : 4
      )
      b.pipe(
        M.seam,
        [
          [i * 0.16, 1.06, -1.06],
          [i * 0.42, 1.3, -1.22],
          [i * 0.64, 1.52, -1.4],
        ],
        0.032,
        F ? 6 : 4,
        F ? 8 : 4
      )
      for (let k = 0; k < 4; k++)
        b.box(M.black, [i * 0.315, 0.93, -0.06 - k * 0.11], [0.05, 0.14, 0.045], [0.4, 0, 0])
      rivets(b, M.dull, [i * 0.27, 1.03, 1.1], [i * 0.18, 0.96, 1.72], F ? 6 : 3, [0, 1, 0])
      rivets(b, M.dull, [i * 0.34, 0.9, 0.9], [i * 0.345, 0.9, 0.66], F ? 3 : 2, [1, 0, 0])
      flank(b, i, P.A, cells.num(id), 1.118, 1.61, -1.32, 0.25, 0.22)
    }
  },
  // CORSAIR 13, a hot rod: the engine stands in the open in front of the driver, one big bell behind
  (b, P, id, F) => {
    const K = F ? 18 : 12,
      n = F ? 2 : 1,
      chrome = M.silver
    skin(
      b,
      (a, z) =>
        low(a)
          ? M.carbon
          : top(a) < 0.15 && z > 0.42 && z < 1.72
            ? M.matte
            : top(a) < 0.17 && z < 0.0 && z > -1.02
              ? M.matte
              : P.A,
      [
        [2.28, 0.27, 0.34, 0.92, 3],
        [1.7, 0.33, 0.32, 0.92, 3.2],
        [1.0, 0.4, 0.32, 0.92, 3.4],
        [0.3, 0.47, 0.3, 0.98, 3.4],
        [-0.3, 0.54, 0.3, 1.04, 3.2],
        [-1.0, 0.55, 0.3, 1.1, 3],
        [-1.6, 0.47, 0.32, 1.1, 2.6],
        [-1.96, 0.36, 0.4, 1.04, 2.3],
        [-2.02, 0.33, 0.42, 1.02, 2.2],
      ],
      K,
      n,
      { seams: [3 * n, 4 * n, 6 * n] }
    )
    // Radiator shell
    b.sheet(
      (i, j) => (j === 1 ? chrome : j === 0 ? P.A : M.black),
      F ? 22 : 14,
      3,
      (i, j) => {
        const a = ((i + 0.5) / (F ? 22 : 14)) * TAU,
          [k, z] = [
            [1, 2.18],
            [1.04, 2.36],
            [0.86, 2.38],
            [0.8, 2.33],
          ][j],
          y = sin(a)
        return [Math.sign(cos(a)) * abs(cos(a)) ** 0.7 * 0.32 * k * (y < 0 ? 0.84 : 1), 0.7 + y * 0.42 * k, z]
      },
      { crease: 0.6, cap: M.black }
    )
    for (let j = -2; j <= 2; j++) b.box(chrome, [j * 0.095, 0.7, 2.355], [0.035, 0.62 - 0.09 * j * j, 0.03])
    b.tube(M.steel, [0, 0.52, 2.52], 0.135, 0.135, 0.6, [0, 0, X], F ? 16 : 9)
    for (const x of [-0.17, 0.17]) b.ring(M.strap, [x, 0.52, 2.52], 0.138, 0.02, [0, X, 0], F ? 16 : 9)
    b.tube(P.B, [0, 0.67, 2.52], 0.05, 0.05, 0.06, undefined, F ? 10 : 6)
    cockpit(b, 0.43, (s) => 1.08 + (s < 0 ? 0.03 : 0), -0.02, -1.02, 0.075, F)
    // The engine: block, two banks of four, blower, scoop, eight open pipes
    b.box(M.block, [0, 0.98, 1.08], [0.5, 0.3, 1.14])
    b.box(M.iron, [0, 1.16, 1.08], [0.3, 0.14, 1.1])
    b.box(M.dull, [0, 1.33, 1.06], [0.4, 0.26, 0.84])
    for (let j = 0; j < (F ? 7 : 4); j++)
      b.box(M.block, [0, 1.33, 0.7 + (j * 0.72) / ((F ? 7 : 4) - 1)], [0.45, 0.29, 0.045])
    b.tube(M.dull, [0, 1.33, 1.56], 0.16, 0.16, 0.09, [X, 0, 0], F ? 16 : 9)
    b.tube(M.dull, [0, 0.86, 1.7], 0.2, 0.2, 0.09, [X, 0, 0], F ? 16 : 9)
    b.box(M.strap, [0, 1.1, 1.63], [0.3, 0.46, 0.07])
    skin(
      b,
      (a, z) => P.A,
      [
        [1.44, 0.27, 1.48, 1.78, 4],
        [1.2, 0.26, 1.46, 1.8, 4],
        [0.84, 0.19, 1.46, 1.66, 3.4],
        [0.66, 0.1, 1.46, 1.56, 3],
      ],
      F ? 14 : 9,
      1,
      { cap: M.black }
    )
    for (const x of [-0.13, 0, 0.13])
      b.tube(chrome, [x, 1.63, 1.455], 0.055, 0.055, 0.03, [X, 0, 0], F ? 10 : 7)
    for (const i of sides) {
      slab(
        b,
        P.B,
        [
          [1.62, 0.13, 1.06, 1.17, i * 0.36],
          [0.54, 0.13, 1.06, 1.17, i * 0.36],
        ],
        0.03
      )
      b.box(M.block, [i * 0.36, 0.98, 1.08], [0.22, 0.16, 1.1], [0, 0, -i * 0.4])
      for (let j = 0; j < (F ? 4 : 0); j++) {
        b.pipe(
          M.strap,
          [
            [i * 0.1, 1.2, 1.46 - j * 0.26],
            [i * 0.26, 1.27, 1.46 - j * 0.26],
            [i * 0.37, 1.18, 1.46 - j * 0.26],
          ],
          0.022,
          5,
          5
        )
        b.ball(M.copper, [i * 0.37, 1.175, 1.46 - j * 0.26], [0.035, 0.03, 0.035], undefined, 0, 6)
      }
      b.pipe(
        M.copper,
        [
          [i * 0.1, 1.52, 0.9],
          [i * 0.24, 1.44, 0.72],
          [i * 0.22, 1.1, 0.58],
        ],
        0.024,
        F ? 5 : 3,
        F ? 6 : 3
      )
      for (let j = 0; j < 4; j++) {
        const z = 1.46 - j * 0.26
        b.pipe(
          (q, k) => (k < 1 ? M.steel : stain[Math.min(7, k)]),
          [
            [i * 0.34, 0.98, z],
            [i * 0.58, 0.95, z - 0.03],
            [i * 0.74, 1.14, z - 0.12],
            [i * 0.88, 1.46, z - 0.3],
          ],
          [0.062, 0.066, 0.07, 0.078],
          F ? 8 : 5,
          F ? 7 : 4,
          { cap: M.black }
        )
      }
      // Side pipe with a shield, ending ahead of the fat tyre
      b.pipe(
        (q, k) => (k > (F ? 8 : 4) ? M.black : k % 4 === 1 ? M.dull : chrome),
        [
          [i * 0.5, 0.62, 1.55],
          [i * 0.68, 0.44, 1.25],
          [i * 0.72, 0.42, 0.4],
          [i * 0.76, 0.42, -0.42],
          [i * 0.9, 0.42, -0.62],
        ],
        [0.07, 0.1, 0.105, 0.105, 0.12],
        F ? 10 : 6,
        F ? 10 : 5
      )
      for (let j = 0; j < (F ? 8 : 4); j++) {
        const z = 0.42 - j * (F ? 0.075 : 0.15)
        b.box(M.black, [i * (0.468 + 0.1 * (0.42 - z)), 0.8, z], [0.05, 0.17, 0.036], [0.35, 0, 0])
      }
      b.pipe(
        M.foil,
        [
          [i * 0.335, 0.68, 2.1],
          [i * 0.385, 0.68, 1.2],
          [i * 0.478, 0.68, 0.45],
          [i * 0.545, 0.72, -0.3],
          [i * 0.556, 0.78, -1.0],
          [i * 0.47, 0.8, -1.6],
        ],
        0.013,
        4,
        F ? 16 : 6
      )
      rivets(b, M.steel, [i * 0.36, 0.935, 0.3], [i * 0.46, 1.055, -0.02], F ? 4 : 2, [0, 1, 0])
      rivets(b, M.steel, [i * 0.545, 0.98, -0.3], [i * 0.55, 1.0, -1.2], F ? 7 : 3, [1, 0.3, 0])
      lampOn(b, i, 0.52, 0.86, 2.1, 0.135, F, M.steel)
      b.pipe(
        M.iron,
        [
          [i * 0.28, 0.7, 2.1],
          [i * 0.52, 0.74, 2.0],
        ],
        0.035,
        5,
        1
      )
      flank(b, i, P.A, cells.name(id), 0.52, 0.545, 0.14, 0.56, 0.13)
      b.box(M.lens, [i * 0.34, 1.12, -2.02], [0.2, 0.13, 0.08], [-0.3, 0, 0])
      b.tube(M.brake, [i * 0.34, 1.12, -2.08], 0.055, 0.055, 0.03, [X + 0.3, 0, 0], F ? 12 : 7)
      // Dropped front axle on a leaf, ladder bars behind
      link(
        b,
        chrome,
        [
          [i * 0.1, 0.4, 1.42],
          [i * 0.62, 0.38, 1.4],
          [i * 0.98, 0.46, 1.334],
        ],
        0.055,
        F ? 8 : 5,
        4,
        0.2
      )
      link(
        b,
        M.iron,
        [
          [i * 0.42, 0.52, 0.62],
          [i * 0.98, 0.46, 1.3],
        ],
        0.035,
        5,
        1,
        0.42
      )
      link(
        b,
        M.iron,
        [
          [i * 0.3, 0.84, 1.34],
          [i * 0.9, 0.5, 1.34],
        ],
        0.05,
        6,
        1,
        0.3
      )
      link(
        b,
        M.iron,
        [
          [i * 0.2, 0.62, -1.334],
          [i * 0.98, 0.62, -1.334],
        ],
        0.11,
        F ? 10 : 6,
        1,
        0.3
      )
      link(
        b,
        chrome,
        [
          [i * 0.5, 0.5, -0.4],
          [i * 0.86, 0.52, -1.24],
        ],
        0.045,
        6,
        1,
        0.5
      )
      knuckle(b, P, i, 1.334, 0.4, F)
      knuckle(b, P, i, -1.334, 0.62, F)
    }
    // Headrest that grows into the fin
    skin(
      b,
      () => P.A,
      [
        [-1.02, 0.24, 1.0, 1.62, 2.4],
        [-1.25, 0.26, 1.0, 1.66, 2.4],
        [-1.7, 0.17, 1.0, 1.5, 2.4],
        [-2.2, 0.06, 0.98, 1.2, 2.4],
      ],
      F ? 14 : 9,
      n,
      { cap: M.strap }
    )
    b.plate(
      P.A,
      [
        [-1.16, 1.42],
        [-1.5, 1.86],
        [-1.98, 2.3],
        [-2.62, 2.58],
        [-2.7, 2.5],
        [-2.44, 1.86],
        [-2.36, 1.06],
        [-1.7, 1.02],
      ],
      0.085,
      P.B
    )
    for (const i of sides) flank(b, i, P.A, cells.num(id), 0.0435, 1.88, -2.08, 0.56, 0.5)
    b.box(M.brake, [0, 2.28, -2.62], [0.05, 0.26, 0.03], [-0.36, 0, 0])
    b.box(P.B, [0, 0.385, -2.24], [1.1, 0.09, 0.1])
    bell(b, 0, 0.74, -2.62, 0.43, 0.62, F)
    b.at([0, 0.74, 0], [0, 0, 0], () =>
      b.lathe(
        (j) => (j ? M.iron : chrome),
        [
          [0.4, -1.98],
          [0.42, -2.06],
          [0.3, -2.12],
          [0.2, -2.14],
        ],
        F ? 20 : 12
      )
    )
    b.box(M.matte, [0.5, 0.6, -2.3], [0.36, 0.28, 0.06])
    b.box(M.matte, [-0.5, 0.6, -2.3], [0.36, 0.28, 0.06])
    for (const i of sides) stamp(b, M.matte, cells.num(id), [i * 0.62, 0.62, -2.335], BACK, UP, 0.34, 0.27)
  },
  // HALCYON 56, tomorrow as 1955 drew it: a polished shell, a glass dome, a ring for a wing
  (b, P, id, F) => {
    const K = F ? 26 : 16,
      n = F ? 3 : 2
    skin(
      b,
      (a, z) => (top(a) < 0.12 && z < 0.42 && z > -0.7 ? M.matte : P.A),
      [
        [2.4, 0.24, 0.54, 1.0, 2],
        [2.15, 0.42, 0.4, 1.1, 2],
        [1.6, 0.62, 0.3, 1.16, 2.1],
        [0.9, 0.78, 0.26, 1.2, 2.2],
        [0.1, 0.84, 0.26, 1.24, 2.2],
        [-0.7, 0.74, 0.32, 1.26, 2.1],
        [-1.3, 0.5, 0.62, 1.34, 2],
        [-1.75, 0.36, 0.94, 1.54, 2],
        [-2.05, 0.4, 0.94, 1.74, 2],
        [-2.1, 0.42, 0.93, 1.76, 2],
      ],
      K,
      n,
      { cap: null, seams: [2 * n, 3 * n, 5 * n, 6 * n] }
    )
    // Open nose with a cone, like an early jet
    b.at([0, 0.77, 0], [0, 0, 0], () => {
      b.lathe(
        (j) => [M.black, M.silver, M.silver, M.silver][j],
        [
          [0.13, 2.18],
          [0.185, 2.42],
          [0.225, 2.47],
          [0.27, 2.42],
          [0.3, 2.34],
        ],
        F ? 24 : 14,
        { crease: 0.2 }
      )
      b.lathe(
        (j) => (j ? P.B : M.lamp),
        [
          [0, 2.62],
          [0.05, 2.56],
          [0.12, 2.36],
          [0.15, 2.2],
        ],
        F ? 16 : 9,
        { crease: 0.2 }
      )
    })
    for (const i of sides) {
      for (let j = 0; j < 3; j++) {
        const z = 1.02 - j * 0.34
        b.at([i * (0.765 + 0.022 * j), 0.98, z], [0, i * X, 0], () =>
          b.at([0, 0, 0], [-0.55, 0, 0], () =>
            b.lathe(
              (q) => [M.black, M.silver, M.silver][q],
              [
                [0, 0.0],
                [0.075, 0.02],
                [0.1, 0.035],
                [0.115, -0.02],
              ],
              F ? 16 : 9,
              { flip: 1 }
            )
          )
        )
      }
      flank(b, i, P.A, cells.name(id), 0.84, 0.56, -0.4, 0.52, 0.13)
      for (const q of [
        [
          [i * 0.415, 0.75, 2.15],
          [i * 0.615, 0.73, 1.6],
          [i * 0.775, 0.73, 0.9],
          [i * 0.815, 0.74, 0.5],
        ],
        [
          [i * 0.835, 0.755, -0.06],
          [i * 0.74, 0.79, -0.7],
          [i * 0.5, 0.98, -1.3],
          [i * 0.365, 1.24, -1.72],
        ],
      ])
        b.pipe(M.dull, q, [0.014, 0.022, 0.022, 0.016], F ? 6 : 4, F ? 12 : 5) // one thin strip along the widest line
      rivets(b, M.steel, [i * 0.8, 0.9, 0.55], [i * 0.83, 0.92, -0.25], F ? 6 : 3, [1, 0.1, 0])
      b.at([i * 0.775, 0.7, 0.22], [0, i * X, 0], () =>
        b.lathe(
          (j) => (j > 1 ? M.matte : M.silver),
          [
            [0.25, -0.06],
            [0.25, 0.07],
            [0.225, 0.08],
            [0, 0.078],
          ],
          F ? 22 : 12,
          { flip: 1 }
        )
      )
      stamp(b, M.matte, cells.num(id), [i * 0.86, 0.7, 0.22], [0, 0, -i], UP, 0.36, 0.29)
      // Streamlined struts to the wheels
      for (const j of sides) {
        const z = j * 1.334
        b.bone(
          1,
          (p) => clamp((abs(p.x) - 0.5) / 0.46),
          () => {
            blade(
              b,
              (q) => P.B,
              [
                [i * 0.5, 0.66, z + 0.3, 0.62],
                [i * 0.98, 0.57, z + 0.17, 0.34],
              ],
              0.2,
              1
            )
            b.pipe(
              M.silver,
              [
                [i * 0.5, 0.92, z * 0.94],
                [i * 0.95, 0.66, z],
              ],
              0.045,
              F ? 8 : 5,
              1
            )
          }
        )
        knuckle(b, P, i, z, 0.5, F)
      }
    }
    // The ring, held by three blades
    const R = F ? 36 : 22,
      W = [
        [0, 0],
        [0.1, 0.055],
        [0.3, 0.06],
        [0.44, 0.0],
        [0.3, -0.02],
        [0.1, -0.025],
      ]
    b.sheet(
      (i, j) =>
        i === 2 || i === 3 ? M.steel : i === 0 || i === 5 ? M.silver : (((j / R) * 8) | 0) % 2 ? P.B : M.dull,
      6,
      R,
      (i, j) => {
        const a = (j / R) * TAU,
          [u, t] = W[i],
          r = 0.98 + t
        return [cos(a) * r, 1.46 + sin(a) * r, -1.98 - u]
      },
      { crease: 0.3, ribs: null, seams: Array.from({ length: 8 }, (_, k) => ((k * R) / 8) | 0) }
    )
    for (const i of sides)
      b.pipe(
        M.brake,
        Array.from({ length: F ? 7 : 4 }, (_, j) => {
          const a = -0.62 + (j / (F ? 6 : 3)) * 0.46
          return [i * cos(a) * 0.97, 1.46 + sin(a) * 0.97, -2.425]
        }),
        0.034,
        F ? 6 : 4,
        F ? 8 : 4
      )
    for (const a of [0, Math.PI, -X])
      b.at([0, 1.42, 0], [0, 0, a - X], () =>
        b.plate(
          P.B,
          [
            [-1.72, 0.34],
            [-2.02, 0.99],
            [-2.38, 0.99],
            [-2.1, 0.34],
          ],
          0.07,
          M.silver
        )
      )
    b.at([0, 1.34, 0], [0, 0, 0], () =>
      b.lathe(
        (j) => (j < 1 ? M.silver : M.matte),
        [
          [0.4, -2.04],
          [0.42, -2.14],
          [0.38, -2.16],
          [0, -2.12],
        ],
        F ? 22 : 13
      )
    )
    for (const [x, y, z, r] of kits[5].drawn) bell(b, x, y, z, r, 0.32, F, F ? 16 : 10)
    // Dome: chrome sill and one hoop. The glass itself is drawn with the flames
    b.pipe(
      M.silver,
      Array.from({ length: 13 }, (_, j) => {
        const a = (j / 12) * TAU
        return [cos(a) * 0.6, 1.17 + 0.03 * sin(a), -0.14 + sin(a) * 0.74]
      }),
      0.04,
      F ? 8 : 5,
      F ? 30 : 18,
      { cap: 0 }
    )
    b.pipe(
      M.silver,
      Array.from({ length: 9 }, (_, j) => {
        const a = (j / 8) * Math.PI
        return [cos(a) * 0.59, 1.17 + sin(a) * 0.88, -0.3]
      }),
      0.022,
      5,
      F ? 18 : 10
    )
    b.glass = { c: [0, 1.17, -0.14], r: [0.6, 0.9, 0.74] }
  },
]

const built = {}
// Bodies are drawn at their own length and drawn in at the end. drawn: the flames as the bodies need them, before that
const fit = (k, z) => {
  const [t, n] = k.fit || [1, 1]
  return z < -1.95 ? -1.95 + (z + 1.95) * t : z > 1.95 ? 1.95 + (z - 1.95) * n : z
}
for (const k of kits) {
  k.drawn = k.exits
  for (const p of ['exits', 'lamps', 'heads']) k[p] = k[p].map(([x, y, z, ...r]) => [x, y, fit(k, z), ...r])
  k.tow = [k.tow[0], k.tow[1], fit(k, k.tow[2])]
}
export function build(id, fine = true) {
  const key = id + (fine ? 'f' : '')
  if (built[key]) return built[key]
  const kit = kits[id],
    b = new Kit()
  b.plain = !fine
  const A = mat(kit.a, 0.66, 0, 0, 1),
    B = kit.metal ? mat(kit.b, 0.74, 1, 0, 1) : mat(kit.b, 0.6, 0, 0, 1)
  const P = {
    A,
    B,
    yoke: mat(kit.a, 0.12),
    spring: mat([0xe9a11c, 0xd3d9dd, 0xb3221a, 0xe0e060, 0xd79a3a, 0xd9d9e2][id], 0.4),
  }
  b.glass = null
  bodies[id](b, P, id, fine)
  b.pose = pilot(b, kit, P, fine)
  if (kit.fit) for (let i = 2; i < b.xyz.length; i += 3) b.xyz[i] = fit(kit, b.xyz[i])
  HUBS.forEach(([x, z], k) => b.bone(4 + k, 0, () => wheel(b, x, kit, id, P, fine, z < 0)))
  return (built[key] = b)
}
