// THE OCEAN UNDER EUROPA'S ICE, AND THE LAST LAP. Pure rules, no rendering: the same race time and seed always give the same lap.
// Every rule here is asked for one kart. Some may be in the water while the others drive on the ice above them.
//   lap 2       the crack beside the road is open (europa-book.js). Who goes down it falls 3 s, drives along the ridge and comes up with the geyser, beside the road
//   last lap    a crack runs through the crust. Some seconds later the shelf gives way from FROM on: the road tips, ends at LIP, and everybody falls into the same ocean.
//               The geyser carries every kart that is on its own last lap over the last bends to the line
//               Who stands on it beyond the lip in that moment is most of a lap late: he keeps his ground until he has left it (world)
// Where a kart is: in metres d of the lap and metres x right of the middle of the road above, on whichever of the two roads he is (spot)
//   shelf.step(dt,player,karts)  the clock. t: seconds since the last crack started, -1 before. gone: the shelf has broken
//   shelf.world(k)               before kart k is moved: from here on the course is as it is for him. sunk: the road is gone, for him. Between two ticks it is the player's, so the picture shows his
//   shelf.drop(x,z)              how far course.ground has sunk here
//   shelf.water(k,out)           {wet, ax, az, ay, top}: what the water does to a kart
//   shelf.ship                   0..1, the icebreaker over the road slides into the cove beside the shaft. Only for the eye: she waits for the player
//   shelf.way                    the flight of the geyser, with the names of eruption.js
import { clamp, lerp, random } from './mesh.js'
import { angle } from './course.js'
import { Ride, ENTRY } from './lines.js'
import { laneOf, across } from './routes.js'
import { DEEP, TIP, LIFT, HOLE, JOIN } from './europa-book.js'
const ease = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
const wrap = (n, m) => ((n % m) + m) % m
export { DEEP, TIP, LIFT }
export const FROM = 738,
  LIP = 796,
  SEA = -52,
  END = 1436 // SEA: height of the water in the crack, in the terms of course.ground
export const WAIT = 6,
  SOON = 7,
  LATE = 14,
  LEDGE = 12 // s the crack waits for the player; s until the shelf goes, if nobody is on it, and at the latest
const SHAFT = 964 // where the hole ends (CLOSE in deep.js): behind it one always sees whole ice from above
export const seams = [1310, 1342],
  line = 3.28,
  half = 2 // the old vents over the bridge, for fracture.js
const GROAN = [2.4, 5, 7.8, 10.6, 13] // the ice under tension, s after the crack started
// The stream: fast water that winds along the ledge, [s, metres right of the middle]. Beside it the water stands, on the far side it turns back.
const STREAM = [
  [870, 0],
  [930, -4],
  [985, -8],
  [1025, -6],
  [1055, -3.4],
  [1069, -0.2],
  [1084, 2.8],
  [1101, 4],
  [1117, 2.9],
  [1133, 2.3],
  [1149, 2.8],
  [1165, 4.3],
  [1181, 4.6],
  [1197, 3.2],
  [1213, 2.6],
  [1229, 2.7],
  [1245, 3.3],
  [1261, 3],
  [1277, 2.2],
  [1293, 1.2],
  [1309, 0.5],
  [1325, 0.1],
  [1345, -0.1],
  [1372, -3.4],
  [1392, -8.8],
  [1425, -19.5],
]
// The same for who came through the crack, until both are one at JOIN: [m along his strip, metres right of its middle]. Both are the easiest bend that fits between the banks (bendy.mjs)
const BEND_ = [
  [146, 0],
  [162, -1],
  [178, -3.3],
  [194, -5.4],
  [210, -6.5],
  [226, -6.2],
  [242, -3.8],
]
// One smooth bend after the other, no corner
const river = (P) => {
  const K = P.map((p, i) =>
    i && i < P.length - 1 ? (P[i + 1][1] - P[i - 1][1]) / (P[i + 1][0] - P[i - 1][0]) : 0
  )
  return (d) => {
    let i = 1
    while (i < P.length - 1 && P[i][0] < d) i++
    const a = P[i - 1],
      b = P[i],
      h = b[0] - a[0],
      u = clamp((d - a[0]) / h),
      w = 1 - u
    return w * w * ((1 + 2 * u) * a[1] + u * h * K[i - 1]) + u * u * ((3 - 2 * u) * b[1] - w * h * K[i])
  }
}
const along = (P, x, j = 1) => {
  let i = 1
  while (i < P.length - 1 && P[i][0] < x) i++
  const a = P[i - 1],
    b = P[i]
  return lerp(a[j], b[j], clamp((x - a[0]) / (b[0] - a[0])))
}
const stream = river(STREAM),
  cove = river(BEND_)
