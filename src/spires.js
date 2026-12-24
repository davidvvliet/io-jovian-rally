// The field of knobs: peaks of bright ice that the ground round them has long lost. As Galileo saw them in 2001 (PIA03455, 80 to 100 m high, here a quarter
// of that): sharp ice above, and dark dust that slid off it and lies in wide skirts at its foot. They stand in the land's own mesh, so the same sun, the same frost
// and the same flash fall on them (callisto.js).
//   spires(c,sites)   {x,y,z,f,tris,st, sun(x,y,z,ux,uz,up,own)}   own: which peak a vertex belongs to, so that no peak shadows itself
import { random, clamp, TAU } from './mesh.js'
const { sin, cos, abs, min, max, hypot, PI } = Math,
  ease = (a, b, x) => {
    x = clamp((x - a) / (b - a))
    return x * x * (3 - 2 * x)
  }
// How far from its middle the ground of a peak still reaches at which share of its height: steep ice, then a skirt that runs out flat
const RISE = [
    0, 0.025, 0.06, 0.11, 0.17, 0.235, 0.3, 0.36, 0.42, 0.49, 0.56, 0.63, 0.7, 0.77, 0.83, 0.89, 0.94, 0.975,
    1,
  ],
  WIDE = [
    1, 0.84, 0.705, 0.59, 0.5, 0.435, 0.385, 0.35, 0.318, 0.282, 0.248, 0.214, 0.18, 0.148, 0.118, 0.086,
    0.056, 0.03, 0.004,
  ]
