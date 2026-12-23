// Europa builds like a shipyard on the ice: curved frames, keels and bows of icebreakers hauled ashore, pale hulls over a rust-red
// underside, thick cables where others put lattice. Rime hangs from every edge. Every building is a piece of a ship put to other use:
// the bow over the road, a prow stood on end as drill tower, an upturned hull as boat house, a tank barge, lifeboats on a ropeway.
//
// Same frame as in landmarks.js: origin on the ground, +x away from the road, y up. k is its Kit, L its texture layers.
import { lerp, clamp, PI, TAU } from './mesh.js'

const { sin, cos, min, max, abs, hypot, sqrt, sign } = Math
const DEEP = 12
export const ICE_ = [0.92, 1.04, 1.12] // brighter than paint: the light comes through it
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  size = (a) => hypot(a[0], a[1], a[2]),
  unit = (a) => {
    const l = size(a) || 1
    return [a[0] / l, a[1] / l, a[2] / l]
  }
const soft = (a, b, x) => {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const shuttle = (t, period, ph = 0) => {
  const u = (((t / period + ph) % 1) + 1) % 1
  return soft(0.06, 0.46, u) - soft(0.56, 0.96, u)
}
// Smooth curve through the points, n steps between each pair
export const curve = (pts, n = 2) => {
  const out = [],
    P = (i) => pts[clamp(i, 0, pts.length - 1)]
  for (let i = 0; i < pts.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const t = j / n,
        [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)]
      out.push(
        [0, 1, 2].map(
          (q) =>
            0.5 *
            (2 * b[q] +
              (c[q] - a[q]) * t +
              (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t +
              (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)
        )
      )
    }
  out.push(pts.at(-1))
  return out
}
// Strip between two lines of points, smooth along them. N: normals, ta and tb: tone along each line. up: the texture stands along the strip
export const strip = (k, L, A, B, N, col, layer, ta, tb, up = false, fine = 1, long = 1) => {
  // fine, long: how often the texture repeats along the strip and across it
  const c = L.ink(col),
    m = L.METRE[layer] / fine,
    w = L.METRE[layer] / long
  let u = 0,
    last
  A.forEach((a, i) => {
    const b = B[i]
    if (i) u += (size(sub(a, A[i - 1])) + size(sub(b, B[i - 1]))) / 2 / m
    const v = size(sub(b, a)) / w,
      j = k.vert(a, N[i], L.shade(c, ta(i)), up ? 0 : u, up ? u : 0, layer)
    k.vert(b, N[i], L.shade(c, tb(i)), up ? v : u, up ? u : v, layer)
    if (i) {
      const p = A[i - 1],
        q = B[i - 1]
      dot(cross(sub(b, p), sub(a, q)), add(N[i], N[i - 1])) > 0
        ? k.ix.push(last, last + 1, j + 1, last, j + 1, j)
        : k.ix.push(last, j + 1, last + 1, last, j, j + 1)
    }
    last = j
  })
}
// Skin over frames. rings: frame by frame, each a line of points from the keel up. bands[j] paints between points j-1 and j:
// [colour, layer, tone below, tone above]. s: which side of the ship. Plates curve along the length and break at every line.
export const skin = (k, L, rings, bands, s = 1) => {
  for (let j = 1; j < rings[0].length; j++) {
    if (!bands[j]) continue
    const [col, layer = L.PLATE, lo = 1, hi = 1] = bands[j],
      A = rings.map((r) => r[j - 1]),
      B = rings.map((r) => r[j]),
      F = []
    for (let i = 1; i < A.length; i++)
      F.push(
        unit(
          cross(
            sub(add(B[i], B[i - 1]), add(A[i], A[i - 1])),
            sub(add(A[i], B[i]), add(A[i - 1], B[i - 1]))
          ).map((v) => v * s)
        )
      )
    strip(
      k,
      L,
      A,
      B,
      A.map((_, i) => unit(add(F[max(0, i - 1)], F[min(F.length - 1, i)]))),
      col,
      layer,
      () => lo,
      () => hi
    )
  }
}
// Timber of a ship's frame: a box that sweeps along a path and tapers, w wide along the level axis s, d deep. The shade runs across it,
// from the dark inner edge to the flange that catches the light: the outside of the bend, or the upper edge of a straight one.
// rim: paint of the two flanges
export const bar = (
  k,
  L,
  path,
  [w0, w1],
  [d0, d1],
  col,
  { s = [0, 0, 1], layer = L.STEEL, cap = true, rim = col } = {}
) => {
  const n = path.length - 1,
    T = path.map((_, i) => unit(sub(path[min(n, i + 1)], path[max(0, i - 1)]))),
    Q = T.map((t) => unit(cross(t, s))),
    at = (i, a, b) => {
      const t = i / n
      return add(add(path[i], s, (a * lerp(w0, w1, t)) / 2), Q[i], (b * lerp(d0, d1, t)) / 2)
    }
  const h0 = n >> 1,
    out = dot(Q[h0], sub(path[h0], mix(path[0], path[n], 0.5))),
    lit = (abs(out) > 0.2 ? out : Q[h0][1] || 1) > 0 ? 1 : -1
  const y0 = min(...path.map((p) => p[1])),
    y1 = max(...path.map((p) => p[1])),
    tone = (i, q) => lerp(0.74, 1.12, (path[i][1] - y0) / max(6, y1 - y0)) * (1 + 0.42 * q[1])
  for (const e of [-1, 1]) {
    const N = Q.map((q) => q.map((v) => v * e)),
      M = T.map(() => s.map((v) => v * e)),
      f = (i) => tone(i, N[i]) * (e * lit > 0 ? 1.3 : 0.62),
      g = (i) => tone(i, M[i]) * (lit > 0 ? 0.66 : 1.3),
      h = (i) => tone(i, M[i]) * (lit > 0 ? 1.3 : 0.66)
    strip(
      k,
      L,
      path.map((_, i) => at(i, -1, e)),
      path.map((_, i) => at(i, 1, e)),
      N,
      rim,
      layer,
      f,
      f,
      true
    )
    strip(
      k,
      L,
      path.map((_, i) => at(i, e, -1)),
      path.map((_, i) => at(i, e, 1)),
      M,
      col,
      layer,
      g,
      h,
      true
    )
  }
  if (cap)
    strip(
      k,
      L,
      [at(n, -1, -1), at(n, 1, -1)],
      [at(n, -1, 1), at(n, 1, 1)],
      [T[n], T[n]],
      col,
      layer,
      () => 1.3,
      () => 1.3
    )
}
// A cable that sags. Thick: here it does the work of a whole truss
export const cable = (k, a, b, w = 0.3, sag = 0.03, col = 0x23282d, n = 4) => {
  const l = size(sub(b, a)),
    q = (i) => {
      const t = i / n
      return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - l * sag * 4 * t * (1 - t), lerp(a[2], b[2], t)]
    }
  for (let i = 0; i < n; i++) k.beam(q(i), q(i + 1), w, col, { k: 3 })
}
// Rime along an edge: a ragged fringe of ice, n points out of the wall, with an icicle here and there
export const rime = (k, L, pts, out, h = 1) => {
  const A = pts.map((p, i) => add(p, out(i), 0.08)),
    B = A.map((p, i) => add([p[0], p[1] - h * (0.3 + k.rand() * 0.9), p[2]], out(i), -0.02)),
    N = A.map((_, i) => unit(out(i)))
  strip(
    k,
    L,
    A,
    B,
    N,
    ICE_,
    L.ICE,
    () => 1.25,
    () => 0.95
  )
  B.forEach((p, i) => {
    if (i % 2)
      k.beam([p[0], p[1] + 0.6, p[2]], [p[0], p[1] - h * (0.6 + 1.2 * k.rand()), p[2]], 0.42, ICE_, {
        k: 3,
        w2: 0.05,
        layer: L.ICE,
      })
  })
}
// What a cable is tied to: a mooring post on its own block
// Snow blown against a foot: a low collar from the ground up to the concrete, uneven, so that nothing stands on the slope like a toy brick
const drift = (k, L, x, z, r, h) => {
  const n = 8,
    q = (i, d, up) => {
      const a = ((i % n) / n) * TAU + 0.4,
        j = 1 + 0.28 * sin((i % n) * 2.4 + x),
        X = x + sin(a) * r * d * j,
        Z = z + cos(a) * r * d * j
      return [X, up * (0.7 + 0.5 * sin((i % n) * 1.7 + z) ** 2) + k.low(X, Z), Z]
    }
  const I = [...Array(n + 1).keys()]
  strip(
    k,
    L,
    I.map((i) => q(i, 1.75, -0.25)),
    I.map((i) => q(i, 0.62, h)),
    I.map((i) => {
      const a = ((i % n) / n) * TAU + 0.4
      return [sin(a) * 0.6, 0.8, cos(a) * 0.6]
    }),
    ICE_,
    L.ICE,
    () => 1.12,
    () => 1.4,
    true
  )
}
const post = (k, P, L, x, z) => {
  const g = k.foot(x, z, 2.8, 0.8, 0x9fabb2)
  drift(k, L, x, z, 2, 1.1)
  k.stack(
    [x, 0, z],
    [
      [g - 0.2, 1.7, 1.7],
      [g + 1.2, 1.4, 1.4, P.keel],
      [g + 1.2, 2.3, 1.6],
      [g + 1.8, 2, 1.3, P.head],
    ]
  )
  return g + 1
}
export const heap = (k, L, x, z, r, h, d = r) =>
  k.stack(
    [x, 0, z],
    [
      [-6, r * 3.4, d * 3.4],
      [h * 0.35, r * 2.5, d * 2.5, ICE_, L.ICE],
      [h * 0.8, r * 1.9, d * 1.8, ICE_, L.ICE, k.rand() * 0.5],
      [h, r * 1.2, d * 1.2, ICE_, L.ICE],
    ],
    { c: 0.26, lid: L.ICE }
  )

// A hull on its keel, bow towards +z. lv: [height, half breadth, z of the stern, z of the stem, paint of the band below]; the first
// row is the middle line of the bottom. Returns at(t,j,s): the point on side s, a share t of the way to the bow, on line j.
export const ship = (
  k,
  L,
  lv,
  {
    ts = [0, 0.12, 0.28, 0.5, 0.64, 0.76, 0.86, 0.94, 1],
    full = 0.76,
    from = 0.48,
    sheer = 2,
    deck,
    floor = 0x5e4a44,
    edge = 0x9a5238,
    stem = 1,
  } = {}
) => {
  const top = lv.at(-1)[0]
  const at = (t, j, s) => {
    const [y, b, z0, z1] = lv[j],
      f =
        t < 0.28
          ? lerp(full, 1, soft(0, 0.28, t))
          : t > from
            ? sqrt(max(0, 1 - ((t - from) / (1 - from)) ** 2.3))
            : 1
    return [s * b * f, y + (sheer * (max(0, t - 0.42) / 0.58) ** 2 * y) / top, lerp(z0, z1, t)]
  }
  const bands = lv.map((l) => l[4])
  for (const s of [-1, 1])
    skin(
      k,
      L,
      ts.map((t) => lv.map((_, j) => at(t, j, s))),
      bands,
      s
    )
  for (let j = 2; j < lv.length; j++)
    if (bands[j])
      strip(
        k,
        L,
        [at(0, j - 1, -1), at(0, j - 1, 1)],
        [at(0, j, -1), at(0, j, 1)],
        [
          [0, 0, -1],
          [0, 0, -1],
        ],
        bands[j][0],
        bands[j][1] ?? L.PLATE,
        () => (bands[j][2] ?? 1) * 0.8,
        () => (bands[j][3] ?? 1) * 0.8
      )
  if (deck)
    strip(
      k,
      L,
      ts.map((t) => at(t, deck, -1)),
      ts.map((t) => at(t, deck, 1)),
      ts.map(() => [0, 1, 0]),
      floor,
      L.TILE,
      () => 1.1,
      () => 1.1
    )
  if (stem) {
    const p = lv
      .map((_, j) => add(at(1, j, 1), [0, 0, 0.12]))
      .filter((_, j) => j && (j < 3 || j % 2 === 0 || j === lv.length - 1))
    bar(k, L, p, [stem * 1.1, stem * 0.8], [stem * 1.2, stem * 0.8], edge, { s: [1, 0, 0], layer: L.PLATE })
  }
  return at
}
// Wheelhouse of a small ship, set down on the ice: red foot, pale wall with ports, windows that lean out, an orange roof
export const house = (k, L, P, x, z, [w, h, d], yaw = 0) =>
  k.at([x, 0, z], [0, yaw, 0], () => {
    const g = max(0.4, -k.low(0, 0, w, d, -1) + 0.3),
      R = (y, e, c, l) => [g + y, w + e, d + e, c, l]
    k.stack(
      [0, 0, 0],
      [
        [g - 7, w * 1.1, d * 1.1],
        R(1.4, 0.6, P.keel, L.PLATE),
        R(1.4, 0.2),
        R(h - 3.6, -0.2, P.main, L.HULL),
        R(h - 3.6, 1.2),
        R(h - 3, 1, P.dark, L.PLATE),
        R(h - 3, -0.6),
        R(h, 0.9, P.main, L.WINDOW),
        R(h, 2.4),
        R(h + 0.9, 1.8, P.head, L.PLATE),
        [g + h + 1.7, w * 0.5, d * 0.5, P.main],
      ],
      { c: 0.2 }
    )
    bar(
      k,
      L,
      [
        [-w * 0.16, g + h + 1, -d * 0.1],
        [-w * 0.18, g + h + 5.4, -d * 0.16],
      ],
      [0.5, 0.3],
      [0.5, 0.3],
      P.iron
    )
    k.lamp([-w * 0.18, g + h + 5.8, -d * 0.16], P.lamp, 1.6)
    k.stack(
      [w * 0.18, 0, -d * 0.2],
      [
        [g + h + 1, 1.9, 2.3],
        [g + h + 3.4, 1.7, 2, P.keel],
        [g + h + 4.2, 1.7, 2, P.dark],
      ]
    )
    k.box([-w / 2 - 0.35, g + 1.5, d * 0.12], [0.3, 2.6, 1.7], 0xffd9a0, L.GLOW)
    k.lamp([-w / 2 - 0.8, g + 3.4, d * 0.12], P.lamp, 1.7)
    k.light([-w / 2 - 4, g + 3, 0], P.lamp, 16, 1, 0, 9)
    heap(k, L, w * 0.3, d * 0.52, w * 0.24, g + 1.5)
  })
const ringOf = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
// Edge of the glowing pool in the ice under the drill and the diving bell
const pool = (k, L, P, r) => {
  k.lathe(
    [0, 0, 0],
    [
      [-DEEP, r + 1.5, P.dark, L.STONE],
      [0.9, r + 1],
      [0.9, r, P.keel, L.PLATE],
      [-0.4, r, P.dark, L.RIB],
    ],
    18
  )
  k.hot(0, 0, r + 0.1, 0.4)
}

// Melt station in an icebreaker hauled ashore. The bow stands over the road on frames that hold it like a hand, and the karts drive
// the length of its keel.
export function station(k, o, P, L) {
  const { PLATE, HULL, WINDOW, MACHINE, STEEL, GLOW, TILE } = L,
    K = 12.6,
    D = K + 15.6,
    Z = [-20, -7.5, 5, 16.5]
  k.at([0, K, 0], [0, 0, 0], () => {
    const at = ship(
      k,
      L,
      [
        [0, 0, -21, 12],
        [0, 3.4, -21, 12, [P.keel, PLATE, 0.62, 0.7]],
        [2.6, 8, -23, 17, [P.keel, PLATE, 0.72, 0.95]],
        [6.4, 9.7, -24.5, 22.4, [P.keel, PLATE, 0.95, 1.2]],
        [7.3, 10, -24.8, 23.4, [P.dark, PLATE, 1, 1.3]],
        [11, 10.3, -25.3, 25.8, [P.main, HULL, 0.74, 0.98]],
        [11.2, 11, -25.4, 26.4, [P.dark, PLATE, 0.7, 0.7]],
        [12.4, 11, -25.4, 27, [P.head, PLATE, 0.9, 1.15]],
        [12.6, 10.4, -25.4, 27, [P.head, PLATE, 1.6, 1.6]],
        [15.6, 10.9, -25.6, 28.8, [P.main, PLATE, 0.86, 1.1]],
        [17.1, 11.3, -25.6, 30, [P.main, PLATE, 1.1, 1.25]],
      ],
      { sheer: 3.4, deck: 9, stem: 1.5 }
    )
    // Rail on the bulwark, rime under the belt and on the shoulders of the bow
    for (const s of [-1, 1]) {
      const ts = [0, 0.12, 0.28, 0.5, 0.64, 0.76, 0.86, 0.94, 1],
        top = ts.map((t) => at(t, 10, s))
      for (let i = 1; i < top.length; i++) k.beam(top[i - 1], top[i], 0.42, P.iron, { k: 3 })
      const us = ringOf(12, (t) => t * 0.97),
        nrm = (j) => (i) => {
          const a = at(us[i], j, s),
            b = at(min(1, us[i] + 0.02), j, s)
          return unit([(b[2] - a[2]) * s, 0, (a[0] - b[0]) * s].map((v, q) => (q ? v : v)))
        }
      rime(
        k,
        L,
        us.map((t) => at(t, 6, s)),
        nrm(6),
        1.5
      )
      rime(
        k,
        L,
        us.filter((_, i) => i > 5).map((t) => at(t, 3, s)),
        (i) => nrm(3)(i + 6),
        1.9
      )
      // Hawse pipe, anchor, and the rust that has run from it for years
      const p = at(0.86, 9, s),
        q = at(0.82, 9, s),
        yaw = Math.atan2(p[2] - q[2], -(p[0] - q[0])) - PI / 2,
        h = add(at(0.84, 8, s), [0, 0.9, 0])
      k.at(h, [0, s > 0 ? PI / 2 - 0.62 : -PI / 2 + 0.62, 0], () => {
        k.at([0, 0, -0.2], [PI / 2, 0, 0], () =>
          k.lathe(
            [0, 0, 0],
            [
              [0, 1.15, P.dark, PLATE],
              [0.7, 1.15],
              [0.7, 0.6],
            ],
            10
          )
        )
        k.box([0, -1.7, 0.75], [0.6, 3, 0.5], P.dark, STEEL)
        for (const e of [-1, 1]) k.beam([0, -3.2, 0.8], [e * 1.7, -2, 1], 0.62, P.dark, { w2: 0.2 })
        k.quad(
          [-0.9, -7.2, 0.42],
          [0.9, -7.2, 0.42],
          [0.55, -0.6, -0.02],
          [-0.55, -0.6, -0.02],
          0x8a4a2c,
          PLATE
        )
      })
    }
    // The transom: propeller well and rudder, seen by everybody who looks back
    k.box([0, 4.4, -25.2], [1.3, 7.4, 3.2], P.keel, PLATE, { taper: 0.9 })
    for (const s of [-1, 1]) {
      k.at([s * 4.9, 4.4, -24.7], [PI / 2, 0, 0], () =>
        k.lathe(
          [0, 0, 0],
          [
            [-1.5, 0, P.dark],
            [-1.5, 0.5],
            [0.4, 0.9],
            [1.6, 0.7],
          ],
          8
        )
      )
      for (let i = 0; i < 4; i++) {
        const a = (i * PI) / 2 + 0.5
        k.beam([s * 4.9, 4.4, -25.6], [s * 4.9 + sin(a) * 2.5, 4.4 + cos(a) * 2.5, -25.9], 0.9, 0x8d6b3c, {
          w2: 1.5,
          h: 0.25,
          layer: PLATE,
        })
      }
    }
    // Plates cut away for repairs on one side: frames, darkness, a lamp
    k.quad([-10.12, 7.7, -15], [-10.12, 7.7, -4], [-10.36, 10.8, -4], [-10.36, 10.8, -15], 0x15191d, STEEL)
    for (let i = 0; i <= 5; i++)
      k.beam([-10.2, 7.6, -15 + i * 2.2], [-10.44, 10.9, -15 + i * 2.2], 0.42, 0x7d4a34)
    k.beam([-10.3, 9.3, -15], [-10.3, 9.3, -4], 0.36, 0x7d4a34)
    k.lamp([-10.7, 9, -9.3], 0xffb35a, 3.4)
    for (const s of [-1, 1]) k.sign([s * 10.82, 14.1, -14.5], 13, 2, (s * PI) / 2)
  })
  // Bridge, funnel, mast
  k.stack(
    [0, 0, -12],
    [
      [D - 2, 17, 17],
      [D + 3, 16.6, 16.4, P.main, WINDOW],
      [D + 3, 18, 17.6],
      [D + 3.8, 17.6, 17.2, P.dark, PLATE],
      [D + 3.8, 14, 12.6],
      [D + 6.8, 13.6, 12.2, P.main, WINDOW],
      [D + 6.8, 14.6, 13.2],
      [D + 7.4, 14.4, 13, P.dark, PLATE],
    ]
  )
  k.stack(
    [0, 0, -9.4],
    [
      [D + 7.4, 11, 7.4],
      [D + 8.6, 21, 8.4, P.main, PLATE],
      [D + 9.2, 21.4, 8.8, P.dark],
      [D + 9.2, 19.6, 7.2],
      [D + 12.2, 21, 8.8, P.main, WINDOW],
      [D + 12.2, 22.6, 10.4],
      [D + 13.2, 21.8, 9.6, P.head, PLATE],
      [D + 14.4, 12, 5.4, P.main],
    ],
    { c: 0.2 }
  )
  k.stack(
    [0, 0, -20.4],
    [
      [D + 3, 6, 7.4],
      [D + 11, 5.2, 6.4, P.keel, PLATE, 0, -1],
      [D + 11, 6, 7.2, , , 0, -1],
      [D + 12, 6, 7.2, P.main, PLATE, 0, -1.1],
      [D + 12, 5.2, 6.4, , , 0, -1.1],
      [D + 15, 4.8, 6, P.dark, PLATE, 0, -1.5],
    ],
    { c: 0.3 }
  )
  bar(
    k,
    L,
    curve(
      [
        [0, D + 13, -9.6],
        [0, D + 22, -10.4],
        [0, D + 31, -12.4],
      ],
      2
    ),
    [1.7, 0.6],
    [2, 0.7],
    P.iron,
    { s: [1, 0, 0] }
  )
  for (const [y, w, z] of [
    [21, 8, -10.3],
    [26.4, 5, -11.3],
  ]) {
    k.beam([-w, D + y + 0.5, z], [0, D + y, z], 0.36, P.iron)
    k.beam([w, D + y + 0.5, z], [0, D + y, z], 0.36, P.iron)
    for (const s of [-1, 1]) k.lamp([s * w, D + y + 0.9, z], P.lamp, 1.6)
  }
  k.lamp([0, D + 31.6, -12.4], P.beacon, 3.4, [0.5, 0])
  k.move(
    [0, D + 17.4, -8.6],
    (t, m) => m.makeRotationY(t * 1.1),
    () => k.box([0, 0, 0.2], [5.4, 1.2, 0.6], P.main, L.RIB)
  )
  k.sign([0, D + 17.6, -5.4], 17, 2, 0)
  for (const s of [-1, 1]) k.beam([s * 6, D + 12.6, -5.8], [s * 6, D + 17.6, -5.8], 0.5, P.iron)
  // Foredeck: a derrick laid over its hatch, and two boats in their davits
  bar(
    k,
    L,
    curve(
      [
        [0, D - 0.5, 6.5],
        [0, D + 7, 6],
        [0, D + 13, 8.4],
        [0, D + 16, 13],
      ],
      2
    ),
    [1.7, 0.7],
    [1.9, 0.8],
    P.head,
    { s: [1, 0, 0] }
  )
  k.beam([0, D + 15.8, 13], [0, D + 5, 13.4], 0.2, 0x1c2126, { k: 3 })
  k.box([0, D + 4.4, 13.4], [1.2, 1.3, 1.2], 0xffffff, L.HAZARD)
  k.box([0, D + 1.6, 13], [8.4, 2.4, 8], P.iron, MACHINE)
  for (const s of [-1, 1]) {
    boat(k, L, P, [s * 11.4, D + 5.6, -15], 0, 1.25)
    for (const z of [-3, 3])
      bar(
        k,
        L,
        curve(
          [
            [s * 8.4, D + 2, -15 + z],
            [s * 8.8, D + 7, -15 + z],
            [s * 11.4, D + 8.6, -15 + z],
          ],
          2
        ),
        [0.45, 0.35],
        [0.7, 0.45],
        P.iron
      )
  }
  // The hand that holds her: four pairs of frames, tied together on the ground
  const half = (z) => {
    const t = clamp((z + 24.8) / 48.4)
    return 10 * (t > 0.48 ? sqrt(max(0, 1 - ((t - 0.48) / 0.52) ** 2.3)) : 1)
  }
  for (const s of [-1, 1]) {
    for (const z of Z) {
      const h = half(z),
        g = k.foot(s * 21.8, z, 4.6, 0.9, 0x8f9aa0)
      k.stack(
        [s * 21.8, 0, z],
        [
          [g - 0.2, 4, 3.8],
          [g + 1.5, 3.6, 3.4, P.keel, PLATE],
        ]
      )
      bar(
        k,
        L,
        curve(
          [
            [s * 21.8, g + 1.2, z],
            [s * 21.4, 6.5, z],
            [s * 18.9, 12.2, z],
            [s * 14.6, 16.6, z],
            [s * (h + 0.5), 19.6, z],
          ],
          2
        ),
        [2.5, 1.7],
        [2.9, 1.5],
        P.iron,
        { rim: P.keel }
      )
      k.box([s * (h + 0.35), 19.4, z], [1.1, 2.6, 2.9], 0x6a4b34, TILE)
      k.lamp([s * 17.4, 12.2, z + 1.4], P.lamp, 1.8)
      heap(k, L, s * 24, z + 3, 1.9, g + 1.7)
    }
    bar(
      k,
      L,
      [
        [s * 20.9, 7.6, Z[0] - 1.6],
        [s * 20.9, 7.6, Z[3] + 1.6],
      ],
      [1, 1],
      [1.6, 1.6],
      P.keel,
      { s: [1, 0, 0] }
    )
    cable(k, [s * 4.6, K + 18.4, 23.4], [s * 22, post(k, P, L, s * 22, 33), 33], 0.5, 0.05)
    cable(k, [s * 9, K + 16.4, -24], [s * 23, post(k, P, L, s * 23, -33), -33], 0.4, 0.04)
    for (const z of Z) k.stub(s * 21.8, z, 2.4)
  }
  for (const z of [-16, -3, 10]) {
    k.lamp([0, K - 0.5, z], P.lamp, 2.2)
    k.light([0, K - 2, z], P.lamp, 21, 1, 0, 14)
  }
}
// Lifeboat: orange below, a pale shell above, k already placed under a hook or in davits
export function boat(k, L, P, p, yaw = 0, f = 1) {
  k.at(p, [0, yaw, 0], () => {
    const q = [
        [-1.15, 1],
        [0.1, 1.5],
        [0.3, 1.4],
        [1.3, 0.95],
        [1.6, 0],
      ],
      z = [-3.1, -1.9, 0.6, 2.5, 3.4],
      w = [0.5, 0.94, 1, 0.64, 0.06]
    for (const s of [-1, 1])
      skin(
        k,
        L,
        z.map((v, i) => [
          [0, -1.6 * f * (1 - 0.14 * max(0, i - 2)), v * f],
          ...q.map(([y, b]) => [s * b * w[i] * f, (y + (y < 0 ? 0.3 * max(0, i - 2) : 0)) * f, v * f]),
        ]),
        [
          ,
          [P.head, L.PLATE, 0.6, 0.75],
          [P.head, L.PLATE, 0.8, 1.15],
          [P.dark, L.PLATE, 1, 1],
          [P.main, L.PLATE, 0.9, 1.15],
          [P.main, L.PLATE, 1.2, 1.3],
        ],
        s
      )
    for (const s of [-1, 1])
      k.box([s * 1.18 * f, 0.85 * f, 0.2 * f], [0.14 * f, 0.5 * f, 2.4 * f], 0x18222a, L.STEEL)
  })
}

// Thermal drill. The forward third of a ship stood on end: the keel is its back, the stem leans out over the melt pond and carries
// the string. Two cables as thick as a leg hold it.
export function drill(k, o, P, L) {
  const { PLATE, RIB, WINDOW, HULL, MACHINE, STEEL, TILE, HAZARD } = L
  const spine = curve(
      [
        [13.4, -3, 0],
        [15.2, 7, 0],
        [14.9, 17, 0],
        [12.6, 27, 0],
        [8.2, 36, 0],
        [1.6, 43, 0],
      ],
      2
    ),
    n = spine.length - 1,
    T = spine.map((_, i) => unit(sub(spine[min(n, i + 1)], spine[max(0, i - 1)]))),
    N = T.map((t) => unit(cross(t, [0, 0, 1])))
  const w = (t) => 7.4 * (1 - t ** 1.7) + 1.1 * t,
    d = (t) => lerp(6.4, 1.5, t ** 1.2),
    at = (i, a, b) => {
      const t = i / n
      return add([spine[i][0], spine[i][1], spine[i][2] + a * w(t)], N[i], b * d(t))
    }
  const line = [
    [0, 1.12],
    [0.42, 0.98],
    [0.82, 0.5],
    [0.93, 0.22],
    [1, -0.02],
    [1.09, -0.06],
    [1.09, -0.2],
    [1, -0.24],
    [1.02, -0.78],
  ]
  for (const s of [-1, 1]) {
    skin(
      k,
      L,
      spine.map((_, i) => line.map(([a, b]) => at(i, a * s, b))),
      [
        ,
        [P.keel, PLATE, 1.25, 1],
        [P.keel, PLATE, 1, 0.86],
        [P.keel, PLATE, 0.86, 0.8],
        [P.dark, PLATE, 1, 1],
        [P.head, PLATE, 1.3, 1.3],
        [P.head, PLATE, 1, 1],
        [P.dark, PLATE, 0.8, 0.8],
        [P.main, HULL, 1.12, 0.8],
      ],
      -s
    )
    const edge = spine.map((_, i) => at(i, 1.02 * s, -0.78))
    for (let i = 1; i < edge.length; i++) k.beam(edge[i - 1], edge[i], 0.55, P.iron, { k: 3 })
    for (let i = 2; i < n - 1; i += 2)
      rime(
        k,
        L,
        [0, 1, 2, 3].map((j) => {
          const u = i + j / 3,
            a = floorAt(at, u, 1.1 * s)
          return a
        }),
        () => [0, 0, s],
        1.5
      )
  }
  // The deck looks at the pond: lit cabins low down, plating above, a ladder all the way
  strip(
    k,
    L,
    spine.map((_, i) => at(i, -1.02, -0.7)),
    spine.map((_, i) => at(i, 1.02, -0.7)),
    N.map((v) => v.map((q) => -q)),
    P.iron,
    RIB,
    (i) => lerp(0.7, 1.15, i / n),
    (i) => lerp(0.7, 1.15, i / n),
    true
  )
  for (const [i, h] of [
    [2, 4.6],
    [4, 3.8],
  ]) {
    const p = at(i, 0, -0.9),
      q = w(i / n)
    k.stack(
      [p[0] - 0.6, 0, 0],
      [
        [p[1] - 1, 3, q * 1.7],
        [p[1] + 0.4, 4.6, q * 1.9, P.dark],
        [p[1] + 1, 4.2, q * 1.8],
        [p[1] + h, 4.4, q * 1.84, P.main, WINDOW],
        [p[1] + h, 5.8, q * 2.06],
        [p[1] + h + 0.9, 5.2, q * 1.95, P.head, PLATE],
      ]
    )
    for (const s of [-1, 1]) k.lamp([p[0] - 3.6, p[1] + h - 0.3, s * q * 0.8], P.lamp, 1.7)
  }
  k.at([0, 0, 0], [0, 0, 0], () => {
    for (let i = 5; i < n - 1; i++) {
      const a = at(i, -0.25, -0.84),
        b = at(i + 1, -0.25, -0.84)
      k.beam(a, b, 0.2, 0xc9952c, { k: 3 })
      const c = at(i, 0.1, -0.84),
        e = at(i + 1, 0.1, -0.84)
      k.beam(c, e, 0.2, 0xc9952c, { k: 3 })
      for (let j = 0; j < 2; j++) {
        const t = j / 2
        k.beam(mix(a, b, t), mix(c, e, t), 0.14, 0xc9952c, { k: 3 })
      }
    }
  })
  // Tip: a heavy block with the sheave in it
  k.stack(
    [0.9, 0, 0],
    [
      [40.6, 2.6, 3],
      [41.6, 4.4, 4.4, P.dark],
      [44.6, 4.8, 4.8, P.head],
      [45.8, 3.2, 3.4, P.head],
    ]
  )
  k.wheel([-1.7, 42.6, 0], 2, 1.1, P.iron, { k: 12, spokes: 4 })
  k.beam([1, 45.4, 0], [1, 53, 0], 0.32, P.iron)
  k.lamp([1, 53.4, 0], P.beacon, 3.4, [0.5, o.seed * 0.4])
  k.lamp([-1.4, 40.4, 2], P.lamp, 2)
  for (const s of [-1, 1]) {
    cable(k, [1.4, 42, s * 2], [3, post(k, P, L, 3, s * 24), s * 24], 0.55, 0.02)
    cable(k, [8.4, 35.4, s * 4], [13, post(k, P, L, 13, s * 23), s * 23], 0.42, 0.02)
  }
  // String, blocks, pond
  k.move(
    [0, 2, 0],
    (t, m) => m.makeRotationY(t * 2.3),
    () => {
      k.lathe(
        [0, 0, 0],
        [
          [-1, 0.55, P.iron, STEEL],
          [38.4, 0.55],
        ],
        8
      )
      for (const y of [9, 18, 27]) k.box([0, y, 0], [1.7, 1.1, 1.7], P.dark, MACHINE)
      for (let i = 0; i < 12; i++) {
        const a = i * 0.9,
          b = a + 0.9,
          q = (t, r, h) => [sin(t) * r, h * 0.4, cos(t) * r]
        k.sheet(q(a, 0.5, i), q(a, 1.9, i), q(b, 1.9, i + 1), q(b, 0.5, i + 1), P.iron, STEEL)
      }
    }
  )
  k.move(
    [0, 30, 0],
    (t, m) => m.makeTranslation(0, 7 * sin(t * 0.35 + o.seed), 0),
    () =>
      k.stack(
        [0, 0, 0],
        [
          [-1.6, 2, 2],
          [-0.8, 3.4, 3, P.dark],
          [1.4, 3.8, 3.3, P.head],
          [2.4, 2.2, 2, P.head],
        ]
      )
  )
  pool(k, L, P, 6.4)
  k.light([0, 2.5, 0], P.hot, 22, 2, 0.08, 17)
  k.lamp([0, 1.6, 0], P.hot, 10)
  k.stub(0, 0, 7.6)
  k.stub(14, 0, 8)
  heap(k, L, 17, 7, 3.4, 3.4)
  heap(k, L, 16, -8, 3, 2.7)
  // Coil reel in a cradle on one side, ice cores in ship's racks on the other
  const z = -15 * o.f
  for (const s of [-1, 1])
    bar(
      k,
      L,
      curve(
        [
          [2 + s * 5.4, -3, z],
          [2 + s * 4.8, 2, z],
          [2 + s * 2.6, 4.2, z],
          [2, 4.9, z],
        ],
        1
      ),
      [6.4, 6],
      [1.2, 0.9],
      P.keel,
      { cap: false }
    )
  k.move(
    [2, 6.4, z],
    (t, m) => m.makeRotationZ(t * 0.5),
    () => {
      k.at([0, 0, 0], [PI / 2, 0, 0], () =>
        k.lathe(
          [0, 0, 0],
          [
            [-2.3, 0, P.head],
            [-2.3, 4],
            [-1.8, 4],
            [-1.8, 3, 0x35424c, RIB],
            [1.8, 3],
            [1.8, 4, P.head, PLATE],
            [2.3, 4],
            [2.3, 0],
          ],
          11
        )
      )
      for (const s of [-2.4, 2.4])
        for (let i = 0; i < 3; i++)
          k.box([0, 0, s], [7.4, 0.7, 0.2], P.dark, STEEL, { r: [0, 0, (i * PI) / 3] })
    }
  )
  k.stub(2, z, 4.4)
  k.plinth(1, 0.5, -z, 9, 9)
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3 - (i > 1); j++)
      k.box([-1 + j * 2 + (i & 1) * 0.9, 1.2 + i * 1.25, -z], [1.3, 1.1, 8], 0xa9cbd6, L.ICE)
  for (const s of [-3.2, 3.2])
    for (const e of [-1, 1])
      bar(
        k,
        L,
        curve(
          [
            [1 + e * 4.2, -1, s - z],
            [1 + e * 4.4, 4, s - z],
            [1 + e * 3.4, 7, s - z],
          ],
          1
        ),
        [0.8, 0.6],
        [1, 0.7],
        P.keel
      )
  k.stub(1, -z, 4.4)
}
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const floorAt = (at, u, a) => {
  const i = Math.floor(u)
  return mix(at(i, a, -0.2), at(i + 1, a, -0.2), u - i)
}