export const FLOW = {
  half: 3.3,
  wide: 5,
  core: 0.5,
  top: 3,
  push: 1.5,
  slack: -41,
  least: -8,
  rival: -20,
  easy: -5,
  edge: -8,
} // least: what still water takes. Whoever misses the stream all the way loses about 2 s by it, and on Rookie even he is no slower than on the road (dives.mjs). At -20 it was 5 to 6 s; below that it is a trap, slower karts come to a stand. rival: the same for the seven others, before HELP
// like any river it runs fastest in its middle: top there, falling towards slack beside it, halfway at core*half, and least at the edge (easy where the falling road comes down: nobody chose that way) (m/s of top speed more than on the open road, and 4). Who holds the middle is carried, who strays is not. Set with water.mjs so that a good driver needs as long as on the road above
// Vents: hot water that lifts a kart, [from, metres right of the middle, length]. They belong to the way between the black smokers
export const VENTS = [
  [1278, 16.6, 3],
  [1303, 18.8, 2.4],
]
// Black smokers beside the ridge, [s, metres right of the middle, height]. Picture and sound read the same list
export const STACKS = [
  [918, -18, 6.5],
  [943.9, -18.7, 7],
  [966.1, 18.1, 10.5],
  [990.9, -18.6, 7.2],
  [1013.7, -18, 7.6],
  [1069.3, -18.3, 7.5],
  [1118.8, -17.6, 6.3],
  [1141.3, 18.5, 10.4],
  [1194.1, -18, 7.2],
  [1269.4, -18.2, 8.1],
  [1346.7, 19.1, 12.8],
]
// The chimneys of the way between them, close enough to feel them go by: [s, 0, height, foot x, y, z, how thick]. The last two have grown together over the narrowest place
export function chimneys(w) {
  const L = [],
    r = random(77)
  if (!w) return L
  const put = (u, g, h, f) => {
    const p = w.point(u, g * (w.half(u) + 1.65 + 1.7 * f), {})
    L.push([w.s(u), 0, h, p.x, w.top(u, 0), p.z, f])
  }
  for (let i = 0; i < 9; i++) {
    const u = lerp(16, w.long - 12, i / 8) + 2 * (r() - 0.5)
    if (Math.abs(u - w.long * 0.507) < 6) continue
    put(u, 1, 8 + 7 * r(), 1 + 0.35 * r())
  }
  for (const [u, h] of [
    [31, 9.5],
    [50, 8],
  ])
    put(u, -1, h, 0.62) // on the left there is little room between both ways: thin ones
  put(w.long * 0.507, -1, 12.5, 0.72)
  put(w.long * 0.507, 1, 13.5, 1.25)
  return L
}
const ARM = { out: 40, in: 34 } // m along the lap: how far before and behind the mouth of such a way the current parts
const HOLD = [0, 0, 4, 2] // m/s that a good rival holds back in the crack of lap 2, so that diving is as quick for him as staying up, no quicker (field.mjs)
const HELP = [0.55, 0.4, 0.25, 0.4] // how much of what he would lose beside the stream a rival keeps, Rookie to Expert
export const EARLY = { turn: 1.9, fall: 1.7 } // how much of its hold a rival's kart has in water, and in the fall, where its jets turn it
export const REAL = 1.315 // m/s2: Europa's true gravity. The races use 3.5 times as much, so that jumps fit the road; the fall is as it would be
export const SLIT = { half: [5, 3], v: [22, 13], calm: 10 } // where the rock leaves a way narrower than that, all of the stream has to go through: it straightens a slow kart. Before, whoever hit the rock there bounced from wall to wall for four seconds
const STEM = 5 // m/s: slower than this the water pushes a kart on, in the ways that are narrow
export const GUIDE = { out: 745, from: 763, to: 786, lean: [-0.07, 0], in: 1.5, reach: 9, turn: 1.6 } // see Shelf.guide: metres of the lap; how much more to the left than the slit he drives, radians; metres; radians in a second
// When the crack opens: as the first kart starts lap 2, but not while somebody has it in view (metres of the lap) as long as the first is not yet `rush` metres into lap 2, and never while a kart stands on it
export const OPENS = { view: [408, 1010], rush: 380, on: [735, 816], side: -2 }
export const LIFTS = { half: 2.3, up: 55, fast: 7, low: 2.6, high: 5, top: 0, push: 2 }
// The icebreaker stands over the road at SHIP.s and slides along her own axis, stern first. t: metres along it, w: metres to the right of it.
// The cove she comes to rest in opens in the left wall of the shaft: COVE is its edge, from the lip to where the shaft goes on, wide enough for the crevasse of lap 2 (cleft.js) to lie inside it.
export const SHIP = { s: 725, near: 570, time: 7, END: { t: 134, w: -2, y: -70, pitch: 0.42, heel: 0.24 } } // END: the stern end of her keel; bow up, leaning away from the karts
export const COVE = {
  from: 792,
  to: 900,
  edge: [
    [72, -8],
    [74, -18],
    [82, -25],
    [98, -28],
    [116, -29],
    [130, -32],
    [141, -38],
    [151, -45],
    [161, -42],
    [169, -33],
    [168, -20],
    [159, -8],
    [153, 4],
  ],
}
export const axis = (c) => {
  const o = c.at(SHIP.s),
    x = Math.sin(o.a),
    z = -Math.cos(o.a)
  return {
    o,
    at: (t, w) => ({ x: o.x + x * t - z * w, z: o.z + z * t + x * w }),
    of: (X, Z) => [(X - o.x) * x + (Z - o.z) * z, -(X - o.x) * z + (Z - o.z) * x],
  }
}
const RIDGE = 12.6,
  PAVE = 12.2 // how far a kart may go to the side in the ocean

