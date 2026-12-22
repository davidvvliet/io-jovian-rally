// Juniper Heights, the town plan: what stands where, in metres of the flat plan. Numbers only, no three.js, same town every time.
//   const P=plan(course,kit)     kit: what suburb() gave. P.put[name]=[{x,y,z,a,A,B,C,seed}], P.map: what is painted on the ground, P.off(x,z): metres to the lap
// Models are in true metres and are drawn at SCALE, because the karts are half as large again as a car of the time.
import { turns } from './juniper-marks.js'
import { TURN, END, LAND, near, shore, over, fence, GLASS, STEEL } from './juniper.js'
import { settle } from './juniper-hill.js'
const { sin, cos, abs, min, max, hypot, floor, round, ceil, PI, atan2 } = Math
export const SCALE = 1.5,
  FENCE = 12 // the barrier stands this far from the middle of the lap
export const dice = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const CELL = 2,
  W = round(TURN / CELL),
  H = round((2 * END) / CELL)
// How far every place is from the lap, on a 2 m grid. Beyond 60 m it is 60
function* distances(points, first) {
  const d = first ? first.d.slice() : new Float32Array(W * H).fill(60),
    sx = TURN / W,
    q = 31
  let n0 = 0
  for (const { x, z } of points) {
    if (++n0 % 110 === 0) yield
    const i0 = round(x / sx),
      k0 = round((z + END) / CELL)
    for (let k = max(0, k0 - q); k <= min(H - 1, k0 + q); k++)
      for (let i = i0 - q; i <= i0 + q; i++) {
        const e = hypot(i * sx - x, k * CELL - END - z),
          n = (((i % W) + W) % W) + k * W
        if (e < d[n]) d[n] = e
      }
  }
  const at = (x, z) => {
    const u = (((x / sx) % W) + W) % W,
      v = min(H - 1.001, max(0, (z + END) / CELL)),
      i = floor(u),
      k = floor(v),
      j = (i + 1) % W,
      p = u - i,
      r = v - k,
      a = k * W,
      b = a + W
    return (d[a + i] * (1 - p) + d[a + j] * p) * (1 - r) + (d[b + i] * (1 - p) + d[b + j] * p) * r
  }
  at.d = d
  return at
}
// Side streets: [half width, x,z, x,z]. They end in a barricade where they meet the lap
export const STREETS = [
  [5.2, -112, 112, 112, 112],
  [5.2, -112, 20, 112, 20],
  [5.2, -112, -62, 108, -62],
  [5.2, -70, 150, -70, -62],
  [5.2, 74, 205, 74, -62],
  [5.6, 0, -94, 0, -176],
  [5.2, -24, -140, -112, -140],
  [5.2, 16, 172, 112, 172],
  [5.2, 266, -97, 427, -97],
  [5.2, 266, -200, 486, -200],
  [5.2, 300, 62, 300, 205],
  [5.2, 266, 190, 486, 190],
  [5.2, 372, 190, 372, 108],
  [5.2, 642, -22, 866, -22],
  [5.2, 642, -92, 866, -92],
  [5.2, 642, -160, 760, -160],
  [5.2, 756, -22, 756, -205],
  [5.2, 736, 205, 736, 140],
  [5.2, 648, 196, 866, 196],
]
export const CREEK = [
  [650, 232],
  [646, 190],
  [655, 132],
  [666, 78],
  [690, 30],
  [698, -22],
  [690, -60],
  [704, -92],
  [700, -130],
  [684, -160],
  [690, -200],
  [702, -232],
]
const HOUSES = ['ranch', 'cape', 'split', 'brick', 'bungalow', 'colonial'],
  TREES = ['elm', 'maple', 'maple', 'fir'],
  AUTOS = ['saloon', 'wagon', 'coupe', 'convertible', 'pickup']
const WALL = [0xd8d2bd, 0xa9b7a4, 0xc9b98a, 0x93a5ad, 0xe6e0d0, 0xa88f78, 0xbfc7bd, 0xd3c5a5],
  ROOF = [0x6a625a, 0x59605f, 0x7a4f42, 0x5c5148, 0x4f5a50],
  TRIM = [0x47604f, 0x7a3a30, 0x3d5162, 0xd9d2c0, 0x8a7340, 0x5a6b72]
