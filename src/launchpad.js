// Io's launch site beside the start line, and the crusher house behind it.
//
// The deck is sunk into the plain, not set down on it: road.js lowers its coarse terrain under the site (dip), a finer
// sheet of the same sand takes over around it (drifts) and climbs over the edge of the concrete wherever the wind left
// it, and the uphill sides are held by a wall. Everything else is one more structure in the mesh of landmarks.js.
//
// Local frame, as for every landmark: origin on the deck, OFF metres right of the start line, +x away from the road,
// +z back towards the grid. All sizes are real: doors are 2.1 m, rails 1.1 m, the rocket stands 31 m.
import { clamp, lerp, PI, TAU } from './mesh.js'

const { sin, cos, abs, min, max, hypot, floor } = Math
export const OFF = 28,
  LOW = -0.13 // offset from the centre line, deck against the road
const X0 = -12,
  X1 = 11.4,
  Z0 = -24,
  Z1 = 23 // the deck
const TRENCH = { x: 2, w: 2.3, z0: -10.5, z1: 7, deep: 3.4 } // flame trench: middle, half width, head, end of the ramp
const ROCKET = [2, -8]
const smooth = (a, b, x) => {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const wave = (x, z) =>
  sin(x * 0.9 + sin(z * 0.55) * 1.7) * 0.5 +
  sin(z * 0.71 + x * 0.33 + 1.3) * 0.32 +
  sin(x * 2.1 - z * 1.7) * 0.18 // -1..1
const inTrench = (x, z, m = 0) => abs(x - TRENCH.x) < TRENCH.w + m && z > TRENCH.z0 - m && z < TRENCH.z1 + m

function frame(c) {
  const p = c.at(0, OFF),
    y = c.at(0, 0).y + LOW,
    s = sin(p.a),
    q = cos(p.a)
  return {
    y,
    out: (x, z) => [p.x + x * q - z * s, p.z + x * s + z * q],
    into: (x, z) => [(x - p.x) * q + (z - p.z) * s, -(x - p.x) * s + (z - p.z) * q],
  }
}
// How far road.js has to lower its terrain at a point, so that it stays below the deck and the trench
export function dip(c) {
  const f = frame(c)
  return (x, z, y) => {
    const [u, v] = f.into(x, z)
    if (u < X0 - 1.5 || u > X1 + 1.5 || v < Z0 - 1.5 || v > Z1 + 1.5) return 0
    return max(0, y - (f.y - (inTrench(u, v, 7) ? TRENCH.deep + 1.4 : 1.3)))
  }
}
// Height of the deck, for shadows and lamp light. Undefined elsewhere
export function deckAt(c) {
  const f = frame(c)
  return (x, z) => {
    const [u, v] = f.into(x, z)
    return u > X0 - 1 && u < X1 && v > Z0 && v < Z1 + 1 ? f.y : undefined
  }
}
export const taken = (c, x, z, r) => {
  const [u, v] = frame(c).into(x, z)
  return u > X0 - 3 - r && u < X1 + 6 + r && v > Z0 - 6 - r && v < Z1 + 6 + r
}
// Sand around the site and over the edges of the concrete
export function drifts(scene, c, sheet, edge) {
  const f = frame(c),
    xs = [],
    zs = []
  for (let x = X0 - 3; x < X1 - 0.6; x += 1.55) xs.push(x)
  xs.push(X1 - 0.05, X1 + 0.85)
  for (let x = X1 + 2.4; x < X1 + 9.5; x += 2) xs.push(x)
  for (let z = Z0 - 9; z < Z0 - 1.2; z += 2) zs.push(z)
  zs.push(Z0 - 0.85, Z0 + 0.05)
  for (let z = Z0 + 1.6; z < Z1 + 9; z += 1.6) zs.push(z)
  const nx = xs.length - 1,
    nz = zs.length - 1,
    deep = new Uint8Array((nx + 1) * (nz + 1))
  const m = sheet(
    scene,
    0,
    nx,
    nz,
    nx,
    nz,
    (a, b, i, j) => {
      const x = xs[i],
        z = zs[j],
        [X, Z] = f.out(x, z),
        n = wave(x, z),
        sand = c.ground(X, Z) - edge.sink(X, Z) - 0.21
      const side = min(x - X0, X1 - x, z - Z0, Z1 - z),
        rim = min(x - xs[0] + 9, xs[nx] - x, z - zs[0], zs[nz] - z)
      let y = sand + 0.05,
        dark = 1
      if (side >= 0) {
        // The wind comes from the road and from behind: thick there, thin at the foot of the walls
        const road = x - X0,
          back = Z1 - z,
          wall = min(X1 - x, z - Z0)
        y = f.y + 0.3 + 0.3 * n - 0.17 * min(road, back * 0.8, wall * 1.5 + 1.2)
        if (inTrench(x, z, 1.7)) y = f.y - 9
        deep[j * (nx + 1) + i] = y < f.y - 0.35 ? 1 : 0
        dark = 0.94
      } else {
        // Low ground is filled up to the concrete, and scoured a little lower here and there
        const near = smooth(5, 0, -side)
        y = max(y, lerp(y, f.y + 0.1 + 0.16 * n, near))
        y += 0.16 * n * smooth(0, 2, -side) * smooth(0, 4, rim)
        y -= 0.55 * smooth(2.2, 0, rim) // under the coarse terrain at the outer edge
      }
      const l = 0.7 + 0.17 * sin(X * 0.108 + sin(Z * 0.075)) + 0.14 * sin(Z * 0.093) + 0.05 * n
      return [X, y, Z, X / 14, Z / 14, l * dark]
    },
    'ground'
  )
  const ix = m.geometry.index.array,
    keep = []
  for (let i = 0; i < ix.length; i += 3)
    if (!(deep[ix[i]] && deep[ix[i + 1]] && deep[ix[i + 2]])) keep.push(ix[i], ix[i + 1], ix[i + 2])
  m.geometry.setIndex(keep)
  m.name = 'launch sand'
}

const concrete = 0xa39a8c,
  rust = 0x8a4526,
  oxide = 0xb4481c,
  white = 0xd8d5cb,
  iron = 0x5d5852,
  black = 0x262426,
  warm = 0xffb768
// L: texture layers of landmarks.js
export function pad(k, o, P, L) {
  const { PLATE, RIB, STONE, GRATE, HAZARD, TILE, MACHINE, STEEL, GLOW, ink } = L
  // ---- the deck: one sheet, its stains painted into the corners of the cells
  const xs = [],
    zs = [],
    T = TRENCH,
    cuts = (a, b, step, at, out) => {
      const e = [a, ...at.filter((v) => v > a && v < b), b]
      for (let i = 1; i < e.length; i++) {
        const n = Math.ceil((e[i] - e[i - 1]) / step - 0.01)
        for (let j = 0; j < n; j++) out.push(lerp(e[i - 1], e[i], j / n))
      }
      out.push(b)
    }
  cuts(X0, X1, 1.7, [T.x - T.w, T.x + T.w], xs)
  cuts(Z0, Z1, 1.8, [T.z0, T.z1], zs)
  const base = ink(concrete),
    soot = ink(0x1b1817),
    sand = ink(0x8a5626),
    oil = ink(0x4c423a)
  const feet = [
    [ROCKET[0], ROCKET[1], 5.5],
    [4.6, -16.5, 4.4],
    [8.2, -1.5, 4.4],
    [8.5, 16.4, 4.4],
    [-6.2, 13.2, 3.6],
    [-7.4, -17.5, 3.4],
  ] // things that stand on it
  const paint = (x, z) => {
    const n = wave(x * 1.3 + 4, z * 1.1),
      q = [...base],
      mix = (c, t) => {
        t = clamp(t)
        for (let i = 0; i < 3; i++) q[i] += (c[i] - q[i]) * t
      }
    const m = 0.86 + 0.1 * sin(floor((x + 40) / 4) * 7.1 + floor((z + 40) / 4) * 3.7) + 0.05 * n
    for (let i = 0; i < 3; i++) q[i] *= m
    mix(oil, 0.34 * smooth(1.5, 0.4, abs(abs(x - T.x) - 2.85)) + 0.2 * smooth(0.2, 0.9, n))
    // The jet leaves the ramp towards +z and fans out; some of it splashes round the mount
    const a = z - T.z1,
      fan = a > -1 ? smooth(3.6 + a * 0.42, 0.6 + a * 0.2, abs(x - T.x) + n * 0.8) * smooth(15, 1, a) : 0
    mix(soot, 0.92 * fan)
    mix(soot, 0.8 * smooth(7.4, 2.6, hypot(x - ROCKET[0], (z - ROCKET[1]) * 0.9) + n))
    mix(soot, 0.55 * smooth(2, 0.2, abs(abs(x - T.x) - T.w) + (z > T.z1 || z < T.z0 ? 9 : 0) + n * 0.4))
    mix(sand, 0.6 * smooth(4.8, 0.4, min(x - X0, (Z1 - z) * 0.9, (X1 - x) * 1.6, (z - Z0) * 1.6) + n * 1.1))
    let ao = 1
    for (const [u, v, r] of feet) ao = min(ao, 0.5 + 0.5 * smooth(r * 0.35, r * 1.15, hypot(x - u, z - v)))
    return [q, ao]
  }
  const id = []
  zs.forEach((z, j) =>
    xs.forEach((x, i) => {
      const [q, ao] = paint(x, z),
        v = (id[j * xs.length + i] = k.vert([x, 0, z], [0, 1, 0], q, x / 8, z / 8, STONE))
      k.tint[v * 4 + 3] = ao
      if (i && j && !inTrench(x - 0.5, z - 0.5)) {
        const d = v,
          l = xs.length
        k.ix.push(d - l - 1, d - 1, d, d - l - 1, d, d - l)
      }
    })
  )
  // ---- flame trench: burnt walls, a wedge that throws the jet back, a long ramp, a steel lip
  {
    const l = T.x - T.w,
      r = T.x + T.w,
      D = -T.deep,
      a = T.z0,
      b = T.z1,
      e = b - 7,
      q = ROCKET[1]
    for (const [x, s] of [
      [l, 1],
      [r, -1],
    ])
      for (let i = 0, n = 5; i < n; i++) {
        const u = lerp(a, b, s > 0 ? 1 - i / n : i / n),
          w = lerp(a, b, s > 0 ? 1 - (i + 1) / n : (i + 1) / n)
        k.quad([x, D - 0.2, u], [x, D - 0.2, w], [x, 0, w], [x, 0, u], i & 1 ? 0x3a3432 : 0x443c38, STONE)
      }
    k.quad([l, D, a], [r, D, a], [r, 0, a], [l, 0, a], 0x2c2827, STONE)
    k.quad([l, D, e], [r, D, e], [r, D, q], [l, D, q], 0x2a2625, TILE)
    k.quad([l, D, q + 2.2], [r, D, q + 2.2], [r, -0.7, a + 0.4], [l, -0.7, a + 0.4], 0x6a4a3a, TILE)
    k.quad([l, 0, b], [r, 0, b], [r, D, e], [l, D, e], 0x3b3431, STONE)
    for (const x of [l, r]) k.box([x, 0.06, (a + b) / 2], [0.34, 0.2, b - a], iron, STEEL)
    for (const [z, c] of [
      [a, STEEL],
      [b, HAZARD],
    ])
      k.box([T.x, 0.06, z], [T.w * 2 + 0.3, 0.2, 0.34], c === HAZARD ? 0xffffff : iron, c)
    // Water-cooled lattice over the open part, in two leaves, with a gap where the jet comes out
    for (const x of [-1, 1])
      for (let i = 0; i < 3; i++)
        k.beam(
          [T.x + x * (T.w - 0.1), -1.1, -2.6 + i * 2.6],
          [T.x + x * (T.w - 0.1), -1.1, -0.6 + i * 2.6],
          0.34,
          rust,
          { k: 4 }
        )
    k.light([T.x, -1.6, -3.5], 0xff6a22, 11, 1.5, 0.25)
    k.lamp([T.x, -2.4, -5.4], 0xff5a1a, 3.4)
  }
  // ---- retaining walls on the uphill sides, with ribs
  const wall = (x, z, w, d, h) => {
    k.box([x, h / 2 - 1, z], [w, h + 2, d], 0x8f8478, STONE)
    k.box([x, h + 0.1, z], [w + 0.24, 0.28, d + 0.24], 0x6f665d, STONE)
  }
  for (let i = 0; i < 5; i++) {
    const n = 9.4,
      z = Z1 - n * (i + 0.5)
    wall(X1 + 0.45, z, 0.9, n, max(0.5, o.lift(X1 + 1.4, z) + 0.45))
    k.box([X1 - 0.15, 0.5, z - n / 2 + 0.4], [0.7, 2.4, 0.8], 0x7d7368, STONE, { taper: 0.7 })
  }
  for (let i = 1; i < 4; i++) {
    const n = 5.85,
      x = X0 + n * (i + 0.5)
    wall(x, Z0 - 0.45, n, 0.9, max(0.45, o.lift(x, Z0 - 1.4) + 0.45))
  }
  // ---- rails for the transporter, clamped to the deck, and two covered cable runs
  for (const s of [-2.85, 2.85]) {
    k.box([T.x + s, 0.09, 9.6], [0.34, 0.2, 25.6], 0x77706a, STEEL)
    k.box([T.x + s, 0.03, 9.6], [0.9, 0.08, 25.6], 0x4d463f, STEEL)
    k.beam([T.x + s, 0.1, 20.9], [T.x + s, 1, 22.2], 0.3, iron)
  }
  k.box([T.x, 0.95, 22.3], [6.9, 0.55, 0.5], 0xffffff, HAZARD)
  const run = (a, b) => {
    const c = [(a[0] + b[0]) / 2, 0.05, (a[1] + b[1]) / 2],
      s = [abs(a[0] - b[0]) + 1.1, 0.07, abs(a[1] - b[1]) + 1.1]
    k.box(c, s, 0x3a3633, STEEL)
    k.box([c[0], 0.1, c[2]], [s[0] - 0.24, 0.05, s[2] - 0.24], 0x8b8175, GRATE)
  }
  run([5.4, 11.3], [5.4, -13])
  run([5.4, 9.4], [-9.2, 9.4])
  run([-9.2, 9.4], [-9.2, -14])
  // ---- launch mount: four piers and a ring table over the trench
  const [RX, RZ] = ROCKET,
    Y = 3.5
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      k.box([RX + x * 3.35, Y / 2 - 0.3, RZ + z * 2.5], [1.5, Y + 0.6, 1.7], 0x7f756a, STONE, { taper: 0.78 })
      k.box([RX + x * 3.35, 0.35, RZ + z * 2.5], [2, 0.7, 2.2], 0x5f574f, STONE)
      k.beam([RX + x * 3.2, Y - 0.2, RZ + z * 2.3], [RX + x * 1.5, Y + 1.6, RZ + z * 1.5], 0.34, rust) // hold-down arms
    }
  k.lathe(
    [RX, 0, RZ],
    [
      [Y - 0.7, 2, black, STEEL],
      [Y - 0.7, 3.7],
      [Y, 3.9, rust, PLATE],
      [Y + 0.25, 3.9],
      [Y + 0.25, 2],
      [Y - 0.7, 2, black],
    ],
    20
  )
  for (const x of [-1, 1]) k.box([RX + x * 3.9, Y - 0.25, RZ], [0.7, 1.1, 6.4], oxide, PLATE)
  // ---- the rocket: core, two boosters, fairing. Scorched at the foot, frosted where the oxygen is
  const bell = (x, z, r, y) =>
    k.lathe(
      [x, 0, z],
      [
        [y - 1.9 * r, r, 0x3a3431, STEEL],
        [y - 0.9 * r, r * 0.72],
        [y, r * 0.32],
        [y, 0],
      ],
      12
    )
  for (const [x, z] of [
    [0, 0],
    [0.95, 0.95],
    [-0.95, 0.95],
    [0.95, -0.95],
    [-0.95, -0.95],
  ])
    bell(RX + x, RZ + z, 0.62, Y + 1.5)
  k.lathe(
    [RX, 0, RZ],
    [
      [Y + 1.3, 0, black, TILE],
      [Y + 1.3, 2.05],
      [Y + 2.6, 1.85],
      [Y + 5, 1.8, 0x6e6964],
      [Y + 5, 1.8, white, STEEL],
      [Y + 12.2, 1.8],
      [Y + 12.2, 1.86, oxide],
      [Y + 13, 1.86],
      [Y + 13, 1.8, white],
      [Y + 15.4, 1.8],
      [Y + 15.4, 1.8, black, STEEL],
      [Y + 16.5, 1.8],
      [Y + 16.5, 1.8, 0xe6eaea, STEEL],
      [Y + 20.4, 1.8],
      [Y + 20.9, 2.15, white],
      [Y + 24, 2.15],
      [Y + 24, 2.15, oxide],
      [Y + 24.4, 2.12],
      [Y + 24.4, 2.12, white],
      [Y + 25.8, 1.75],
      [Y + 27, 1.05],
      [Y + 27.7, 0.3],
      [Y + 27.8, 0],
    ],
    20
  )
  for (const s of [-1, 1]) {
    const x = RX + s * 2.95
    bell(x, RZ, 0.66, Y + 1.2)
    k.lathe(
      [x, 0, RZ],
      [
        [Y + 1, 0, black, TILE],
        [Y + 1, 1.08],
        [Y + 3.4, 1.05],
        [Y + 3.4, 1.05, white, STEEL],
        [Y + 10.6, 1.05],
        [Y + 10.6, 1.08, oxide],
        [Y + 11.2, 1.08],
        [Y + 11.2, 1.05, white],
        [Y + 12, 0.9],
        [Y + 13.3, 0.35],
        [Y + 13.6, 0],
      ],
      14
    )
    for (const y of [Y + 3, Y + 10.9]) k.box([RX + s * 1.85, y, RZ], [0.7, 0.4, 0.9], iron, STEEL)
    k.box([RX + s * 4.3, Y + 2.4, RZ], [0.9, 2.4, 0.12], 0x4a4441, STEEL, { taper: 0.55 })
    k.beam([RX + s * 1.35, Y + 5, RZ + 1.35], [RX + s * 1.35, Y + 15.2, RZ + 1.35], 0.2, iron) // cable duct
  }
  k.lamp([RX, Y + 28, RZ], P.beacon, 2.4, [0.5, 0.1])
  // ---- service tower: legs, floors every 5.6 m, stairs, a lift shaft, three arms to the rocket
  {
    const x = 4.6,
      z = -16.5,
      w = 2.6,
      H = 31
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        k.beam([x + a * w, -1, z + b * w], [x + a * w, H, z + b * w], 0.5, rust, { layer: PLATE })
        k.box([x + a * w, 0.4, z + b * w], [1.5, 0.9, 1.5], 0x7f756a, STONE)
      }
    for (let i = 0; i < 6; i++) {
      const y = 0.4 + i * 5.1,
        u = y + 5.1
      for (const s of [-1, 1]) {
        k.beam([x - w, u, z + s * w], [x + w, u, z + s * w], 0.36, rust)
        k.beam([x + s * w, u, z - w], [x + s * w, u, z + w], 0.36, rust)
        k.beam([x - w, i & 1 ? y : u, z + s * w], [x + w, i & 1 ? u : y, z + s * w], 0.2, 0x74675b, { k: 3 })
        k.beam([x + s * w, i & 1 ? u : y, z - w], [x + s * w, i & 1 ? y : u, z + w], 0.2, 0x74675b, { k: 3 })
      }
      k.sheet(
        [x - w, u, z + w],
        [x + w, u, z + w],
        [x + w, u, z - w],
        [x - w, u, z - w],
        0x77706a,
        GRATE,
        5.2,
        5.2
      )
      for (const [a, b] of [
        [
          [x - w, z + w],
          [x + w, z + w],
        ],
        [
          [x - w, z - w],
          [x - w, z + w],
        ],
      ])
        k.beam([a[0], u + 1.1, a[1]], [b[0], u + 1.1, b[1]], 0.09, 0xd09a34, { k: 3 })
      k.beam([x - 1.6, y + (i ? 0.0 : 0.2), z - 1.6], [x + 1.2, u, z - 1.6], 0.5, 0x5a534c, { h: 0.16 }) // stairs
      if (i & 1) k.lamp([x - w - 0.3, u - 0.4, z + w + 0.3], warm, 1.5)
    }
    k.box([x + w + 0.9, H / 2 - 1, z], [1.8, H - 2, 2.4], 0x9b9184, RIB, { cap: MACHINE })
    k.box([x + w + 0.9, H - 0.6, z], [2.4, 1.8, 3], rust, MACHINE)
    for (const [y, l] of [
      [Y + 15.9, 1],
      [Y + 22.4, 1],
      [Y + 7.6, 0.9],
    ]) {
      const a = [x - 1.4, y, z + w],
        b = [RX + 0.5, y, RZ - 2.35]
      k.truss(a, b, 1.3, 1.5, 4, l < 1 ? iron : rust, 0.16)
      k.box([b[0], y, b[2] - 0.2], [2.2, 2.3, 0.9], iron, MACHINE)
      k.pipe(
        [
          [a[0] + 0.4, y - 1, a[2]],
          [b[0] + 0.4, y - 1, b[2]],
          [b[0] + 0.3, y - 0.4, b[2] + 0.6],
        ],
        0.17,
        white
      )
    }
    k.box([x, H + 1, z], [4.4, 2.2, 4.4], 0x9b9184, PLATE)
    k.box([x, H + 1.2, z + 2.24], [3.6, 1, 0.1], 0xffd29a, GLOW)
    k.box([x, H + 2.3, z], [5.2, 0.4, 5.2], rust, STEEL)
    k.beam([x, H + 2.4, z], [x, H + 9, z], 0.24, iron)
    k.lamp([x, H + 9.3, z], P.beacon, 3.2, [0.45, 0.6])
    k.beam([x, H + 2.9, z], [x - 1.5, H + 2.9, z + 8], 0.4, rust)
    k.beam([x, H + 6, z], [x - 1.4, H + 3.1, z + 7.4], 0.12, iron, { k: 3 })
  }
  // ---- propellant: two lagged tanks on saddles, lines to the mount
  for (const [x, c] of [
    [6.95, 0xdfe3e1],
    [9.75, 0xcfc9bb],
  ]) {
    const y = 2.35,
      R = 1.32,
      a = -5.6,
      b = 3.4
    k.at([x, y, (a + b) / 2], [PI / 2, 0, 0], () =>
      k.lathe(
        [0, 0, 0],
        [
          [-5.5, 0, c, PLATE],
          [-5.3, 0.7],
          [-4.7, R],
          [-2.2, R],
          [-2.2, R + 0.03, oxide],
          [-1.7, R + 0.03],
          [-1.7, R, c],
          [4.7, R],
          [5.3, 0.7],
          [5.5, 0],
        ],
        16
      )
    )
    for (const z of [a + 1.4, b - 1.4]) {
      k.box([x, 0.75, z], [2.3, 1.5, 0.6], 0x7f756a, STONE)
      k.box([x, 1.5, z], [2.74, 0.5, 0.34], iron, STEEL)
    }
  }
  k.walk([8.35, 3.95, -5.4], [8.35, 3.95, 3.2], 1.1, iron)
  k.ladder([8.35, 0, 3.4], 3.95)
  k.pipe(
    [
      [6.95, 1.2, -6],
      [6.95, 0.5, -6.9],
      [5.4, 0.5, -7.4],
      [5.4, 2.6, -7.4],
    ],
    0.24,
    white,
    { layer: PLATE }
  )
  k.pipe(
    [
      [9.75, 1.2, -6],
      [9.75, 0.5, -9.6],
      [5.6, 0.5, -9.6],
      [5.6, 2.6, -9.4],
    ],
    0.2,
    oxide
  )
  // ---- control bunker: thick walls, slit windows, a steel door
  k.box([8.5, 1.6, 16.4], [5.2, 4, 8.6], 0x92877a, STONE, { taper: 0.93 })
  k.box([8.4, 3.85, 16.4], [6, 0.6, 9.4], 0x6d645b, STONE)
  for (const z of [13.7, 15.5, 17.3, 19.1]) k.box([5.99, 2.35, z], [0.16, 0.6, 1.35], 0xffcf90, GLOW)
  for (const z of [14.6, 16.4, 18.2]) k.box([5.92, 2.35, z], [0.3, 0.8, 0.35], 0x5c534b, STONE)
  k.box([5.86, 2.95, 16.4], [0.7, 0.2, 7.4], 0x5c534b, STONE)
  k.box([7.4, 1.1, 20.68], [1.3, 2.2, 0.14], rust, PLATE)
  k.lamp([7.4, 2.75, 21], warm, 1.5)
  k.box([9.2, 4.8, 14.2], [2.4, 1.6, 2.2], 0x7a7168, MACHINE)
  k.lathe(
    [7.4, 4.1, 18.6],
    [
      [0, 0.14, iron, STEEL],
      [4.6, 0.14],
      [4.6, 0.05],
      [7, 0.03],
    ],
    6
  )
  k.lamp([7.4, 11.2, 18.6], P.beacon, 1.6, [0.7, 0.2])
  // ---- crane carrier on tracks, 9 m long, boom laid back over its engine
  k.at([-6.2, 0, 13.4], [0, 0.16, 0], () => {
    for (const s of [-1, 1]) {
      k.box([s * 1.5, 0.62, 0], [0.85, 1.1, 6.6], 0x2c2927, MACHINE, { taper: 0.96 })
      k.box([s * 1.5, 0.62, 0], [0.6, 0.6, 7.3], 0x3a3532, STEEL)
    }
    k.box([0, 1.05, 0], [2.4, 0.6, 5], black, STEEL)
    k.box([0, 2.1, 1.1], [2.9, 1.6, 4.2], 0xc8841e, PLATE, { taper: 0.96, cap: MACHINE })
    k.box([0, 1.75, 3.5], [2.7, 1.1, 0.9], 0xffffff, HAZARD)
    k.box([-0.95, 2.55, -1.75], [1.2, 2.1, 1.7], 0xc8841e, PLATE, { taper: 0.88 })
    k.box([-0.95, 2.85, -2.6], [1, 1.1, 0.12], 0xffd9a0, GLOW)
    k.box([-1.57, 2.8, -1.75], [0.08, 1, 1.2], 0x18222a, STEEL)
    k.truss([0.75, 2.3, -1.2], [0.75, 6.6, -9.4], 0.9, 0.9, 6, 0xc8841e, 0.13)
    k.beam([0.75, 6.6, -9.4], [0.75, 3.4, -9.5], 0.07, black, { k: 3 })
    k.box([0.75, 3, -9.5], [0.45, 0.8, 0.45], 0xffffff, HAZARD)
    k.beam([0.4, 3, 0.4], [0.75, 6.1, -8.4], 0.07, black, { k: 3 })
    k.lamp([-0.95, 3.75, -2.4], 0xffb768, 0.8)
  })
  // ---- two containers with their doors to the grid
  k.box([-7.4, 1.3, -17.6], [2.45, 2.6, 6.1], oxide, RIB)
  k.box([-7.4, 1.3, -14.52], [2.3, 2.4, 0.1], 0x7d3516, PLATE)
  k.at([-4.5, 0, -18.6], [0, 0.09, 0], () => {
    k.box([0, 1.3, 0], [2.45, 2.6, 6.1], 0x4f5e63, RIB)
    k.box([0, 1.3, 3.08], [2.3, 2.4, 0.1], 0x3d4a4f, PLATE)
  })
  // ---- floodlights: two masts and a pair low on the bunker
  for (const [x, z, face] of [[10.5, 22.1, -2.3]]) {
    k.box([x, -0.3, z], [1.3, 2.4, 1.3], 0x7f756a, STONE)
    k.beam([x, 0.6, z], [x, 12, z], 0.42, iron, { w2: 0.24 })
    k.stub(x, z, 0.7)
    k.at([x, 12, z], [0, face, 0], () => {
      k.box([0, 0.2, 0], [3, 0.22, 0.22], iron, STEEL)
      for (const a of [-1.1, 0, 1.1]) {
        k.box([a, -0.1, 0.2], [0.85, 0.62, 0.3], black, STEEL, { r: [0.5, 0, 0] })
        k.box([a, -0.18, 0.38], [0.7, 0.48, 0.06], 0xffe2b4, GLOW, { r: [0.5, 0, 0] })
        k.lamp([a, -0.2, 0.6], 0xffc888, 1.5)
      }
    })
    k.light([x + sin(face) * 2, 10.5, z + cos(face) * 2], warm, 24, 1.15, 0, 9)
  }
  k.box([1.7, 11, -13.8], [0.3, 0.3, 3.2], iron, STEEL)
  for (const z of [-14.8, -13.8, -12.8]) {
    k.box([1.45, 10.8, z], [0.3, 0.6, 0.8], black, STEEL, { r: [0, 0, -0.5] })
    k.box([1.28, 10.7, z], [0.06, 0.46, 0.66], 0xffe2b4, GLOW, { r: [0, 0, -0.5] })
    k.lamp([1.1, 10.6, z], 0xffc888, 1.3)
  }
  k.light([-3, 9, -12], warm, 22, 1, 0, 8)
  k.light([-5, 8, 9], warm, 17, 0.7, 0, 7)
  k.light([RX + 4.2, 2, RZ + 5], warm, 16, 1.2, 0, 8)
  k.light([RX - 4.4, 8, RZ + 4], 0xffd2a0, 20, 1)
  k.stub(RX, RZ, 6)
  k.stub(6.5, -16.5, 5)
  k.stub(8.5, 16.4, 5)
  k.stub(8.3, -1, 4.6)
  k.stub(-6.2, 13.2, 3.2)
  k.stub(-6, -18, 3.4)
  // ---- steam: from the trench, the tank vents and the oxygen vent high on the core
  for (let i = 0; i < 12; i++)
    k.steam([T.x + ((i % 3) - 1) * 1.4, -1.4, -3 + (i % 4) * 2], [-0.5 + (i % 3) * 0.3, 1.05, 0.5], 2.7)
  for (let i = 0; i < 7; i++) k.steam([RX - 1.9, Y + 18.6, RZ + 0.5], [-1.2, -0.2, 0.5], 1.5)
  for (let i = 0; i < 5; i++) k.steam([6.95, 3.9, -4.8], [-0.25, 0.9, 0.3], 1)
}

