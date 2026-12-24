// Juniper Heights, the town plan: what stands where, in metres of the flat plan. Numbers only, no three.js, same town every time.
//   const P=plan(course,kit)     kit: what suburb() gave. P.put[name]=[{x,y,z,a,A,B,C,seed}], P.map: what is painted on the ground, P.off(x,z): metres to the lap
// Models are in true metres and are drawn at SCALE, because the karts are half as large again as a car of the time.
import { turns } from './juniper-marks.js'
import { TURN, END, LAND, near, shore, over, GLASS, STEEL } from './juniper.js'
import {
  under,
  ways,
  open,
  sampled,
  brim as fence,
  LIP,
  RAISED,
  gone,
  raised,
  lying,
} from './juniper-ways.js'
import { settle } from './juniper-hill.js'
import { parked, nose } from './juniper-body.js'
import { wings, SHORE } from './juniper-roofs.js'
import { basin, SURFACE } from './juniper-water.js'
const { sin, cos, abs, min, max, hypot, floor, round, ceil, PI, atan2 } = Math
export const SCALE = 1.5,
  FENCE = 12 // the barrier stands this far from the middle of the lap
import { TAPE } from './juniper-tape.js'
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
  for (const { x, z, more = 0 } of points) {
    if (++n0 % 110 === 0) yield
    const i0 = round(x / sx),
      k0 = round((z + END) / CELL)
    for (let k = max(0, k0 - q); k <= min(H - 1, k0 + q); k++)
      for (let i = i0 - q; i <= i0 + q; i++) {
        const e = hypot(i * sx - x, k * CELL - END - z) + more,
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
  [5.2, -112, 20, -13, 20],
  [5.2, 90, 17, 112, 20],
  [5.2, -112, -62, 70, -62],
  [5.2, -70, 150, -70, -62],
  [5.2, 90, 205, 90, 17],
  [5.6, 0, -94, 0, -225],
  [5.2, -24, -140, -112, -140],
  [5.2, 16, 172, 112, 172],
  [5.2, 266, -200, 486, -200],
  [5.2, 300, 62, 300, 205],
  [5.2, 266, 190, 486, 190],
  [5.2, 372, 190, 372, 140],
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
const HOUSES = ['butterfly', 'pods', 'drum', 'shells', 'aframe', 'saucer'],
  TREES = ['juniper', 'elm', 'juniper', 'maple', 'juniper'],
  WOODS = ['elm', 'maple', 'fir'],
  AUTOS = ['comet', 'minnow', 'comet']
// Seven tenths of the town is warm white, cream, walnut and stone. One strong colour a house, never the neighbour's
const TURQ = 0x3b928e,
  TANG = 0xc5622b,
  SUN = 0xd9a23a,
  ACCENT = [TURQ, TANG, SUN, TURQ, TANG],
  PALE = [0xc8ba97, 0xc4b186, 0xbdb69e, 0xc8ba97],
  WALL = PALE,
  HUES = [0xc7902c, 0x3b928e, 0xc5622b, 0x984631, 0x85abbd]
// The same colour as a roof wants it, a little bleached: from above the town is a paint card
const soft = (c) =>
    [16, 8, 0].reduce((s, k) => s | (floor(((c >> k) & 255) * 0.8 + ((0xe4dac5 >> k) & 255) * 0.2) << k), 0),
  ROOF = HUES.map(soft),
  TRIM = HUES
const CARS = [0x4d9a96, 0xe6dfd0, 0xc5622b, 0xd9d2c0, 0xd9a23a, 0x86aeb0, 0xe6dfd0]
// Main Street, on both sides of the start straight: [side, z where it begins, [what stands there, gap after it, tints]]. Left and right
// are the driver's. Widths come from the models; everything looks to the road and shares one front line
export const FRONT = 18.4
const SHOPS = [
  [1, 103, ['sail', 3, PALE[0], TURQ, TANG], ['folds', 0, PALE[0], SUN, TURQ]],
  [1, 11, ['drivein', 2, PALE[0], TURQ, TURQ], ['dome', 0, PALE[0], TANG, TANG]],
  [-1, 103, ['rotunda', 4, PALE[0], TANG, SUN], ['vaults', 0, PALE[0], SUN, TANG]],
  [-1, 11, ['parasols', 2, PALE[0], TANG, TURQ], ['folds', 0, PALE[1], TURQ, SUN]],
]
// The single rail. Over the pavement on the avenue, inside the hairpin and beside the creek; everywhere else it goes behind the first row of
// houses, out of the middle of the picture. [from s, to s] where it stays close. near, far: metres to the left of the lap; high: above the road
// arch: from metre, to metre of the lap it climbs, from, to it comes down again, how much higher. There it crosses the avenue, and whoever decides for the round door sees Jupiter in it and no beam before him
const ramp = (a, b, v) => {
  v = max(0, min(1, (v - a) / (b - a)))
  return v * v * (3 - 2 * v)
}
export const RAIL = {
  near: 15.2,
  far: 30,
  high: [11.1, 14.6],
  arch: [70, 196, 232, 372, 12.5],
  close: [
    [-40, 112],
    [850, 1140],
    [1440, 1690],
  ],
}
// Second street, behind the shops: what stands along it, one front after the other, from the arch to the lap. [side, metres from the start, names]
const STREET = [
  [
    -1,
    41,
    'backkitchen',
    'binnook',
    'backstairs',
    'laundry',
    'milkvan',
    'backgarage',
    'backdock',
    'laundry',
    'backstairs',
    'backgarage',
  ],
  [
    1,
    39,
    'backdock',
    'laundry',
    'backgarage',
    'milkvan',
    'backstairs',
    'binnook',
    'backkitchen',
    'hedgerow',
    'screens',
    'laundry',
    'hedgerow',
    'screens',
  ],
]
// The main road: rows of fronts right behind its pavement, [side, from s, to s, metres behind the barrier, names]. Where the barrier has to
// stay, in a bend, they stand further back and it runs on before them. In between the windows and bridges stay open
const MAIN = [
  [-1, 498, 612, 0.45, 'bakery', 'laundrette', 'hotel', 'florist', 'backstairs', 'showroom'],
  [1, 498, 576, 0.45, 'hotel', 'florist', 'bakery', 'laundrette', 'backstairs'],
  [-1, 612, 652, 3.2, 'florist', 'bakery', 'laundrette'],
  [-1, 692, 768, 3.2, 'bakery', 'laundrette', 'florist', 'hotel', 'backstairs', 'bakery'],
  [1, 764, 872, 0.45, 'laundrette', 'bakery', 'florist', 'hotel', 'backstairs', 'laundry', 'bakery'],
  [1, 1994, 2058, 0.45, 'florist', 'bakery', 'hotel', 'laundrette', 'backstairs'],
  [1, 2058, 2146, 3.4, 'hotel', 'bakery', 'florist', 'laundrette', 'hotel', 'bakery'],
  [-1, 2016, 2052, 0.45, 'laundrette', 'florist', 'bakery'],
]
const OVER = [
  ['skybridge', 24],
  ['lampstring', 10],
  ['lampstring', 42],
  ['lampstring', 84],
  ['washlines', 520],
  ['oilroof', 566],
  ['washlines', 786],
  ['skybridge', 812],
  ['skybridge', 2040],
  ['lampstring', 2018],
  ['lampstring', 2078],
  ['lampstring', 2106],
]
export function plan(c, kit, tape) {
  const it = planning(c, kit, tape)
  let q
  do q = it.next()
  while (!q.done)
  return q.value
}
export function* planning(c, kit, tape = TAPE) {
  // the same in bites
  // The town was accepted as it stands, and one die is thrown for all of it: a house less at the start of the lap would move every tree at its end. So what was decided then is on a tape
  // (juniper-tape.js), and is said again: what stood there stands there, and what no longer fits, because a way has been moved, is left out (veiled) and moves nothing else.
  // say(now): may it stand there? What the tape says; hid: it stood there and does not fit any more. live: decided anew, for what follows a way that has been moved. sync: the die lies again as it lay then
  let seed = 19570412,
    told = 0,
    anew = false,
    hid = false,
    veil = false,
    row = null
  const rec = tape.rec,
    bits = tape.bits ?? '',
    tale = tape.seeds ?? {},
    r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const say = (now) => {
    hid = false
    if (anew) return now
    if (rec) {
      rec.push(now ? 1 : 0)
      return now
    }
    if (told >> 2 >= bits.length) return now
    const was = (parseInt(bits[told >> 2], 16) >> (told++ & 3)) & 1
    hid = !!was && !now
    return !!was
  }
  const live = (f) => {
      const w = anew
      anew = true
      const v = f()
      anew = w
      return v
    },
    sync = (k) => {
      if (anew) return
      if (rec) tale[k] = [seed, row?.map((n) => HOUSES.indexOf(n)).join('') ?? '']
      else if (tale[k]) {
        seed = tale[k][0]
        if (row) row.splice(0, 9, ...[...tale[k][1]].map((i) => HOUSES[i]))
      }
    }
  const court = c.road.path ?? [],
    lap = yield* distances(c.nodes),
    strips = sampled(c, FENCE),
    way = strips.length ? yield* distances(strips) : null,
    both = way ? yield* distances(strips, lap) : lap,
    off = court.length ? yield* distances(court, both) : both,
    put = {},
    map = [],
    taken = [],
    lots = [],
    tones = [],
    S = SCALE,
    P0 = {},
    pick = (a) => a[floor(r() * a.length)],
    has = (l) => l.filter((n) => kit[n])
  yield
  // A house takes the colour that is furthest away among its neighbours
  const hue = (x, z) => {
    let best = 0,
      far_ = -1
    const at = floor(r() * HUES.length)
    for (let j = 0; j < HUES.length; j++) {
      const i = (at + j) % HUES.length
      let d = 95
      for (const t of tones) if (t.i === i) d = min(d, hypot(near(t.x - x, TURN), t.z - z))
      if (d > far_ + 1) {
        far_ = d
        best = i
      }
    }
    if (!anew) {
      let v = 0
      for (let b = 0; b < 3; b++) v |= say((best >> b) & 1) << b
      best = v
    }
    hid = false
    tones.push({ x, z, i: best })
    return HUES[best]
  }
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
  // Where a strip of another way runs the land comes up or goes down to it
  if (way) {
    const D = new Float32Array(W * H).fill(1e9),
      Y = new Float32Array(W * H)
    for (const p of strips) {
      if (p.hole || !lying(c, p.r, p.u)) continue
      const top = p.id === RAISED,
        w = FENCE - LIP - p.more + (top ? 1.2 : 0),
        q = ceil((w + 9) / CELL),
        i0 = round(p.x / sx),
        k0 = round((p.z + END) / CELL)
      for (let k = max(0, k0 - q); k <= min(H - 1, k0 + q); k++)
        for (let i = i0 - q; i <= i0 + q; i++) {
          const e = hypot(i * sx - p.x, k * CELL - END - p.z) - w,
            n = (((i % W) + W) % W) + k * W
          if (top && e < 1.8 ? e - 1e3 < D[n] : e < D[n]) {
            D[n] = top && e < 1.8 ? e - 1e3 : e
            Y[n] = p.y - (top ? 0.12 : 0)
          }
        }
    }
    P0.pull = () => {
      for (let n = 0; n < W * H; n++)
        if (D[n] < 9 && shore((n % W) * sx) > -6)
          lie[n] +=
            (Y[n] - lie[n]) *
            (1 - ease(2, 9, D[n])) *
            ease(8.5, 11.5, lap((n % W) * sx, floor(n / W) * CELL - END))
    }
  }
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
  const level = (b, y, soft, m0 = 1.5, m1 = 7) => {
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
            (y - lie[n]) * (1 - ease(0, soft, e)) * ease(FENCE + m0, FENCE + m1, off(i * sx, k * CELL - END))
        }
      }
  }
  // Bushes and tables keep out of the reach of the karts on every way
  const REACH = { juniper: 1.2, cafe: 2.0 },
    CLEAR = { planter: 1.5, elm: 0.7 },
    near_ = (x, z, m, all) =>
      ways(c).some((w) => {
        if (w.id === RAISED || (w.kind === 'catch' && !all)) return false
        w.find(x, z)
        return (
          w.u > 0 &&
          w.u < w.long &&
          !w.hole(w.u) &&
          !gone(w, w.u) &&
          abs(w.q) < w.wide(w.u, w.q || 1) + LIP - 0.2 + m
        )
      })
  const add = (name, x, z, a, o = {}) => {
    if (!kit[name]) return null
    let off_ = veil
    if (REACH[name]) {
      if (!say(!near_(x, z, REACH[name]))) return null
      off_ ||= hid
    }
    if (CLEAR[name]) {
      if (!say(!near_(x, z, CLEAR[name], 1))) {
        r()
        return null
      }
      off_ ||= hid
    }
    const t = { x, z, a, y: ground(x, z), A: 0xffffff, B: 0xffffff, C: 0xffffff, seed: r(), size: S, ...o }
    if (off_) t.hid = true
    else (put[name] ??= []).push(t)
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
  const P = { put, map, off, lap, height: ground, deep: lap }
  if (way) {
    const raised = strips.filter((p) => p.id !== RAISED)
    P.deep = yield* distances(raised, lap)
    P.under = under(c)
  }
  // Painted into the ground too, so that kerbs and pavements of the lap give way to them
  for (const w of ways(c)) {
    if (w.id !== 'elm') continue
    const L = []
    for (let u = 0; u <= w.long; u += 2) {
      const p = w.point(u, (w.wide(u, 1) - w.wide(u, -1)) / 2, {})
      L.push({ x: p.x, z: p.z })
    }
    map.push({ kind: 'lane', x: L[0].x, half: w.half(w.long / 2) - 0.3, points: L })
  }
  // A house on its lot. x,z: a point on the kerb of the street, a: heading the front looks to, back: from the kerb to the front wall
  const lot = (name, x, z, a, back, o = {}) => {
    const k = kit[name],
      [w, , d] = k.size,
      fx = sin(a),
      fz = -cos(a),
      hx = x - fx * back,
      hz = z - fz * back,
      B = box(hx - (fx * d * S) / 2, hz - (fz * d * S) / 2, a, (w * S) / 2 + 2, (d * S) / 2 + 2)
    if (!say(free(B, FENCE + min(back - 2, 8) - 0.3) && clearOfRail(B, ground(hx, hz) + k.box[4] * S)))
      return null
    const gone_ = (veil = hid),
      map_ = gone_ ? { push() {} } : map
    if (!gone_) taken.push(B)
    lots.push({ x: hx, z: hz, a, w: (w * S) / 2, d: d * S, back, hid: gone_ })
    const cx = (cos(a) * w * S) / 2,
      cz = (sin(a) * w * S) / 2,
      y = (ground(hx + cx, hz + cz) + ground(hx - cx, hz - cz) + ground(B.x, B.z)) / 3 + 0.05
    if (!gone_) level(B, y - 0.05, 9)
    map_.push({ kind: 'base', x: B.x, z: B.z, a, w: (w * S) / 2, d: (d * S) / 2 })
    for (const [px, pz, wide, what] of k.path ?? []) {
      const sx = hx + cos(a) * px * S + fx * -pz * S,
        sz = hz + sin(a) * px * S + fz * -pz * S
      map_.push({
        kind: what,
        x: sx,
        z: sz,
        X: x + cos(a) * px * S + fx * 1.2,
        Z: z + sin(a) * px * S + fz * 1.2,
        half: (wide * S) / 2,
      })
      if (what === 'drive' && back > 7 && autos.length && r() < 0.5) {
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
    took(name)
    const h_ = hue(hx, hz),
      t_ = add(name, hx, hz, a, { y, A: pick(WALL), B: soft(h_), C: h_, ...o })
    veil = false
    return t_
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
  P0.pull?.()
  // The pool under the leap over the creek: dug out, with a shelving shore all round and rocks in it, where nobody falls
  P.rocks = []
  {
    const pool = basin(c),
      creek_ = ways(c).find((w) => w.id === 'creek')
    if (pool.x !== undefined) {
      for (let k = 0; k < H; k++)
        for (let i = 0; i < W; i++) {
          const x = i * sx,
            z = k * CELL - END
          if (abs(x - pool.x) > 60 || abs(z - pool.z) > 60) continue
          const d = pool(x, z),
            n = i + k * W
          if (d < 0) lie[n] = min(lie[n], SURFACE - 0.12 - 1.3 * ease(0, 2.4, -d))
          else if (d < 5)
            lie[n] = max(min(lie[n], SURFACE + 0.25 + 0.55 * d), SURFACE + 0.05 + 0.2 * min(1, d))
        }
      for (const [u, q, r_] of [
        [66, -10.5, 1.5],
        [74, -12.6, 1.1],
        [80, -9.6, 0.9],
        [87, -12.4, 1.7],
        [92, -9.0, 1.0],
        [96.5, -7.0, 1.25],
        [99.5, -4.4, 0.75],
        [102.2, -2.6, 1.0],
        [104.3, 0.6, 0.65],
      ]) {
        const p = creek_.point(u, q, {})
        P.rocks.push([p.x, p.z, r_ * 0.9])
        ;(P0.rocks ??= []).push([p.x, p.z, u * 1.7, r_])
      }
    }
  }
  yield
  // Main Street before all others
  const clear = (b, m) => {
    if (!way) return true
    for (let i = -4; i <= 4; i++)
      for (let k = -4; k <= 4; k++)
        if (
          way(
            b.x + (b.u[0] * b.w * i) / 4 + (b.v[0] * b.d * k) / 4,
            b.z + (b.u[1] * b.w * i) / 4 + (b.v[1] * b.d * k) / 4
          ) <
          FENCE + m
        )
          return false
    return true
  }
  for (const [side, z0, ...row] of SHOPS) {
    const wide_ = row.reduce(
        (s, [n, gap]) => s + (kit[n] ? (kit[n].box[3] - kit[n].box[0] + gap) * S : 0),
        0
      ),
      deep_ = max(0, ...row.map(([n]) => (kit[n] ? kit[n].box[5] * S : 0)))
    const fits = (dz) =>
      clear(
        box(
          side * (FRONT + deep_ / 2 - 1),
          z0 + (z0 > 50 ? dz : -dz) - wide_ / 2,
          0,
          deep_ / 2 + 1,
          wide_ / 2
        ),
        1.2
      )
    let dz = 0
    while (dz < 24 && !say(fits(dz))) dz += 0.5
    while (dz < 24 && !fits(dz)) dz += 0.5 // where it stood, or further back
    let z = z0 + (z0 > 50 ? dz : -dz)
    const first = z
    for (const [name, gap, A, B, C] of row) {
      const k = kit[name]
      if (!k) continue
      const a = (-side * PI) / 2,
        [x0, , , x1] = k.box,
        wide = (x1 - x0) * S,
        front = FRONT,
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
      taken.push({ ...B2, pave: 1 })
      ;(P0.shops ??= []).push(
        box(
          side * (front + (depth + k.box[2] * S) / 2),
          z - wide / 2,
          0,
          (depth - k.box[2] * S) / 2 + 0.3,
          wide / 2 + 0.3
        )
      )
      const y = ground(side * FRONT, z - wide / 2) + 0.17
      level(box(B2.x, B2.z, 0, B2.w, B2.d), y - 0.12, 6, 0.3, 2.2)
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
    taken.push({ ...box(side * (FENCE + 2), (first + z) / 2, 0, 2.2, (first - z) / 2 + 2), pave: 1 })
  }
  // The rail: a line to the left of the lap, its posts wherever there is ground to stand on. A bend to the left it takes with 28 m at least, a car is 14 m long
  {
    const N = round(c.len / 3),
      h = c.len / N,
      wrap = (i) => ((i % N) + N) % N,
      K = Array.from({ length: N }, (_, i) => {
        const a = c.at(wrap(i - 3) * h).a,
          b = c.at(wrap(i + 3) * h).a
        return -atan2(sin(b - a), cos(b - a)) / (6 * h)
      }),
      want = K.map((k, i) => {
        const s_ = i * h,
          close = RAIL.close.some(([a, b]) => [0, c.len, -c.len].some((o) => s_ + o >= a && s_ + o <= b))
        return close ? RAIL.near : min(RAIL.far, k > 1e-4 ? max(RAIL.near, 1 / k - 28) : 1e9)
      })
    let D = want.map((_, i) => {
      let v = 1e9
      for (let j = -15; j <= 15; j++) v = min(v, want[wrap(i + j)])
      return v
    })
    for (let t = 0; t < 3; t++)
      D = D.map((_, i) => {
        let v = 0
        for (let j = -9; j <= 9; j++) v += D[wrap(i + j)]
        return v / 19
      })
    const raw = D.map((d, i) => {
        const p = c.at(i * h, -d)
        return {
          s: i * h,
          x: p.x,
          z: p.z,
          d,
          y:
            c.at(i * h, 0).y +
            RAIL.high[0] +
            ((RAIL.high[1] - RAIL.high[0]) * (d - RAIL.near)) / (RAIL.far - RAIL.near) +
            RAIL.arch[4] * ramp(RAIL.arch[0], RAIL.arch[1], i * h) * ramp(RAIL.arch[3], RAIL.arch[2], i * h),
        }
      }),
      L = (P.rail = raw.map((p, i) => {
        let y = 0
        for (let j = -14; j <= 14; j++) y += raw[wrap(i + j)].y
        const q = raw[wrap(i + 1)],
          o = raw[wrap(i - 1)]
        return { ...p, a: atan2(near(q.x - o.x, TURN), o.z - q.z), y: y / 29 }
      }))
  }
  // Does a roof as high as that fit under the rail
  const clearOfRail = (b, top) =>
    !P.rail.some((q) => {
      const dx = near(q.x - b.x, TURN),
        dz = q.z - b.z
      return (
        abs(dx * b.u[0] + dz * b.u[1]) < b.w + 1 &&
        abs(dx * b.v[0] + dz * b.v[1]) < b.d + 1 &&
        top > q.y - 1.9
      )
    })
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
  // Where the two houses of the hairpin are wider than the way over them: nothing else stands there, chimneys and vents stand on it
  const over_ = raised(c),
    beyond_ = (w, u, g) => w.wide(u, g) + 1.89
  if (over_)
    for (const { a, b, g, w } of wings(over_)) {
      for (let u = a + 3; u < b; u += 6) {
        const p = over_.point(u, g * (beyond_(over_, u, g) + w / 2), {})
        taken.push(box(p.x, p.z, p.a, w / 2 + 1.2, 4))
      }
      for (const [name, f, o] of [
        ['roofstack', 0.3, 0.5],
        ['roofvents', 0.66, 0.52],
      ]) {
        const u = a + (b - a) * f,
          p = over_.point(u, g * (beyond_(over_, u, g) + w * o), {})
        add(name, p.x, p.z, p.a + (name === 'roofvents' ? PI / 2 : 0), {
          y: p.y + 0.32 - 0.18,
          A: PALE[0],
          B: SUN,
          C: TANG,
        })
      }
    }
  big('needle', -46, -184, 0, { A: PALE[0], B: SUN, C: TURQ, seed: 0.5, size: S * 1.4 })
  {
    const n = put.needle?.[0]
    if (n) add('needletop', n.x, n.z, 0, { y: n.y, A: PALE[0], B: SUN, C: TANG, size: n.size })
  } // to the left of the view down Main Street, over the dark side of the window
  {
    taken.push(box(0, -212, 0, 28, 18))
    const t = add('airlock', 0, -END, PI, { y: ground(0, -222) + 0.1, A: PALE[0], B: SUN, C: TURQ })
    if (t) {
      level(box(0, -212, 0, 26, 18), t.y - 0.08, 8)
      P.airlock = t
    }
  }
  big('drop', 487, -122, -PI / 2 - 0.5, { A: PALE[0], B: SUN, C: TURQ }) // straight ahead of whoever comes to the great bend
  big('tallsign', 1041, 149, -1.72, { A: PALE[0], B: TURQ, C: TANG, floor: false })
  // Water where the avenue ends: the driver looks at it before the first bend
  {
    const x = 27,
      z = -172,
      B = box(x, z, 0, 8, 7)
    taken.push(B)
    level(B, ground(x, z), 6)
    map.push({ kind: 'path', x: x - 9, z, X: x + 9, Z: z, half: 8.5 })
    const t = add('fountain', x, z, 0, { y: ground(x, z) + 0.05, A: PALE[0], C: TANG })
    P.fountain = t
  }
  // Drive-in cinema inside the hairpin: seen from both roads
  {
    const x = 284.5,
      z = 4,
      y = ground(306, z)
    taken.push(box(309, z, 0, 31, 21))
    level(box(309, z, 0, 31, 20), y, 7)
    flat.push({ kind: 0, x: 311, z, w: 28, d: 19, a: 0 })
    add('driveinscreen', x, z, PI / 2, { y: y + 0.02 })
    for (let i = 0; i < 3; i++)
      for (let k = 0; k < 5; k++) {
        const X = 300 + i * 12.5,
          Z = z - 16 + k * 8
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
  for (const [x, z, a, size] of P0.rocks ?? []) add('wetrock', x, z, a, { y: SURFACE, size })
  const drive_ = ways(c).find((w) => w.id === 'garage')
  {
    const x = drive_ ? 851 : 846,
      z = drive_ ? 113 : 168,
      cx = x - 20,
      cz = z - 23,
      y = ground(cx - 2, cz - 1)
    const field = box(cx, cz, 0, drive_ ? 30 : 34, drive_ ? 32 : 34)
    level(box(cx, cz, 0, 33, 33), y, 9)
    flat.push({ kind: 1, x: x - 22, z: z - 22, w: 27, d: 27, a: 0, hx: x, hz: z })
    P.field = field
    const at = (n, X, Z, a, o) => add(n, X, Z, a, { y: y + 0.02, ...o })
    at('backstop', x + 1.5, z + 1.5, -PI / 4)
    at('bleachers', x - 18, z + 7.5, 0)
    if (!drive_) at('bleachers', x + 7.5, z - 18, -PI / 2)
    at('scoreboard', x - 43, z - 43, PI * 0.75)
    for (const [X, Z, a] of drive_
      ? [
          [-26, 8, -0.25],
          [8, -46, -PI / 2 - 0.5],
          [-50, -46, PI / 2 + 0.6],
        ]
      : [
          [-26, 8, -0.25],
          [8, -26, -PI / 2 + 0.25],
          [-50, -20, PI / 2 + 0.3],
          [-20, -50, PI - 0.3],
        ])
      at('floodlight', x + X, z + Z, a)
    taken.push(field)
    // The house one can drive through: its garage lies exactly over the roofed stretch of that way, whatever its numbers
    if (drive_?.roof?.length && kit.garagehouse) {
      const [a, b] = drive_.roof[0],
        m = (a + b) / 2,
        p = drive_.point(m, 0, {}),
        q = drive_.point(m - 8, 0, {}),
        n = drive_.point(m + 8, 0, {}),
        h = atan2(near(n.x - q.x, TURN), q.z - n.z),
        k = kit.garagehouse.box,
        cx = ((k[0] + k[3]) / 2) * S,
        B = box(p.x - cos(h) * cx, p.z - sin(h) * cx, h, ((k[3] - k[0]) / 2) * S + 1, ((k[5] - k[2]) / 2) * S)
      taken.push(B)
      level(box(p.x + cos(h) * 12.8, p.z + sin(h) * 12.8, h, 6.2, 8), p.y + 0.3, 5)
      const h_ = hue(p.x, p.z)
      add('garagehouse', p.x, p.z, h + PI, { y: p.y + 0.33, A: PALE[0], B: soft(h_), C: h_ })
      map.push({ kind: 'base', x: p.x + cos(h) * 12.8, z: p.z + sin(h) * 12.8, a: h, w: 5.6, d: 7 })
      const car = parked(drive_, 0, 0),
        s_ = drive_.point(car.u, car.q, {})
      if (add('comet', s_.x, s_.z, h + PI, { y: s_.y + 0.36, A: CARS[0], B: CARS[1] }))
        P.parked = put.comet.length - 1
    }
  }
  // The arch at the mouth of the second street, between the shops, and the footbridge over the creek behind its leap
  const front = [],
    across = (name, w, u, o = {}) => {
      if (!kit[name]) return
      const q = ((w.wide(u, 1) - w.wide(u, -1)) / 2) * (o.mid ?? 1),
        p = w.point(u, q, {}),
        k = kit[name].box
      taken.push(box(p.x, p.z, p.a, ((k[3] - k[0]) / 2) * S, 2.2))
      return add(name, p.x, p.z, p.a + PI, { y: p.y + (o.up ?? 0.3), ...o.tint })
    },
    HUED = [1, 0, 4, 0, 2]
  const elm_ = ways(c).find((w) => w.id === 'elm'),
    creek_ = ways(c).find((w) => w.id === 'creek')
  const gate_ = elm_ ? max(42, round((elm_.mouths.find((m) => m.end === 'in')?.u1 ?? 32) + 10)) : 42 // behind the tip of the island, where the paved funnel is narrower than its opening
  if (elm_) {
    across('towngate', elm_, gate_, { tint: { A: PALE[0], B: SUN, C: TURQ } })
    for (const side of [-1, 1]) front.push([side, gate_ - 4, gate_ + 4])
  }
  if (creek_) {
    let e = 0
    for (let u = 0; u < creek_.long; u++) if (creek_.hole(u)) e = u
    P.bridge = across('footbridge', creek_, e + 36, { tint: { A: PALE[0], B: TURQ, C: TANG } })
  }
  // One front after the other along a line at(u), as long as there is land behind it and nothing else stands there
  const terrace = (side, u0, u1, names, at, o) => {
    let u = u0
    for (const name of names) {
      const k = kit[name]
      if (!k) continue
      const [x0, , z0, x1, , z1] = k.box,
        W_ = (x1 - x0) * S + 0.5,
        far_ = -min(0, z0) * S,
        sill = o.sill ?? (name === 'backstairs' ? 1.7 : 0)
      for (let tries = 0; tries < (o.tries ?? 30); tries++, u += 2) {
        const A = at(u)
        let v = u,
          B = A
        while (v < u1 && hypot(near(B.x - A.x, TURN), B.z - A.z) < W_) {
          v += 0.25
          B = at(v)
        }
        if (v >= u1) break
        const l = hypot(near(B.x - A.x, TURN), B.z - A.z),
          dx = near(B.x - A.x, TURN) / l,
          dz = (B.z - A.z) / l,
          a = atan2(dx, -dz) - (side * PI) / 2
        let out = sill
        for (let q = u; q <= v; q += 1) {
          const p = at(q)
          out = max(out, sill - (near(p.x - A.x, TURN) * sin(a) + (p.z - A.z) * -cos(a)) * -1)
        } // on the inside of a bend the chord cuts the corner: back by as much
        const mx = A.x + near(B.x - A.x, TURN) / 2 - sin(a) * out,
          mz = (A.z + B.z) / 2 + cos(a) * out,
          d = ((z1 - max(0, z0)) * S) / 2,
          box_ = box(mx - sin(a) * d, mz + cos(a) * d, a, W_ / 2 - 0.3, d),
          deep = [-1, 0, 1].map((i) => shore(mx - sin(a) * d * 2 + (cos(a) * i * W_) / 2)),
          y = o.y((u + v) / 2)
        if (
          !say(
            !(
              min(...deep) < 1.5 ||
              onStreet(mx, mz, W_ / 2) ||
              o.shut?.(u, v, box_, y + k.box[4] * S) ||
              taken.some((q) => clash(box_, q))
            )
          )
        )
          continue
        const gone_ = hid
        if (!gone_) taken.push(box(mx - sin(a) * (d - 1), mz + cos(a) * (d - 1), a, W_ / 2, d + 1.5))
        if (!gone_)
          (level(box_, y - 0.06, 4, o.m0, o.m1),
            map.push({ kind: 'base', x: box_.x, z: box_.z, a, w: W_ / 2, d: d + 0.6 }))
        const n = front.length,
          h_ = hue(mx, mz),
          j = HUES.indexOf(h_),
          cx = ((x0 + x1) / 2) * S
        veil = gone_
        add(name, mx - cos(a) * cx, mz - sin(a) * cx, a, {
          y,
          A: PALE[0],
          B: n % 3 === 2 ? PALE[1] : h_,
          C: n % 3 === 2 ? h_ : HUES[HUED[j]],
        })
        veil = false
        o.row.push([side, u, v, name])
        u = v
        break
      }
    }
  }
  if (elm_)
    for (const [side, u0, ...names] of STREET)
      live(() =>
        terrace(
          side,
          u0 + gate_ - 42,
          elm_.long - 30,
          names,
          (v) => elm_.point(v, side * (elm_.wide(v, side) + LIP + (side > 0 ? 1.7 : 1)), {}),
          {
            row: front,
            y: (u) => elm_.point(u, 0, {}).y + 0.42,
            shut: (u, v, b) =>
              elm_.hole(u) ||
              elm_.hole(v) ||
              [-1, 1].some((i) =>
                [-1, 1].some((j) => {
                  const x = b.x + b.u[0] * b.w * i + b.v[0] * b.d * j,
                    z = b.z + b.u[1] * b.w * i + b.v[1] * b.d * j
                  return abs(c.project(x, z).side) < FENCE + 0.6
                })
              ),
          }
        )
      ) // and no back wall of it reaches into the lap
  sync('street')
  P.front = front
  // Between two fronts over the street: a glazed passage, strings of lamps
  if (elm_)
    for (const [name, u] of [
      ['festoon', 62],
      ['skyway', 92],
      ['festoon', 122],
      ['festoon', 136],
      ['festoon', 178],
    ])
      if (!elm_.hole(u)) across(name, elm_, u, { up: 0.3, tint: { A: PALE[0], B: TURQ, C: SUN } })
  sync('over')
  // The main road
  const backs = Object.fromEntries(
    [-1, 1].map((e) => [e, (s) => MAIN.find((m) => m[0] === e && s >= m[1] - 1 && s <= m[2])?.[3] ?? 9])
  )
  const main = (P.main = [])
  for (const [side, from, to, back, ...names] of MAIN)
    terrace(side, from, to, names, (v) => c.at(v, side * (FENCE + back)), {
      row: main,
      sill: 0,
      m0: 0.3,
      m1: 2.2,
      tries: 6,
      y: (u) => c.at(u, side * (FENCE + 1)).y + 0.17,
      shut: (u, v, b, top) =>
        open(c, u, side) ||
        open(c, v, side) ||
        open(c, (u + v) / 2, side) ||
        (way && !clear(b, 0.6)) ||
        !clearOfRail(b, top),
    })
  sync('main')
  P.over = []
  for (const [name, at] of OVER) {
    if (!kit[name]) continue
    const s = (at + c.len) % c.len,
      p = c.at(s, 0)
    if (open(c, s, 1) || open(c, s, -1)) continue
    add(name, p.x, p.z, p.a + PI, {
      y: p.y + 0.15,
      A: PALE[0],
      B: TURQ,
      C: name === 'skybridge' ? [SUN, TANG, SUN][P.over.length % 3] : TANG,
    })
    P.over.push([name, s])
    for (const e of [-1, 1]) {
      const q = c.at(s, e * (FENCE + 1))
      taken.push(box(q.x, q.z, q.a, 0.9, name === 'oilroof' ? 6 : 1.6))
    }
  }
  sync('close')
  const fronted = (s, side, m = 0) =>
    main.some((f) => f[0] === side && s > f[1] - m && s < f[2] + m && FENCE + backs[side](f[1]) < FENCE + 1)
  // Close to the road: every 55 m something strong within six metres of the tarmac, left and right in turn, on the outside of a bend or on the straight
  P.close = []
  {
    const B_ = [
        'carport',
        'screens',
        'mailboxes',
        'busstop',
        'hedgerow',
        'carport',
        'orangestand',
        'screens',
        'hedgerow',
        'mailboxes',
      ].filter((n) => kit[n]),
      bend = (s) => {
        const a = c.at(s - 16).a,
          b = c.at(s + 16).a
        return atan2(sin(b - a), cos(b - a))
      }
    let n = 0,
      once = false
    for (let s = 140, side = 1; s < c.len - 60; s += 6) {
      for (const e of [side, -side]) {
        const b = bend(s)
        if (!say(!(b * e > 0.1 || open(c, s - 8, e) || open(c, s, e) || open(c, s + 8, e)))) continue
        const shut_ = hid
        let name = B_[n % B_.length]
        if (name === 'orangestand' && once) name = 'screens'
        const k = kit[name].box,
          [x0, , z0, x1, , z1] = k,
          a = c.at(s).a - (e * PI) / 2 + (name === 'busstop' ? 0 : e * 0.22 * (name === 'screens' ? 1 : 0)),
          fr = FENCE + 0.75 + max(0, -z0) * S * 0.6,
          p = c.at(s, e * fr),
          d = ((z1 - z0) * S) / 2,
          B = box(p.x - sin(a) * (z0 * S + d), p.z + cos(a) * (z0 * S + d), a, ((x1 - x0) * S) / 2 + 0.4, d)
        let ok =
          shore(p.x) > 5 &&
          shore(p.x - sin(a) * z1 * S) > 5 &&
          !onStreet(p.x, p.z, ((x1 - x0) * S) / 2 + 1) &&
          !taken.some((q) => clash(B, q))
        if (ok && ((way && way(B.x, B.z) < FENCE + d + 1) || fence(c, s, e) > FENCE + 0.2)) ok = false
        if (!say(ok && !shut_)) continue
        const gone_ = hid,
          map_ = gone_ ? { push() {} } : map
        if (!gone_) taken.push(B)
        const cx = ((x0 + x1) / 2) * S,
          y = c.ground(p.x, p.z) + 0.05
        if (!gone_) level(B, y, 5)
        const h_ = hue(p.x, p.z)
        veil = gone_
        add(name, p.x - cos(a) * cx, p.z - sin(a) * cx, a, {
          y,
          A: PALE[0],
          B: name === 'carport' ? soft(h_) : h_,
          C: name === 'carport' ? SUN : h_,
        })
        if (!gone_) P.close.push([name, round(s), e])
        if (name === 'carport') {
          map_.push({ kind: 'base', x: B.x, z: B.z, a, w: 4.4, d: d + 0.4 })
          if (autos.length)
            add(
              n % 2 ? 'comet' : 'minnow',
              p.x - sin(a) * 4.1,
              p.z + cos(a) * 4.1,
              a + (n % 4 < 2 ? 0 : PI),
              { A: CARS[(n * 2) % 7], B: CARS[(n * 2 + 1) % 7] }
            )
        }
        veil = false
        if (name === 'orangestand') once = true
        n++
        side = -e
        s += 46
        break
      }
    }
  }
  // Nothing on the lawns between a lap and a strip where they lie close
  // Nothing grows between the road and the two pictures a driver should read
  for (const [s, x, z, w] of [
    [775, 292, 4, 5],
    [1045, 292, 4, 5],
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
  // Boards of the town's own firms, on the outside of the road before a bend, so that they hide nothing of it; arrows in the bend itself
  live(() => {
    const T_ = turns(c),
      B_ = ['adoil', 'admilk', 'adlanes', 'addiner'].filter((b) => kit[b])
    let n = 0,
      last = -1e9
    for (const t of T_) {
      const w = c.at(t.s, t.side * (fence(c, t.s, t.side) + 1.5))
      if (
        shore(w.x) > 3 &&
        !onStreet(w.x, w.z, 1) &&
        !open(c, t.s - 14, t.side) &&
        !open(c, t.s + 14, t.side)
      )
        for (const q of [t.s - (t.to - t.from) * 0.22, t.s + (t.to - t.from) * 0.22]) {
          const p = c.at(q, t.side * (fence(c, q, t.side) + 1.5))
          add(t.side < 0 ? 'bendright' : 'bendleft', p.x, p.z, p.a + PI - t.side * 0.62, {
            y: c.ground(p.x, p.z) + 0.1,
            C: TANG,
          })
        }
      for (const back of [34, 42, 26, 52, 62, 18, 74]) {
        const s = t.from - back
        if (s < 130 || s > 2080 || s - last < 150 || !B_.length) continue
        const p = c.at(s, t.side * (FENCE + 9)),
          a = p.a + PI - t.side * 0.42,
          b = box(p.x, p.z, a, 5.8, 2.4)
        if (!free(b, FENCE + 1.8, 3)) continue
        const name = B_[n++ % B_.length]
        taken.push(b)
        add(name, p.x, p.z, a, { y: ground(p.x, p.z) + 0.02 })
        last = s
        break
      }
    }
  })
  sync('boards')
  // Never the same house twice in a row: they come out of a bag, the next one waits for the next place
  row = []
  const bag = (i) => {
      while (row.length < 8) {
        const l = [...houses]
        while (l.length) {
          const n = l.splice(floor(r() * l.length), 1)[0]
          if (n !== row.at(-1) && n !== row.at(-2)) row.push(n)
        }
      }
      return row[i]
    },
    took = (n) => {
      const i = row.indexOf(n)
      if (i >= 0) row.splice(i, 1)
    }
  // The posts of the rail: first one every 51 m, the houses stand between them. Never where there is no ground
  const stand = [],
    post = (k, no) => {
      const p = P.rail[k],
        g = ground(p.x, p.z)
      veil = !!no
      add('pylon', p.x, p.z, p.a, { y: g, size: (p.y - g) / 7.4, A: PALE[0] })
      veil = false
      if (!no) (taken.push(box(p.x, p.z, 0, 1.4, 1.4)), stand.push(k))
    },
    good = (i) => {
      const p = P.rail[i]
      return say(
        !(
          shore(p.x) < 4 ||
          onStreet(p.x, p.z, 1) ||
          (way && way(p.x, p.z) < FENCE + 0.7) ||
          lap(p.x, p.z) < FENCE + 2.2 ||
          (abs(near(p.x, TURN)) < 18 && abs(p.z - 80) < 7) ||
          taken.some((q) => !q.pave && clash(box(p.x, p.z, 0, 1.3, 1.3), q)) ||
          P0.shops?.some((q) => clash(box(p.x, p.z, 0, 0.7, 0.7), q))
        )
      )
    }
  for (const s of [12.3, 103.05]) {
    const L = P.rail,
      f = (s / c.len) * L.length,
      i = floor(f),
      q = f - i,
      A = L[i],
      B = L[i + 1],
      x = A.x + near(B.x - A.x, TURN) * q,
      z = A.z + (B.z - A.z) * q,
      y = A.y + (B.y - A.y) * q,
      g = ground(x, z)
    add('pylon', x, z, A.a, { y: g, size: (y - g) / 7.4, A: PALE[0] })
    taken.push(box(x, z, 0, 0.7, 0.7))
    stand.push(round(f))
  } // on the avenue, in the gaps between the shops
  {
    const N = P.rail.length
    let i = 4
    while (i < N - 5) {
      if (stand.some((q) => abs(q - i) < 12)) {
        i += 1
        continue
      }
      let k = -1,
        no = false
      for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4])
        if (i + d > 3 && i + d < N - 3 && good(i + d)) {
          k = i + d
          no = hid
          break
        }
      if (k < 0) {
        i += 1
        continue
      }
      post(k, no)
      i = k + 17
    }
  }
  // Along the lap first, those are the ones a driver sees; then along the side streets
  if (houses.length)
    for (const side of [-1, 1])
      for (let s = 16 + side * 5; s < c.len - 10; s += 4) {
        const p = c.at(s, side * FENCE),
          q = c.at(s + 14),
          o = c.at(s - 14)
        {
          const b = atan2(sin(q.a - o.a), cos(q.a - o.a))
          if (b * side > 0.16 || abs(b) > 1) continue
        } // on the inside of a bend nothing may stand so close, on the outside everything
        {
          const back =
            side < 0 && RAIL.close.some(([a, b]) => s > a - 40 && s < b + 40)
              ? 7.6 + r() * 1.5
              : 4.4 + r() * 2.2
          for (let i = 0; i < 6; i++)
            if (lot(bag(i), p.x, p.z, p.a - (side * PI) / 2, back)) {
              s += 22
              break
            }
        }
      }
  if (houses.length)
    for (const w of ways(c)) {
      if (w.id === RAISED || w.id === 'elm' || w.kind === 'catch') continue
      anew = w.id === 'hull'
      for (const side of [-1, 1])
        for (let u = 26; u < w.long - 24; u += 4) {
          if (gone(w, u)) continue
          const p = w.point(u, side * (w.wide(u, side) + LIP), {}),
            q = w.point(min(w.long, u + 12), 0, {}),
            o = w.point(max(0, u - 12), 0, {})
          if (abs(atan2(sin(q.a - o.a), cos(q.a - o.a))) > 0.42) continue
          const back = 5 + r() * 2
          for (let i = 0; i < 4; i++)
            if (lot(bag(i), p.x, p.z, p.a - (side * PI) / 2, back)) {
              u += 20
              break
            }
        }
      anew = false
      sync('at' + w.id)
    }
  if (houses.length)
    for (const [half, x, z, X, Z] of STREETS) {
      const l = hypot(X - x, Z - z),
        a = atan2(X - x, z - Z)
      for (const side of [-1, 1])
        for (let s = 10; s < l - 6; s += 5) {
          const e = side * (half + 2.2)
          for (let i = 0; i < 4; i++)
            if (
              lot(bag(i), x + sin(a) * s + cos(a) * e, z - cos(a) * s + sin(a) * e, a - (side * PI) / 2, 8)
            ) {
              s += 24
              break
            }
        }
    }
  yield
  sync('lamps')
  anew = true
  // Lamps: along the lap on alternate sides, along the side streets
  const lamp = (x, z, a) => {
    if (shore(x) > 1 && !(way && way(x, z) < FENCE + 0.6)) add('streetlamp', x, z, a)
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
    if (open(c, s, side)) continue
    const p = c.at(s, side * (fence(c, s, side) + 0.9))
    lamp(p.x, p.z, p.a - (side * PI) / 2)
  }
  for (let s = 18, k = 0; s < c.len - 10; s += c.len / round(c.len / 34), k++) {
    if (marks.some((m) => abs(near(m.s - s, c.len)) < 15)) continue
    const at = k % 2 ? 1 : -1,
      side = open(c, s, at) ? -at : at,
      p = c.at(s, side * (fence(c, s, side) + 0.9))
    if (!open(c, s, side) && !fronted(s, side, 1)) lamp(p.x, p.z, p.a - (side * PI) / 2)
  }
  for (const w of ways(c)) {
    if (w.id === RAISED || w.kind === 'catch') continue
    for (let u = 22, k = 0; u < w.long - 14; u += 30, k++) {
      if (gone(w, u) || (w.id === 'hull' && u > w.long * w.d.out[1] && u < w.long * w.d.out[1] + 60)) continue
      const side = k % 2 ? 1 : -1,
        p = w.point(u, side * (w.wide(u, side) + LIP + 0.9), {})
      if (w.id === 'elm' && front.some((f) => f[0] === side && u > f[1] - 1 && u < f[2] + 1)) continue
      if (!w.hole(u) && off(p.x, p.z) > FENCE + 0.5 && shore(p.x) > 2)
        add('streetlamp', p.x, p.z, p.a - (side * PI) / 2)
    }
  }
  // two on the outer wall of the bend that waits behind the covered way: they light its arrows
  for (const w of ways(c))
    if (w.id === 'hull')
      for (const u of [w.long * w.d.out[1] + 24, w.long * w.d.out[1] + 44]) {
        const p = w.point(u, -w.wide(u, -1) - LIP - 0.9, {})
        add('streetlamp', p.x, p.z, p.a + PI / 2)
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
  anew = false
  sync('barrier')
  anew = true
  // What keeps the karts on the road. The town has put on a race for the day: straw and tyres in the bends, trestles across the side
  // streets, and where people live their own fences and hedges do
  // The barrier itself is one strip, juniper-barrier.js: here only the points it runs through. at(t), t 0..1: a piece of its line, many points where it bends
  P.runs = []
  const cast = (side, at, many, tall, tone, signs) => {
    const pts = Array.from({ length: many + 1 }, (_, i) => [...at(i / many), tall, tone, signs]),
      l = P.runs.at(-1),
      e = l?.pts.at(-1)
    if (e && l.side === side && hypot(near(e[0] - pts[0][0], TURN), e[2] - pts[0][2]) < 0.7)
      l.pts.push(...pts.slice(1))
    else P.runs.push({ side, pts })
  }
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
    // a run of barrier lies along the slope of the road, so that its top is one line
    const lean = (m, s, e, rate, len, side) => {
      const a = c.at(s, side * min(e, FENCE)),
        b = c.at(s + len / rate, side * min(e, FENCE)),
        dx = near(b.x - a.x, TURN),
        dz = b.z - a.z,
        d = hypot(dx, dz) || 1,
        dy = (b.y - a.y) / d,
        l = hypot(dy, 1)
      return [((-dx / d) * dy) / l, 1 / l, ((-dz / d) * dy) / l]
    }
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
        if (
          over(c, s, GLASS) ||
          over(c, s, STEEL) ||
          shore(p.x) < 3 ||
          open(c, s, side) ||
          open(c, s + 2.4 * S, side)
        ) {
          s += 1
          continue
        }
        if (
          fronted(s + 2.4 * S, side, -0.4) ||
          fronted(s, side, -0.4) ||
          abs(fence(c, s + 2.4 * S, side) - e) >
            (side > 0 && court.length && s > c.road.fork.from - 4 && s < c.road.fork.to + 4 ? 9 : 0.45)
        ) {
          s += 0.5
          continue
        }
        if (
          [0, 1.2, 2.4].some((d) => {
            const v = c.at(s + d * S, side * e)
            return ways(c).some((w) => {
              if (w.id === RAISED || w.kind === 'catch') return false
              w.find(v.x, v.z)
              return (
                w.u > 2 &&
                w.u < w.long - 2 &&
                !w.hole(w.u) &&
                !gone(w, w.u) &&
                abs(w.q) < w.wide(w.u, w.q || 1) + LIP - 0.2
              )
            })
          })
        ) {
          s += 0.5
          continue
        } // the point where two streets part belongs to neither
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
        const out = abs(b) > 0.13 && b * side < 0,
          n = brook ? any('parapet') : cross ? any('gate') : out ? any('railbend') : any('rail'),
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
        if (n === 'rail' || n === 'railbend')
          cast(
            side,
            (t) => {
              const v = s + (t * len) / rate,
                g = fence(c, v, side),
                q = c.at(v, side * g)
              return [q.x, (g > FENCE + 0.1 ? c.ground(q.x, q.z) : q.y) + 0.12, q.z]
            },
            abs(b) > 0.05 ? 4 : 2,
            out ? 1.22 : 1,
            abs(b) > 0.13 ? 1 : 0,
            out && abs(b) > 0.3 ? 1 : 0
          )
        else
          add(n, m.x, m.z, m.a - (side * PI) / 2, {
            y: m.y + 0.12,
            up: lean(m, s, e, rate, len, side),
            A: PALE[0],
            C: cross ? SUN : abs(b) > 0.13 ? TANG : TURQ,
          })
        s += len / rate
        run -= len
      }
    }
    for (const w of ways(c)) {
      if (w.id === RAISED) continue
      const step = 2.4 * S
      for (const side of [-1, 1])
        for (let u = 0; u + step <= w.long;) {
          if (gone(w, u + step / 2) || (side < 0 && w.id === 'lawn') || w.id === 'bed') {
            u += 1.2
            continue
          }
          if (w.id === 'elm' && front.some((f) => f[0] === side && u + step > f[1] + 0.4 && u < f[2] - 0.4)) {
            u += 0.4
            continue
          }
          const m = u + step / 2,
            e = side * (w.wide(m, side) + LIP),
            A_ = w.point(u, side * (w.wide(u, side) + LIP), {}),
            ax = A_.x,
            ay = A_.y,
            az = A_.z,
            B_ = w.point(u + step, side * (w.wide(u + step, side) + LIP), {}),
            len = hypot(near(B_.x - ax, TURN), B_.z - az),
            x = ax + near(B_.x - ax, TURN) / 2,
            z = (az + B_.z) / 2,
            dy = (B_.y - ay) / len,
            l = hypot(dy, 1),
            a = atan2(near(B_.x - ax, TURN), az - B_.z),
            mine = () => {
              const q = c.project(x, z, w.s(m))
              return abs(q.side) < fence(c, q.s, q.side < 0 ? -1 : 1) + 0.5
            }
          if (
            (w.id === 'garage' && side < 0 && m < (w.roof[0]?.[0] ?? 0) + 3) ||
            !w.wall(m, side) ||
            w.hole(u) ||
            w.hole(u + step) ||
            w.free.some((v) => v.q === side && m >= v.u0 - 2 && m <= v.u1 + 2) ||
            shore(x) < 2 ||
            w.roofed(m) ||
            mine() ||
            ways(c).some((o) => {
              if (o === w || o.id === RAISED) return false
              o.find(x, z)
              return o.u > 0 && o.u < o.long && abs(o.q) < o.wide(o.u, o.q || 1) + 0.3
            })
          ) {
            u += 1.2
            continue
          }
          const q0 = w.point(max(0, m - 7), 0, {}).a,
            q1 = w.point(min(w.long, m + 7), 0, {}).a,
            turn = atan2(sin(q1 - q0), cos(q1 - q0)),
            n = STREETS.some(([half, p, q, X, Z]) => {
              const l = hypot(X - p, Z - q),
                U = (X - p) / l,
                V = (Z - q) / l,
                dx = near(x - p, TURN),
                dz = z - q,
                t = dx * U + dz * V
              return (
                t > -half &&
                t < l + half &&
                abs(dx * V - dz * U) < half + 0.6 &&
                abs(sin(a) * U - cos(a) * V) < 0.72
              )
            })
              ? 'gate'
              : turn * side < -0.16
                ? 'railbend'
                : 'rail'
          if (n !== 'gate' && drive(x, z)) {
            u += 2
            continue
          }
          if (n !== 'gate')
            cast(
              side,
              (t) => {
                const v = u + t * step,
                  q = w.point(v, side * (w.wide(v, side) + LIP), {})
                return [q.x, q.y + 0.44, q.z]
              },
              abs(turn) > 0.05 ? 4 : 2,
              n === 'railbend' ? 1.22 : 1,
              abs(turn) > 0.16 ? 1 : 0,
              n === 'railbend' && abs(turn) > 0.3 ? 1 : 0
            )
          else
            add(any(n, 'rail'), x, z, a - (side * PI) / 2, {
              y: (ay + B_.y) / 2 + 0.44,
              up: [(-sin(a) * dy) / l, 1 / l, (cos(a) * dy) / l],
              size: (S * len) / step,
              A: PALE[0],
              C: n === 'gate' ? SUN : n === 'railbend' ? TANG : TURQ,
            })
          u += step
        }
    }
    // Where the drive leaves the road: a round nose with arrows to both sides, from it a barrier to that of the lap and one to the corner post of the house, before it a soft kerb (juniper-body.js)
    if (P.parked !== undefined) {
      const N = nose(drive_),
        o = {},
        at_ = (u, q) => {
          drive_.point(u, q, o)
          return [o.x, o.y + 0.44, o.z]
        },
        m = at_(N.u, N.q),
        E = P.runs
          .filter((r) => r.side > 0)
          .map((r) => r.pts[0])
          .sort((a, b) => hypot(a[0] - m[0], a[2] - m[2]) - hypot(b[0] - m[0], b[2] - m[2]))[0]
      drive_.find(E[0], E[2])
      const eu = drive_.u - N.u,
        eq = drive_.q - N.q,
        rim_ = (f) => at_(N.u - N.R * cos(f), N.q + N.R * sin(f)),
        right_ = 1.36
      let left_ = -0.3
      while (left_ > -1.6 && eq * sin(left_) - eu * cos(left_) < N.R) left_ -= 0.01 // up to where the straight pieces touch the round one
      for (const [side, end] of [
        [1, left_],
        [-1, right_],
      ]) {
        const pts = [],
          mid_ = (left_ + right_) / 2
        for (let i = 0; i <= 7; i++) pts.push([...rim_(mid_ + ((end - mid_) * i) / 7), 1.22, 1, 1])
        const a = pts.at(-1)
        for (let i = 1; i <= 6; i++) {
          const f = i / 6
          if (side > 0)
            pts.push([
              a[0] + (E[0] - a[0]) * f,
              a[1] + (E[1] - a[1]) * f,
              a[2] + (E[2] - a[2]) * f,
              1.22 - 0.22 * f,
              1 - f,
              1,
            ])
          else {
            const u = N.u + (N.u1 - 0.3 - N.u) * f
            pts.push([...at_(u, N.at(u)), 1.22 - 0.22 * f, 1, 1])
          }
        }
        P.runs.push({ side, pts })
      }
      // the kerb: rows from its point to the nose, from the tarmac of the lap to that of the drive
      const rows = []
      for (let i = 0; i <= 14; i++) {
        const u = N.u - N.kerb + 0.3 + (i / 14) * (N.kerb + 0.5),
          find = (a, b) => {
            for (let n = 0; n < 18; n++) {
              const q = (a + b) / 2
              drive_.point(u, q, o)
              if (c.project(o.x, o.z, drive_.s(u)).side < c.road.half(drive_.s(u)) + 0.25) a = q
              else b = q
            }
            return a
          },
          r0 = -drive_.half(u) + 0.1,
          l0 = find(-22, r0 + 4),
          row = []
        if (r0 - l0 < 0.25) continue
        for (let k = 0; k <= 6; k++) {
          const f = [0, 0.03, 0.24, 0.5, 0.76, 0.97, 1][k],
            q = l0 + (r0 - l0) * f
          drive_.point(u, q, o)
          const m_ = c.project(o.x, o.z, drive_.s(u)),
            y = max(ground(o.x, o.z), o.y + 0.32, m_.side < 13 ? c.at(m_.s, m_.side).y + 0.34 : -99),
            w = min(1, (r0 - l0) / 1.6)
          row.push([
            o.x,
            y + (k === 0 || k === 6 ? -0.12 : 0.07 + 0.12 * sin(PI * f) * w),
            o.z,
            u,
            abs(f - 0.5) * (r0 - l0),
          ])
        }
        rows.push(row)
      }
      P.kerb = rows
    }
    // And one along the outside of each bend where a way goes straight on (KERB in the route book): 1.45 m wide, a hand high, its arrows go round with the bend
    P.bends = (c.kerb ?? []).map(([s0, e1, side]) => {
      const s1 = e1 < 300 ? 213 : e1,
        rows = [],
        n = round((s1 - s0) / 1.5)
      for (let i = 0; i <= n; i++) {
        const s = s0 + ((s1 - s0) * i) / n,
          end = min(1, min(i, n - i) / 3),
          row = []
        for (const [e, h] of [
          [0, -0.1],
          [0.05, 0.02],
          [0.35, 0.085],
          [0.72, 0.11],
          [1.1, 0.085],
          [1.4, 0.02],
          [1.45, -0.1],
        ]) {
          const q = c.at(s, side * (c.road.half(s) + 0.12 + e))
          row.push([
            q.x,
            max(q.y, ground(q.x, q.z) - 0.32) + 0.34 + (h > 0 ? h * end : h),
            q.z,
            -s,
            abs(e - 0.72),
          ])
        }
        rows.push(side > 0 ? row.reverse() : row)
      }
      return rows
    })
    for (const side of [-1, 1])
      for (const o of [-14.2, 14.2]) {
        if (open(c, ford + o, side)) continue
        const p = c.at(ford + o, side * (FENCE + 0.1))
        add('pier', p.x, p.z, p.a - (side * PI) / 2, { y: p.y + 0.1 })
      }
    P.ford = ford
  }
  yield
  anew = false
  sync('island')
  // The island between the lap and Juniper Court: straw on the side of the lap, tyres on the outside of the court, a hedge and trees between
  if (court.length) {
    const R = c.road,
      [a, b] = R.island
    for (const [T, o, q] of [
      [R.A, 1.55, 1],
      [R.B, -1.55, -1],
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
        cast(
          q,
          (t) => {
            const v = at(s + (t * len) / rate)
            return [v.x, c.ground(v.x, v.z) + 0.04, v.z]
          },
          4,
          1,
          1,
          0
        )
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
      add('bowl', p.x, p.z, 0, { A: PALE[0] })
      for (const e of [-3, 3]) {
        const w = c.at(s + e, (g[0] + g[1]) / 2 + 1.5)
        add('flowers', w.x, w.z, p.a)
      }
    }
  }
  // The terrace inside the hairpin: a wall of clipped green along the lawn between the two pavilions, junipers in it, and behind it a fountain and tables under parasols
  {
    const w = raised(c),
      spots = [],
      o = {}
    if (w) {
      const own = ways(c).filter((v) => v === w || v.id === 'lawn'),
        lawn_ = ways(c).find((v) => v.id === 'lawn')
      const room = (x, z, m) => {
        const q = c.project(x, z)
        if (q.side > -FENCE || -q.side < c.road.limit(q.s, -1) + m) return false
        w.find(x, z)
        if (
          w.q < 0 &&
          wings(w).some((i) => w.u > i.a - 3 && w.u < i.b + 3) &&
          -w.q < beyond_(w, w.u, -1) + 6 + m
        )
          return false
        return own.every((v) => {
          v.find(x, z)
          return !(
            v.u > -4 &&
            v.u < v.long + 4 &&
            abs(v.q) < v.wide(max(0, min(v.long, v.u)), v.q || 1) + m + 1.2
          )
        })
      }
      const put_ = (n, x, z, R, a, t) => {
        if (shore(x) > -1 || spots.some((p) => hypot(p[0] - x, p[1] - z) < p[2] + R)) return null
        spots.push([x, z, R])
        return add(n, x, z, a, { y: c.ground(x, z) + 0.31, A: PALE[0], ...t })
      }
      if (lawn_ && kit.greenwall) {
        const step = 2.4 * S,
          L = []
        for (let u = 0; u <= lawn_.long; u += 0.5) {
          const p = lawn_.point(u, -(lawn_.wide(u, -1) + LIP + 0.75), {})
          L.push([p.x, p.z])
        }
        let a = 0,
          k = 0
        while (a < L.length - 1) {
          let b = a + 1
          while (b < L.length - 1 && hypot(L[b][0] - L[a][0], L[b][1] - L[a][1]) < step) b++
          const [x, z] = L[a],
            [X, Z] = L[b],
            l = hypot(X - x, Z - z),
            mx = (x + X) / 2,
            mz = (z + Z) / 2,
            h = atan2(X - x, z - Z),
            q = c.project(mx, mz)
          a = b
          w.find(mx, mz)
          const house = w.u > w.gaps[0][1] - 5 || w.u < w.gaps[0][0] + 4
          if (house || abs(q.side) < c.road.limit(q.s, q.side < 0 ? -1 : 1) + 1.2 || l < 1) continue
          const y = max(ground(mx, mz), c.ground(mx, mz)) + 0.25
          add('greenwall', mx, mz, h + PI / 2, { y, size: ((S * l) / step) * 1.02, A: PALE[0] })
          spots.push([mx, mz, 2.6])
          if (++k % 3 === 2) {
            const e = 1.9
            add('juniper', mx + cos(h) * -e, mz + sin(h) * -e, k, {
              y,
              size: S * (0.82 + (0.14 * (k % 4)) / 3),
            })
            spots.push([mx - cos(h) * e, mz - sin(h) * e, 1.6])
          }
        }
      }
      let best = null
      for (let x = 195; x < 256; x += 1.5)
        for (let z = -40; z < 44; z += 1.5) {
          let m = 0
          while (m < 8 && room(x, z, m)) m += 0.5
          if (!best || m > best[2]) best = [x, z, m]
        }
      if (best && best[2] > 2.5) {
        const t = put_('fountain', best[0], best[1], min(6.5, best[2] + 1), 0, {
          C: TURQ,
          size: S * min(1, (best[2] + 0.6) / 6),
        })
        if (t) P.fountain2 = t
      }
      if (lawn_)
        for (let u = 6; u < 56; u += 1.5) {
          const p = lawn_.point(u, lawn_.wide(u, 1) + LIP, {})
          if (abs(c.project(p.x, p.z).side) > 12) spots.push([p.x, p.z, 1.3])
        } // its rails
      let k = 0
      for (let s = 868; s < 1130; s += 1.5) {
        const q = c.road.limit(s, -1) + 3.3,
          p = c.at(s, -q)
        if (!room(p.x, p.z, 0.6)) continue
        if (put_('planter', p.x, p.z, 3.4, p.a + PI / 2, { C: HUES[k % 5] })) k++
      }
      for (let x = 195; x < 256; x += 1.5)
        for (let z = -44; z < 44; z += 1.5)
          if (room(x, z, 2.2) && r() < 0.5) if (put_('cafe', x, z, 2.7, r() * 6, { C: HUES[k % 5] })) k++
    }
    P.spots = spots
  }
  for (let s = 0; s < c.len; s += 4)
    if (over(c, s + 2, GLASS)) {
      const p = c.at(s + 2, 0),
        d = shore(p.x)
      if (d > -4 && d < 60) {
        const a = c.at(s - 1, 0),
          b = c.at(s + 6, 0)
        map.push({ kind: 'path', x: a.x, z: a.z, X: b.x, Z: b.z, half: FENCE + 2.5 })
      }
    }
  sync('posts')
  anew = true
  {
    const N = P.rail.length,
      I = [...stand].sort((a, b) => a - b)
    I.forEach((a, j) => {
      const b = j + 1 < I.length ? I[j + 1] : I[0] + N,
        m = round((a + b) / 2)
      if (b - a > 21)
        for (let d = 0; d < (b - a) / 2 - 8; d++) {
          const k = [m + d, m - d].map((v) => v % N).find(good)
          if (k !== undefined) {
            post(k)
            break
          }
        }
    })
  }
  // still a long way without one, because a stream or a lane runs right under the beam: a post beside it
  {
    const N = P.rail.length,
      I = [...stand].sort((a, b) => a - b)
    I.forEach((a, j) => {
      const b = j + 1 < I.length ? I[j + 1] : I[0] + N,
        m = round((a + b) / 2)
      if (b - a < 24) return
      search: for (let d = 0; d < (b - a) / 2 - 8; d++)
        for (const n of [m + d, m - d])
          for (const e of [1, -1]) {
            const p = P.rail[n % N]
            let g = ground(p.x, p.z),
              x,
              z,
              q
            for (let i = 0; i < 4; i++) {
              q = (p.y - g) / 7.4
              x = p.x - e * cos(p.a) * 4.2 * q
              z = p.z - e * sin(p.a) * 4.2 * q
              g = ground(x, z)
            }
            if (
              shore(x) < 4 ||
              onStreet(x, z, 1) ||
              (way && way(x, z) < FENCE) ||
              lap(x, z) < FENCE + 2.2 ||
              taken.some((t) => !t.pave && clash(box(x, z, 0, 1.1, 1.1), t))
            )
              continue
            const over_ = c.project(p.x, p.z)
            if (abs(over_.side) < FENCE && q < 1) continue
            add('crane', p.x, p.z, p.a + (e > 0 ? 0 : PI), { y: g, size: q, A: PALE[0] })
            taken.push(box(x, z, 0, 1.4, 1.4))
            stand.push(n % N)
            break search
          }
    })
  }
  anew = false
  sync('avenue')
  // The avenue: the arch over the line, flags where it opens, bowls and benches between
  {
    const q = c.at(0, 0)
    add('arch', q.x, q.z, q.a + PI, { y: q.y, A: PALE[0], B: SUN, C: TANG })
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = -57 - i * 7
      add('pennant', side * 14.2, z, side > 0 ? 0 : 0, {
        y: c.ground(side * 13.4, z) + 0.1,
        C: ACCENT[i % 3],
      })
    }
    let k = 0
    for (const [z0, z1] of [
      [96, 34],
      [6, -50],
    ])
      for (let z = z0; z > z1; z -= 10.5, k++) {
        const n = ['bowl', 'stall', 'cafe', 'perch', 'stall', 'cafe'][(k + (side > 0 ? 2 : 0)) % 6]
        if ((put.pylon ?? []).some((t) => abs(near(t.x - side * 14.3, TURN)) < 3 && abs(t.z - z) < 3.6))
          continue
        add(n, side * (n === 'stall' ? 15.3 : 14.5), z, (-side * PI) / 2, {
          y: c.ground(side * 13.4, z) + 0.16,
          A: PALE[0],
          B: HUES[(k + 2) % 5],
          C: HUES[k % 5],
        })
      }
  }
  // The trains on the rail
  {
    const L = P.rail
    // two trains of four, half a lap apart. juniper-life.js drives them: metres along the beam itself, so that they keep together in the bends
    P.trains = [0, 0.5].map((at, t) => ({
      at,
      cars: [0, 1, 2, 3].map((i) => {
        const name = i % 3 ? 'railcar' : 'railnose'
        add(name, L[0].x, L[0].z, 0, { y: L[0].y, A: PALE[0], C: t ? TANG : TURQ })
        return { name, i: put[name].length - 1, back: i * 14.35, turned: i === 3 }
      }),
    }))
  }
  for (const [n, x, z, a, A, B] of [
    ['comet', 20.5, -8.4, PI * 0.36, 0x4d9a96, 0xe6dfd0],
    ['minnow', 15.8, -17, PI * 0.36, 0xe6dfd0, TANG],
    ['comet', 30, 17.4, PI / 2, 0xe6dfd0, TURQ],
    ['minnow', -34, 22.6, -PI / 2, 0xd9a23a, 0xe6dfd0],
  ])
    if (!way || way(x, z) > FENCE + 2.4) add(n, x, z, a, { y: ground(x, z) + 0.05, A, B })
  yield
  // Gardens. u: along the front, to the right of who stands in the door looking out; v: out of the door
  const inLot = (l, name, u, v, turn = 0, o = {}) => {
    const x = l.x + cos(l.a) * u + sin(l.a) * v,
      z = l.z + sin(l.a) * u - cos(l.a) * v
    if (
      !say(
        !(
          shore(x) < 4 ||
          off(x, z) < FENCE + 1.2 ||
          (!o.over && !free(box(x, z, 0, 0.5, 0.5), FENCE + 1.2, 4))
        )
      )
    )
      return null
    veil = hid || l.hid
    const t = add(name, x, z, l.a + turn, { y: ground(x, z) + 0.02, ...o })
    veil = false
    return t
  }
  P.moves = []
  P.sprinklers = []
  for (const l of lots) {
    const near_ = (l.near = say(off(l.x, l.z) < FENCE + 14)),
      k = r(),
      C = pick(ACCENT)
    if (r() < (near_ ? 0.8 : 0.35)) {
      const e = r() < 0.5 ? -1 : 1
      inLot(l, 'bed', e * l.w * (0.42 + r() * 0.3), min(l.back * 0.42, 4.2), 0, {
        A: PALE[0],
        C: pick(HUES),
        size: S * (0.8 + r() * 0.3),
      })
    }
    if (k < 0.34) inLot(l, 'kidney', (r() - 0.5) * l.w, -l.d - 8, r() * 6)
    if (k < 0.52) {
      const u = (r() - 0.5) * l.w * 1.4
      inLot(l, 'lounge', u, -l.d - 6, r() * 3, { C, A: PALE[0] })
    }
    if (r() < 0.4) {
      const e = r() < 0.5 ? -1 : 1
      inLot(l, 'stones', e * (l.w + 1.6), -1, 0, { A: PALE[0] })
    }
    if (r() < (near_ ? 0.55 : 0.12)) {
      const t = inLot(l, 'sprinkler', (r() - 0.5) * l.w * 1.5, l.back * 0.55, r() * 6)
      if (t && !t.hid) P.sprinklers.push(t)
    }
    if (near_) {
      const e = r() < 0.5 ? -1 : 1
      for (let i = 0; i < 3; i++) {
        const t = inLot(l, 'juniper', e * (l.w + 0.6 + i * 2.1), 1.4 - i * 0.9, r() * 6, {
          size: S * (0.95 - i * 0.14),
        })
        if (t && !t.hid) map.push({ kind: 'tree', x: t.x, z: t.z, half: 1.4 })
      }
    }
  }
  // One robot a street, no more: each on the lawn of a house a driver passes, a good way from the last
  {
    const L = lots
        .filter((l) => l.near)
        .map((l) => {
          let b = [1e9, 0]
          for (let s = 0; s < c.len; s += 6) {
            const p = c.at(s, 0),
              d = hypot(near(p.x - l.x, TURN), p.z - l.z)
            if (d < b[0]) b = [d, s]
          }
          return { l, s: b[1] }
        })
        .sort((a, b) => a.s - b.s),
      kinds = ['mower', 'griller', 'robodog', 'waterer']
    let n = 0,
      last = -1e9
    for (const { l, s } of L) {
      if (s - last < 170) continue
      const name = kinds[n % 4]
      if (!kit[name]) break
      for (const e of [1, -1, 0.4, -0.4]) {
        const v = name === 'mower' ? l.back * 0.5 : name === 'griller' ? l.back * 0.42 : l.back * 0.46,
          t = inLot(l, name, e * (l.w * 0.72), v, name === 'mower' ? PI / 2 : 0, {
            A: PALE[0],
            C: HUES[[1, 2, 1, 0][n % 4]],
          })
        if (!t) continue
        if (!t.hid) taken.push(box(t.x, t.z, 0, 1.6, 1.6))
        if (name === 'waterer')
          inLot(l, 'bed', e * l.w * 0.72, v + 2.6, 0, { over: true, A: PALE[0], C: HUES[2], size: S * 0.9 })
        if (!t.hid) P.moves.push({ name, i: put[name].length - 1, x: t.x, z: t.z, a: t.a })
        last = s
        n++
        break
      }
    }
  }
  yield
  sync('hill')
  settle(add, r, {
    title: kit.title,
    houses,
    trees: has(WOODS),
    pick,
    wall: WALL,
    roof: ROOF,
    trim: TRIM,
    scale: S,
    pair: () => {
      const i = floor(r() * HUES.length)
      return { B: ROOF[i], C: HUES[i] }
    },
  })
  yield
  sync('trees')
  // Trees: along the kerbs, in the gardens
  const plant = (x, z, size = 1) => {
    const b = box(x, z, 0, 1.2, 1.2)
    if (!trees.length || !say(free(b, FENCE + 1.4, 3))) return
    const no = (veil = hid),
      t = add(pick(trees), x, z, r() * 6.28, { size: S * size * (0.75 + r() * 0.4) })
    veil = false
    if (!no && !t?.hid) map.push({ kind: 'tree', x, z, half: 2.6 * size })
  }
  for (const side of [-1, 1])
    for (let s = 9; s < c.len; s += 15 + r() * 14) {
      const p = c.at(s, side * (FENCE + (side < 0 ? 7.5 : 2.6) + r() * 1.5))
      plant(p.x, p.z)
    }
  for (let i = 0; i < 620; i++)
    plant(LAND.mid[i % 3] + (r() * 2 - 1) * (LAND.half - 5), (r() * 2 - 1) * (END - 8), 0.7 + r() * 0.4)
  for (const n of new Set(AUTOS))
    for (const t of put[n] ?? []) {
      const e = 1.6,
        gx = (ground(t.x + e, t.z) - ground(t.x - e, t.z)) / 2 / e,
        gz = (ground(t.x, t.z + e) - ground(t.x, t.z - e)) / 2 / e,
        l = hypot(gx, 1, gz)
      t.up = [-gx / l, 1 / l, -gz / l]
      t.y = ground(t.x, t.z) + 0.06
    }
  yield
  for (const n in put) {
    if (
      !/^(sail|folds|drivein|dome|rotunda|vaults|parasols|butterfly|drum|shells|pods|backgarage|backkitchen|backdock|backstairs)$/.test(
        n
      )
    )
      continue
    const b = kit[n].box
    for (const t of put[n]) {
      const z0 = max(0, b[2]),
        ca = cos(t.a),
        sa = sin(t.a),
        i0 = round(t.x / sx),
        k0 = round((t.z + END) / CELL),
        q = ceil((hypot(b[3] - b[0], b[5]) * t.size) / CELL) + 2
      for (let k = max(0, k0 - q); k <= min(H - 1, k0 + q); k++)
        for (let i = i0 - q; i <= i0 + q; i++) {
          const dx = i * sx - t.x,
            dz = k * CELL - END - t.z,
            u = dx * ca + dz * sa,
            v = -dx * sa + dz * ca,
            e = max(b[0] * t.size - u, u - b[3] * t.size, z0 * t.size - v, v - b[5] * t.size)
          if (e < 1.6 && off(i * sx, k * CELL - END) > FENCE + 1) {
            const m = (((i % W) + W) % W) + k * W
            lie[m] = min(lie[m], t.y - 0.1)
          }
        }
    }
  }
  // No tree between a driver and the bend: whatever crosses a line of sight there goes, and the ring of needles under it too
  {
    const see = []
    for (const t of turns(c))
      for (let q = t.from - 60; q < t.to; q += 6)
        for (const o of [-5, 5])
          for (const d of [30, 50, 70, 90])
            see.push([c.at((q + c.len) % c.len, o), c.at((q + d + c.len) % c.len, 0)])
    if (P.airlock)
      for (let q = 10; q < 175; q += 15)
        for (const o of [-5, 5])
          for (const X of [-18, -9, 0, 9, 18]) see.push([c.at(q, o), { x: X, z: -END + 4, y: P.airlock.y }]) // nor before the round door
    const wide = Object.fromEntries(
        TREES.concat(WOODS)
          .filter((n) => kit[n])
          .map((n) => [n, kit[n].box])
      ),
      gone = new Set()
    for (const n in wide)
      if (put[n])
        put[n] = put[n].filter((t) => {
          const b = wide[n],
            R_ = (b[3] - b[0] + b[5] - b[2]) * 0.25 * t.size * 0.92
          if (off(t.x, t.z) > 70) return true
          for (const [A, B] of see) {
            const ax = near(A.x - t.x, TURN),
              az = A.z - t.z,
              dx = near(B.x - A.x, TURN),
              dz = B.z - A.z,
              u = max(0, min(1, -(ax * dx + az * dz) / (dx * dx + dz * dz)))
            if (hypot(ax + dx * u, az + dz * u) < R_ && max(A.y, B.y) + 2.6 > t.y) {
              gone.add(t.x + ',' + t.z)
              return false
            }
          }
          return true
        })
    P.map = map.filter((m) => m.kind !== 'tree' || !gone.has(m.x + ',' + m.z))
  }
  P.told = [told, bits.length]
  if (rec) tape.seeds = tale
  return P
}