// Boat house in an upturned hull. Half of it still wears its plates, the rest is bare frames, and the diving boat hangs in the ribs.
export function launch(k, o, P, L) {
  k.at([o.gate ? 0 : 3.1, 0, 0], [0, 0, 0], () => shed(k, o, P, L))
}
function shed(k, o, P, L) {
  const { PLATE, RIB, HULL, MACHINE, STEEL, GLASS } = L,
    f = o.f,
    Z = [-13, -7.4, -1.8, 3.8, 9.4],
    B = o.gate ? [9, 9.4, 9.7, 9.4, 9.2] : [5.8, 7.4, 7.8, 7.4, 5.8],
    H = [17, 20.4, 21.6, 21, 18.4]
  const sec = (i) => [
    [B[i], -2],
    [B[i] * 1.05, H[i] * 0.3],
    [B[i] * 0.9, H[i] * 0.62],
    [B[i] * 0.52, H[i] * 0.88],
    [0, H[i]],
  ]
  for (const s of [-1, 1])
    for (const [i, z] of Z.entries()) {
      bar(
        k,
        L,
        curve(
          sec(i).map(([x, y]) => [s * x, y, z * f]),
          2
        ),
        [1.5, 1.1],
        [1.9, 1.2],
        i > 1 ? P.keel : P.iron,
        { cap: false, rim: i > 1 ? P.head : P.keel }
      )
      k.stub(s * B[i], z * f, 1.6)
      const g = -k.low(s * B[i], z * f, 2, 2, -1)
      k.stack(
        [s * B[i], 0, z * f],
        [
          [g - 4, 3.4, 3],
          [g + 1.3, 3, 2.6, P.dark, PLATE],
        ]
      )
    }
  // Plates: red bottom up, boot line, a strip of the pale side. They end ragged
  for (const s of [-1, 1])
    for (const [i, e] of [
      [0, 5],
      [1, 3],
    ]) {
      const lines = [0.24, 0.4, 0.46, 0.68, 0.88, 1],
        on = (j, t) => {
          const c = curve(
              sec(j).map(([x, y]) => [x, y, 0]),
              3
            ),
            u = t * (c.length - 1),
            a = Math.floor(min(u, c.length - 1.001)),
            p = mix(c[a], c[a + 1], u - a)
          return [s * (p[0] + 0.75 * (p[0] > 0.2)), p[1] + (p[0] > 0.2 ? 0.3 : 0.8), Z[j] * f]
        }
      for (let j = 1; j <= 5; j++) {
        if (j <= 5 - e) continue
        const c = [
          ,
          [P.main, HULL, 0.8, 1],
          [P.dark, PLATE, 1.2, 1.2],
          [P.keel, PLATE, 0.8, 0.95],
          [P.keel, PLATE, 0.95, 1.15],
          [P.keel, PLATE, 1.15, 1.35],
        ][j]
        const a = on(i, lines[j - 1]),
          b = on(i, lines[j]),
          A = on(i + 1, lines[j - 1]),
          Q = on(i + 1, lines[j]),
          m = [s * 0.8, 0.6, 0]
        strip(
          k,
          L,
          [a, mix(a, A, 0.5), A],
          [b, mix(b, Q, 0.5), Q],
          [m, m, m],
          c[0],
          c[1],
          () => c[2],
          () => c[3]
        )
        strip(
          k,
          L,
          [a, A],
          [b, Q],
          [
            [-s, -0.4, 0],
            [-s, -0.4, 0],
          ],
          P.dark,
          RIB,
          () => 0.8,
          () => 0.8
        )
      }
    }
  // Keel along the top, running out into the stem that bends down to the ice in front
  bar(
    k,
    L,
    curve(
      [
        [0, H[0] - 0.6, -15.4 * f],
        ...Z.map((z, i) => [0, H[i] + 0.7, z * f]),
        ...(o.gate
          ? [
              [0, H[4] + 1.8, 13.4 * f],
              [0, H[4] + 4.4, 16.6 * f],
            ]
          : [
              [0, 14.6, 14.6 * f],
              [0, 7.6, 17.6 * f],
              [0, -1, 18.6 * f],
              [0, -8, 18.8 * f],
            ]),
      ],
      2
    ),
    [1.7, 1.5],
    [2.4, 2],
    P.keel,
    { s: [1, 0, 0] }
  )
  if (!o.gate) k.stub(0, 18 * f, 0.8)
  for (const s of [-1, 1])
    bar(
      k,
      L,
      curve(
        [
          [s * B[2] * 1.06, H[2] * 0.33, Z[2] * f],
          [s * B[3] * 1.06, H[3] * 0.33, Z[3] * f],
          [s * B[4] * 1.05, H[4] * 0.33, Z[4] * f],
          ...(o.gate
            ? []
            : [
                [s * 3.8, 6.6, 15 * f],
                [0, 6.8, 17.8 * f],
              ]),
        ],
        2
      ),
      [0.9, 0.8],
      [0.6, 0.5],
      P.iron,
      { s: [0, 1, 0], cap: false }
    )
  for (const z of [-9, 2]) k.lamp([0, H[2] - 2.6, z * f], P.lamp, 2)
  k.lamp([0, H[2] + 2.4, -1.8 * f], P.beacon, 2.4, [0.5, 0.2])
  k.light([0, 10, -6 * f], 0xffd0a0, 18, 1.1, 0, 9)
  rime(
    k,
    L,
    ringOf(8, (t) => [-B[0] * 0.6, H[0] * 0.9, lerp(-13, -2, t) * f]),
    () => [-1, 0.3, 0],
    1.2
  )
  if (o.gate)
    for (const [i, z] of Z.entries())
      for (const s of [-1, 1])
        for (const [y, w] of i === 4
          ? [
              [0.12, 1.02],
              [0.3, 1.02],
              [0.5, 0.92],
              [0.7, 0.76],
              [0.88, 0.46],
            ]
          : [[0.3, 1.02]])
          k.lamp([s * (B[i] * w - 0.9), H[i] * y, (z + (i === 4 ? 1.1 : 0)) * f], P.lamp, i === 4 ? 2.6 : 2)
  if (o.gate) for (const z of [-10, -2, 6]) k.light([0, 6, z * f], 0xffd0a0, 16, 1.5, 0, 9)
  if (!o.gate) {
    pool(k, L, P, 5.6)
    k.light([0, 2, 0], P.hot, 20, 1.9, 0.1, 16)
    k.lamp([0, 1.2, 0], P.hot, 9)
    k.stub(0, 0, 6.6)
  }
  k.move(
    [0, 20, 0],
    (t, m) => {
      m.makeRotationZ(0.03 * sin(t * 0.8))
      m.setPosition(0, o.gate ? 1.2 : -6.4 * shuttle(t, 40), 0)
    },
    () => {
      for (const z of [-2.6, 2.6]) k.beam([0, 0.5, z * 0.6], [0, -6.4, z], 0.16, 0x18191b, { k: 3 })
      k.at([0, -8.4, 0], [f > 0 ? PI / 2 : -PI / 2, 0, 0], () => {
        k.lathe(
          [0, 0, 0],
          [
            [-5.4, 0.3, P.dark],
            [-5, 1.1, 0xc99a24],
            [-3.2, 1.95],
            [2.6, 2.05],
            [4.2, 1.6],
            [4.7, 1.35, 0x14303c, GLASS],
            [5.6, 0.8],
            [5.8, 0],
          ],
          14
        )
        k.lathe(
          [0, 0, 0],
          [
            [-0.9, 2.14, P.dark, STEEL],
            [-0.3, 2.14],
          ],
          14
        )
        for (let i = 0; i < 4; i++)
          k.at([0, -4.6, 0], [0, (i * PI) / 2 + PI / 4, 0], () => k.box([0, 0, 1.9], [0.3, 1.7, 2], P.head))
      })
      k.stack(
        [0, 0, 0],
        [
          [-6.9, 1.9, 3.2],
          [-5.4, 1.5, 2.5, 0xc99a24, PLATE],
          [-5, 1.1, 1.9, P.dark],
        ]
      )
      for (const x of [-1.2, 1.2]) {
        k.box([x * 1.4, -9.7, f], [0.7, 0.7, 6], P.dark, MACHINE)
        k.lamp([x, -8.8, 5.4 * f], 0xeaffff, 2.2)
      }
    }
  )
  house(k, L, P, 17, -3 * f, [8, 8.4, 10])
  k.stub(16.4, -3 * f, 6)
  heap(k, L, 9.6, -15 * f, 2.4, 2.6)
}