// The crusher house at the end of the slag conveyor, x metres along it. A steel frame with set-back cladding, storey by
// storey, on a concrete base that reaches down the slope.
export function crusher(k, X, P, L) {
  const { PLATE, RIB, WINDOW, STONE, HAZARD, MACHINE, STEEL, GLOW } = L,
    W = 7,
    floors = [1, 8.6, 16.2, 24.4, 31],
    sheets = [0xa08f7a, 0x8c7a68, 0x776557, 0x9a6a48, 0x6b5a50]
  k.box([X, 15.5, 0], [12.4, 31, 12.4], 0x4c443e, PLATE, { cap: PLATE, top: 0x5a514a })
  k.plinth(X, 1, 0, 15.4, 15.4, 0x877c70)
  for (let side = 0; side < 4; side++)
    k.at([X, 0, 0], [0, (side * PI) / 2, 0], () => {
      // Bays, set back .5 m behind the frame. Lit rooms in runs, louvres, a bay left open here and there
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 3; i++) {
          const a = -W + 0.35 + i * 4.45,
            b = a + 4.4,
            y = floors[j] + 0.3,
            h = floors[j + 1] - 0.35,
            n = (side * 7 + j * 5 + i * 3) % 11,
            z = 6.42
          const lit =
            (j === 2 && i < 2 && side !== 1) || (j === 0 && i === 2) || (j === 3 && side === 1 && i === 1)
          if (n === 4 && !lit) continue // open: the dark core shows, with a floor across it
          const m = lit ? lerp(y, h, 0.42) : h
          if (lit) k.quad([a, m, z], [b, m, z], [b, h, z], [a, h, z], 0xb0a08c, WINDOW)
          if (lit)
            for (const u of j === 2 ? [0.8, 2.2] : [2.2])
              k.box([a + u, lerp(m, h, 0.5), z + 0.03], [1.05, 1.3, 0.08], 0xffc27a, GLOW)
          k.quad(
            [a, y, z],
            [b, y, z],
            [b, m, z],
            [a, m, z],
            sheets[(n + j) % 5],
            n % 4 === 1 ? MACHINE : n % 3 ? RIB : PLATE
          )
        }
      for (let i = 0; i < 4; i++)
        k.box([-W + (i * W * 2) / 3, 16, W - 0.2], [0.62, 31.6, 0.8], i % 3 ? 0x6e4a38 : P.alt, PLATE)
      for (const y of floors) k.box([0, y, W - 0.1], [14.5, 0.62, 0.62], y === 31 ? P.alt : 0x5b463b, STEEL)
      for (const [i, j] of [
        [side % 3, 1],
        [(side + 1) % 3, 3],
      ]) {
        // wind bracing
        const a = -W + (i * W * 2) / 3,
          b = a + (W * 2) / 3,
          y = floors[j],
          h = floors[j + 1]
        k.beam([a, y, W + 0.1], [b, h, W + 0.1], 0.24, 0x74675b, { k: 3 })
        k.beam([b, y, W + 0.1], [a, h, W + 0.1], 0.24, 0x74675b, { k: 3 })
      }
      for (const x of [-5.4, 0, 5.4]) {
        const b = k.low(x, 8.6) - 1.5
        k.box([x, (b - 0.4) / 2, 8], [1.5, -0.4 - b, 1.7], 0x7a7065, STONE, { taper: 0.55 })
      }
      k.lamp([-3.5, 9.6, W + 0.9], P.lamp, 1.6)
      k.lamp([3.5, 1.9, W + 0.9], P.lamp, 1.6)
    })
  // Gallery round the two sides that face the start, stairs, a lit gate at the foot
  for (const y of [8.9, 24.7]) {
    k.walk([X + W + 1, y, -W - 1], [X + W + 1, y, W + 1], 1.5, P.steel, 2)
    k.walk([X - W, y, -W - 1], [X + W + 1, y, -W - 1], 1.5, P.steel, 1)
  }
  for (let i = 0; i < 4; i++) {
    const y = lerp(8.9, 24.7, i / 4),
      h = lerp(8.9, 24.7, (i + 1) / 4),
      s = i & 1 ? -1 : 1
    k.beam([X + W + 2.2, y, -s * 5], [X + W + 2.2, h, s * 5], 0.95, 0x3f3833, { h: 0.24 })
    k.box([X + W + 2.2, h, s * 5.8], [1.3, 0.2, 1.8], 0x5b5048, STEEL)
    k.beam([X + W + 2.7, y + 1.1, -s * 5], [X + W + 2.7, h + 1.1, s * 5], 0.09, 0xc9952c, { k: 3 })
  }
  for (const z of [-6.5, 6.5]) k.beam([X + W + 2.7, 8.9, z], [X + W + 2.7, 25.8, z], 0.26, P.alt)
  {
    const g = -k.low(X + 9, 3, 1, 5, -1)
    k.box([X + 7.75, g + 2.5, 3], [0.3, 5, 5], rust, RIB)
    k.box([X + 7.95, g + 1.6, 4.3], [0.1, 2.6, 1.6], 0xffcf90, GLOW)
    k.box([X + 8.5, g + 5.4, 3], [2, 0.4, 6.2], 0x3a3836, STEEL)
    k.lamp([X + 9, g + 4.8, 3], P.lamp, 2)
    k.light([X + 11, g + 4, 3], P.lamp, 15, 1.1, 0, 8)
  }
  // Chutes and flues down the back, roof plant, hood over the conveyor
  k.pipe(
    [
      [X + 3.4, 29, -6.6],
      [X + 3.4, 29, -8.6],
      [X + 3.4, 12.5, -8.6],
      [X + 1, 10.6, -12],
    ],
    1.05,
    0x8a7766,
    { k: 9, layer: PLATE, flange: 5, bend: 1.8 }
  )
  k.pipe(
    [
      [X - 4.6, 34, -5],
      [X - 4.6, 34, -8.4],
      [X - 4.6, -6, -8.4],
    ],
    0.5,
    P.alt,
    { flange: 6 }
  )
  k.pipe(
    [
      [X - 3.2, 33.4, -5],
      [X - 3.2, 33.4, -8.3],
      [X - 3.2, -6, -8.3],
    ],
    0.34,
    0x8d8274,
    { flange: 6 }
  )
  k.box([X - W - 1.4, 27.4, 0], [3.4, 7, 6.4], 0x7d6a5a, RIB)
  k.box([X - W - 3.2, 27.4, 0], [0.3, 5, 5], 0xffffff, HAZARD)
  k.box([X - W - 1.4, 31.1, 0], [4, 0.5, 7], P.alt)
  k.box([X + 1.4, 33.6, 1.2], [7.6, 5, 8], 0x8c7a68, RIB, { cap: PLATE })
  k.box([X + 1.4, 34.3, 1.2], [7.8, 1.5, 8.2], 0xb0a08c, WINDOW)
  k.box([X + 1.4, 36.3, 1.2], [8.6, 0.5, 9], P.alt, STEEL)
  for (const [x, z, h] of [
    [-4.6, -2.6, 9],
    [-4.6, 0.6, 7.4],
  ])
    k.lathe(
      [X + x, 31, z],
      [
        [0, 1.15, 0x5f544b, STEEL],
        [1, 1.15],
        [1.3, 0.8, 0x8a7766, PLATE],
        [h - 1.6, 0.72],
        [h - 1.6, 0.76, 0x2f2a28],
        [h, 0.72],
        [h, 0.5],
        [h - 0.6, 0.45, 0x140f0e],
      ],
      12
    )
  k.box([X - 4.4, 32.3, 4.6], [3, 2.4, 2.6], 0x6e6862, MACHINE)
  k.box([X + 4.8, 32, -4.6], [2.4, 1.9, 2.8], 0x5a514a, MACHINE)
  k.lamp([X + 1.4, 38, 1.2], P.beacon, 3, [0.6, 0.4])
  k.beam([X + 1.4, 36.4, 1.2], [X + 1.4, 38, 1.2], 0.16, P.steel)
  for (const s of [0, 1]) k.sign([X + (s ? 0 : 0), 28.3, W + 0.55], 11, 3)
  k.stub(X, 0, 10)
  // Slag bin: ribbed sheet between hoops, a cone roof with a cage ladder
  k.lathe(
    [X, -1, -12],
    [
      [-11, 5.4, 0x877c70, STONE],
      [0.4, 5.4],
      [0.4, 5, sheets[0], RIB],
      [3.4, 5],
      [3.4, 5.16, P.alt, PLATE],
      [3.9, 5.16],
      [3.9, 5, sheets[3], RIB],
      [8.4, 5],
      [8.4, 5.2, P.alt, PLATE],
      [9, 5.2],
      [9, 4.9, 0x6b5a50],
      [12, 1.7],
      [12, 1.2, P.steel],
      [13.2, 1.2],
      [13.2, 0],
    ],
    18
  )
  k.ladder([X + 4, -6, -15.4], 14, 2.5)
  k.lamp([X, 13, -12], P.lamp, 1.6)
}
