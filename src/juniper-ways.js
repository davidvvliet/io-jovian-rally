// Juniper Heights, the other ways round: what the town has to know of course.road.routes (routes.js, "WHAT RENDERERS READ"), and how they are drawn.
// No number of a route stands here. Where the course has no routes everything answers "nothing", and the town is built without them.
//   ways(c)            the strips, or []
//   open(c,s,q)        is the edge of the lap open there (q -1 left, 1 right): no barrier, truss or sign
//   brim(c,s,q)        where the barrier of the lap stands, whatever the routes do to its limit
//   sampled(c)         points along every strip with `more`, for the distance grid of the plan: a strip then keeps things as far away as the lap does
//   edge(c)            (x,z) -> metres beyond the edge of the nearest strip, 60 if there is none about
//   lanes(c,P,u)       [meshes]: streets, lawns, gravel, decks, the two pavilions with their roofs (juniper-roofs.js)
import * as T from 'three'
import { TURN, LAND, near, shore, lowered } from './juniper.js'
import { matter } from './juniper-light.js'
import { Net, DROP, steelOf } from './juniper-steel.js'
import { TILE } from './juniper-paint.js'
import { WET } from './juniper-rain.js'
import { sails } from './juniper-sails.js'
import { QUAY, quayed } from './juniper-water.js'
import { roofscape, beneath, court, SHORE, floor as floor_, FLOOR, FLOORS } from './juniper-roofs.js'
const { sin, cos, abs, min, max, hypot, floor, round, ceil } = Math,
  mix = (a, b, k) => a + (b - a) * k,
  f = (x, n = 4) => x.toFixed(n)
const UP = 0.32,
  STEP = 2 // what is drawn lies that much above course.ground. Metres between two rows
export const LIP = 1.85 // a barrier stands this far outside the edge of a strip: the middle of a kart may come to .17 of the edge, and its body reaches 1.65 to the side
export const ways = (c) => c.road.routes?.list ?? []
export const RAISED = 'roofs'
// The piece of a strip outside the hull, in metres of it, or null: `out` of its author, in shares. juniper-outside.js draws it, and nothing in town makes way for it
export const away = (r) => (r.d.out ? [r.d.out[0] * r.long, r.d.out[1] * r.long] : null)
// The two airlocks of that piece, [[from,to],[from,to]] in metres of the strip: the round door in the end wall, and the covered way up through the lawn, which begins at x=COVER. Air is on the town's side of each
export const COVER = 257
export function locks(r) {
  const o = away(r),
    p = {}
  if (!o || r.d.out[1] > 1) return null
  let u = o[0]
  while (u < o[1] && r.point(u, 0, p).x <= COVER) u++
  return [
    [o[0], o[0] + 8],
    [u, o[1]],
  ]
}
export const gone = (r, u) => !!r.d.out && u > r.d.out[0] * r.long && u < r.d.out[1] * r.long
const memo = new WeakMap(),
  wrap = (n, m) => ((n % m) + m) % m