// Ropeway of lifeboats. The pylons are two whale-jaws of steel, bent apart and back together, with a sheave at each tip.
export function ropeway(k, o, P, L) {
  const { PLATE, RIB, STONE, GLOW, HAZARD, TILE } = L,
    ends = o.ends ?? [58, 58],
    F = 29,
    Y = (x) =>
      abs(x) < F ? 19.4 + 3.8 * (x / F) ** 2 : 23.2 - ((abs(x) - F) * 15.08) / (ends[x < 0 ? 0 : 1] - F)
  for (const s of [-1, 1]) {
    const x = s * F,
      E = ends[s < 0 ? 0 : 1],
      w = s < 0 && o.gate ? 4.6 : 0
    for (const e of [-1, 1]) {
      const g = k.foot(x, e * (4.2 + w), 4, 0.8, 0x8f9aa0)
      k.stack(
        [x, 0, e * (4.2 + w)],
        [
          [g - 0.2, 3.4, 3.2],
          [g + 1.6, 3, 2.8, P.dark, PLATE],
        ]
      )
      k.stub(x, e * (4.2 + w), w ? 1.5 : 2.4)
      bar(
        k,
        L,
        curve(
          [
            [x, g + 1.2, e * (4.2 + w)],
            [x + s * 0.5, 8, e * (7.4 + w)],
            [x + s * 0.9, 15.4, e * (7.8 + w * 0.8)],
            [x + s * 0.6, 21.4, e * (5.6 + w * 0.3)],
            [x, 24.6, e * 2.2],
          ],
          2
        ),
        [1.9, 1.1],
        [2.6, 1.2],
        P.main,
        { s: [1, 0, 0] }
      )
      bar(
        k,
        L,
        curve(
          [
            [x + s * 0.62, 12.4, e * (8.55 + w)],
            [x + s * 0.95, 16, e * (8.7 + w * 0.8)],
            [x + s * 0.75, 20, e * (7.4 + w * 0.4)],
          ],
          2
        ),
        [2.1, 1.6],
        [0.5, 0.5],
        P.keel,
        { s: [1, 0, 0] }
      )
      k.wheel([x, Y(F) - 1.05, e * 3.6], 1.25, 0.8, P.head, { k: 12, spokes: 4 })
      k.beam([x, Y(F) - 1, e * 3.6], [x + s * 0.4, Y(F) - 0.4, e * 6], 0.7, P.dark)
      k.lamp([x - s * 0.8, 20.4, e * 6.6], P.lamp, 1.6)
      const px = x + s * (o.gate ? 9 : 14),
        pz = e * (o.gate ? (s > 0 && e > 0 ? 8 : 13) : 11)
      if (w)
        for (const [y, q] of [
          [5, 6.4],
          [10, 7.6],
          [15.4, 7.8],
          [20, 6.2],
        ])
          k.lamp([x + s * 1.9, y, e * (q + w * (y > 18 ? 0.4 : 0.9))], P.lamp, 3)
      cable(k, [x + s * 0.9, 16.4, e * 7.9], [px, post(k, P, L, px, pz), pz], 0.42, 0.02)
    }
    k.box([x + s * 0.55, w ? 13.4 : 8.6, 0], [1.6, 1.7, 14.4 + w * 2], P.keel, PLATE)
    k.lamp([x, 26, 0], P.beacon, 2.6, [0.6, s * 0.2])
    k.box([x, 24.7, 0], [1.5, 1.5, 5], P.keel, PLATE)
    // Boat shed: a barrel of plates between heavy hoops, open towards the pylons
    const arch = (X, r, h, n = 8) =>
        ringOf(n, (t) => {
          const a = t * PI
          return [X, -3 + (h + 3) * sin(a) ** 0.8, -cos(a) * r]
        }),
      X = [E - 1, E + 4, E + 9.4],
      R = [
        [7, 12.6],
        [7.2, 13],
        [6.2, 11.4],
      ]
    k.at([0, o.gate ? min(0, o.lift(s * (E + 4), 0)) : 0, 0], [0, s > 0 ? 0 : PI, 0], () => {
      const ring = (j) => arch(X[j], ...R[j])
      for (let j = 1; j < 3; j++) {
        const A = ring(j - 1),
          B = ring(j),
          nr = A.map((p, i) => unit([0, sin((i / 8) * PI), -cos((i / 8) * PI)]))
        strip(
          k,
          L,
          A,
          B,
          nr,
          j > 1 ? P.keel : P.main,
          RIB,
          (i) => 0.7 + 0.6 * sin((i / 8) * PI),
          (i) => 0.7 + 0.6 * sin((i / 8) * PI),
          true
        )
        strip(
          k,
          L,
          A,
          B,
          nr.map((v) => v.map((q) => -q)),
          0x55483f,
          RIB,
          () => 0.8,
          () => 0.6,
          true
        )
      }
      for (const j of [0, 1, 2])
        bar(k, L, arch(X[j], R[j][0] + 0.3, R[j][1] + 0.3), [1.3, 1.3], [1.2, 1.2], j ? P.iron : P.head, {
          s: [1, 0, 0],
          cap: false,
        })
      const w = ring(2)
      for (let i = 1; i < 4; i++)
        k.quad(
          [X[2], w[8 - i][1], w[8 - i][2]],
          [X[2], w[i][1], w[i][2]],
          [X[2], w[i - 1][1], w[i - 1][2]],
          [X[2], w[9 - i][1], w[9 - i][2]],
          P.main,
          PLATE
        )
      k.quad(
        [X[2] - 0.3, -1, 6],
        [X[2] - 0.3, -1, -6],
        [X[2] - 0.3, 9, -4.6],
        [X[2] - 0.3, 9, 4.6],
        0xb98256,
        PLATE,
        12,
        10,
        1.05,
        0.5
      )
      k.box([X[2] - 0.3, 2.3, 2.2], [0.5, 4, 2.6], 0xffd9a0, GLOW)
      k.box([X[2] - 0.3, 2.3, 2.2], [0.8, 4.1, 0.2], 0x34383c, PLATE)
      k.box([X[2] - 0.3, 4.5, 2.2], [1.1, 0.4, 3.4], P.keel, RIB)
      for (const z of [-3.6, -1.5, 0.6]) k.box([X[2] - 0.3, 6.6, z], [0.5, 1.1, 1.3], 0xffc58a, GLOW)
      k.box([X[2] - 0.3, 5.4, 0], [0.9, 0.4, 10.6], P.keel, RIB)
      k.box([E + 3, 0.2, 0], [10, 1.6, 11], 0x8f9aa0, STONE)
      k.box([E - 1.7, 1.05, 0], [0.5, 0.5, 11], 0xffffff, HAZARD)
      k.light([E - 5, 8, 0], 0xffd0a0, 18, 1.1, 0, 12)
      k.stub(E + 4, 0, 8)
      if (!o.gate) heap(k, L, E + 7, 7.6, 2.4, 3)
      heap(k, L, E + 3, -8, 2, 2.4)
    })
  }
  for (const z of [-3.6, 3.6])
    for (let i = 0; i < 18; i++) {
      const a = lerp(-ends[0] - 2, ends[1] + 2, i / 18),
        b = lerp(-ends[0] - 2, ends[1] + 2, (i + 1) / 18)
      k.beam([a, Y(a), z], [b, Y(b), z], 0.2, 0x1c1d20, { k: 3 })
    }
  for (let i = 0; i < 6; i++) {
    const dir = i % 2 ? 1 : -1,
      ph = Math.floor(i / 2) / 3 + (dir > 0 ? 0.13 : 0)
    k.move(
      [0, 0, dir * 3.6],
      (t, m) => {
        const q = (((t / 38 + ph) % 1) + 1) % 1,
          x = lerp(-ends[0], ends[1], dir > 0 ? q : 1 - q)
        m.makeRotationZ(0.05 * sin(t * 1.1 + i * 2))
        m.setPosition(x, Y(x), 0)
      },
      () => {
        k.box([0, 0, 0], [1.6, 0.5, 0.5], P.dark, PLATE)
        for (const s of [-1, 1]) k.beam([s * 0.3, 0, 0], [s * 2, -2.5, 0], 0.2, P.dark, { k: 3 })
        boat(k, L, P, [0, -3.9, 0], (dir * PI) / 2, 0.92)
      }
    )
  }
}