// Sound (lab/next/sound) reads flow(k), calm(k), way.rim, kart.wet, kart.leap.t and .fly, strip.d.deep: tell its owner before one of them changes
export class Shelf {
  constructor(course) {
    const c = (this.c = course),
      L = c.len
    this.base = L * 2
    this.theirs = false
    this.t = -1
    this.t0 = this.first = this.off = null
    this.sunk = this.gone = false
    this.torn = null
    this.broke = this.slabAt = null
    this.out = { wet: 0, ax: 0, az: 0, ay: 0, top: 0 }
    c.sunk = null
    this.sea = c.road.routes?.list.find((r) => r.d.deep) ?? null
    this.arms = c.road.routes?.list.filter((r) => r.d.rush) ?? []
    this.pipes = chimneys(this.arms.find((r) => r.id === 'smokers'))
    this.stacks = [
      ...STACKS.map(([s, x, h]) => {
        const p = c.at(s, x)
        return [p.x, p.z, h, 1]
      }),
      ...this.pipes.map((p) => [p[3], p[5], p[2], p[6]]),
    ] // every chimney down there: [x, z, height, how thick]
    if (!c.under) this.lay() // the course never changes: the ground under it is worked out once
    this.at = { d: 0, x: 0, run: -1e9 }
    this.way = new Geyser(c, this)
    this.ride = new Ride(this)
    this.swap(false)
    this.karts = null
    this.wide = false
    c.mayOpen = () => this.opened()
  }
  // Asked by the ocean's `opens` (europa-book.js) from lap 2 on. Without a race around it, or set down in the middle of lap 2 by a test: open
  opened() {
    if (this.wide) return true
    const K = this.karts,
      L = this.c.len,
      O = OPENS
    let first = -1e9
    if (K) for (let i = 0; i < K.length; i++) first = Math.max(first, K[i].s - L)
    if (K && !this.fresh)
      for (let i = 0; i < K.length; i++) {
        const k = K[i],
          d = wrap(k.s, L)
        if (
          (first < O.rush && d > O.view[0] && d < O.view[1]) ||
          (d > O.on[0] && d < O.on[1] && k.side < O.side)
        )
          return false
      }
    return (this.wide = true)
  }
  // Called before anybody moves. karts: player and rivals
  step(dt, player, karts, time, laps) {
    let cue
    this.now = time
    this.fresh = !this.karts
    this.karts = karts
    if (this.t0 === null) {
      if (this.first === null && (player.lap >= laps || karts.some((k) => k.lap >= laps))) this.first = time
      if (this.first === null || (player.lap < laps && time - this.first < WAIT)) return
      this.t0 = time
      cue = 'fracture'
    }
    const old = this.t
    this.t = time - this.t0
    if (!this.gone && GROAN.some((g) => old < g && this.t >= g)) cue = 'strain'
    if (this.sunk && this.off === null && player.lap >= laps) {
      const d = wrap(player.s, this.c.len)
      if (d > SHIP.near && d < END) {
        this.off = time
        cue = 'horn'
      }
    }
    if (this.gone)
      for (let i = -1; i < karts.length; i++) {
        const k = i < 0 ? player : karts[i]
        if (k.keeps && !(k.side > 500)) {
          const d = wrap(k.s, this.c.len)
          if (d > END + 24 || d < FROM) k.keeps = false
        }
      }
    else if (this.t >= SOON) {
      const L = this.c.len,
        ways = this.c.road.routes,
        up = (k) => {
          if (!(k.side > 500)) return false
          const w = ways.strip(k.side)
          return !w.d.under && w.from > FROM
        },
        on = (k) => {
          const d = wrap(k.s, L)
          return !k.leap && (k.side > 500 ? this.lipped(k) || up(k) : d > FROM - 60 && d < END)
        }
      // It waits for who is on a way over the shelf, not for the trough and the ridge: they are behind him
      if (this.t >= LATE + LEDGE || !karts.some(this.t >= LATE ? up : on)) {
        this.gone = true
        this.broke = this.t
        // Beyond the lip everybody keeps his ground. If the player is not among them he sees the hole: whoever is right over it falls into it with the ice
        const past = (k, edge) => {
            const d = wrap(k.s, L)
            return !k.leap && !k.wet && d > edge && (k.side > 500 ? up(k) : d < END)
          },
          edge = past(player, LIP) ? LIP : SHAFT
        // karts holds the rivals and the driver's shadow, as they see him. He himself comes on top: without that he stood 72 m lower in one tick (moment.mjs)
        for (let i = -1; i < karts.length; i++) {
          const k = i < 0 ? player : karts[i]
          if ((k.keeps = past(k, edge))) continue
          // Who is still on it falls with it
          if (
            !k.leap &&
            !(k.side > 500) &&
            !(k.air > 0) &&
            (k === player ? this.drop(k.x, k.z) : this.lower(k.s)) > 0.3
          ) {
            k.air = 0.02
            k.vy = 0
            if (k.fly !== undefined) k.fly = dt
          }
        }
        cue = 'calve'
      }
    }
    this.world(player)
    return cue
  }
  get ship() {
    return this.off === null ? 0 : ease((this.now - this.off) / SHIP.time)
  }
  // The course as kart k has it. No cost as long as nobody is late
  world(k) {
    const on = this.lost(k)
    if (on !== this.sunk) this.swap(on)
  }
  lost(k) {
    return this.gone && !k?.keeps
  }
  swap(on) {
    const c = this.c,
      r = c.road,
      u = c.under
    this.sunk = on
    // The ways up on the shelf (ledge, snow) go with it: nobody who falls past them is on them
    for (const w of c.road.routes?.list ?? []) if (!w.d.deep && !w.d.under && w.from > FROM) w.d.shut = on
    // Ramps and strips of the stretch are gone with it. They keep their number, so nobody is on the wrong one
    const T = on
      ? (this.torn ??= {
          jumps: u.jumps.map((j) => (j.s > FROM && j.s < END ? { s: j.s, x: 1e3 } : j)),
          pads: u.pads.map((j) => (j.s > FROM && j.s < END ? { s: j.s, x: 1e3 } : j)),
          items: u.items.map((j) => (j.ring && j.s > FROM && j.s < END + 20 ? { ...j, x: 1e3 } : j)),
        })
      : u // the rings behind the ramps go with them
    c.jumps = T.jumps
    c.pads = T.pads
    c.items = T.items
    c.sunk = on ? this : null
    r.W = on ? u.W : u.w
    r.L = on ? u.L : u.l
    r.R = on ? u.R : u.r
    r.G = on ? u.G : u.g
  }
  // Where kart k is, seen from the road above. run: metres since he left the lip, below 0 before
  spot(k) {
    const o = this.at,
      L = this.c.len
    o.d = wrap(k.s, L)
    o.x = k.side
    o.run = this.lost(k) ? o.d - LIP : -1e9
    o.r = null
    if (k.side > 500) {
      const r = this.c.road.routes.strip(k.side),
        u = r.metre(k.s),
        q = across(k.side)
      o.d = r.mix(r.M, u)
      o.x = r.mix(r.W, u) + q * Math.cos(r.mix(r.A, u) - this.c.at(o.d).a)
      o.r = r
      o.u = u
      o.run = r.d.deep ? u - r.d.lip : r.begins?.d.deep ? 1e3 : -1e9
    }
    return o
  }
  under(s) {
    const d = wrap(s, this.c.len)
    return d > LIP && d < END
  }
  // ------------------------------------------------------------ the ground
  lay() {
    const c = this.c,
      r = c.road,
      h = c.size,
      u = (c.under = {
        a: r.A,
        b: r.B,
        c: r.C,
        O: new Float32Array(c.count),
        jumps: c.jumps,
        pads: c.pads,
        items: c.items,
        w: r.W,
        l: r.L,
        r: r.R,
        g: r.G,
      })
    for (const [to, from, v] of [
      ['W', 'w', PAVE],
      ['L', 'l', RIDGE],
      ['R', 'r', RIDGE],
      ['G', 'g', 0],
    ])
      u[to] = u[from].map((x, i) => {
        const s = i * h,
          k = ease((s - LIP - 20) / 40) * ease((END - s) / 20)
        return lerp(x, v, k)
      })
    // Metres sunk on a 2 m grid, from the nearest metre of road; beyond the ledge it goes on the same way
    const pts = []
    for (let s = 0; s < c.len; s += 2) pts.push({ ...c.at(s), d: this.fall(s) })
    const sea = this.sea
    if (sea)
      for (let v = sea.d.lip + 40; v <= sea.long; v += 2) {
        const p = sea.point(v, 0, {})
        pts.push({ x: p.x, z: p.z, d: DEEP })
      }
    const R = 44,
      x0 = Math.floor(Math.min(...pts.map((p) => p.x)) - R),
      z0 = Math.floor(Math.min(...pts.map((p) => p.z)) - R),
      n = Math.ceil((Math.max(...pts.map((p) => p.x)) + R - x0) / 2) + 1,
      m = Math.ceil((Math.max(...pts.map((p) => p.z)) + R - z0) / 2) + 1
    const near = new Float32Array(n * m).fill(R * R),
      map = new Float32Array(n * m)
    for (const p of pts) {
      const i0 = Math.max(0, Math.ceil((p.x - R - x0) / 2)),
        i1 = Math.min(n - 1, Math.floor((p.x + R - x0) / 2)),
        j0 = Math.max(0, Math.ceil((p.z - R - z0) / 2)),
        j1 = Math.min(m - 1, Math.floor((p.z + R - z0) / 2))
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const e = (x0 + i * 2 - p.x) ** 2 + (z0 + j * 2 - p.z) ** 2,
            q = j * n + i
          if (e < near[q]) {
            near[q] = e
            map[q] = p.d
          }
        }
    }
    Object.assign(u, { map, n, m, x0, z0 })
    // The same by s, for the rivals
    u.S = Float32Array.from({ length: c.count }, (_, i) => this.fall(i * h))
  }
  fall(s) {
    return s <= FROM || s > END ? 0 : s < LIP ? TIP * ((s - FROM) / (LIP - FROM)) ** 1.7 : DEEP
  }
  drop(x, z) {
    const u = this.c.under,
      a = (x - u.x0) / 2,
      b = (z - u.z0) / 2
    if (a < 0 || b < 0 || a >= u.n - 1 || b >= u.m - 1) return 0
    const i = a | 0,
      j = b | 0,
      q = j * u.n + i,
      f = a - i,
      g = b - j,
      M = u.map
    return lerp(lerp(M[q], M[q + 1], f), lerp(M[q + u.n], M[q + u.n + 1], f), g)
  }
  lower(s, side) {
    const d = wrap(s, this.c.len)
    return d < LIP ? this.fall(d) : d <= END ? DEEP : 0
  }
  // ------------------------------------------------------------ the water
  stream(d) {
    return stream(d)
  }
  // The same at metre u of the ocean's strip r, metres right of the middle of the strip
  static current(r, u) {
    const d = r.mix(r.M, u)
    return d < JOIN ? cove(u) : stream(d) - r.mix(r.W, u)
  }
  // The current where kart k is: .m its middle, .way its heading, .x where he is, metres right of one and the same line. In the cove a diver has one of his own, down the middle of his strip
  flow(k) {
    const o = this.spot(k),
      f = (this.run_ ??= { m: 0, x: 0, way: 0, a: 0, half: 0 }),
      r = o.r?.d.deep && o.d < JOIN ? o.r : null,
      t = o.r?.d.rush ? o.r : null
    if (t) {
      f.m = 0
      f.x = across(k.side)
      f.a = f.way = t.heading(o.u)
      f.half = t.half(o.u) - 0.6
      return f
    } // a way of its own: the current fills it from wall to wall
    if (r) {
      f.m = cove(o.u)
      f.x = across(k.side)
      f.a = r.heading(o.u)
      f.way = f.a + Math.atan((cove(o.u + 3) - cove(o.u - 3)) / 6)
    } else {
      f.m = stream(o.d)
      f.x = o.x
      f.a = this.c.at(o.d).a
      f.way = f.a + Math.atan((stream(o.d + 3) - stream(o.d - 3)) / 6)
    }
    f.half = r
      ? lerp(FLOW.wide, FLOW.half, ease((o.u - 150) / 70))
      : lerp(FLOW.wide, FLOW.half, ease((o.d - 975) / 90)) // it comes together
    return f
  }
  // How much the current parts at metre d of the lap for a way of its own that leaves or joins there, 0..1. this.draw: how it runs towards it, or out of it, on that side of the ridge
  arm(d) {
    let a = 0
    for (const r of this.arms)
      for (const [s, b, e, v] of [
        [r.from, ARM.out, ARM.in, r.d.rush[0][1]],
        [r.to, ARM.in, ARM.out, r.d.rush.at(-1)[1]],
      ]) {
        const w = ease((d - s + b) / 14) * ease((s + e - d) / 14)
        if (w > a) {
          a = w
          this.draw = v
        }
      }
    return a
  }
  water(k, out = this.out) {
    out.wet = out.ax = out.az = out.ay = out.top = 0
    if (k.leap?.fly || (!this.lost(k) && !(k.side > 500))) return out
    const { d, run } = this.spot(k)
    const t = this.at.r?.d.rush ? this.at.r : null
    if (run < 0 || (run > 640 && !t) || k.y - 0.32 > (run < 170 ? SEA : SEA + 22)) return out
    out.wet = 1
    const air = k.air || 0,
      { m, x, way: on, a, half } = this.flow(k),
      arm = t ? 0 : this.arm(d),
      low = clamp(1 - (air - lerp(1.5, 6, t ? 1 : arm)) / lerp(2.5, 5, t ? 1 : arm)),
      e = Math.abs(x - m) / half
    const flow = ease(1.5 - e) * low * ease((run - 74) / 40) // 1 in the middle of the stream, 0 at one and a half times its width
    const up = ease((air - LIFTS.low) / 1.6) * ease((LIFTS.high + 5 - air) / 3) * (k.wet ? 1 : 0)
    const core = (1 / (1 + (e / FLOW.core) ** 2)) * low * ease((run - 74) / 40)
    // Where a way of its own leaves the ridge or comes back, the current parts, and beside it the water does not stand
    const slack = lerp(FLOW.slack, arm ? this.draw * ease((x - m - 1) / 3) : 0, arm)
    if (t) {
      const v = along(t.d.rush, this.at.u / t.long)
      out.top = lerp(Math.min(v, FLOW.edge), v, ease((1.15 - e) / 0.7)) * low
    } else
      out.top =
        Math.max(
          (this.at.r || d > JOIN + 80 ? (this.theirs ? FLOW.rival : FLOW.least) : FLOW.easy) * low,
          slack * low + (FLOW.top - slack) * core
        ) *
          ease((run - 74) / 40) +
        LIFTS.top * up
    // It carries a kart along, and holds it a little: towards the middle of the stream
    // In a slit the water between kart and wall damps every move across it. A rival's nose may point elsewhere after a knock: what counts is how he really moves
    const slit = t
      ? clamp((SLIT.half[0] - t.half(clamp(this.at.u, 0, t.long))) / (SLIT.half[0] - SLIT.half[1])) *
        clamp((SLIT.v[0] - k.speed) / (SLIT.v[0] - SLIT.v[1]))
      : 0
    const stem = t && k.speed < STEM ? (STEM - k.speed) * 3 : 0 // who blocks a narrow way has the whole sea behind him: nobody stands there
    const push = (t ? along(t.d.rush, this.at.u / t.long, 2) : FLOW.push) * core + LIFTS.push * up + stem,
      way = a + angle(on - a) * flow,
      hold = clamp((m - x) / half, -1, 1) * 9 * flow * (1 - arm)
    const set = t ? along(t.d.rush, this.at.u / t.long, 3) * low : 0,
      side =
        hold +
        set -
        (slit
          ? SLIT.calm *
            slit *
            (k.travel === undefined
              ? k.vx * Math.cos(a) + k.vz * Math.sin(a)
              : k.speed * Math.sin(k.travel - a))
          : 0) // set: how it sweeps across the way
    out.ax = push * Math.sin(way) + side * Math.cos(a)
    out.az = -push * Math.cos(way) + side * Math.sin(a)
    for (const [s, o, l] of VENTS)
      if (d >= s && d <= s + l && Math.abs(this.at.x - o) < LIFTS.half && air < LIFTS.high) out.ay = LIFTS.up
    return out
  }
  // The same for a rival: he does not feel the edge of the stream in his hands as a driver does, so on the ridge beside it he loses less, by level. That keeps both ways equally long for him
  swim(k, n) {
    this.theirs = true
    const W = this.water(k)
    this.theirs = false
    if (W.wet && W.top < 0 && this.at.run > 110 && !this.at.r?.d.rush) W.top *= 1 - HELP[n]
    if (W.wet && !this.lost(k) && this.at.run > 40) W.top -= HOLD[n]
    return W
  }
  // The end of the road: every kart that comes over it just falls, with the slope of the last metres. The lip of the crack is an edge like any other, see physics.js
  edge(old, k) {
    if (!this.lost(k) || k.side > 500 || k.s <= old) return false
    const L = this.c.len,
      d = wrap(k.s, L)
    const o = wrap(old, L)
    return d >= LIP - 3 && d < LIP + 30 && (o < LIP - 3 || (o < LIP && !(k.air > 0) && !(k.fly > 0)))
  } // the second: who came down again just before the lip
  // On the ramp of the crack, or just over its lip: his wheels hold him down to the edge
  lipped(k) {
    if (!(k.side > 500) || k.leap) return false
    const { run, r } = this.spot(k)
    return !!r.d.deep && run > -50 && run < 12
  }
  steep() {
    return (TIP * 1.7) / (LIP - FROM)
  }
  // The fork at the mouth of the crack, on lap 2: the driver's own hands decide, and the ground helps them, up to GUIDE.turn radians in a second. How much, for this tick.
  // In: who already drives as the slit itself runs, and would only just hit its far end. Out: who runs wide over the edge of the road with too much speed and steers back, the raised rim leans him back
  // (cracks on Europa have such rims on both sides). Who holds the road is never turned (drawn.mjs). For any kart that is steered by a driver; a rival's own line leads him
  guide(k, dt, steer = 0) {
    const r = this.sea,
      G = GUIDE
    if (!r || r.d.shut || this.lost(k) || k.leap || k.speed < 12) return 0
    const d = wrap(k.s, this.c.len)
    if (d < G.out || d > G.to) return 0
    const on = k.side > 500
    if (on && laneOf(k.side) !== r.k) return 0
    const u = r.metre(k.s),
      more = angle(r.mix(r.A, u) - (k.travel ?? k.a)),
      over = (on ? across(k.side) : k.side - r.mix(r.W, u)) - r.half(u)
    if (steer > 0.1 && more < -0.05 && over > -6 && (on || k.side < 1.5 - this.c.road.half(d)))
      return G.turn * clamp((-0.05 - more) / 0.1) * dt
    if (on || d < G.from || more < G.lean[0] || over <= -G.in || over > G.reach - G.in) return 0
    return (
      -G.turn * clamp((more - G.lean[0]) / (G.lean[1] - G.lean[0])) * Math.min(1, (over + G.in) / 1.5) * dt
    )
  }
  // Up and down in water: a kart is light in it and never sinks fast. For a kart that is off the ground
  sink(k, g, dt, w) {
    const air = k.air || 0,
      hold = w.ay ? 0 : 0.35 * ease((air - LIFTS.low) / 2) * ease((LIFTS.high + 4 - air) / 4)
    k.vy += (w.ay - g * (0.9 - hold) - k.vy * Math.abs(k.vy) * 0.04 - k.vy * 0.15) * dt
    k.vy = Math.min(k.vy, LIFTS.fast, Math.max(0, (LIFTS.high - air) * 2))
  }
  // Where a rival drives: with the stream, and some of them over the vents
  aim(k, s, o) {
    const L = this.c.len,
      r = k.side > 500 ? this.c.road.routes.strip(k.side) : null,
      u = r ? r.metre(s) : 0,
      d = r ? r.mix(r.M, u) : wrap(s, L)
    if (r ? !r.d.deep || u < r.d.lip + 100 || u > r.d.lift : !this.lost(k) || d < LIP || d > END) return
    const at = (b) => {
      // b metres on, across the road he is on
      if (!r) return stream(d + b)
      const w = u + b,
        e = r.half(w) - 1.9
      return clamp(Shelf.current(r, w), -e, e) + k.side - across(k.side)
    }
    let a = at(-3),
      x = at(0),
      b = at(3)
    // Who wants to go through the eye or between the smokers leaves the stream in time, and from its beginning on that way leads him
    const t = k.way ? this.c.road.routes.list[k.way - 1] : null
    if (t?.d.rush && r) {
      if (d > t.from - 2) return
      const X = t.W0 + k.side - across(k.side),
        w = (e) => ease((d + e - t.from + 34) / 32)
      a = lerp(a, X, w(-3))
      x = lerp(x, X, w(0))
      b = lerp(b, X, w(3))
    }
    o.d = x
    o.m = (b - a) / 6
    o.k += (b - 2 * x + a) / 9
  }
  // Called for every kart after it has moved: seconds of boost from what it touched
  // Between the lip and the water a kart falls as anything falls on Europa: slowly. Everything beside it falls the same way
  falls(k) {
    if (k.wet || k.leap || (!this.lost(k) && !(k.side > 500))) return false
    const { run } = this.spot(k)
    return run > -4 && run < 184
  }
  hides(k) {
    return !!k.wet || this.falls(k)
  } // the ice is over him: no lightning, no radiation
  // A rock in the water: turned into the way of the current, and towards its middle like everything in it. Thrown against it, it goes on as thrown
  carry(e, dt) {
    if (!(e.side > 500 ? this.c.road.routes.strip(e.side).d.deep : this.sunk && this.under(e.s))) return
    const f = this.flow(e)
    if (Math.cos(e.a - f.way) < 0.3) return
    e.a += angle(f.way + clamp((f.m - f.x) / 12, -0.3, 0.3) - e.a) * Math.min(1, 5 * dt)
  }
  pull(k, g) {
    return this.falls(k) ? REAL : g
  }
  // Who is in the water over the ridge: the strip of the ocean takes him, also when he fell from the road above (routes.js)
  takes(k) {
    return this.lost(k) && !!k.wet && !k.leap
  }
  // How still it gets in the fall: the race stays above. 0 in the moment of the splash
  calm(k) {
    return this.falls(k) && k.air > 1 ? ease((this.at.run - 3) / 26) : 0
  }
  // How still it is round a kart that the geyser has thrown out: nothing carries sound up there. 1 from the rim until the wheels touch
  hush(k) {
    return k?.leap?.fly && k.leap.t < SHORT ? ease((k.leap.t - this.way.rim + 3) / 6) : 0
  }
  // In the fall the jets steer harder than over a ramp
  agile(k) {
    return this.falls(k) ? ENTRY.agile : 0.59
  }
}