export const brim = (c, s, q) => min(c.road.limit(s, q), c.road.routes?.rim(s, q) ?? 1e9) + 1.55
function gates(c) {
  if (memo.has(c)) return memo.get(c)
  const L = ceil(c.len),
    G = [new Uint8Array(L), new Uint8Array(L)],
    o = {},
    mark = (s, q, e = 1) => {
      for (let d = -e; d <= e; d++) G[q < 0 ? 0 : 1][wrap(round(s) + d, L)] = 1
    }
  for (const r of ways(c)) {
    for (const m of r.mouths) for (let s = m.s0; s <= m.s1; s++) mark(s, m.side)
    for (let u = 0; u <= r.long; u += 1) {
      if (gone(r, u)) continue
      const p = r.point(u, 0, o),
        m = c.project(p.x, p.z, r.s(u)),
        q = m.side < 0 ? -1 : 1
      if (
        p.y - c.ground(p.x, p.z) < 3 &&
        abs(m.side) - r.wide(u, -q) < brim(c, m.s, q) + 0.9 &&
        abs(m.side) + r.wide(u, q) > c.road.half(m.s)
      )
        mark(m.s, q, 2)
    }
  }
  if (ways(c).length)
    for (let s = 0; s < L; s++)
      for (const q of [-1, 1]) if (c.road.limit(s, q) > c.road.routes.rim(s, q) + 0.4) G[q < 0 ? 0 : 1][s] = 1
  // and no end of the lap's barrier may stand on another way: where the two meet at a wide angle the middle of the way says too little
  for (const r of ways(c)) {
    if (r.kind === 'catch') continue
    for (const [a, b] of [
      [r.from - 20, r.from + 70],
      [r.to - 90, r.to + 20],
    ])
      for (let s = round(a); s < b; s++)
        for (const q of [-1, 1]) {
          if (G[q < 0 ? 0 : 1][wrap(s, L)]) continue
          const p = c.at(s, q * brim(c, s, q)),
            { u, q: e } = r.find(p.x, p.z)
          if (
            u > 0 &&
            u < r.long &&
            !gone(r, u) &&
            abs(e) < r.wide(u, e || 1) - 0.2 &&
            abs(r.top(u, e) - c.ground(p.x, p.z)) < 1
          )
            G[q < 0 ? 0 : 1][wrap(s, L)] = 1
        }
  }
  // no lonely piece of barrier between two openings
  for (const g of G) {
    if (!g.some((v) => v)) continue
    let a = 0
    while (!g[a]) a++
    for (let i = 1, run = 0; i <= L; i++) {
      if (g[(a + i) % L]) {
        if (run && run < 12) for (let k = 1; k <= run; k++) g[(a + i - k) % L] = 1
        run = 0
      } else run++
    }
  }
  memo.set(c, G)
  return G
}
export const open = (c, s, q) => ways(c).length > 0 && !!gates(c)[q < 0 ? 0 : 1][wrap(floor(s), ceil(c.len))]
export function sampled(c, stands) {
  const out = [],
    o = {}
  for (const r of ways(c))
    for (let u = 0; u <= r.long; u += STEP) {
      if (gone(r, u)) continue
      const p = r.point(u, 0, o),
        w = max(r.wide(u, -1), r.wide(u, 1))
      out.push({
        x: p.x,
        z: p.z,
        y: p.y,
        hole: r.hole(u),
        id: r.id,
        more:
          stands -
          LIP -
          min(w, r.half(u) + 1.5) -
          (r.d.out && u > r.d.out[1] * r.long && u < r.long - 70 ? 5 : 0),
        u,
        r,
      })
    }
  return out
}
// Points on the strips, a hand below what is drawn there: nothing of the land may stand above them
export function under(c) {
  const out = [],
    o = {}
  for (const r of ways(c))
    for (let u = 0; u <= r.long; u += 1.5) {
      if (r.hole(u) || gone(r, u) || !lying(c, r, u)) continue
      const L = r.wide(u, -1) + LIP,
        W = r.wide(u, 1) + LIP,
        n = ceil((L + W) / 1.5)
      for (let i = 0; i <= n; i++) {
        const p = r.point(u, -L + ((L + W) * i) / n, o)
        out.push([p.x, p.y + UP - 0.1, p.z])
      }
    }
  return out
}
// The height another way leaves at a place of the lap's pavement: a finger's breadth under its own surface. 1e9 where none runs
export function sunk(c, x, z) {
  let y = 1e9
  for (const r of ways(c)) {
    r.find(x, z)
    const { u, q } = r
    if (
      u <= 0 ||
      u >= r.long ||
      r.hole(u) ||
      gone(r, u) ||
      !lying(c, r, u) ||
      abs(q) > r.wide(u, q || 1) + (r.id === RAISED ? 2.6 : 1.2)
    )
      continue
    y = min(y, r.point(u, q, {}).y + UP - 0.06)
  }
  return y
}
// How far a piece of the shore (x, from z to Z) lies beside the nearest other way. Negative: under it
export function beside(c, x, z, Z) {
  let d = 60
  for (const r of ways(c)) {
    if (r.id === RAISED) continue
    for (let k = 0; k <= 4; k++) {
      r.find(x, z + ((Z - z) * k) / 4)
      const { u, q } = r
      if (u > -4 && u < r.long + 4 && !gone(r, u)) d = min(d, abs(q) - r.wide(max(0, min(r.long, u)), q || 1))
    }
  }
  return d
}
export function edge(c) {
  const all = ways(c),
    box = all.map((r) => {
      let b = [1e9, -1e9, 1e9, -1e9]
      const o = {}
      for (let u = 0; u <= r.long; u += 4) {
        if (gone(r, u)) continue
        const p = r.point(u, 0, o)
        b = [min(b[0], p.x), max(b[1], p.x), min(b[2], p.z), max(b[3], p.z)]
      }
      return b
    })
  return (x, z, skip) => {
    let d = 60
    all.forEach((r, i) => {
      if (r === skip || r.id === skip) return
      const b = box[i],
        m = (b[0] + b[1]) / 2,
        X = m + near(x - m, TURN)
      if (X < b[0] - 22 || X > b[1] + 22 || z < b[2] - 22 || z > b[3] + 22) return
      r.find(X, z)
      if (gone(r, r.u)) return
      const u = max(0, min(r.long, r.u)),
        end = max(0, -r.u, r.u - r.long)
      d = min(
        d,
        hypot(max(0, abs(r.q) - r.wide(u, r.q || 1)), end) +
          (abs(r.q) < r.wide(u, r.q || 1) && !end ? abs(r.q) - r.wide(u, r.q || 1) : 0)
      )
    })
    return d
  }
}
// What each strip is made of: 0 tarmac, 1 short lawn, 2 concrete, 3 gravel under shallow water. 4, 5, 6 and 7 are in juniper-roofs.js: walls, roofs, the terrace and the floors on it
const KIND = { elm: 0, creek: 1, garage: 2, bed: 3, lawn: 7 }
export const raised = (c) => ways(c).find((r) => r.id === RAISED)
// Its first metres lie on the grass like any other way; from there on it is a roof
export const lying = (c, r, u) => {
  if (r.id !== RAISED) return true
  const p = r.point(u, 0, {})
  return p.y - c.ground(p.x, p.z) < 0.9
}
// The terrace: everything inside the hairpin that lies over the window
function terrace(c, r, { vert, ix }, steel, white) {
  let s0 = 1e9,
    s1 = -1e9
  for (let u = 0; u <= r.long; u += 2) {
    const s = r.s(u)
    s0 = min(s0, s)
    s1 = max(s1, s)
  }
  const xs = [],
    zs = []
  for (let s = s0; s <= s1; s += 3) {
    const p = c.at(s)
    xs.push(p.x)
    zs.push(p.z)
  }
  const x0 = min(...xs) - 2,
    z0 = min(...zs),
    z1 = max(...zs),
    I = ceil((c.at(s0).x - x0) / 3),
    K = ceil((z1 - z0) / 3),
    ids = new Map(),
    node = (i, k) => {
      const n = i + k * 1e3
      if (ids.has(n)) return ids.get(n)
      const x = x0 + i * 3,
        z = z0 + ((z1 - z0) * k) / K,
        d = abs(c.project(x, z).side),
        v = vert(
          [
            x,
            beneath(r, x, z, c.ground(x, z) - 0.05 + 0.12 * max(0, min(1, (15.5 - d) / 2)), 1.6) + UP + 0.03,
            z,
          ],
          [x, z],
          [1e3, 6, d, 1]
        )
      ids.set(n, v)
      return v
    }
  for (let i = 0; i < I; i++)
    for (let k = 0; k < K; k++) {
      const x = x0 + (i + 0.5) * 3,
        z = z0 + ((z1 - z0) * (k + 0.5)) / K,
        m = c.project(x, z)
      if (shore(x) > 1.5 || m.side > -7 || m.s < s0 - 30 || m.s > s1 + 30) continue
      const a = node(i, k),
        b = node(i + 1, k),
        d = node(i, k + 1),
        e = node(i + 1, k + 1)
      ix.push(a, d, b, b, d, e)
    }
  for (let i = 1; i < I; i += 4)
    for (let k = 2; k < K; k += 5) {
      const x = x0 + i * 3,
        z = z0 + ((z1 - z0) * k) / K,
        m = c.project(x, z)
      if (shore(x) > 0 || m.side > -12) continue
      const y =
        min(c.ground(x, z), c.ground(x - 1, z), c.ground(x + 1, z), c.ground(x, z - 1), c.ground(x, z + 1)) -
        0.2
      steel.bar([x, y, z], [x, -DROP, z], 0.6, 0.6, white, [1, 0, 0])
    }
}
const DIAMOND = `
vec4 Diamond(vec2 q,float g,float w,float fine,float px){   // the ball field, as in floors(): colour, how much of it lies here
  float home=length(q),mound=length(q-13.),inner=max(q.x,q.y),edge=(w-.5)*1.2;
  float skin=step(length(q-13.)+edge*.5,24.)*step(-1.8,min(q.x,q.y)),grassy=step(2.6+edge*.3,min(q.x,q.y))*step(inner,24.4+edge*.3)*step(3.4,home)*step(2.6,mound),dirt=max(skin*(1.-grassy),max(step(home,4.2+edge*.3),step(mound,2.6)));
  float line=smoothstep(px,-px,abs(min(abs(q.x),abs(q.y)))-.09)*step(-.1,min(q.x,q.y))*step(2.2,home);vec2 b=abs(fract(q/27.+.5)-.5)*27.;float base=step(max(b.x,b.y),.34)*step(inner,28.)*step(1.,home)*step(-1.,min(q.x,q.y));
  vec3 c=vec3(.245,.128,.062)*(.6+.75*g)*(.78+.45*fine);return vec4(mix(c,vec3(.60,.58,.52),max(line*(.55+.45*fine),base)),step(.5,dirt+line+base));}
`
// The jetty of the creek: where its planks begin, where they end, where the stones begin, where they end
const leapOf = (r) => {
  const g = r?.gaps?.[0]
  return g ? new T.Vector4(g[0] - 15, g[0], g[1], g[1] + 9) : new T.Vector4(1e9, 1e9, 1e9, 1e9)
}
// Its timber. Where a kart is held: a beam that runs out and up over the water like the runner of a sledge, posts with orange heads, a rope from head to head. Where the bank is open to the road: the beam alone, as low as a kerb
function jetty(r, steel) {
  if (!r?.gaps?.length) return
  const o = {},
    [lip] = r.gaps[0],
    wood = [0.235, 0.158, 0.092],
    dark = [0.13, 0.088, 0.052],
    head = [0.5, 0.135, 0.022],
    rope = [0.42, 0.36, 0.25],
    pt = (u, q, y) => {
      const p = r.point(min(u, lip), q, o),
        a = p.a,
        e = max(0, u - lip)
      return [p.x + sin(a) * e, p.y + UP + y, p.z - cos(a) * e]
    }
  for (const g of [-1, 1]) {
    const held = r.wall(lip - 8, g),
      q = (u) =>
        g * (held ? r.wide(min(u, lip - 0.5), g) + LIP - 0.1 : min(r.wide(min(u, lip - 0.5), g), 4.6) + 0.42),
      up = (e) => (!held || e < 0 ? 0.16 : 0.16 + 0.24 * e * e),
      run = [-15, -12, -9, -6, -4.5, -3, -1.8, -0.8, 0, 0.7, 1.3, 1.8, 2.2]
    for (let i = 1; i < (held ? run.length : 9); i++) {
      const a = run[i - 1],
        b = run[i]
      steel.bar(
        pt(lip + a, q(lip + a), up(a + 1.2)),
        pt(lip + b, q(lip + b), up(b + 1.2)),
        0.34,
        0.4,
        i % 2 ? wood : [0.255, 0.172, 0.1]
      )
    }
    if (!held) {
      for (const e of [-14.6, -11, -7.4, -3.8, -0.4])
        steel.bar(pt(lip + e - 0.3, q(lip + e), 0.34), pt(lip + e + 0.3, q(lip + e), 0.34), 0.42, 0.2, head)
      continue
    }
    let was = null
    for (const e of [-14.6, -11, -7.4, -3.8, -0.2]) {
      const Q = q(lip + e) + g * 0.12,
        h = e > -1 ? 2.5 : 1.25,
        lean = e > -1 ? 0.5 : 0
      steel.bar(pt(lip + e, Q, -2.6), pt(lip + e + lean, Q, h), 0.34, 0.34, dark)
      steel.bar(pt(lip + e + lean, Q, h), pt(lip + e + lean * 1.2, Q, h + 0.34), 0.44, 0.44, head)
      const top = [lip + e + lean * 0.9, Q, h - 0.16]
      if (was) {
        let l = null
        for (let k = 0; k <= 5; k++) {
          const f = k / 5,
            p = pt(mix(was[0], top[0], f), mix(was[1], top[1], f), mix(was[2], top[2], f) - 0.9 * f * (1 - f))
          if (l) steel.bar(l, p, 0.09, 0.09, rope)
          l = p
        }
      }
      was = top
    }
  }
}
// Its far bank is a step of earth. On its right the track out of the water comes up beside it: there its side is seen as well, held by a beam as low as a kerb
function bank(r, bed, steel) {
  if (!r?.gaps?.length || !bed) return
  const o = {},
    g = r.gaps[0][1],
    wood = [0.235, 0.158, 0.092],
    head = [0.5, 0.135, 0.022],
    earth = [0.2, 0.13, 0.07],
    pt = (u, q, y) => {
      const p = r.point(u, q, o)
      return [p.x, p.y + UP + y, p.z]
    },
    W = (u) => r.wide(u, 1) + 0.06
  const low = (u) => {
    const p = r.point(u, W(u) + 0.5, o),
      y = p.y
    bed.find(p.x, p.z)
    return bed.u > 0 && bed.u < bed.long ? y - bed.top(bed.u, bed.q) : 0
  }
  let end = g
  while (end < r.long && low(end) > 0.12) end += 0.5
  const beam = end - g > 6 // where both are level after a few metres it would be a stump in the way
  for (let u = g + 0.02; u < end; u += 1.5) {
    const v = min(end, u + 1.5)
    steel.quad(
      [
        pt(u, W(u), 0.02),
        pt(v, W(v), 0.02),
        pt(v, W(v) + 0.35, -low(v) - 0.5),
        pt(u, W(u) + 0.35, -low(u) - 0.5),
      ],
      earth
    )
    if (beam)
      steel.bar(
        pt(u, W(u) - 0.12, 0.13),
        pt(v, W(v) - 0.12, 0.13),
        0.3,
        0.34,
        ((u / 1.5) | 0) % 2 ? wood : [0.255, 0.172, 0.1]
      )
  }
  if (beam)
    for (let u = g + 0.3; u < end; u += 3.75)
      steel.bar(pt(u - 0.28, W(u) - 0.12, 0.33), pt(u + 0.28, W(u) - 0.12, 0.33), 0.4, 0.18, head)
}
// Where the water stands right beside the lap: a quay of cut stone under its pavement
function quay(c, steel) {
  const leap = ways(c).find((r) => r.id === 'creek'),
    jetty_ = (s) => {
      const p = c.at(s, -QUAY)
      leap.find(p.x, p.z)
      return leap.u < leap.gaps[0][0] + 0.3 && abs(leap.q) < leap.wide(leap.u, 1) + 1
    } // under the jetty it has no coping
  const h = 1.5
  let s0 = null
  for (let s = 1480; s < 1640; s += h) {
    const on = quayed(c, s) && quayed(c, s + h)
    if (!on) {
      s0 = null
      continue
    }
    const at = (v, q, y) => {
        const p = c.at(v, -q)
        return [p.x, p.y + y, p.z]
      },
      low = (v, q) => {
        const p = c.at(v, -q)
        return [p.x, SHORE - 0.9, p.z]
      },
      v = s + h,
      k = round(s / h) % 2,
      a = QUAY - 0.42,
      b = QUAY + 0.34
    if (jetty_(s) || jetty_(v)) continue
    steel.quad(
      [at(s, a, 0.17), at(s, b, 0.17), at(v, b, 0.17), at(v, a, 0.17)],
      k ? [0.5, 0.465, 0.385] : [0.46, 0.43, 0.36]
    )
    steel.quad(
      [at(s, b, 0.17), low(s, b + 0.22), low(v, b + 0.22), at(v, b, 0.17)],
      k ? [0.3, 0.27, 0.215] : [0.265, 0.24, 0.19]
    )
    if (s0 === null) {
      s0 = s
      steel.quad([at(s, a, 0.17), low(s, a), low(s, b + 0.22), at(s, b, 0.17)], [0.3, 0.27, 0.215])
    }
    if (!quayed(c, v + h))
      steel.quad([at(v, a, 0.17), at(v, b, 0.17), low(v, b + 0.22), low(v, a)], [0.3, 0.27, 0.215])
  }
}
export function lanes(c, P, u0, LIE) {
  const R = ways(c)
  if (!R.length) return []
  const creek = R.find((r) => r.id === 'creek'),
    pool = R.find((r) => r.id === 'bed')
  const g0 = R.find((r) => r.id === 'garage'),
    u = {
      ...u0,
      uDrive: { value: g0?.roof?.length ? g0.roof[0][1] + 5 : 1e9 },
      uLeap: { value: leapOf(creek) },
      uShore: { value: SHORE + UP },
      uRoof: { value: new T.Vector2(...(raised(c)?.gaps?.[0] ?? [1e9, 1e9])) },
      uHome: {
        value: new T.Vector2(...((q) => (q ? [q.hx, q.hz] : [1e5, 1e5]))(P.flat.find((q) => q.kind === 1))),
      },
    }
  const pos = [],
    nor = [],
    at = [],
    ex = [],
    ix = [],
    o = {},
    steel = new Net(),
    white = [0.62, 0.6, 0.54],
    teal = [0.1, 0.32, 0.31],
    grey = [0.46, 0.46, 0.43],
    far = {},
    beyond = edge(c)
  const roof = raised(c)
  u.uCourt = {
    value: ((o) =>
      o
        ? [o.ring, ...o.pool]
        : [
            [0, 0, 0],
            [0, 0, -60],
            [0, 0, -60],
          ])(court(c)).map((v) => new T.Vector3(...v)),
  }
  // Where the inner edge of a way turns on the spot its pieces would fold over each other: none there
  const turning = (r, A, B, g) =>
    [0.3, LIP + 0.4].some((e) => {
      const p = r.point(A.u, g * (r.wide(A.u, g) + e), {}),
        q = r.point(B.u, g * (r.wide(B.u, g) + e), {})
      return (q.x - p.x) * sin(A.a) - (q.z - p.z) * cos(A.a) < 0.35 * (B.u - A.u)
    })
  // The bed of the creek begins under the jetty: no edge and no rail of its own as long as that lies over it
  const jettied = (r, u) => {
    if (r !== pool || !creek) return false
    const p = r.point(u, 0, {})
    creek.find(p.x, p.z)
    return creek.u < creek.gaps[0][0] - 0.5
  }
  // And it comes up onto the lane at the edge of the bank: from there on the lane is the ground
  const landed = (r, u) => {
    if (r !== pool || !creek) return false
    const p = r.point(u, 0, {})
    creek.find(p.x, p.z)
    return creek.u > creek.gaps[0][1] + 0.4
  }
  const mainland = (x, z, s) => {
    const m = c.project(x, z, s)
    return [abs(m.side), m.s]
  }
  for (const r of R) {
    if (r.id === RAISED || r.d.out?.[1] > 1) continue
    const kind = KIND[r.id] ?? 0,
      n = max(4, round(r.long / STEP)),
      h = r.long / n,
      rows = []
    for (let i = 0; i <= n; i++) {
      const u_ = i * h,
        row = { u: u_, c: [] },
        s = r.s(u_),
        L = r.wide(u_, -1),
        W = r.wide(u_, 1),
        mid = r.point(u_, 0, o),
        a = mid.a
      row.a = a
      row.x = mid.x
      row.z = mid.z
      row.y = mid.y
      // On the lap itself the lap is the surface: the strip begins at the edge of its tarmac
      let A = -L,
        B = W
      const off = (q) => {
        const p = r.point(u_, q, o),
          m = c.project(p.x, p.z, s)
        return abs(m.side) - c.road.half(m.s) + 0.05
      }
      row.side = c.project(mid.x, mid.z, s).side < 0 ? -1 : 1
      if (off(-L) < 0 && off(W) < 0) {
        A = B = off(-L) > off(W) ? -L : W
        row.none = true
      } else
        for (const e of [-1, 1])
          if (off(e < 0 ? A : B) < 0) {
            let lo = e < 0 ? A : B,
              hi = e < 0 ? B : A
            for (let k = 0; k < 14; k++) {
              const m = (lo + hi) / 2
              if (off(m) < 0) lo = m
              else hi = m
            }
            if (e < 0) A = hi
            else B = hi
          }
      row.A = A
      row.B = B
      row.cut = [A > -L + 0.01, B < W - 0.01]
      const push = (q, y, tone, w, flat) => {
        const p = r.point(u_, q, o),
          d = mainland(p.x, p.z, s)
        row.c.push(pos.length / 3)
        const Y = flat == null ? p.y + y : flat(p) - UP
        pos.push(p.x, (roof && KIND[r.id] === 7 ? beneath(roof, p.x, p.z, Y, 2.2) : Y) + UP, p.z)
        nor.push(0, 1, 0)
        at.push(q, u_)
        ex.push(w, tone, d[0], shore(p.x))
        far[pos.length / 3 - 1] = tone > 7.5 ? beyond(p.x, p.z, r) : 60
      }
      for (const g of [-1, 1]) {
        const w = g < 0 ? L : W,
          E = g < 0 ? A : B,
          pave = kind === 0
        push(E, 0.03, kind, w)
        push(mix(E, g < 0 ? B : A, 0.28), 0.03, kind, w) // 0 edge, 1 half way in
        push(g * (w + 0.02), 0.03, 9, w)
        push(g * (w + 0.06), 0.13, 9, w)
        push(g * (w + LIP + (pave ? 1.9 : 0.35)), 0.13, 9, w) // 2 3 4 pavement or edging stone
        push(g * (w + LIP + (pave ? 1.9 : 0.35) + 0.05), 0.13, 8, w)
        push(g * (w + 6.5), 0, 8, w, (p) => (shore(p.x) < 0 ? p.y + UP + 0.1 : P.height(p.x, p.z) + 0.05))
      } // 5 6 lawn
      rows.push(row)
    }
    // Normals from the lie of the strip, along and across
    for (let i = 0; i <= n; i++) {
      const p = rows[max(0, i - 1)],
        q = rows[min(n, i + 1)],
        l = hypot(q.x - p.x, q.z - p.z) || 1,
        m = (q.y - p.y) / l,
        k = 1 / hypot(1, m)
      for (const v of rows[i].c) {
        nor[v * 3] = (-(q.x - p.x) / l) * m * k
        nor[v * 3 + 1] = k
        nor[v * 3 + 2] = (-(q.z - p.z) / l) * m * k
      }
    }
    for (let i = 0; i < n; i++) {
      const A = rows[i],
        B = rows[i + 1],
        mid = (A.u + B.u) / 2
      if (r.hole(mid) || gone(r, mid) || landed(r, mid)) continue
      const over = (a, b, d) =>
        (pos[b * 3] - pos[a * 3]) * (pos[d * 3 + 2] - pos[a * 3 + 2]) -
          (pos[b * 3 + 2] - pos[a * 3 + 2]) * (pos[d * 3] - pos[a * 3]) >
        0.02 // folded over, where the inner edge of a bend turns on the spot
      const quad = (j, k) => {
        const a = A.c[j],
          b = A.c[k],
          d = B.c[j],
          e = B.c[k]
        if (!over(a, b, d)) ix.push(a, b, d)
        if (!over(b, e, d)) ix.push(b, e, d)
      } // from left to right, seen from above
      if (!(A.none && B.none) && kind !== 7) {
        quad(0, 1)
        quad(1, 8)
        quad(8, 7)
      }
      if (r.roofed(mid)) continue
      for (const [g, b] of [
        [-1, 0],
        [1, 7],
      ]) {
        const w = g < 0 ? 0 : 1
        if (turning(r, A, B, g) || jettied(r, mid)) continue
        if (
          A.cut[w] ||
          B.cut[w] ||
          (r.id === 'lawn' && g < 0) ||
          !r.wall(mid, g) ||
          r.free.some((v) => v.q === g && mid >= v.u0 - 1 && mid <= v.u1 + 1)
        )
          continue
        const m = (k) => min(ex[A.c[b + k] * 4 + 2], ex[B.c[b + k] * 4 + 2]),
          land = min(ex[A.c[b + 4] * 4 + 3], ex[B.c[b + 4] * 4 + 3]) > 0,
          go = (j, k) => (g < 0 ? quad(b + k, b + j) : quad(b + j, b + k))
        const M = (k) => max(ex[A.c[b + k] * 4 + 2], ex[B.c[b + k] * 4 + 2])
        if (M(4) > 12.3 || m(3) < c.road.half(0) - 1) {
          go(2, 3)
          go(3, 4)
          if (land) go(5, 6)
        }
      }
    }
    // Over a window: a deck of steel with a rail, legs down to the ribs
    for (let i = 0; i < n; i++) {
      const A = rows[i],
        B = rows[i + 1],
        mid = (A.u + B.u) / 2
      if (r.hole(mid) || gone(r, mid) || landed(r, mid) || max(shore(A.x), shore(B.x)) > 1.5) continue
      const pt = (u_, q, y) => {
          const p = r.point(u_, q, o)
          return [p.x, p.y + UP + y, p.z]
        },
        w = (g) => (g < 0 ? -r.wide(mid, -1) : r.wide(mid, 1))
      if (!(A.none && B.none) && kind !== 7 && !turning(r, A, B, 1) && !turning(r, A, B, -1))
        steel.quad([pt(A.u, A.A, -0.35), pt(B.u, B.A, -0.35), pt(B.u, B.B, -0.35), pt(A.u, A.B, -0.35)], grey)
      for (const g of [-1, 1]) {
        const k = g < 0 ? 0 : 1
        if (
          jettied(r, mid) ||
          A.cut[k] ||
          B.cut[k] ||
          (r.id === 'lawn' && g < 0) ||
          !r.wall(mid, g) ||
          r.free.some((v) => v.q === g && mid >= v.u0 - 1 && mid <= v.u1 + 1)
        )
          continue
        const e = w(g) + g * LIP
        if (
          [A.u, mid, B.u].some((v) => {
            const p = r.point(v, e, o)
            return min(abs(c.project(p.x, p.z, r.s(mid)).side), abs(c.project(p.x, p.z).side)) < 12
          })
        )
          continue
        steel.bar(pt(A.u, e, -0.35), pt(B.u, e, -0.35), 0.7, 0.9, white)
        for (const [y, t] of [
          [0.42, 0.1],
          [0.78, 0.1],
          [1.14, 0.18],
        ])
          steel.bar(pt(A.u, e, y), pt(B.u, e, y), t, t, y > 1 ? teal : white)
        steel.bar(pt(A.u, e, 0), pt(A.u, e, 1.14), 0.12, 0.12, white, [sin(A.a), 0, -cos(A.a)])
        if (i % 8 === 4 && kind !== 7)
          steel.bar(pt(A.u, e * 0.8, -0.6), pt(A.u, e * 0.55, -DROP), 0.5, 0.5, white)
      }
    }
    // The ground ends: a face of stone under both lips
    for (let i = 1; i < n; i++)
      for (const s of [-1, 1])
        if (!r.hole((i + (s < 0 ? -0.5 : 0.5)) * h) && r.hole((i + (s < 0 ? 0.5 : -0.5)) * h)) {
          if (r === creek && s > 0 && pool) continue
          const q = rows[i],
            L = r.wide(q.u, -1) + 0.1,
            W = r.wide(q.u, 1) + 0.1,
            a = r.point(q.u, -L, o),
            A = [a.x, a.y + UP + 0.02, a.z],
            b = r.point(q.u, W, o),
            B = [b.x, b.y + UP + 0.02, b.z],
            e = [-s * sin(q.a) * 0.8, -s * -cos(q.a) * 0.8]
          steel.quad(
            [A, B, [B[0] + e[0], B[1] - 3.6, B[2] + e[1]], [A[0] + e[0], A[1] - 3.6, A[2] + e[1]]],
            [0.2, 0.18, 0.135],
            2
          )
        }
  }
  jetty(creek, steel)
  bank(creek, pool, steel)
  quay(c, steel)
  sails(c, steel)
  {
    const net = {
      ix,
      vert(p, a, e, n = [0, 1, 0]) {
        pos.push(...p)
        nor.push(...n)
        at.push(...a)
        ex.push(...e)
        return pos.length / 3 - 1
      },
    }
    if (roof) {
      roofscape(c, roof, net, steel)
      terrace(c, roof, net, steel, white)
      for (const r of R)
        if (KIND[r.id] === 7) floor_(c, r, roof, net, (x, z, s) => [mainland(x, z, s)[0], shore(x)])
      // Under the place on which the right edge of the lawn turns: a floor of its own, or a gap would stay open there
      const r = R.find((r) => r.id === 'lawn')
      if (r) {
        let m = [0, 0, 0]
        const n = round(r.long / 2),
          e = (i) => r.point((i * r.long) / n, r.wide((i * r.long) / n, 1), {})
        for (let i = 0; i < n; i++) {
          const p = e(i),
            q = e(i + 1),
            a = r.point(((i + 0.5) * r.long) / n, 0, {}).a
          if ((q.x - p.x) * sin(a) - (q.z - p.z) * cos(a) < 0.2) {
            m[0] += p.x
            m[1] += p.z
            m[2]++
          }
        }
        if (m[2]) {
          const X = m[0] / m[2],
            Z = m[1] / m[2],
            N = 9,
            id = []
          for (let i = 0; i <= N; i++)
            for (let k = 0; k <= N; k++) {
              const x = X - N / 2 + i,
                z = Z - N / 2 + k,
                [side] = mainland(x, z)
              id.push(net.vert([x, c.ground(x, z) + UP + 0.012, z], [0, 0], [60, 7, side, 1]))
            }
          for (let i = 0; i < N; i++)
            for (let k = 0; k < N; k++) {
              const a = i * (N + 1) + k,
                v = [a, a + 1, a + N + 1, a + N + 2].map((j) => id[j])
              if (v.every((j) => ex[j * 4 + 2] > c.road.half(0) + 0.1))
                ix.push(v[0], v[1], v[2], v[1], v[3], v[2])
            }
        }
      }
    }
  }
  const g = new T.BufferGeometry(),
    set = (k, a, n) => g.setAttribute(k, new T.Float32BufferAttribute(a, n))
  set('position', pos, 3)
  set('normal', nor, 3)
  set('at', at, 2)
  set('info', ex, 4)
  {
    const F = new Float32Array(pos.length / 3).fill(60)
    for (const i in far) F[i] = far[i]
    set('far', F, 1)
  }
  g.setIndex(ix)
  const ground = new T.Mesh(
    g,
    matter('lanes', u, {
      attrs: 'attribute vec2 at;attribute vec4 info;attribute float far;',
      vary: 'varying vec2 vAt;varying vec4 vInfo;varying float vFar;',
      vert: 'vAt=at;vInfo=info;vFar=far;',
      head:
        '#define P2 vP.xz\nuniform float uFlood,uFlow,uTime,uDrive;uniform vec2 uHome;uniform float uShore;uniform vec4 uLeap;uniform vec2 uRoof;\n' +
        LIE +
        WET +
        DIAMOND +
        FLOOR,
      options: { side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 },
      body: `
    gx=dFdx(P2);gy=dFdy(P2);float q=abs(vAt.x),w=max(abs(dFdx(vAt.x))+abs(dFdy(vAt.x)),.008),W=vInfo.x,k=vInfo.y,s=vAt.y,wide=Tx(uGrain,P2*.021,.021).a;
    if(k>7.5&&(vFar<.35||vInfo.z<12.3))discard;
    if(q>W&&k>7.5){                                             // pavement behind the barrier, then lawn
      vec3 m=Map(P2);float ao=m.b,st=edge(m.g),co=edge(m.r)*(1.-st);
      if(k>8.5&&W>0.){c=concrete(P2);open=.85;if(st>0.)c=mix(c,oldTar(P2),st);}
      else{if(co+st<.995)c=lawn(P2,ao);if(co>0.)c=mix(c,concrete(P2),co);if(st>0.)c=mix(c,oldTar(P2),st);open=mix(.3,1.,ao);}
    }else if(k<.5){
      vec4 r=Tx(uTar,vec2(vAt.x/${f(TILE.tar[0])}+.37,s/${f(TILE.tar[1])}),1.);c=textureGrad(uTar,vec2(vAt.x/${f(TILE.tar[0])}+.37,s/${f(TILE.tar[1])}),gx/${f(TILE.tar[0])},gy/${f(TILE.tar[1])}).rgb*mix(vec3(.80,.86,.97),vec3(1.20,1.09,.95),smoothstep(.25,.75,wide));{vec4 m_=Mend(vec2(vAt.x*1.7,s+11.));c*=mix(vec3(1.),m_.rgb,m_.a);}{float d_=smoothstep(-1.5,-.5,q-W+(wide-.5)*1.4);c*=1.-.34*d_;wet=max(wet,.28*d_);}
      float rub=smoothstep(.55,.0,abs(q-1.05-.3*sin(s*.07)))*.30;c*=1.-rub;
      float dash=smoothstep(w,-w,q-.07)*step(fract(s/9.),.33)*step(20.,s);c=mix(c,vec3(.70,.63,.47),dash*.9);
      c=mix(c,vec3(.44,.42,.37)*(.92+.16*wide),smoothstep(-w,w,q-W+.45)*smoothstep(11.,12.6,vInfo.z));
      {float n_=1./48.,e_=s*n_;vec2 m_=vec2(vAt.x-(fract(floor(e_)*.5)>.25?1.9:-1.9),(fract(e_)-.5)/n_);float r_=length(m_);if(r_<.62){vec2 t_=abs(fract(m_*4.5)-.5);float up_=smoothstep(.12+w*4.,.12,min(t_.x,t_.y))*step(r_,.38);c=mix(c,vec3(.105,.108,.108)*(1.+.9*up_),smoothstep(w,-w,r_-.50));c=mix(c,vec3(.24,.24,.23),smoothstep(w,-w,abs(r_-.45)-.035));}}
    }else if(k<1.5){                                     // rolled lawn, cut short: bands across, a chalk line on either side
      // over the window a boardwalk, on land a trodden path with two ruts, a jetty of planks to the leap, bare trodden earth where one comes down
      float fine=Tx(uGrain,P2*.23,.23).a,b_=abs(fract(s/5.)-.5)*2.,v=clamp(w*.5,.03,.5);c=lawn(P2,1.)*mix(.94,1.10,smoothstep(.5-v,.5+v,b_));
      float rut=smoothstep(.95,.25,abs(abs(vAt.x+.35*sin(s*.09))-1.45)+(wide-.5)*1.1+(fine-.5)*.7),mid=smoothstep(3.6,1.6,q+(wide-.5)*2.2)*.42;
      c=mix(c,vec3(.255,.185,.105)*(.72+.55*fine),max(rut*.92,mid));c=mix(c,vec3(.62,.57,.46),smoothstep(w,-w,abs(q-W+.34)-.08)*step(.42,fine));
      float jet=max(step(uLeap.x,s)*step(s,uLeap.y),step(vInfo.w,.6)),land=smoothstep(uLeap.z-.2,uLeap.z,s)*smoothstep(uLeap.w+7.,uLeap.w-6.,s+(wide-.5)*9.);
      if(land>0.){vec3 e_=vec3(.215,.150,.085)*(.62+.75*fine)*(.80+.45*wide);c=mix(c,e_,land*smoothstep(.2,.75,wide*.7+fine*.5+land*.35));
        // and near the water it is mud, soft and wet: dark, with a shine in the ruts that wheels have cut into it
        float mud=smoothstep(uLeap.z+34.,uLeap.z+12.,s+(wide-.5)*12.)*step(uLeap.z-.2,s)*smoothstep(W+.2,W-1.6,q+(fine-.5)*1.6),cut_=smoothstep(.55,.15,abs(fract((vAt.x+.4*sin(s*.11)+.25*sin(s*.31))/1.25)-.5)*2.+(fine-.5)*.5)*smoothstep(uLeap.z+.5,uLeap.z+7.,s+(wide-.5)*5.);
        c=mix(c,vec3(.128,.092,.056)*(.62+.6*fine)*(1.-.30*cut_),mud*.88);wet=max(wet,mud*(.16+.46*cut_*smoothstep(.35,.7,wide)));}
      if(jet>.5){float b=s/.46,e=abs(fract(b)-.5)*2.,h_=fract(sin(floor(b)*12.9898)*43758.5453),g=Tx(uGrain,vec2(s*1.4,vAt.x*.07+h_*7.),.5).a;c=mix(vec3(.225,.150,.088),vec3(.345,.245,.150),h_)*(.72+.55*g);
        c*=1.-.62*smoothstep(.86-w*3.,.98,e)*clamp(.5/(w*6.+.3),0.,1.);c*=1.-.45*smoothstep(.16+w,.05,abs(q-W+.55));wet=max(wet,.12);}
    }else if(k<2.5){                                     // a drive of concrete slabs, brass between them; behind the house rolled lawn
      vec2 e=abs(fract(vec2(vAt.x/3.7+.5,s/3.7))-.5)*3.7;c=concrete(P2)*1.06;c=mix(c,vec3(.30,.27,.21),smoothstep(w,-w,min(1.85-e.x,1.85-e.y)-.02));
      float turf=smoothstep(-.06,.06,s-uDrive);if(turf>0.){float b_=abs(fract(s/5.)-.5)*2.,v=clamp(w*.5,.03,.5);vec3 g=lawn(P2,1.)*mix(1.02,1.34,smoothstep(.5-v,.5+v,b_));{vec4 d=Diamond(uHome-P2,Tx(uGrain,P2*.31,.31).g,Tx(uGrain,P2*.045,.045).a,Tx(uGrain,P2*.13,.13).a,max(length(gx)+length(gy),.01));g=mix(g,d.rgb,d.a);}g=mix(g,vec3(.72,.70,.62),smoothstep(w,-w,abs(q-W+.34)-.08));if(vInfo.w>.4)c=mix(c,g,turf);}
    }else if(k>3.5){${FLOORS}
    }else{                                               // the bed of the creek: silt and round stones, dark as far as it is wet; out of the water two ruts of earth lead up through the grass
      float y_=vP.y-uShore-.35*uFlood,dry=smoothstep(.05,.42,y_+(wide-.5)*.35),fine=Tx(uGrain,P2*.23,.23).a;vec4 g=Tx(uGrain,P2*.16,.16);float stone=smoothstep(.12,.55,g.g);
      vec3 bed_=mix(vec3(.070,.066,.045),mix(vec3(.205,.185,.140),vec3(.135,.140,.120),wide),stone)*(.70+.5*g.b);float rut=smoothstep(1.05,.25,abs(abs(vAt.x+.25*sin(s*.13))-1.45)+(wide-.5)*1.0+(fine-.5)*.7);
      vec3 track=mix(lawn(P2,1.),vec3(.235,.165,.092)*(.66+.62*fine),max(rut*.95,smoothstep(4.2,1.2,q+(wide-.5)*3.)*.72));c=mix(bed_*mix(.52,.85,smoothstep(-.3,.35,y_)),mix(track,vec3(.128,.092,.056)*(.62+.6*fine),.85),dry);wet=.5*(1.-smoothstep(.1,.8,y_));
    }
    if(k>.5&&k<3.5)c=mix(c,concrete(P2)*1.05,smoothstep(9.9,9.8,vInfo.z)*step(.01,W));             // a flush kerb where it meets the lap
    float wet0=uWet>0.?uWet*(1.-Dry(vP)):0.;
    float soaked=wet0*(k<.5&&q<W?1.:0.);c*=mix(1.,.62,wet0*(1.-soaked));wet=max(wet,wet0*.5*(1.-soaked));
    if(soaked>0.){                                              // the streets behind the houses shine like the lap: puddles along the kerb, lamps drawn out
      float low=mix(textureLod(uGrain,vec2(vAt.x*.052+.31,s*.0173),4.4).a,Tx(uGrain,vec2(vAt.x*.052+.31,s*.0173),.03).a,.13),lie=low*.86+.115*smoothstep(1.9,.25,W-.35-q)+.012,pool=smoothstep(.588,.612,lie)*smoothstep(.45,1.,wet0),slant=1.-max(V.y,0.),ring=uRain>0.&&wet0>.05&&far<34.?Rings(P2,uTime)*uRain*smoothstep(34.,6.,distance(vP,cameraPosition)):0.;
      c*=mix(vec3(1.),vec3(.44,.45,.52),wet0)*(1.-.45*smoothstep(.545,.592,lie)*wet0);c=mix(c,vec3(.010,.012,.016),pool*.85);
      glow+=Shine(vP,V,pool,(wide-.5)*.03*(1.-pool)+ring*.05)*wet0*mix(.9,1.2,pool)+(sky_*.35)*ring*.55+(sky_*.42+uAir*.12)*(.24+.76*slant*slant*slant*slant)*.70*wet0*mix(.9,1.5,pool);
    }`,
    })
  )
  const deck = steel.mesh(steelOf(u0))
  ground.name = 'lanes'
  deck.name = 'decks'
  return [ground, deck]
}