// Garden under glass, held in ship's frames, on a foot shaped like a hull. One large and two small.
export function domes(k, o, P, L) {
  const { PLATE, RIB, GLASS, STONE, GLOW } = L,
    R = o.R ?? 12
  const dome = (x, z, R, n) => {
    const h = R * 0.84,
      rows = [
        [-DEEP, R * 0.8, P.keel, PLATE],
        [-2, R * 0.84],
        [1.4, R * 1.03],
        [1.4, R * 1.03, P.dark],
        [2, R * 1.05],
        [2, R * 1.05, P.main],
        [4, R * 1.09],
        [4.3, R * 1.02, P.iron],
      ]
    for (let i = 0; i <= 5; i++) {
      const a = ((i / 5) * PI) / 2
      rows.push([4.3 + sin(a) * h, max(0.01, cos(a) * R), 0xffffff, GLASS])
    }
    k.lathe([x, 0, z], rows, 20)
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU,
        s = sin(a),
        c = cos(a),
        q = (r, y) => [x + s * r, y, z + c * r],
        g = min(1, -k.low(x + s * R * 1.2, z + c * R * 1.2, 1.4, 1.4, -1))
      bar(
        k,
        L,
        curve(
          [
            q(R * 1.26, g - 1.6),
            q(R * 1.15, 4.6),
            q(R * 0.93, 4 + h * 0.55),
            q(R * 0.52, 4.4 + h * 0.93),
            q(R * 0.14, 4.9 + h * 1.04),
          ],
          1
        ),
        [R * 0.12, R * 0.07],
        [R * 0.13, R * 0.08],
        P.iron,
        { s: [c, 0, -s], cap: false }
      )
    }
    k.lathe(
      [x, 4.6 + h, z],
      [
        [-0.6, R * 0.24, P.dark, PLATE],
        [0.2, R * 0.26],
        [1.3, R * 0.24, P.head],
        [2, R * 0.12, P.head],
        [2, 0],
      ],
      12
    )
    k.stub(x, z, R * 1.25)
    k.lamp([x, 8 + h, z], P.beacon, 1.8, [0.5, x * 0.1])
    k.light([x, 3 + R * 0.4, z], o.warm ?? 0xffd49a, R * 2.2, 0.55, 0, R * 1.7)
    rime(
      k,
      L,
      ringOf(14, (t) => {
        const a = PI + (t - 0.5) * PI * 1.2
        return [x + sin(a - PI / 2 - PI) * R * 1.09, 4, z + cos(a - PI / 2 - PI) * R * 1.09]
      }),
      (i) => {
        const a = PI + (i / 14 - 0.5) * PI * 1.2 - PI / 2 - PI
        return [sin(a), 0, cos(a)]
      },
      1.3
    )
  }
  dome(R + 4, 0, R, 8)
  dome(R * 0.5 + 4, -R * 1.85, R * 0.5, 7)
  dome(R * 0.5 + 4, R * 1.8, R * 0.45, 7)
  for (const s of [-1, 1]) {
    const z = s * R * 1.24
    k.at([R * 0.72 + 4, 1.6, z], [PI / 2, 0, s * 0.32], () =>
      k.lathe(
        [0, 0, 0],
        [
          [-R * 0.36, 2, P.main, L.HULL],
          [R * 0.36, 2],
        ],
        10
      )
    )
  }
  boat(k, L, P, [1.4, 1.9, 3.4], 0.35, 1.05)
  k.box([3.2, 2.4, -2.6], [3.4, 5, 4.4], P.head, PLATE, { taper: 0.9 })
  k.box([1.4, 2.1, -2.6], [0.3, 3, 3], 0xffe2b0, GLOW)
  k.lamp([1, 4.9, -2.6], P.lamp, 1.8)
}