// ------------------------------------------------------------ the geyser
// Its flight has its own coordinates (t, q) like the deck on Io: metres along the path and metres to the right of it, each with the s it stands for.
// One chimney, two ways on: a kart on its own last lap is thrown over the last bends to the line, t from 0. Any other comes down on the road just behind, t from SHORT
export const SHORT = 1000
const LAND = [1764, 1772],
  DONE = 1782,
  NEAR = [1528, 1534],
  OVER = 1546,
  HALF = 5.6 // NEAR: where the short throw comes down
const HIGH = 23,
  LOW = 4.4 // metres above the rim
export const FLOOR = 40,
  TOPS = 50,
  SLOW = 29,
  CALM = 34 // m/s in the flight: the long one, and the short throw. On lap 2 the column sets the speed, not the kart: at 42 a faultless dive won 3.2 s against the road (fair.sh)
export class Geyser {
  // The middle line, a point every metre: up the chimney along the strip, then in one curve to metre `land` of the road, and along it to `end`
  static path(c, land = LAND[0], end = DONE) {
    const r = c.road.routes.list.find((r) => r.d.deep),
      P = []
    for (let u = r.d.lift; u < r.long; u++) {
      const p = r.point(u, 0, {})
      P.push({ x: p.x, z: p.z, a: p.a })
    }
    const rim = P.length - 1,
      a = P[rim],
      e = c.at(land),
      l = Math.hypot(e.x - a.x, e.z - a.z) * 0.37
    const X = [a.x, a.x + Math.sin(a.a) * l, e.x - Math.sin(e.a) * l, e.x],
      Z = [a.z, a.z - Math.cos(a.a) * l, e.z + Math.cos(e.a) * l, e.z],
      at = (V, u) =>
        V[0] * (1 - u) ** 3 + 3 * V[1] * u * (1 - u) ** 2 + 3 * V[2] * u * u * (1 - u) + V[3] * u ** 3
    let px = a.x,
      pz = a.z,
      run = 0
    for (let i = 1; i <= 1200; i++) {
      const u = i / 1200,
        x = at(X, u),
        z = at(Z, u),
        d = Math.hypot(x - px, z - pz)
      run += d
      if (run >= 1) {
        run -= 1
        const f = 1 - run / d
        P.push({ x: lerp(px, x, f), z: lerp(pz, z, f), a: Math.atan2(x - px, -(z - pz)) })
      }
      px = x
      pz = z
    }
    P.touch = P.length - 1
    P.rim = rim
    for (let s = land + 1 - run; s <= end; s++) {
      const p = c.at(s)
      P.push({ x: p.x, z: p.z, a: p.a })
    }
    // The s of every metre grows evenly: the standings follow no leaps
    P.forEach((p, i) => (p.s = i <= P.touch ? lerp(LIFT, land, i / P.touch) : land + i - P.touch))
    return P
  }
  constructor(c, shelf) {
    this.c = c
    this.shelf = shelf
    const U = c.under,
      P = (this.P = U.path ??= Geyser.path(c)),
      Q = (this.Q = U.near ??= Geyser.path(c, NEAR[0], OVER))
    this.touch = P.touch
    this.last = P.length - 1
    this.rim = P.rim
    this.lip = 2
    this.half = HALF
    this.up = false
    this.any = true
    this.on = this.shut = false // the words of Io's lava: nobody is hunted, dodges or is sent round here
    this.near = SHORT + Q.touch
    this.end = SHORT + Q.length - 1
  }
  line(t) {
    return t >= SHORT ? this.Q : this.P
  }
  goal(t) {
    return t >= SHORT ? this.near : this.touch
  } // where it comes down
  stop(t) {
    return t >= SHORT ? this.end : this.last
  }
  up_(t) {
    return (t >= SHORT ? t - SHORT : t) - this.line(t).rim
  } // metres past the rim of its hole
  at(t, q = 0) {
    const P = this.line(t),
      v = t >= SHORT ? t - SHORT : t,
      i = clamp(Math.floor(v), 0, P.length - 2),
      u = clamp(v - i),
      A = P[i],
      B = P[i + 1],
      a = A.a + angle(B.a - A.a) * u
    return {
      x: lerp(A.x, B.x, u) + q * Math.cos(a),
      z: lerp(A.z, B.z, u) + q * Math.sin(a),
      a,
      s: lerp(A.s, B.s, u),
    }
  }
  // The nearest point of the path of `from` between from and from+far
  find(x, z, from, far) {
    const P = this.line(from),
      b = P === this.Q ? SHORT : 0,
      i0 = Math.max(0, Math.floor(from - b)),
      i1 = Math.min(P.length - 1, i0 + far)
    let best = 1e18,
      k = i0
    for (let i = i0; i <= i1; i++) {
      const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2
      if (d < best) {
        best = d
        k = i
      }
    }
    const p = P[k],
      dx = x - p.x,
      dz = z - p.z
    return {
      t: b + clamp(k + dx * Math.sin(p.a) - dz * Math.cos(p.a), 0, P.length - 1),
      q: dx * Math.cos(p.a) + dz * Math.sin(p.a),
    }
  }
  follow(k, L) {
    if (k.leap) {
      const b = k.leap.t >= SHORT ? SHORT : 0,
        f = this.find(k.x, k.z, Math.max(b, k.leap.t - 5), 12)
      k.leap.t = Math.max(k.leap.t, f.t)
      k.leap.q = f.q
      if (f.t >= this.stop(f.t) - 0.5) k.leap = null
    } else if (
      (k.wet && k.y < -30) ||
      k.side > 500 ||
      (this.shelf.lost(k) &&
        (k.air > 0 || k.fly > 0) &&
        wrap(k.s, L) >= LIFT &&
        k.y < this.c.land(k.x, k.z) - 0.4)
    ) {
      // the last: the shelf went under him just here, the column takes him while he falls
      const o = this.shelf.spot(k)
      if (o.r && !o.r.d.deep) return null
      if (o.d >= LIFT && o.d < (k.wet || k.side > 500 ? HOLE.s : END + 30)) {
        const f = (k.leap = {
          ...this.find(k.x, k.z, k.lap >= this.shelf.laps ? 0 : SHORT, this.rim + 4),
          fly: null,
          base: Math.floor(k.s / L) * L,
          from: 0,
          far: 0,
        })
        f.from = f.t
        f.far = Math.max(0, Math.abs(f.q) - this.room(f.t))
      }
    }
    return k.leap
  }
  // Where a ghost was in the flight, from s, side and height on its tape: there side is q, metres right of the flight's middle, as on Io's deck. Null: it was on the road
  // On the last lap everybody flies here. Before that only who has just been seen deep in the chimney: a tape is read in its order
  replay(s, q, y = 0) {
    const L = this.c.len,
      lap = Math.floor(s / L),
      last = lap >= (this.shelf.laps ?? 3) - 1,
      P = last ? this.P : this.Q,
      d = s - lap * L
    if (lap <= 0) this.risen = -1
    if (d < P[0].s || d > P[P.length - 1].s) return null
    if (!last) {
      if (y < -8) this.risen = lap
      if (this.risen !== lap) return null
    }
    let i = 0
    while (i < P.length - 2 && P[i + 1].s < d) i++
    return this.at((last ? 0 : SHORT) + i + (d - P[i].s) / (P[i + 1].s - P[i].s), q)
  }
  aim(k, ahead) {
    return k.leap ? this.at(Math.min(this.stop(k.leap.t), k.leap.t + ahead)) : null
  }
  room(t, f) {
    return (
      lerp(13.4, HALF, ease((t >= SHORT ? t - SHORT : t) / 28)) +
      (f?.far ? f.far * (1 - ease((t - f.from) / 34)) : 0)
    )
  } // how far beside its middle one can be: as wide as the water where it begins, then as its chimney
  wall(k) {
    const f = k.leap
    if (!f) return null
    const w = (this.hit ||= {}),
      most = this.room(f.t, f),
      over = Math.abs(f.q) - most
    if (over <= 0) return null
    const q = Math.sign(f.q) * (most - 0.1)
    return Object.assign(w, {
      over: over * Math.sign(f.q),
      back: q,
      turn: 0,
      guide: true,
      at: this.at(f.t, q),
    })
  }
  free() {
    return true
  } // no barrier here holds anybody back
  sides() {
    return null
  }
  landing(v, t) {
    return t >= SHORT
      ? Math.round(this.near + clamp((v - SLOW) / (CALM - SLOW)) * (NEAR[1] - NEAR[0]))
      : Math.round(this.touch + clamp((v - FLOOR) / (TOPS - FLOOR)) * (LAND[1] - LAND[0]))
  }
  deck() {
    return -1e9
  }
  // What lies under a kart in the flight: in the chimney the ridge, outside the ground
  bed(f, x, z) {
    return this.up_(f.t) < 2 ? this.c.bed(x, z) - DEEP : this.c.ground(x, z)
  }
  // The column takes a kart as it comes, wherever it is, and throws it out of the crust with the same swing every time.
  launch(k) {
    const t0 = k.leap.t,
      near = t0 >= SHORT,
      v = near ? clamp(k.speed, SLOW, CALM) : clamp(k.speed, FLOOR, TOPS),
      to = this.landing(v, t0),
      run = to - t0,
      p = this.at(to),
      y0 = k.y - 0.32,
      P = this.line(t0),
      t1 = P.rim + (near ? SHORT : 0),
      q = this.at(t1)
    const c = clamp((t1 - t0) / run, 0.02, 0.9),
      b = 1 - c,
      rim = this.c.land(q.x, q.z) + 1,
      y1 = this.c.ground(p.x, p.z),
      G = (4 * (near ? LOW : HIGH)) / b / b,
      V = G * b + (y1 - rim) / b
    k.leap.fly = {
      run,
      t0,
      y0,
      rim,
      G,
      V,
      c,
      v,
      rate: near ? Math.min(14, Math.abs(k.speed - v) / 0.5) : 0,
      time: run / v,
    }
    return near ? k.speed : v
  }
  // In the short throw the kart takes on the speed of the column over half a second and more, never more than 14 m/s in a second, while it is lifted: nobody feels a brake
  settle(f, v, dt) {
    const o = f.fly,
      d = (o.rate || 0) * dt
    return !o.rate ? v : v > o.v ? Math.max(o.v, v - d) : Math.min(o.v, v + d)
  }
  rising(f) {
    return !!f.fly && (f.t - f.fly.t0) / f.fly.run < f.fly.c + 0.1
  }
  height(f) {
    const o = f.fly,
      u = (f.t - o.t0) / o.run
    if (u >= o.c) {
      const w = u - o.c
      return o.rim + o.V * w - o.G * w * w
    }
    const w = u / o.c,
      H = o.rim - o.y0,
      m = o.V * o.c
    return o.y0 + H * w * w * (3 - 2 * w) + 1.1 * H * w * (1 - w) ** 2 + m * w * w * (w - 1)
  }
  climb(f, v) {
    const e = 0.5,
      a = this.height({ t: f.t - e, fly: f.fly }),
      b = this.height({ t: f.t + e, fly: f.fly })
    return ((b - a) / (2 * e)) * v
  }
  // What only the lap on Io needs
  threats(s, v, out) {
    out.length = 0
    return out
  }
  struck() {
    return null
  }
  burns() {
    return false
  }
  atTurn() {
    return false
  }
}