const CARS = [0x7f1f1a, 0x2e5a57, 0xd9d3bf, 0x24303f, 0x8fa7a2, 0x6b7a52, 0xc2a869, 0x4a1f22, 0x9fb3bd]
// Main Street, on both sides of the start straight: [side, z where it begins, [what stands there, gap after it, tints]]. Left and right
// are the driver's. Widths come from the models; everything looks to the road and shares one front line
export const FRONT = 16.4
const SHOPS = [
  [
    1,
    104,
    ['cinema', 0.6, 0xcfc3a4, 0x4d4a45, 0x7c2a22],
    ['barber', 0, 0xc9b48c, 0x55504a, 0x2f4a57],
    ['drugstore', 0, 0xd9d0b6, 0x4c4944, 0x35584a],
    ['hardware', 0, 0xa86f55, 0x55504a, 0x6b2f24],
    ['shoes', 0, 0xbfc3b0, 0x4a4742, 0x8a7340],
  ],
  [
    1,
    12,
    ['diner', 1.5, 0xd9d2c0, 0x5a5f60, 0x7a2620],
    ['hardware', 0, 0xb9a27c, 0x55504a, 0x35584a],
    ['barber', 0, 0xaebbb4, 0x4a4742, 0x7a3a30],
    ['shoes', 0, 0xd3c5a5, 0x55504a, 0x2f4a57],
  ],
  [-1, 103, ['station', 5, 0xe4decb, 0x5a5f60, 0x35584a], ['bowling', 0, 0xd8cfae, 0x4d4a45, 0x2f4a57]],
  [
    -1,
    12,
    ['shoes', 0, 0xc7a37f, 0x4a4742, 0x35584a],
    ['drugstore', 0, 0xb7c2ba, 0x55504a, 0x7a3a30],
    ['hardware', 0, 0xd6cba9, 0x4c4944, 0x2f4a57],
    ['barber', 0, 0xa4674f, 0x55504a, 0x8a7340],
  ],
]
export function plan(c, kit) {
  const it = planning(c, kit)
  let q
  do q = it.next()
  while (!q.done)
  return q.value
}
export function* planning(c, kit) {
  // the same in bites
  const r = dice(19570412),
    court = c.road.path ?? [],
    lap = yield* distances(c.nodes),
    off = court.length ? yield* distances(court, lap) : lap,
    put = {},
    map = [],
    taken = [],
    lots = [],
    S = SCALE,
    pick = (a) => a[floor(r() * a.length)],
    has = (l) => l.filter((n) => kit[n])
  yield
  const houses = has(HOUSES),
    trees = has(TREES),
    autos = has(AUTOS)
  // Lie of the land: gentle hills away from the lap, levelled under every house, a bed for the creek. On the same 2 m grid
  const lie = new Float32Array(W * H),
    sx = TURN / W,
    ease = (a, b, v) => {
      v = max(0, min(1, (v - a) / (b - a)))
      return v * v * (3 - 2 * v)
    },
    T1 = (2 * PI) / TURN
  for (let k = 0; k < H; k++)
    for (let i = 0; i < W; i++) {
      const x = i * sx,
        z = k * CELL - END,
        q = shore(x)
      if (q < -6) continue
      lie[i + k * W] =
        c.ground(x, z) +
        (2.6 * sin(x * T1 * 9 + z * 0.022 + 1) + 1.9 * sin(z * 0.041 - x * T1 * 5) + 2.2) *
          ease(15, 48, off(x, z)) *
          ease(2, 26, q) *
          (1 - 0.7 * ease(150, 226, abs(z)))
    }
  yield
  const ground = (x, z) => {
    const u = (((x / sx) % W) + W) % W,
      v = min(H - 1.001, max(0, (z + END) / CELL)),
      i = floor(u),
      k = floor(v),
      j = (i + 1) % W,
      p = u - i,
      r = v - k,
      a = k * W,
      b = a + W
    return (lie[a + i] * (1 - p) + lie[a + j] * p) * (1 - r) + (lie[b + i] * (1 - p) + lie[b + j] * p) * r
  }
  const level = (b, y, soft) => {
    const R = hypot(b.w, b.d) + soft,
      i0 = round(b.x / sx),
      k0 = round((b.z + END) / CELL),
      q = ceil(R / CELL)
    for (let k = max(0, k0 - q); k <= min(H - 1, k0 + q); k++)
      for (let i = i0 - q; i <= i0 + q; i++) {
        const dx = i * sx - b.x,
          dz = k * CELL - END - b.z,
          e = hypot(
            max(0, abs(dx * b.u[0] + dz * b.u[1]) - b.w),
            max(0, abs(dx * b.v[0] + dz * b.v[1]) - b.d)
          )
        if (e < soft) {
          const n = (((i % W) + W) % W) + k * W
          lie[n] +=
            (y - lie[n]) * (1 - ease(0, soft, e)) * ease(FENCE + 1.5, FENCE + 7, off(i * sx, k * CELL - END))
        }
      }
  }
  const add = (name, x, z, a, o = {}) => {
    if (!kit[name]) return null
    const t = { x, z, a, y: ground(x, z), A: 0xffffff, B: 0xffffff, C: 0xffffff, seed: r(), size: S, ...o }
    ;(put[name] ??= []).push(t)
    return t
  }
  const onStreet = (x, z, more) =>
    STREETS.some(([half, a, b, A, B]) => {
      const l = hypot(A - a, B - b),
        u = (A - a) / l,
        v = (B - b) / l,
        dx = near(x - a, TURN),
        dz = z - b,
        t = dx * u + dz * v
      return t > -half && t < l + half && abs(dx * v - dz * u) < half + more
    })
  // Rectangles that are spoken for: middle, heading, half width, half depth
  const box = (x, z, a, w, d) => ({ x, z, w, d, u: [cos(a), sin(a)], v: [-sin(a), cos(a)] })
  const clash = (p, q) => {
    const dx = near(q.x - p.x, TURN),
      dz = q.z - p.z
    if (hypot(dx, dz) > hypot(p.w, p.d) + hypot(q.w, q.d)) return false
    for (const e of [p.u, p.v, q.u, q.v]) {
      const D = abs(dx * e[0] + dz * e[1]),
        k = (b) => b.w * abs(b.u[0] * e[0] + b.u[1] * e[1]) + b.d * abs(b.v[0] * e[0] + b.v[1] * e[1])
      if (D > k(p) + k(q)) return false
    }
    return true
  }
  const free = (b, road = FENCE + 3, edge = 5) => {
    for (const i of [-1, -0.5, 0, 0.5, 1])
      for (const k of [-1, 0, 1]) {
        const x = b.x + b.u[0] * b.w * i + b.v[0] * b.d * k,
          z = b.z + b.u[1] * b.w * i + b.v[1] * b.d * k
        if (shore(x) < edge || abs(z) > END - 5 || off(x, z) < road) return false
      }
    return !taken.some((q) => clash(b, q))
  }
  for (const [half, x, z, X, Z] of STREETS) {
    const l = hypot(X - x, Z - z),
      a = atan2(X - x, z - Z)
    map.push({ kind: 'street', half, x, z, X, Z })
    taken.push(box((x + X) / 2, (z + Z) / 2, a, half + 2.6, l / 2 + 1))
  }
  for (let i = 1; i < CREEK.length; i++) {
    const [x, z] = CREEK[i - 1],
      [X, Z] = CREEK[i]
    taken.push(box((x + X) / 2, (z + Z) / 2, atan2(X - x, z - Z), 9, hypot(X - x, Z - z) / 2))
  }
  for (let i = 4; i < court.length; i += 4) {
    const p = court[i - 4],
      q = court[i]
    taken.push(
      box(
        (p.x + q.x) / 2,
        (p.z + q.z) / 2,
        atan2(q.x - p.x, p.z - q.z),
        8.8,
        hypot(q.x - p.x, q.z - p.z) / 2 + 0.5
      )
    )
  }
  if (court.length) map.push({ kind: 'lane', x: court[0].x, half: 5.2, points: court })
  const P = { put, map, off, lap, height: ground }
  // A house on its lot. x,z: a point on the kerb of the street, a: heading the front looks to, back: from the kerb to the front wall
  const lot = (name, x, z, a, back, o = {}) => {
    if (kit.modern && r() < 0.08) name = 'modern'
    const k = kit[name],
      [w, , d] = k.size,
      fx = sin(a),
      fz = -cos(a),
      hx = x - fx * back,
      hz = z - fz * back,
      B = box(hx - (fx * d * S) / 2, hz - (fz * d * S) / 2, a, (w * S) / 2 + 2, (d * S) / 2 + 2)
    if (!free(B, FENCE + min(back, 8))) return null
    taken.push(B)
    lots.push({ x: hx, z: hz, a, w: (w * S) / 2, d: d * S, back })
    const cx = (cos(a) * w * S) / 2,
      cz = (sin(a) * w * S) / 2,
      y = (ground(hx + cx, hz + cz) + ground(hx - cx, hz - cz) + ground(B.x, B.z)) / 3 + 0.05
    level(B, y - 0.05, 9)
    map.push({ kind: 'base', x: B.x, z: B.z, a, w: (w * S) / 2, d: (d * S) / 2 })
    for (const [px, pz, wide, what] of k.path ?? []) {
      const sx = hx + cos(a) * px * S + fx * -pz * S,
        sz = hz + sin(a) * px * S + fz * -pz * S
      map.push({
        kind: what,
        x: sx,
        z: sz,
        X: x + cos(a) * px * S + fx * 1.2,
        Z: z + sin(a) * px * S + fz * 1.2,
        half: (wide * S) / 2,
      })
      if (what === 'drive' && autos.length && r() < 0.5) {
        const q = back * (0.35 + r() * 0.3)
        add(
          pick(autos),
          x + cos(a) * px * S - fx * q,
          z + sin(a) * px * S - fz * q,
          a + (r() < 0.5 ? 0 : PI),
          { A: pick(CARS), B: pick(CARS) }
        )
      }
    }
    return add(name, hx, hz, a, { y, A: pick(WALL), B: pick(ROOF), C: pick(TRIM), ...o })
  }
  for (let i = 1; i < CREEK.length; i++) {
    const [x, z] = CREEK[i - 1],
      [X, Z] = CREEK[i],
      l = hypot(X - x, Z - z)
    for (let s = 0; s < l; s += 1.5) {
      const px = x + ((X - x) * s) / l,
        pz = z + ((Z - z) * s) / l,
        i0 = round(px / sx),
        k0 = round((pz + END) / CELL)
      for (let k = max(0, k0 - 5); k <= min(H - 1, k0 + 5); k++)
        for (let i = i0 - 5; i <= i0 + 5; i++) {
          const e = hypot(i * sx - px, k * CELL - END - pz),
            y = c.ground(i * sx, k * CELL - END) - 2.9 + 3.1 * ease(1.5, 9, e),
            n = (((i % W) + W) % W) + k * W
          if (e < 9 && lap(i * sx, k * CELL - END) > FENCE + 2 && !onStreet(i * sx, k * CELL - END, 3))
            lie[n] = min(lie[n], y)
        }
    }
  }
  yield
  // Main Street before all others
  for (const [side, z0, ...row] of SHOPS) {
    let z = z0
    const first = z
    for (const [name, gap, A, B, C] of row) {
      const k = kit[name]
      if (!k) continue
      const a = (-side * PI) / 2,
        [x0, , , x1] =
          name === 'station' || name === 'bowling' || name === 'diner'
            ? k.box
            : [-round(k.box[3] * 5) / 5, 0, 0, round(k.box[3] * 5) / 5],
        wide = (x1 - x0) * S,
        front = name === 'station' ? FRONT + 9.6 : FRONT,
        depth = k.box[5] * S
      // The model's +x lies ahead on the right of the road and behind on the left
      const X = side * front,
        Z = side > 0 ? z + x0 * S : z - x1 * S,
        B2 = box(
          side * (FENCE + (front - FENCE + depth) / 2 + 0.5),
          z - wide / 2,
          0,
          (front - FENCE + depth) / 2,
          wide / 2 + 0.4
        )
      taken.push(B2)
      const y = ground(side * FRONT, z - wide / 2) + 0.17
      level(box(B2.x, B2.z, 0, B2.w, B2.d), y - 0.06, 6)
      map.push({
        kind: 'base',
        x: side * (front + depth / 2),
        z: z - wide / 2,
        a: 0,
        w: depth / 2,
        d: wide / 2,
      })
      for (const [px, , half, what] of k.path ?? [])
        if (what === 'drive')
          map.push({
            kind: 'drive',
            x: side * FENCE,
            z: Z - side * px * S,
            X: X,
            Z: Z - side * px * S,
            half: (half * S) / 2,
          })
      add(name, X, Z, a, { y, A, B, C })
      z -= wide + gap * S
    }
    map.push({
      kind: 'path',
      x: side * (FENCE + 4.6),
      z: first + 4,
      X: side * (FENCE + 4.6),
      Z: z - 4,
      half: 4.9,
    })
    taken.push(box(side * (FENCE + 2), (first + z) / 2, 0, 2.2, (first - z) / 2 + 2))
  }
  // The big things, before the houses take the room. A driver looks straight at each of them somewhere on the lap
  const flat = (P.flat = []),
    big = (name, x, z, a, o = {}) => {
      const k = kit[name]
      if (!k) return null
      const [x0, , z0, x1, , z1] = k.box,
        mx = ((x0 + x1) / 2) * S,
        mz = ((z0 + z1) / 2) * S,
        co = cos(a),
        si = sin(a),
        B = box(
          x + co * mx - si * mz,
          z + si * mx + co * mz,
          a,
          ((x1 - x0) * S) / 2 + 2,
          ((z1 - z0) * S) / 2 + 2
        ),
        y = o.y ?? ground(B.x, B.z) + 0.05
      taken.push(B)
      level(B, y - 0.05, 10)
      if (o.floor !== false) map.push({ kind: 'base', x: B.x, z: B.z, a, w: B.w - 2, d: B.d - 2 })
      for (const [px, pz, wide, what] of k.path ?? [])
        if (o.reach)
          map.push({
            kind: what,
            x: x + co * px * S + si * -pz * S,
            z: z + si * px * S - co * -pz * S,
            X: x + co * px * S + si * o.reach,
            Z: z + si * px * S - co * o.reach,
            half: (wide * S) / 2,
          })
      return add(name, x, z, a, { y, ...o })
    }
  big('townhall', 0, -187, PI, { A: 0xd9d2c0, B: 0x55504a, C: 0x35584a, reach: 12 }) // the view down Main Street ends here
  big('watertower', -50, -186, 0.5, { A: 0xb9c4c0, B: 0x7a3a30 })
  big('school', 60, -164, PI, { A: 0xa86f55, B: 0x55504a, C: 0xd9d2c0, reach: 12 })
  big('billboard', 1041, 149, -1.72, { floor: false })
  // Drive-in cinema inside the hairpin: seen from both roads
  {
    const x = 271,
      z = -3,
      y = ground(300, z)
    taken.push(box(303, z, 0, 36, 28))
    level(box(303, z, 0, 36, 28), y, 8)
    flat.push({ kind: 0, x: 304, z, w: 34, d: 26, a: 0 })
    add('driveinscreen', x, z, PI / 2, { y: y + 0.02 })
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < 6; k++) {
        const X = 290 + i * 12.5,
          Z = z - 20 + k * 8
        add('speakerpost', X, Z, PI / 2, { y: y + 0.03 })
        if (autos.length && r() < (i < 2 ? 0.62 : 0.3))
          add(pick(autos), X + 2, Z + 3.9, -PI / 2 + (r() - 0.5) * 0.05, {
            y: y + 0.05,
            A: pick(CARS),
            B: pick(CARS),
          })
      }
  }
  // Ball field in the third valley, home plate to the south-east
  {
    const x = 846,
      z = 168,
      y = ground(824, 144)
    taken.push(box(826, 145, 0, 34, 34))
    level(box(826, 145, 0, 33, 33), y, 9)
    flat.push({ kind: 1, x: x - 22, z: z - 22, w: 27, d: 27, a: 0, hx: x, hz: z })
    const at = (n, X, Z, a, o) => add(n, X, Z, a, { y: y + 0.02, ...o })
    at('backstop', x + 1.5, z + 1.5, -PI / 4)
    at('bleachers', x - 18, z + 7.5, 0)
    at('bleachers', x + 7.5, z - 18, -PI / 2)
    at('scoreboard', x - 43, z - 43, PI * 0.75)
    for (const [X, Z, a] of [
      [-26, 8, -0.25],
      [8, -26, -PI / 2 + 0.25],
      [-50, -20, PI / 2 + 0.3],
      [-20, -50, PI - 0.3],
    ])
      at('floodlight', x + X, z + Z, a)
  }
  // Nothing grows between the road and the two pictures a driver should read
  for (const [s, x, z, w] of [
    [770, 285, -6, 5],
    [815, 275, -6, 5],
    [1945, 1040, 151, 6],
    [1775, 905, 78, 8],
  ]) {
    const p = c.at(s, 0),
      q = c.at(s + 45, 0)
    for (const v of [p, q]) {
      const X = near(v.x - x, TURN) + x,
        l = hypot(X - x, v.z - z) / 2 - 7
      taken.push(box((X + x) / 2, (v.z + z) / 2, atan2(X - x, z - v.z), w, l))
    }
  }
  yield
  // Along the lap first, those are the ones a driver sees; then along the side streets
  if (houses.length)
    for (const side of [-1, 1])
      for (let s = 16 + side * 5; s < c.len - 10; s += 4) {
        const p = c.at(s, side * FENCE),
          q = c.at(s + 14),
          o = c.at(s - 14)
        if (abs(atan2(sin(q.a - o.a), cos(q.a - o.a))) > 0.16) continue
        if (lot(pick(houses), p.x, p.z, p.a - (side * PI) / 2, 9 + r() * 3)) s += 22
      }
  if (houses.length)
    for (const [half, x, z, X, Z] of STREETS) {
      const l = hypot(X - x, Z - z),
        a = atan2(X - x, z - Z)
      for (const side of [-1, 1])
        for (let s = 10; s < l - 6; s += 5) {
          const e = side * (half + 2.2)
          if (
            lot(
              pick(houses),
              x + sin(a) * s + cos(a) * e,
              z - cos(a) * s + sin(a) * e,
              a - (side * PI) / 2,
              7 + r() * 3
            )
          )
            s += 24
        }
    }
  yield
  // Lamps: along the lap on alternate sides, along the side streets
  const lamp = (x, z, a) => {
    if (shore(x) > 1) add('streetlamp', x, z, a)
  }
  // One stands at the apex of every bend, on the outside, where the driver looks; two if the bend is long
  const marks = turns(c).flatMap((t) =>
    t.to - t.from > 44
      ? [
          { s: t.s - 19, side: t.side },
          { s: t.s + 15, side: t.side },
        ]
      : [{ s: t.s, side: t.side }]
  )
  for (const { s, side } of marks) {
    const p = c.at(s, side * (fence(c, s, side) + 0.9))
    lamp(p.x, p.z, p.a - (side * PI) / 2)
  }
  for (let s = 18, k = 0; s < c.len - 10; s += c.len / round(c.len / 34), k++) {
    if (marks.some((m) => abs(near(m.s - s, c.len)) < 15)) continue
    const side = k % 2 ? 1 : -1,
      p = c.at(s, side * (fence(c, s, side) + 0.9))
    lamp(p.x, p.z, p.a - (side * PI) / 2)
  }
  for (const [half, x, z, X, Z] of STREETS) {
    const l = hypot(X - x, Z - z),
      a = atan2(X - x, z - Z)
    for (let s = 16, k = 0; s < l; s += 38, k++) {
      const side = k % 2 ? 1 : -1,
        e = side * (half + 1),
        px = x + sin(a) * s + cos(a) * e,
        pz = z - cos(a) * s + sin(a) * e
      if (off(px, pz) > FENCE + 3) lamp(px, pz, a - (side * PI) / 2)
    }
  }
  // What keeps the karts on the road. The town has put on a race for the day: straw and tyres in the bends, trestles across the side
  // streets, and where people live their own fences and hedges do
  {
    const any = (...l) => l.find((n) => kit[n]),
      bend = (s) => {
        const a = c.at(s - 9).a,
          b = c.at(s + 9).a
        return atan2(sin(b - a), cos(b - a))
      }
    const street = (x, z) => onStreet(x, z, 1.5),
      ford = c.nodes.reduce(
        (m, q, i) => {
          const e = hypot(q.x - 655, q.z - 132)
          return e < m[0] ? [e, i * c.size] : m
        },
        [1e9, 0]
      )[1]
    const drives = map.filter((m) => m.kind === 'drive'),
      drive = (x, z) =>
        drives.some(
          (m) => min(hypot(near(x - m.x, TURN), z - m.z), hypot(near(x - m.X, TURN), z - m.Z)) < m.half + 2.2
        )
    for (const side of [-1, 1]) {
      let run = 0,
        kind = 'picket',
        tint = 0xe9e6da,
        n0 = 0
      for (let s = 0; s < c.len - 1;) {
        const e = fence(c, s, side),
          p = c.at(s, side * e),
          q = c.at(s + 1, side * fence(c, s + 1, side)),
          rate = max(0.12, hypot(near(q.x - p.x, TURN), q.z - p.z)),
          turned = atan2(near(q.x - p.x, TURN), p.z - q.z)
        if (over(c, s, GLASS) || over(c, s, STEEL) || shore(p.x) < 3) {
          s += 2
          continue
        }
        const b = bend(s),
          main = s < 128 || s > 2084,
          brook = abs(s - ford) < 13,
          cross = street(p.x, p.z)
        if (run <= 0) {
          run = 22 + r() * 34
          kind = r() < 0.55 ? 'picket' : 'hedge'
          tint = r() < 0.8 ? 0xe9e6da : pick([0xb9c4b4, 0x8d7a62])
          n0++
        }
        if (!cross && !main && abs(b) <= 0.13 && drive(p.x, p.z)) {
          s += 2 / rate
          continue
        }
        const n = brook
            ? any('parapet')
            : cross
              ? r() < 0.3
                ? any('roadclosed')
                : any('sawhorse')
              : main
                ? r() < 0.13
                  ? any('haystack')
                  : any('haybale')
                : abs(b) > 0.13
                  ? b * side < 0
                    ? any('tyrewall')
                    : any('haybale')
                  : kind,
          len = 2.4 * S,
          h = s + len / 2 / rate,
          m =
            e > FENCE + 0.1
              ? {
                  x: p.x + (sin(turned) * len) / 2,
                  z: p.z - (cos(turned) * len) / 2,
                  a: turned,
                  y: c.ground(p.x + (sin(turned) * len) / 2, p.z - (cos(turned) * len) / 2),
                }
              : c.at(h, side * FENCE)
        add(n, m.x, m.z, m.a - (side * PI) / 2, { y: m.y + 0.12, A: n === 'picket' ? tint : 0xffffff })
        s += len / rate
        run -= len
      }
    }
    for (const side of [-1, 1])
      for (const o of [-14.2, 14.2]) {
        const p = c.at(ford + o, side * (FENCE + 0.1))
        add('pier', p.x, p.z, p.a - (side * PI) / 2, { y: p.y + 0.1 })
      }
    P.ford = ford
  }
  yield
  // The island between the lap and Juniper Court: straw on the side of the lap, tyres on the outside of the court, a hedge and trees between
  if (court.length) {
    const R = c.road,
      [a, b] = R.island
    for (const [T, o, n, q] of [
      [R.A, 1.55, 'haybale', 1],
      [R.B, -1.55, 'tyrewall', -1],
    ])
      for (let s = a + 1; s < b - 1;) {
        const g = R.gate(s),
          at = (z) => c.at(z, R.mix(T, z) + o),
          p = at(s),
          w = at(s + 1),
          rate = max(0.12, hypot(w.x - p.x, w.z - p.z)),
          len = 2.4 * S
        if (!g || g[1] - g[0] < 3.6) {
          s += 1
          continue
        }
        const h = atan2(w.x - p.x, p.z - w.z),
          x = p.x + (sin(h) * len) / 2,
          z = p.z - (cos(h) * len) / 2
        add(n, x, z, h - (q * PI) / 2, { y: c.ground(x, z) + 0.02 })
        s += len / rate
      }
    for (const s of [a + 18, (a + b) / 2 - 7, (a + b) / 2 + 9, b - 20]) {
      const g = R.gate(s)
      if (!g || g[1] - g[0] < 8) continue
      const p = c.at(s, (g[0] + g[1]) / 2)
      add(pick(trees), p.x, p.z, r() * 6.28, { size: S * (0.7 + r() * 0.3) })
      map.push({ kind: 'tree', x: p.x, z: p.z, half: 2.4 })
    }
    {
      const s = (a + b) / 2 + 1,
        g = R.gate(s),
        p = c.at(s, (g[0] + g[1]) / 2)
      add('birdbath', p.x, p.z, 0)
      for (const e of [-3, 3]) {
        const w = c.at(s + e, (g[0] + g[1]) / 2 + 1.5)
        add('flowers', w.x, w.z, p.a)
      }
    }
  }
  // Race day on Main Street, and what stands about on its pavements
  for (const z of [98, 62, 41, -6, -31]) add('bunting', 0, z, 0, { y: c.ground(0, z) })
  add('banner', 0, 108.6, 0, { y: c.ground(0, 108.6) })
  for (const [side, z0, z1] of [
    [1, 103, 30],
    [1, 10, -52],
    [-1, 75, 34],
    [-1, 10, -50],
  ]) {
    const y = (z) => c.ground(side * 13.4, z) + 0.16
    let k = 0
    for (let z = z0; z > z1; z -= 6.1, k++) {
      const n = [
        'meter',
        'meter',
        'bench',
        'meter',
        'hydrant',
        'meter',
        'bin',
        'meter',
        'postbox',
        'meter',
        'phonebox',
      ][k % 11]
      add(n, side * (n === 'bench' || n === 'phonebox' ? 14.6 : 13.3), z, (-side * PI) / 2, { y: y(z) })
    }
  }
  for (const [side, z] of [
    [1, 29.5],
    [-1, 29],
    [1, 13.5],
    [-1, 13.5],
  ])
    add('streetsign', side * 13.4, z, 0, { y: c.ground(side * 13.4, z) + 0.16 })
  // Telephone poles: a line of them wherever nothing else fills the sky
  {
    const line = (at, from, to) => {
      let last = null
      for (let s = from; s <= to; s += 26) {
        let p = null
        for (const e of [0, 2.5, -2.5, 5, -5]) {
          const q = at(s + e)
          if (shore(q.x) > 3 && free(box(q.x, q.z, 0, 0.5, 0.5), FENCE + 1.6, 2)) {
            p = q
            break
          }
        }
        if (!p) {
          last = null
          continue
        }
        const y = ground(p.x, p.z)
        taken.push(box(p.x, p.z, 0, 1, 1))
        p.y = y
        p.turn = p.a
        add('pole', p.x, p.z, p.a - PI / 2, { y })
        if (last) {
          const dx = near(p.x - last.x, TURN),
            dz = p.z - last.z,
            dy = y - last.y,
            d = hypot(dx, dz),
            l = hypot(d, dy)
          add('wires', last.x, last.z, atan2(dz, dx), {
            y: last.y,
            wide: l / 20 / S,
            up: [((-dx / d) * dy) / l, d / l, ((-dz / d) * dy) / l],
          })
        }
        last = p
      }
    }
    for (const [side, a, b] of [
      [-1, 505, 600],
      [1, 800, 905],
      [-1, 1100, 1290],
      [1, 1560, 1660],
      [-1, 1690, 1770],
      [1, 1990, 2085],
      [-1, 215, 320],
    ])
      line((s) => c.at(s, side * (FENCE + 3.4)), a, b)
    for (const k of [1, 8, 12, 16]) {
      const g = STREETS[k]
      if (!g) continue
      const [half, x, z, X, Z] = g,
        l = hypot(X - x, Z - z),
        a = atan2(X - x, z - Z)
      line(
        (s) => ({ x: x + sin(a) * s + cos(a) * (half + 2.6), z: z - cos(a) * s + sin(a) * (half + 2.6), a }),
        8,
        l - 6
      )
    }
  }
  for (const [n, x, z, a, A, B] of [
    ['convertible', -15.4, 91, PI, 0x7f1f1a, 0xd9d3bf],
    ['wagon', 24.5, 17.6, PI / 2, 0x2e5a57, 0xd9d3bf],
    ['pickup', -25, 22.6, -PI / 2, 0x6b7a52, 0x6b7a52],
    ['coupe', -34, 17.4, PI / 2, 0x24303f, 0x24303f],
    ['saloon', 33, 22.8, -PI / 2, 0x8fa7a2, 0xd9d3bf],
    ['milkfloat', 17.6, -59.2, PI / 2, 0xe6e0d0, 0x35584a],
    ['schoolbus', -21, 109.4, PI / 2, 0xc98a1c, 0xe6e0d0],
  ])
    add(n, x, z, a, { y: ground(x, z) + 0.05, A, B })
  add('flagpole', -14.8, 14.6, PI / 2, { y: c.ground(-14.8, 14.6) + 0.16 })
  add('rainsign', 13.5, 66, 0.5, { y: c.ground(13.5, 66) + 0.16 })
  add('rainsign', -13.6, -22, -0.4, { y: c.ground(-13.6, -22) + 0.16 })
  yield
  // Gardens. u: along the front, to the right of who stands in the door looking out; v: out of the door
  const inLot = (l, name, u, v, turn = 0, o = {}) => {
    const x = l.x + cos(l.a) * u + sin(l.a) * v,
      z = l.z + sin(l.a) * u - cos(l.a) * v
    if (shore(x) < 4 || off(x, z) < FENCE + 1.2) return null
    if (!o.over && !free(box(x, z, 0, 0.5, 0.5), FENCE + 1.2, 4)) return null
    return add(name, x, z, l.a + turn, { y: ground(x, z) + 0.02, ...o })
  }
  const CLOTH = [0x7a2f28, 0x35584a, 0x3d5162, 0xb8893a, 0x8fa7a2],
    seen = lots.filter((l) => off(l.x, l.z) < FENCE + 14)
  for (const l of lots) {
    const near_ = off(l.x, l.z) < FENCE + 14,
      k = r()
    for (const e of [-1, 1])
      if (r() < (near_ ? 0.75 : 0.25))
        inLot(l, 'flowers', e * l.w * (0.35 + r() * 0.5), 1.3, 0, { over: true })
    if (k < 0.3) inLot(l, 'laundry', (r() - 0.5) * l.w, -l.d - 7, r() < 0.5 ? 0 : PI / 2, { A: pick(CLOTH) })
    else if (k < 0.44) inLot(l, 'swing', (r() - 0.5) * l.w, -l.d - 6, r() * 3, { A: pick(CLOTH) })
    else if (k < 0.54) inLot(l, 'doghouse', l.w * 0.6, -l.d - 4, r() * 6, { A: pick(TRIM) })
    else if (k < 0.66) inLot(l, 'woodpile', -l.w * 0.4, -l.d - 1.6, 0)
    if (near_ && r() < 0.35) inLot(l, 'sprinkler', (r() - 0.5) * l.w * 1.4, l.back * 0.45, r() * 6)
  }
  // Race day: people took their chairs to the fence to watch, and left them there
  seen.forEach((l, i) => {
    const v = l.back - 3.2 - r() * 1.4,
      u0 = (i % 2 ? 1 : -1) * (3 + r() * l.w * 0.6),
      cloth = pick(CLOTH),
      n = 2 + floor(r() * 3)
    if (r() < 0.18) return
    for (let j = 0; j < n; j++)
      inLot(l, r() < 0.8 ? 'foldchair' : 'chair', u0 + j * 1.35, v + (r() - 0.5) * 0.5, (r() - 0.5) * 0.35, {
        over: true,
        A: cloth,
        C: cloth,
      })
    inLot(l, 'coolbox', u0 + n * 1.35, v - 0.3, r(), { over: true, A: pick([0x3d5162, 0x7a2f28, 0xc9c2ae]) })
    const k = i % 6
    if (k === 0) inLot(l, 'balloons', u0 - 0.4, v, 0, { over: true, y: l.y })
    if (k === 1) inLot(l, 'grill', u0 - 3, v - 2.6, r() * 6, { over: true })
    if (k === 2) inLot(l, 'telescope', u0 - 2.2, v - 0.6, r() * 6, { over: true })
    if (k === 3 || k === 5) inLot(l, 'blanket', u0 - 3, v - 1, r(), { over: true, A: pick(CLOTH) })
    if (k === 4 || k === 1)
      inLot(l, 'bike', u0 + n * 1.35 + 2.4, v - 1.6, r() * 6, { over: true, A: pick(CLOTH) })
  })
  {
    const l = seen[floor(seen.length * 0.55)]
    if (l) inLot(l, 'kite', 0, l.back - 4, 0.4, { over: true })
  }
  yield
  settle(add, r, { title: kit.title, houses, trees, pick, wall: WALL, roof: ROOF, trim: TRIM, scale: S })
  yield
  // Trees: along the kerbs, in the gardens
  const plant = (x, z, size = 1) => {
    const b = box(x, z, 0, 1.2, 1.2)
    if (!trees.length || !free(b, FENCE + 1.4, 3)) return
    add(pick(trees), x, z, r() * 6.28, { size: S * size * (0.75 + r() * 0.4) })
    map.push({ kind: 'tree', x, z, half: 2.6 * size })
  }
  for (const side of [-1, 1])
    for (let s = 9; s < c.len; s += 15 + r() * 14) {
      const p = c.at(s, side * (FENCE + 2.4 + r() * 1.5))
      plant(p.x, p.z)
    }
  for (let i = 0; i < 620; i++)
    plant(LAND.mid[i % 3] + (r() * 2 - 1) * (LAND.half - 5), (r() * 2 - 1) * (END - 8), 0.7 + r() * 0.4)
  for (const n of [...AUTOS, 'milkfloat', 'schoolbus', 'blanket', 'coolbox', 'foldchair', 'chair', 'bike'])
    for (const t of put[n] ?? []) {
      const e = 1.6,
        gx = (ground(t.x + e, t.z) - ground(t.x - e, t.z)) / 2 / e,
        gz = (ground(t.x, t.z + e) - ground(t.x, t.z - e)) / 2 / e,
        l = hypot(gx, 1, gz)
      t.up = [-gx / l, 1 / l, -gz / l]
      if (AUTOS.includes(n)) t.y = ground(t.x, t.z) + 0.04
    }
  return P
}