// Tank barge that never left again: a blunt hull frozen in, three pale tanks up to the shoulders in its deck.
export function spheres(k, o, P, L) {
  const { PLATE, HULL, STEEL } = L,
    R = 6.2,
    n = o.n ?? 3,
    gap = 15.4,
    len = n * gap,
    X = 12.2,
    y = 8.8
  k.at([X, -1.4, 0], [0, o.f > 0 ? 0 : PI, 0], () => {
    const z0 = -len / 2 - 8,
      z1 = len / 2 + 1
    const at = ship(
      k,
      L,
      [
        [-7, 0, z0 + 3, z1 - 7],
        [-7, 4.6, z0 + 3, z1 - 7, [P.keel, PLATE, 0.7, 0.7]],
        [-3, 7.2, z0 + 1, z1 - 1.5, [P.keel, PLATE, 0.7, 0.85]],
        [2.6, 8, z0, z1 + 2.6, [P.keel, PLATE, 0.85, 1.15]],
        [3.4, 8.1, z0, z1 + 3.2, [P.dark, PLATE, 1.1, 1.1]],
        [6.4, 8.2, z0 - 0.4, z1 + 5, [P.main, HULL, 0.8, 1.05]],
        [6.5, 8.8, z0 - 0.4, z1 + 5.2, [P.dark, PLATE, 0.8, 0.8]],
        [7.5, 8.8, z0 - 0.4, z1 + 5.8, [P.head, PLATE, 1, 1.2]],
        [7.6, 8.2, z0 - 0.4, z1 + 5.8, [P.head, PLATE, 1.6, 1.6]],
        [9, 8.4, z0 - 0.4, z1 + 7, [P.main, PLATE, 1, 1.2]],
      ],
      { ts: [0, 0.12, 0.5, 0.72, 0.86, 0.95, 1], from: 0.62, sheer: 3, deck: 8, stem: 1 }
    )
    for (const s of [-1, 1])
      rime(
        k,
        L,
        ringOf(12, (t) => at(t * 0.6, 6, s)),
        () => [s, 0, 0],
        1.4
      )
    for (let i = 0; i < n; i++) {
      const z = (i - (n - 1) / 2) * gap + 1,
        rows = []
      for (let j = 0; j <= 7; j++) {
        const a = -0.32 + (j / 7) * (PI / 2 + 0.32)
        rows.push([y + 1.4 + sin(a) * R, max(0.01, cos(a) * R), j === 1 ? P.dark : P.main, PLATE])
      }
      k.lathe([0, 0, z], rows, 18)
      k.lathe(
        [0, 0, z],
        [
          [7.4, R * 1.16, P.dark, PLATE],
          [8.6, R * 1.16],
          [9.6, R * 1.02, P.iron],
        ],
        18
      )
      k.lathe(
        [0, y + 1.4 + R, z],
        [
          [-0.5, 2.6, P.dark, PLATE],
          [-0.1, 2.7],
          [0.9, 2.5, [P.head, P.keel, P.head][i % 3]],
          [0.9, 1.2, P.iron],
          [2, 1.1],
          [2, 0],
        ],
        12
      )
      k.lamp([0, y + 4.4 + R, z], P.lamp, 1.6)
      for (const s of [-1, 1])
        bar(
          k,
          L,
          curve(
            [
              [s * 7.6, 7.4, z],
              [s * 7.3, 11, z],
              [s * 5.4, 14.2, z],
              [s * 2.4, 16.2, z],
            ],
            1
          ),
          [1.1, 0.7],
          [1.1, 0.6],
          P.iron,
          { cap: false }
        )
    }
    k.pipe(
      [
        [0, y + R + 2.7, (-(n - 1) / 2) * gap + 1],
        [0, y + R + 2.7, ((n - 1) / 2) * gap + 1],
      ],
      0.5,
      P.keel,
      { flange: 4 }
    )
    // Wheelhouse on the stern, posts for the mooring cables
    k.stack(
      [0, 0, z0 + 3.6],
      [
        [7, 11, 5.4],
        [11, 10.6, 5.2, P.main, HULL],
        [11, 12.6, 6.4],
        [11.7, 12.4, 6.2, P.dark, PLATE],
        [11.7, 10, 4.6],
        [14.7, 11.4, 5.8, P.main, L.WINDOW],
        [14.7, 13, 7.4],
        [15.6, 12.2, 6.6, P.head, PLATE],
        [16.6, 5, 3, P.main],
      ]
    )
    k.stack(
      [2.6, 0, z0 + 2.2],
      [
        [16, 2.2, 2.4],
        [19.6, 1.9, 2.1, P.keel],
        [20.6, 1.9, 2.1, P.dark],
      ]
    )
    bar(
      k,
      L,
      [
        [-2.4, 16, z0 + 3.6],
        [-2.6, 25, z0 + 2.6],
      ],
      [0.7, 0.35],
      [0.7, 0.35],
      P.iron
    )
    k.lamp([-2.6, 25.6, z0 + 2.6], P.beacon, 2.4, [0.6, 0.3])
    k.light([-10, 8, z0 + 4], P.lamp, 17, 1, 0, 10)
    for (const s of [-1, 1]) {
      cable(k, [s * 3, 10.4, z1 + 4], [s * 10, 1.8, z1 + 13], 0.42, 0.05)
      k.stack(
        [s * 10, 0, z1 + 13],
        [
          [-6, 2.2, 2.2],
          [2.8, 1.8, 1.8, P.dark],
        ]
      )
    }
  })
  for (let i = -2; i <= 2; i++) {
    k.stub(X, (i * len) / 5, 7.4)
    heap(k, L, X + (i & 1 ? -7.4 : 7.6), (i * len) / 4.6, 2 + (i & 1), 2.2 + (i & 1) * 0.6)
  }
}