const width = (s) => {
  if (s <= 0) return 1
  if (s >= 1) return 0
  let i = 1
  while (RISE[i] < s) i++
  const f = (s - RISE[i - 1]) / (RISE[i] - RISE[i - 1])
  return WIDE[i - 1] * (1 - f) + WIDE[i] * f
}
// [metre of the lane, metres to its right, height, reach, how far its tip leans to the right]. The first two stand over the way in, one on each side
const PEAKS = [
  [50, -12.3, 24, 12, 5.2],
  [47, 10.2, 21, 12, -4.2],
  [61, 10.8, 14, 9, -1.6],
  [66, -13, 17, 10, 2.2],
  [58, -15, 13, 9, 0],
  [39, 17, 16, 11, -1],
  [57, 20, 19, 12, 1],
  [72, 15.5, 11, 9, 0],
  [86, 11, 9, 7.5, 0.6],
  [70, 27, 14, 11, 0],
  [46, 28, 10, 9, 0],
  [90, 22, 12, 10, -1],
]
export function spires(c, sites = []) {
  const lane = c.road.routes?.list.find((r) => r.id === 'knobs'),
    yard = c.road.routes?.list.find((r) => r.id === 'yard'),
    none = { x: [], y: [], z: [], f: [], tris: [], st: [], own: [], sun: () => 1 }
  if (!lane) return none
  const rnd = random(90217),
    all = []
  // Whether the skirt of a peak may lie here: not on the lane, not on the ground for the fallen before it, not on the road, not under a house
  const free = (x, z) => {
    if (yard) {
      yard.find(x, z)
      if (yard.u >= 0 && yard.u <= yard.long && abs(yard.q) < yard.wide(yard.u, yard.q || 1) + 0.3)
        return false
    }
    lane.find(x, z)
    if (lane.u >= 0 && lane.u <= lane.long && abs(lane.q) < lane.wide(lane.u, lane.q || 1) + 0.9) return false
    const m = c.project(x, z)
    if (abs(m.side) < c.road.limit(m.s, m.side) + 1.2) return false
    for (const s of sites) if (hypot(s.x - x, s.z - z) < s.r * 0.8) return false
    return true
  }
  const grow = (x, z, H, R, lx, lz, row = 1) => {
    if (!free(x, z)) return
    const SIDE = row > 1 ? 22 : H > 13 ? 40 : 28,
      reach = Float32Array.from({ length: SIDE }, (_, j) => {
        const u = sin((j / SIDE) * TAU),
          v = cos((j / SIDE) * TAU)
        let d = 0.6
        while (d < R && free(x + u * d, z + v * d)) d += 0.3
        return d
      })
    for (let t = 0; t < 2; t++)
      for (let j = 0; j < 2 * SIDE; j++) {
        const k = t ? 2 * SIDE - 1 - j : j,
          a = (t ? k + 1 : k - 1 + SIDE) % SIDE
        reach[k % SIDE] = min(reach[k % SIDE], reach[a] * (1 + 5 / SIDE) + 0.1)
      } // a skirt that has to stop short does so in a round, not in a fold
    if (
      reach.reduce((a, b) => a + b) / SIDE < R * (row > 1 ? 0.6 : 0.42) ||
      (row > 1 && min(...reach) < R * 0.42)
    )
      return // no room for it: better none than a post
    all.push({
      x,
      z,
      H,
      R,
      lx,
      lz,
      row,
      SIDE,
      base: c.ground(x, z),
      reach: reach.map((d, j) => {
        let t = 0
        for (let k = -1; k <= 1; k++) t += reach[(j + k + SIDE) % SIDE]
        return min(d, t / 3)
      }),
      ribs: 5 + Math.floor(rnd() * 3),
      turn: rnd() * TAU,
      seed: rnd() * 90,
    })
  }
  for (const [u, q, H, R, lean] of PEAKS) {
    const m = lane.point(u, q, {}),
      X = cos(m.a),
      Z = sin(m.a)
    grow(m.x, m.z, H, R, X * lean, Z * lean)
    const a = rnd() * TAU
    for (const [t, far, h] of [
      [a, 0.24, 0.66],
      [a + 2.2 + rnd(), 0.3, 0.46],
    ])
      grow(
        m.x + sin(t) * R * far,
        m.z + cos(t) * R * far,
        H * h,
        R * 0.72,
        X * lean * 0.35,
        Z * lean * 0.35,
        2
      ) // lower tops grown together with it
  }
  const x = [],
    y = [],
    z = [],
    f = [],
    st = [],
    tris = [],
    own = [],
    K = RISE.length
  all.forEach((p, n) => {
    const first = x.length,
      { SIDE, row } = p
    let rows = 0
    for (let k = 0; k < K; k += row, rows++)
      for (let j = 0; j <= SIDE; j++) {
        const s = RISE[k],
          J = j % SIDE,
          a = (j / SIDE) * TAU,
          b = a + p.turn + 0.3 * sin(a * 2 + p.seed) + 0.16 * sin(a * 3 + p.seed * 2) + s * 0.5
        // Sharp ribs with hollows between them, deepest halfway up; finer ones across the ice
        const rib = 1 - abs(sin((b * p.ribs) / 2)),
          fine = 1 - abs(sin((b * (p.ribs * 2 + 1)) / 2 + s * 3)),
          deep = ease(0.0, 0.16, s) * (1 - 0.55 * ease(0.7, 1, s)),
          w = WIDE[k] * (1 + deep * (0.62 * (rib - 0.42) + 0.2 * (fine - 0.4)))
        const d = p.reach[J] * w * (1 + 0.05 * sin(a * 7 + s * 23 + p.seed) * ease(0.02, 0.1, s)),
          step = ease(0.2, 0.35, s) * (1 - ease(0.9, 1, s)) * 0.028 * sin(s * 31 + rib * 2.4 + p.seed)
        const X = p.x + sin(a) * d + p.lx * s * s,
          Z = p.z + cos(a) * d + p.lz * s * s
        x.push(X)
        z.push(Z)
        y.push(
          k
            ? p.base * (1 - 0) + p.H * (s + step) - 0.1 + (1 - s) ** 6 * (c.ground(X, Z) - p.base)
            : c.ground(X, Z) - 0.7
        )
        own.push(n)
        // Dust lies high in the hollows, the ribs come out of it first. From 10 on, so that the paint knows it is a peak; above 11: how thin the ice is there, so how much sun comes through it (paint/tail.js)
        const ice = clamp(
          ease(
            0.13,
            0.38,
            s + 0.16 * (rib - 0.5) + 0.05 * sin(a * 5 + p.seed * 3) + 0.04 * sin(a * 11 + s * 9)
          )
        )
        f.push(
          10 +
            ice +
            ease(0.6, 1, ice) *
              clamp(0.62 * ease(0.5, 0.98, rib) + 0.25 * ease(0.7, 1, fine) + 0.75 * ease(0.62, 1, s))
        )
        st.push(
          ((Math.round(((TAU * p.R * 0.42) / 14) * 2 + 0.5) / 2) * j) / SIDE,
          (p.H * s + (1 - WIDE[k]) * p.R * 0.8) / 14
        )
      }
    for (let k = 0; k < rows - 1; k++)
      for (let j = 0; j < SIDE; j++) {
        const a = first + k * (SIDE + 1) + j,
          b = a + SIDE + 1
        tris.push(a, a + 1, b, a + 1, b + 1, b)
      }
  })
  // How much sun passes the peaks on its way to a place
  const sun = (X, Y, Z, ux, uz, up, not = -1) => {
    let open = 1
    for (let n = 0; n < all.length; n++) {
      if (n === not) continue
      const p = all[n],
        dx = p.x - X,
        dz = p.z - Z,
        along = dx * ux + dz * uz
      if (along < -p.R * 0.3 || up * along > p.H + 3) continue
      const s = (Y + up * along - p.base) / p.H
      if (s >= 1) continue
      const lean = (p.lx * uz - p.lz * ux) * max(0, s) ** 2,
        over = width(s) * p.R * 0.86 - abs(dx * uz - dz * ux + lean)
      if (over > 0) {
        open = min(open, 1 - over / (0.3 + max(0, along) * 0.014))
        if (open <= 0) return 0
      }
    }
    return open
  }
  return { x, y, z, f, tris, st, own, sun, all }
}
// The nose of dust that lies pushed up against the front of the old haul road (`far`): who comes down short of it and runs up to it is led past on its right.
// Between the ground of `near` on one side and that of `outer` on the other, so nothing of it stands where a kart can be. Same shape of answer as spires()
export function nose(c) {
  const list = c.road.routes?.list ?? [],
    L = (k) => list.find((r) => r.id === k),
    far = L('far'),
    near = L('near'),
    outer = L('outer')
  if (!far || !near || !outer) return null
  const edge = (r, side) => {
      const a = []
      for (let u = 0; u <= min(r.long, 130); u += 2) {
        const p = r.point(u, side * (r.wide(u, side) + 1.7), {})
        a.push([p.x, p.z])
      }
      return (z) => {
        for (let i = 1; i < a.length; i++)
          if ((a[i - 1][1] - z) * (a[i][1] - z) <= 0) {
            const f = (z - a[i - 1][1]) / (a[i][1] - a[i - 1][1] || 1)
            return a[i - 1][0] + (a[i][0] - a[i - 1][0]) * f
          }
        return 1e9
      }
    },
    right = edge(near, -1),
    left = edge(outer, 1)
  const f0 = far.point(0, 0, {}),
    end = f0.z + 0.25,
    deck = f0.y
  let tip = end
  while (tip > end - 16 && left(tip) - right(tip) > 0.5) tip -= 0.5
  const N = 14,
    M = 12,
    x = [],
    y = [],
    z = [],
    f = [],
    st = [],
    tris = []
  for (let i = 0; i <= N; i++) {
    const t = i / N,
      Z = tip + (end - tip) * t,
      a = right(Z),
      b = max(a + 0.2, left(Z))
    for (let j = 0; j <= M; j++) {
      const q = j / M,
        X = a + (b - a) * q,
        g = c.ground(X, Z),
        half = min(q, 1 - q) * (b - a),
        lump = 0.5 + 0.5 * sin(X * 1.7 + Z * 0.9) * sin(Z * 1.3 - X * 0.6),
        h = min(half * 0.62, (deck - 0.55 - g) * ease(0, 1, t * 1.05)) * (0.86 + 0.18 * lump)
      x.push(X)
      y.push(g + (j && j < M && i ? 0.12 + h : -0.5))
      z.push(Z)
      f.push(0)
      st.push(X / 14, Z / 14 + h / 14)
    }
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j,
        b = a + M + 1
      tris.push(a, b, a + 1, b, b + 1, a + 1)
    }
  return { x, y, z, f, tris, st }
}
// The two craters that the way over the rims leaps across: round walls with a bright broken crest, open where the floor for the fallen runs through. They stand clear of every floor and of the
// main road, so they are only there to be seen: one knows from far off where the ground ends and where it begins again
export function bowls(c) {
  const list = c.road.routes?.list ?? [],
    r = list.find((r) => r.id === 'rims')
  if (!r) return null
  const N = 132,
    T = [-7, -4.4, -2.4, -1, -0.2, 0.7, 2.2, 4.4, 7.4, 11],
    V = T.length,
    x = [],
    y = [],
    z = [],
    f = [],
    st = [],
    tris = [],
    A = {},
    B = {}
  const others = list.filter((t) => !t.d.wild),
    room = (X, Z) => {
      let e = 99
      for (const t of others) {
        if (!t.inbox(X, Z)) continue
        t.find(X, Z)
        if (t.u < -2 || t.u > t.long + 2) continue
        e = min(e, abs(t.q) - t.half(max(0, min(t.long, t.u))) - 1.6)
      }
      const p = c.project(X, Z)
      return min(e, p.d - c.road.limit(p.s, p.side) - 2.5)
    }
  for (const g of r.gaps) {
    r.point(g[0], 0, A)
    r.point(g[1], 0, B)
    const cx = (A.x + B.x) / 2,
      cz = (A.z + B.z) / 2,
      R = hypot(A.x - B.x, A.z - B.z) / 2,
      deck = (A.y + B.y) / 2,
      base = x.length
    for (let i = 0; i <= N; i++) {
      const a = ((i % N) / N) * 2 * PI,
        u = sin(a),
        v = cos(a),
        lump = 0.5 + 0.3 * sin(a * 5 + R) + 0.2 * sin(a * 11 + R * 2),
        wob = 0.9 * sin(a * 7 + R) + 0.5 * sin(a * 13)
      for (let j = 0; j < V; j++) {
        const t = T[j],
          d = R + t + wob,
          X = cx + u * d,
          Z = cz + v * d,
          G = c.ground(X, Z),
          free = ease(0.6, 6, room(X, Z)),
          h = t < 0 ? ease(-7.6, 0, t) ** 1.5 : (1 - t / 11.4) ** 2
        const top = max(1.2, deck + 0.9 + 1.5 * lump - G)
        x.push(X)
        y.push(G - 0.5 + free * (top + 0.5) * h)
        z.push(Z)
        f.push(free * (t > -1.6 && t < 1.6 ? 0.72 + 0.5 * lump : t < 0 ? 0.18 : 0))
        st.push(X / 14, Z / 14 + h * 0.2)
      }
    }
    for (let i = 0; i < N; i++)
      for (let j = 0; j < V - 1; j++) {
        const a = base + i * V + j,
          b = a + V
        tris.push(a, b, a + 1, b, b + 1, a + 1)
      }
  }
  return { x, y, z, f, tris, st }
}