// Mast of a ship, raked back, with two yards, a crow's nest and signal lamps. Four thick stays hold it.
export function antenna(k, o, P, L) {
  const { PLATE, STEEL } = L,
    H = o.h ?? 46,
    X = (y) => y * 0.075 + 0.6 * sin((y / H) * PI),
    g = k.foot(0, 0, 6, 0.6, 0x8f9aa0)
  k.stack(
    [0, 0, 0],
    [
      [g - 0.1, 6.4, 5.2],
      [g + 3.6, 3.6, 3, P.keel, PLATE, X(3)],
      [g + 3.6, 4.2, 3.6, , , X(3)],
      [g + 4.4, 4, 3.4, P.dark, PLATE, X(4)],
    ],
    { c: 0.24 }
  )
  bar(
    k,
    L,
    ringOf(6, (t) => [X(4 + t * (H - 4)), 4 + t * (H - 4), 0]),
    [2.7, 1],
    [2.7, 1],
    P.main
  )
  bar(
    k,
    L,
    ringOf(2, (t) => [X(H * (0.2 + t * 0.12)), H * (0.2 + t * 0.12), 0]),
    [2.75, 2.6],
    [2.75, 2.6],
    P.keel,
    { cap: false }
  )
  const nest = H * 0.62
  k.lathe(
    [X(nest), nest, 0],
    [
      [-1.6, 1, P.dark, PLATE],
      [0, 2.5],
      [0.4, 2.7, P.head],
      [2, 2.8, P.head],
      [2, 2.4, P.dark],
      [0.8, 2.3],
      [0.8, 0],
    ],
    10
  )
  for (const [y, w] of [
    [0.74, 8.4],
    [0.88, 5.6],
  ])
    for (const s of [-1, 1]) {
      const x = X(H * y)
      bar(
        k,
        L,
        [
          [x, H * y, s * 0.4],
          [x - 0.2, H * y + 0.9, s * w],
        ],
        [0.9, 0.45],
        [1, 0.5],
        P.iron,
        { s: [1, 0, 0] }
      )
      k.lamp([x - 0.4, H * y + 1.6, s * w], P.lamp, 1.8)
      k.beam([x - 0.2, H * y + 0.6, s * w * 0.7], [x - 0.2, H * y - 2.4, s * w * 0.7], 0.14, 0x23282d, {
        k: 3,
      })
      k.box([x - 0.2, H * y - 3, s * w * 0.7], [1, 1.5, 1], s > 0 ? P.head : P.keel, PLATE)
    }
  for (const [y, a, R] of [
    [0.5, -0.7, 2.6],
    [0.68, 2.2, 1.9],
  ])
    k.at([X(H * y), H * y, 0], [0, a, 0], () =>
      k.at([0, 0, 1.5], [PI / 2 - 0.12, 0, 0], () =>
        k.lathe(
          [0, 0, 0],
          [
            [0, 0, P.dark],
            [0, R * 0.4],
            [0.5, R * 0.75, P.iron],
            [1.3, R, P.main],
            [1.1, R * 0.9, P.dark],
            [0.5, R * 0.4],
            [0.5, 0.2, P.iron],
            [1.7, 0.14],
            [1.7, 0],
          ],
          12
        )
      )
    )
  for (const [x, z] of [
    [-1.6, 12],
    [-1.6, -12],
    [15, 7],
    [15, -7],
  ]) {
    const q = k.foot(x, z, 2.4, 0.7)
    cable(k, [X(H * 0.8), H * 0.8, 0], [x, q + 0.3, z], 0.34, 0.015)
    k.stack(
      [x, 0, z],
      [
        [q - 0.2, 2, 2],
        [q + 0.9, 1.5, 1.5, P.keel],
      ]
    )
  }
  k.beam([X(H), H - 0.5, 0], [X(H) + 0.7, H + 7, 0], 0.32, P.iron)
  k.lamp([X(H) + 0.7, H + 7.5, 0], P.beacon, 3.4, [0.5, 0.1])
  heap(k, L, 3.6, 2.6, 1.6, 1.9)
}

// Pipe bridge over the road: two pairs of ship's frames that meet in a keel overhead. The pipes hang from it on cables.
export function rack(k, o, P, L) {
  const { PLATE, HAZARD, MACHINE } = L,
    X = 21,
    y = 13,
    arch = (z) =>
      curve(
        [
          [-X, 0.6, z * 1.5],
          [-X + 0.4, 7, z * 1.35],
          [-X + 4.4, 14.4, z * 1.1],
          [-9, 18.6, z],
          [0, 20, z],
          [9, 18.6, z],
          [X - 4.4, 14.4, z * 1.1],
          [X - 0.4, 7, z * 1.35],
          [X, 0.6, z * 1.5],
        ],
        2
      ),
    top = (x) => 20 - 1.4 * (x / 9) ** 2
  for (const z of [-2.9, 2.9]) {
    const p = arch(z),
      m = p.length >> 1
    bar(k, L, p.slice(0, m + 1), [2.1, 1.4], [2.8, 1.7], P.iron, { cap: false, rim: P.keel })
    bar(k, L, p.slice(m).reverse(), [2.1, 1.4], [2.8, 1.7], P.iron, { cap: false, rim: P.keel })
    for (const s of [-1, 1]) {
      const g = k.foot(s * X, z * 1.5, 4, 0.9, 0x8f9aa0)
      k.stack(
        [s * X, 0, z * 1.5],
        [
          [g - 0.2, 3.8, 3.4],
          [g + 2.2, 3.4, 2.9, P.keel, PLATE],
          [g + 2.2, 3.9, 3.4],
          [g + 2.7, 3.8, 3.3, P.dark, PLATE],
        ]
      )
    }
    rime(
      k,
      L,
      ringOf(10, (t) => [lerp(-11, 11, t), top(lerp(-11, 11, t) * 0.82) - 0.6, z + sign(z) * 0.72]),
      () => [0, 0, sign(z)],
      1.1
    )
  }
  bar(
    k,
    L,
    ringOf(8, (t) => {
      const x = lerp(-12.4, 12.4, t)
      return [x, 20.9 - 0.0145 * x * x, 0]
    }),
    [2.4, 2.4],
    [2.2, 2.2],
    P.keel
  )
  for (const x of [-10.5, -3.5, 3.5, 10.5]) k.box([x, top(x * 0.8) - 0.1, 0], [1, 1.1, 6.2], P.iron, PLATE)
  for (const s of [-1, 1]) {
    k.box([s * (X - 1.3), 9.3, 0], [1.6, 1.7, 9], P.keel, PLATE)
    k.box([s * (X - 1.3), 9.3, 4.62], [1.5, 1.5, 0.2], 0xffffff, HAZARD)
    k.stack(
      [s * (X + 4.6), 0, -1],
      [
        [-5, 4, 5],
        [3.4, 3.6, 4.6, P.main, MACHINE],
        [3.4, 4.6, 5.6],
        [4.3, 4, 5, P.head, PLATE],
      ]
    )
    k.stub(s * X, 4.4, 2.4)
    k.stub(s * X, -4.4, 2.4)
    k.stub(s * (X + 4.6), -1, 2.6)
    k.lamp([s * (X - 2.8), 10.4, 3.8], P.lamp, 1.8)
    k.light([s * (X - 7), y - 1, 4], P.lamp, 17, 0.8, 0, 11)
    heap(k, L, s * (X + 2), 7.4, 1.7, 2)
  }
  for (const [z, r, c] of [
    [-1.4, 0.75, P.main],
    [0.2, 0.5, P.keel],
    [1.5, 0.62, P.iron],
  ])
    k.pipe(
      [
        [-X - 4.6, -DEEP, z],
        [-X - 4.6, y, z],
        [X + 4.6, y, z],
        [X + 4.6, -DEEP, z],
      ],
      r,
      c,
      { flange: 7, bend: 2.4 }
    )
  for (const x of [-12, -4, 4, 12]) {
    k.beam([x, y - 1, 2.6], [x, y - 1, -2.6], 0.42, P.dark)
    for (const s of [-1, 1])
      k.beam([x, y - 1, s * 2.4], [x, top(x * 0.82) - 0.3, s * 2.5], 0.24, 0x23282d, { k: 3 })
  }
  k.sign([0, y + 2.7, 3.7], 12, o.sign ?? 1)
  for (const s of [-1, 1])
    k.beam([s * 4.6, y + 3.8, 3.4], [s * 4.6, top(4) - 0.4, 3.1], 0.22, 0x23282d, { k: 3 })
  k.lamp([0, 22.6, 0], P.beacon, 2.6, [0.7, 0.2])
  for (const x of [-8, 0, 8]) k.lamp([x, y - 1.4, 2.2], P.lamp, 1.6)
  k.light([0, y - 1.2, 2], P.lamp, 18, 0.8, 0, 13)
}

// Crane: one tall bent stem beside the road, a jib across it, and cables between the two. It looks like nothing so much as a fishing rod.
export function crane(k, o, P, L) {
  const { PLATE, WINDOW, HAZARD, MACHINE, STEEL, RIB } = L,
    H = 21,
    X = 20.4,
    stem = curve(
      [
        [X + 1.6, 0.4, 0],
        [X + 3, 11, 0],
        [X + 3.2, 22, 0],
        [X + 1.6, 33, 0],
        [X - 3, 43, 0],
      ],
      2
    ),
    top = stem.at(-1)
  {
    const g = k.foot(X + 1.6, 0, 7.4, 1, 0x8f9aa0)
    k.stack(
      [X + 1.6, 0, 0],
      [
        [g - 0.2, 6.6, 7],
        [g + 2.8, 6, 6.2, P.keel, PLATE],
        [g + 2.8, 6.8, 7],
        [g + 3.6, 6.6, 6.8, P.dark, PLATE],
      ]
    )
    k.stub(X + 1.6, 0, 3.8)
    heap(k, L, X + 5, 4.4, 2.6, 3)
  }
  bar(k, L, stem, [4.6, 1.6], [4.8, 1.5], P.main, { layer: PLATE })
  bar(
    k,
    L,
    stem.map((p) => [p[0] + 1.4 * (1 - p[1] / 60), p[1], 0]).slice(0, 7),
    [4.8, 2.6],
    [3, 1.7],
    P.keel,
    { layer: PLATE, cap: false }
  )
  k.stack(
    [top[0] - 0.4, 0, 0],
    [
      [41, 2.6, 3],
      [41.8, 3.8, 4, P.dark],
      [44, 4, 4.2, P.head],
      [45, 2.8, 3, P.head],
    ]
  )
  k.beam([top[0], 44.6, 0], [top[0], 50, 0], 0.3, P.iron)
  k.lamp([top[0], 50.5, 0], P.beacon, 3, [0.55, 0.3])
  // Jib, slim at the far end where a bent frame takes it
  bar(
    k,
    L,
    ringOf(8, (t) => {
      const x = lerp(X + 3, -X - 1, t)
      return [x, H + 1.2 + 0.9 * (1 - (x / X) ** 2), -1.7]
    }),
    [1.1, 1],
    [2.7, 1.7],
    P.head
  )
  bar(
    k,
    L,
    ringOf(8, (t) => {
      const x = lerp(X + 3, -X - 1, t)
      return [x, H + 1.2 + 0.9 * (1 - (x / X) ** 2), 1.7]
    }),
    [1.1, 1],
    [2.7, 1.7],
    P.head
  )
  for (const x of [-17, -8.5, 0, 8.5, 17]) k.box([x, H + 1.7, 0], [0.9, 0.9, 3.6], P.dark, PLATE)
  for (const z of [-1, 1]) {
    const g = k.foot(-X - 0.6, z * 6, 3.2, 0.8, 0x8f9aa0)
    k.stack(
      [-X - 0.6, 0, z * 6],
      [
        [g - 0.2, 2.8, 2.8],
        [g + 1.6, 2.4, 2.4, P.keel, PLATE],
      ]
    )
    k.stub(-X - 0.6, z * 6, 2)
    bar(
      k,
      L,
      curve(
        [
          [-X - 0.6, g + 1, z * 6],
          [-X - 1.6, 8, z * 6.6],
          [-X - 1.6, 15, z * 4.8],
          [-X, H + 0.2, z * 1.6],
        ],
        2
      ),
      [1.8, 1.2],
      [2.2, 1.3],
      P.iron,
      { rim: P.keel }
    )
    for (const [x, w] of [
      [-17, 0.34],
      [-6, 0.34],
      [6, 0.34],
    ])
      cable(k, [top[0] - 0.6, 42.8, z * 1.4], [x, H + 2.2, z * 1.7], w, 0.008)
    cable(k, [top[0] + 1, 42.6, z * 1.2], [X + 20, post(k, P, L, X + 20, z * 7), z * 7], 0.5, 0.015)
  }
  k.sign([0, H + 4.1, 2.4], 11, 6)
  for (const s of [-1, 1]) k.beam([s * 4.4, H + 1.8, 2], [s * 4.4, H + 3.4, 2.1], 0.36, P.iron)
  k.stack(
    [X - 2.2, 0, 0],
    [
      [H - 3.6, 3.2, 4.4],
      [H - 2.8, 4.4, 5.4, P.dark],
      [H - 2.4, 4.2, 5.2],
      [H + 0.2, 4.8, 5.8, P.main, WINDOW],
      [H + 0.2, 5.6, 6.6],
    ]
  )
  k.ladder([X + 5.9, 2.4, 0], H - 3, PI / 2)
  k.move(
    [0, H + 1.3, 0],
    (t, m) => {
      const x = lerp(-12, 10.5, shuttle(t, 34))
      m.makeTranslation(x, 0.9 * (1 - (x / X) ** 2), 0)
    },
    () => {
      k.stack(
        [0, 0, 0],
        [
          [-2.2, 3, 2.2],
          [-1.6, 4, 2.6, P.dark, MACHINE],
          [0.6, 3.8, 2.5, P.iron, PLATE],
        ]
      )
      k.wheel([0, -2.2, 0], 1.2, 0.7, P.iron, { k: 10, spokes: 4 })
      k.move(
        [0, -2, 0],
        (t, m) => m.makeRotationZ(0.045 * sin(t * 0.62)),
        () => {
          for (const z of [-1.5, 1.5]) k.beam([0, 0, z * 0.2], [0, -2.7, z], 0.18, 0x1b1b1d, { k: 3 })
          boat(k, L, P, [0, -4.3, 0], 0, 1.15)
        }
      )
    }
  )
  k.light([0, H - 1, 0], P.lamp, 24, 0.8, 0, 15)
  for (const x of [-8, 8]) k.lamp([x, H - 0.6, 2.4], P.lamp, 1.9)
}
