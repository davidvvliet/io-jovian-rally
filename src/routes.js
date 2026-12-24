// More than one way round: routes beside, over and under the main road. Pure numbers, no rendering.
//
// Every route is a strip of its own in the plane, with its own middle line, heights, width and edges. A kart is on exactly one road at a time.
// Which one is written in its side:   side = 1000*k + metres right of the middle of route k,   k from 1. Below 500 it is the main road, as ever.
// So (s, side) still says all: places, ghosts, power-ups on the road and slipstream need to know nothing about routes, and what lies on the main
// road under a bridge is a thousand metres away from a kart on the bridge.
//
// WHAT RENDERERS READ: course.road.routes, null on a course without any
//   .list[i]                    a strip r. r.k its number, r.id, r.kind 'normal' | 'risky' | 'master' | 'catch', r.d what its author wrote
//     r.from, r.to              metres of the lap where it begins and ends. r.long: its own length in metres, u runs from 0 to r.long
//     r.point(u,q,out)          {x,y,z,a}: the surface u metres along it and q metres right of its middle, a its heading. y as in course.ground, without the .32 of a kart
//     r.half(u)                 half the width of its surface there
//     r.wall(u,q)               true: a wall stands on that side (q<0 left, q>0 right), false: open edge
//     r.hole(u)                 true: no ground there, he has to leap
//     r.roofed(u)               true: a tunnel, the land goes on over it. Where a strip lies lower than the land and has no roof, the land counts as cut away
//     r.own(u)                  0: it lies exactly on the land. 1: a floor of its own
//     r.begins, r.ends          the strip it begins and ends on, null for the main road. r.gates: its mouths there, [{end,side,road,u0,u1,h0,h1}], h0 to h1 in metres of that strip
//     r.doors                   the same seen from that strip: [{r,q,u0,u1,out}], its wall is open there on side q
//     r.ceil(u)                 metres from its floor to the ceiling of its tunnel, Infinity: up to the land
//     r.mouths                  [{end:'in'|'out',side:-1|1,s0,s1,u0,u1}]: between s0 and s1 of the lap the edge of the main road on that side is open for this route, and so is
//                               the inner wall of the route between u0 and u1. No barrier, kerb, prop or sign may stand there
//     r.free                    [{q,u0,u1}]: on that side (-1 left, 1 right) nothing stands between it and the main road from u0 to u1, and the ground between both is paved.
//                               Always inside a mouth: the island begins where this ends. r.wall() already says so
//     r.apron(u,q)              metres that its ground goes on beyond its edge on side q: in a mouth up to the tarmac of the main road, paved. Then it narrows to 0 along the
//                               tip of the island: a soft bank stands there and leads into the route
//     r.slope(u,q)              metres beyond that up to the foot of a raised route with an open edge: loose ground that falls towards this one. Whoever drops off up there slides down it
//     r.soft                    true: its walls are banks of loose ground. They turn a kart and cost him little. false: rock or steel
//     r.pads                    [{u,q,s,x}]: launch strips on it, like course.pads. s, x work in course.at(s,x)
//     r.open(t)                 may he turn in at race time t? Whoever is on it already drives it to its end, and for 2 s more it takes who was already on his way to it
//   road.routes.cap(s,q)        metres from the middle at which a kart low on the ground is turned away by the rock under a raised route, q -1 left, 1 right. 1e9: nowhere. A soft bank belongs there.
//                               Before a route that begins with a leap it is a slant that leads past the front
//   road.limit(s,side) of the main road moves out by itself wherever somebody can fall from a route, so barriers that follow it are right
//
// WHAT AN AUTHOR WRITES (routebook.js), per course a list of
//   {id,kind,from,to,
//    up:4.2                     for a leap onto it: how much higher the take-off stands than the land, on ground that moves
//    ready:(t,course,kart)=>true   for rivals: will the way in be possible at time t?
//    path:[[x,z,y],{s,x,y},...]  points of the middle line: in the plane, or as metres of the lap and metres right of the main road's middle. y: metres above the land.
//                               0 or nothing at two neighbours: it lies on the land between them. Otherwise a smooth floor of its own.
//    width:8                    of the whole surface, or widths:[[share of its length, metres],...]
//    flare:2                    metres that each side of its mouth is wider
//    shift:[[872,2]]            the strip of the main road near s 872 moves to 2 m right of its middle, so that whoever comes from the route finds it too
//    begin:'tube', end:'tube'   it leaves the route `tube` and comes back to it. Without begin or end: the main road, as ever. One level deep: a route that others begin or end on begins and
//                               ends on the main road itself. from and to are not needed at such an end
//    path: {in:'tube',s:640,x:3,y:0}  a point of the route `tube` at metre s of the lap (or u of its own metres), x metres right of its middle, y metres above its surface
//    abs:1                      heights in [x,z,y] are heights on the map's own scale and not above the land. {s,x,h} is one as well, always
//    bridge:true                one can drive under it. Otherwise it stands on rock down to the ground, except where it crosses the main road
//    soft:true                  banks instead of walls (so by itself for 'normal' and 'catch')
//    walls:['wall','open']      left and right. Or a list of [from share, to share] that are open
//    gap:[[x,z],[x,z]]          no ground from here to there, or a list of such pairs. Or gaps:[[share,share],...]
//    roof:[[share,share,height],...]  a tunnel. height: metres from its floor to its ceiling, for camera, hops and leaps. Without it: up to the land. A route from tunnel to tunnel has one by itself.
//                               Who falls in a tunnel falls onto the next roofed strip below him, so a gap in there needs a floor of kind 'catch' under it
//    pads:[[share,q],...]       launch strips, q metres right of its middle
//    dark:u=>seconds            where lava runs over a way once it is shut: when it reaches metre u. A launch strip there goes out then
//    sky:[share,share]          a long flight that the driver steers (flight.js): over the first share the road ends in a lip and throws whoever leaves it, behind the second it goes on.
//                               The author adds  lands:true  to every strip one may come down on (highest first, no `lap` needed unless it has metres of its own),
//                               goal:[share, metres from its middle, how brave, level]  to those that rivals aim at, and with  laid(strip)  for metres of his own also `lap`, or they are made anew
//    haul                       a function of the share: a rail that holds a kart between this speed and 7 m/s more. 0: no rail here
//    high                       m over its ground up to which its banks hold a kart, 1.6 without it. For houses and tall hedges, where flying over them would be a short cut
//    front                      1: behind his gap stands a house, no bridge. Who comes in lower than the edge belongs to the floor for the fallen at once, and the wall of that floor is the front of the house
//    bend                       1: right behind his gap comes a bend. Whoever clears it gets no boost for it. Rivals let go of theirs when they are down and take off so that they point into the bend
//    taste                      how much rivals like it, as a factor on what their level does with its kind (TASTE in ways.js), or four factors, Rookie to Expert. Left out: 1
//    laid(strip)                called when the strip is laid out: the last word on its heights and grounds
//    enter:'lane'|'leap'|'drop', leave: the same words
//    via:[[s,side,slack],...]   for rivals: points of the main road on the way to a leap, the last one is where he takes off. slack: metres it may be off (.5)
//    pace, hold, drag, ice, carry  numbers, or functions of (share, metres from its middle, race time, speed).
//                               DRAG IS A RATE PER SECOND, NOT M/S2: it takes v*drag off the speed each second. A floor that brakes with a steady 12 m/s2 is drag:(u,q,t,v)=>12/Math.max(6,v), and drag:.3 brakes with 11 m/s2 at 38 m/s and with 3 at 10.
//                               Whatever stands here, a floor never takes more than BITE m/s2 (the brake pedal: 30), for karts and rivals: more feels like a wall, and nobody can steer in it
//    opens:(t,course,lap)=>true at race time t, in the leader's lap (0, 1, 2). A shut route only shuts its way in, the main road's barrier stands there then
//    rise:(share,q,t)=>metres   on top of its heights, for ground that moves
//    shade:[[share,share,how much],...]   shelter from radiation
//    sea:{water(k,out),sink(k,g,dt,w),...}  water on this route, a law like shelf.js has one, asked per kart: road.routes.sea(k).water(k,out). It may use the kart's x, y, z, s, side and the race time, nothing else
//    lap:(x,z)=>s               metres of the lap across the inside of a bend, the same for all strips that lie over and beside each other there. Without it they run evenly from end to end
//    fill:1                     a floor for the fallen goes on beyond its edge up to the main road's limit, on the side where that lies
//    bank:1                     how strongly bends are banked where the floor is its own}
import { CatmullRomCurve3, Vector3 } from 'three'
import { clamp, lerp, TAU } from './mesh.js'
import { BOOK } from './routebook.js'

export const LANE = 1000
const H = 2 // metres between two nodes
export const STEP = 0.5 // m: a floor that much higher is another floor, not a bump
const KART = 1.65 // half a kart, straight ahead
const FEET = 0.32 // from the ground to the middle of a kart
const CATCH = 8,
  WIDEST = 45,
  LEAD = 0.36 // ground beside an open edge, the farthest the main road may reach, and how fast it widens and narrows (metres per metre)
const SURE = 0.6 // m: so much farther in he has to be to change onto a route than to stay on it, so nobody changes back and forth along a border
const BITE = 26 // m/s2: the most that a floor takes off anybody's speed
const DEEP = 15 // m: what lies that far below a raised way is another world, its rock does not reach down there
const AWAY = 12 // m beyond his own ground: from there the nearest metre of the main road is looked for further off
const STAY = 2.4 // the same for who has just turned into a normal route: only who clearly steers back out leaves it again
const SHOVE = 0.4,
  FRONT = 30,
  SLANT = 0.3 // m the rock under a route sets a kart over in one tick. The slant before a front: its length and its slope
const GIVE = 0.14,
  SLIP = 0.05 // m a soft bank sets a kart over in one tick, and a slope
// m/s upwards of a hop where the road rises at `rise` m/s under a kart with speed v. On the flat 3.73. At a steep edge at least 1.5 more than who only rolls over it: hopping never carries less far than not hopping
export const jets = (rise, v) =>
  Math.max(3.73 + clamp(rise, -2.1, 2.1), Math.min(rise + 1.5, 0.3 * Math.max(8, v)))
const UNDER = 0.8 // m below the edge of a gap from which on he has fallen
const HIGH = 1.6 // m over a route at which a kart from the main road does not belong to it yet. A hop is 1.1 m high
const ISLAND = 5.5,
  EASY = 8 // m between tarmac and route from which on something may stand there. EASY: the same for a normal one, whose way in forgives more
const PORTAL = 9 // m before and after a tunnel where nobody hops over its wall
const LATE = 2 // s after it shuts that a way in still takes who was on his way to it, about 75 m
const LEAST = 6 // m along the lap that nobody may win or lose by changing roads
const RIM = 0.78 // height of a route's walls: a kart that flies higher is only guided back
export const laneOf = (side) => (side > 500 ? Math.round(side / LANE) : 0)
// Metres from the middle of whatever road he is on
export const across = (side) => (side > 500 ? side - LANE * Math.round(side / LANE) : side)
const near = (d, l) => d - l * Math.round(d / l),
  angle = (a) => a - TAU * Math.round(a / TAU),
  ease = (x) => {
    x = clamp(x)
    return x * x * (3 - 2 * x)
  }
const value = (v, share, q, t, speed) => (typeof v === 'function' ? v(share, q, t, speed) : v)

export class Strip {
  constructor(c, d, k, host) {
    this.begins = d.begin ? host(d.begin) : null
    this.ends = d.end ? host(d.end) : null
    this.doors = []
    this.gates = []
    this.c = c
    this.d = d
    this.k = k
    this.id = d.id
    this.kind = d.kind
    this.u = this.q = this.gap = 0
    this.time = 0
    const L = c.len,
      pts = d.path.map((p) => {
        if (p.in) {
          const h = host(p.in),
            w = h.point(p.u ?? h.metre(p.s), p.x || 0, {})
          return { x: w.x, z: w.z, top: w.y + (p.y || 0) }
        }
        if (Array.isArray(p))
          return d.abs && p[2] !== undefined
            ? { x: p[0], z: p[1], top: p[2] }
            : { x: p[0], z: p[1], y: p[2] || 0 }
        const w = c.at(p.s, p.x || 0)
        return { x: w.x, z: w.z, y: p.y || 0, top: p.h }
      })
    const m = pts.length,
      curve = new CatmullRomCurve3(
        pts.map((p) => new Vector3(p.x, 0, p.z)),
        false,
        'centripetal'
      ),
      fine = 60,
      D = curve.getLengths((m - 1) * fine)
    curve.arcLengthDivisions = (m - 1) * fine
    const long = (this.long = D.at(-1)),
      N = (this.n = Math.round(long / H) + 1),
      h = (this.h = long / (N - 1)),
      f = () => new Float64Array(N)
    this.X = f()
    this.Z = f()
    this.A = f()
    this.K = f()
    this.Y = f()
    this.B = f()
    this.O = f()
    this.W = f()
    this.M = f()
    this.E = f()
    this.S = f()
    this.F = f()
    this.P = f()
    const at = pts.map((_, j) => D[j * fine]) // metres along it of every point
    for (let i = 0; i < N; i++) {
      const p = curve.getPointAt(i / (N - 1))
      this.X[i] = p.x
      this.Z[i] = p.z
    }
    for (let i = 0; i < N; i++) {
      const a = Math.max(0, i - 1),
        b = Math.min(N - 1, i + 1)
      this.A[i] = Math.atan2(this.X[b] - this.X[a], -(this.Z[b] - this.Z[a]))
    }
    for (let i = 1; i < N; i++) this.A[i] = this.A[i - 1] + angle(this.A[i] - this.A[i - 1])
    for (let i = 0; i < N; i++) {
      const a = Math.max(0, i - 2),
        b = Math.min(N - 1, i + 2)
      this.K[i] = (this.A[b] - this.A[a]) / ((b - a) * h)
    }
    const xs = [...this.X],
      zs = [...this.Z]
    // Where the ground is missing
    const share = (p) => {
      let best = 1e9,
        u = 0
      for (let i = 0; i < N; i++) {
        const e = (xs[i] - p[0]) ** 2 + (zs[i] - p[1]) ** 2
        if (e < best) {
          best = e
          u = i * h
        }
      }
      return u
    }
    this.gaps = (d.gaps ?? (Array.isArray(d.sky) ? [d.sky] : [])).map((g) => [g[0] * long, g[1] * long])
    for (const g of d.gap?.[0]?.[0]?.length ? d.gap : d.gap ? [d.gap] : [])
      this.gaps.push([share(g[0]), share(g[1])])
    // The road it begins on (g=1) or ends on (g=-1) at node i: .u and .q there. null: the main road
    const base = (g, i) => (g > 0 ? this.begins : this.ends)?.find(this.X[i], this.Z[i]) ?? null,
      h0 = base(1, 0),
      m0 = h0 ? h0.mix(h0.M, h0.u) : d.from,
      dark0 = h0?.roofed(h0.u),
      high0 = h0?.ceil(h0.u),
      h1 = base(-1, N - 1),
      m1 = h1 ? h1.mix(h1.M, h1.u) : d.to,
      dark = dark0 && h1?.roofed(h1.u)
    this.roof = (d.roof ?? (dark ? [[-1, 2, Math.min(high0, h1.ceil(h1.u))]] : [])).map((g) => [
      g[0] * long,
      g[1] * long,
      g[2] ?? Infinity,
    ])
    this.cover = (d.shade ?? (dark ? [[-1, 2]] : [])).map((g) => [g[0] * long, g[1] * long, g[2] ?? 1])
    // (all shares are of the whole path, also of a route that is cut short below)
    this.shut = (d.walls ?? ['wall', 'wall']).map((w) =>
      w === 'open'
        ? [[0, long + 1]]
        : Array.isArray(w)
          ? w.map((g) => [g[0] * long, g[1] * long + (g[1] >= 1 ? 1 : 0)])
          : []
    )
    const wide = d.widths ?? [[0, d.width ?? 8]]
    for (let i = 0; i < N; i++) {
      const x = i / (N - 1)
      let j = 0
      while (j < wide.length && wide[j][0] <= x) j++
      const a = wide[Math.max(0, j - 1)],
        b = wide[Math.min(wide.length - 1, j)]
      this.E[i] = lerp(a[1], b[1], a === b ? 0 : ease((x - a[0]) / (b[0] - a[0]))) / 2
    }
    const room = Math.max(14, ...wide.map((w) => w[1] / 2 + 2))
    this.box = [
      Math.min(...xs) - room,
      Math.max(...xs) + room,
      Math.min(...zs) - room,
      Math.max(...zs) + room,
    ]
    // Where it is on the main road's scale: the nearest metre of the lap (M) and how far beside it (W)
    const lo = Math.floor((Math.min(m0, m1) - 40) / c.size),
      hi = Math.ceil((Math.max(m0, m1) + 40) / c.size)
    let last = null
    for (let i = 0; i < N; i++) {
      let best = 1e18,
        s = 0
      for (let j = lo; j <= hi; j++) {
        const p = c.nodes[(j + c.count) % c.count],
          e =
            c.dx(p.x - xs[i]) ** 2 +
            (p.z - zs[i]) ** 2 +
            (last === null ? 0 : 0.02 * (j * c.size - last) ** 2)
        if (e < best) {
          best = e
          s = j * c.size
        }
      }
      const p = c.project(xs[i], zs[i], s)
      this.M[i] = last = s + near(p.s - s, L)
      this.W[i] = p.side
    }
    // A route that ends in a drop ends at the edge of the tarmac, not over it
    if (d.leave === 'drop') {
      let e = N - 1
      while (
        e > 4 &&
        (this.ends
          ? Math.abs(base(-1, e).q) - this.ends.half(this.ends.u)
          : Math.abs(this.W[e]) - c.road.half(this.M[e])) <
          this.E[e] - 0.6
      )
        e--
      this.n = e + 1
      this.long = e * h
    }
    // Where a route leaves the main road or comes back in the plane of the road, it lies on it until both are apart
    this.T = f().fill(1)
    const flat = (i, g) => {
      let u = 0
      for (; i >= 0 && i < this.n; i += g) {
        const apart = Math.abs(this.W[i]) - this.E[i] - c.road.limit(this.M[i], this.W[i])
        if (!u && apart < 0.6) this.T[i] = 0
        else {
          u += h
          this.T[i] = Math.min(this.T[i], ease(u / 14))
          if (u > 14) break
        }
      }
    }
    // The same on the strip it begins or ends on. J: how much of its height is that strip's
    this.J = this.begins || this.ends ? f() : null
    const join = (i, g) => {
      let u = 0
      for (; i >= 0 && i < this.n; i += g) {
        const b = base(g, i),
          apart = Math.abs(b.q) - (this.kind === 'catch' ? 0 : this.E[i]) - b.half(b.u)
        if (!u && apart < 0.6) this.J[i] = 1
        else {
          u += h
          this.J[i] = Math.max(this.J[i], 1 - ease(u / 14))
          if (u > 14) break
        }
      }
    }
    if (!d.enter || d.enter === 'lane')
      if (this.begins) join(0, 1)
      else flat(0, 1)
    if (d.leave !== 'drop')
      if (this.ends) join(this.n - 1, -1)
      else flat(this.n - 1, -1)
    // At its mouths a route is wider, so that nobody has to hit it to the half metre
    const flare = (i, g, x) => {
      let u = 0
      for (; i >= 0 && i < this.n; i += g) {
        if (this.T[i] > 0 && !(this.J?.[i] >= 1)) u += h
        this.E[i] += x * (1 - ease((u - 4) / 14))
        if (u > 18) break
      }
    }
    if (!d.enter || d.enter === 'lane') flare(0, 1, d.flare ?? 2)
    if (d.leave !== 'drop') flare(this.n - 1, -1, 1)
    // Never past the far edge of the strip it leaves or comes back to
    if (d.kind !== 'catch')
      for (const g of [1, -1]) {
        const o = g > 0 ? this.begins : this.ends
        if (o)
          for (let i = g > 0 ? 0 : this.n - 1; i >= 0 && i < this.n && this.J[i] > 0; i += g) {
            base(g, i)
            this.E[i] = Math.max(2.5, Math.min(this.E[i], o.half(o.u) + Math.abs(o.q)))
          }
      }
    // Heights: a smooth curve through the points, broken at the edge of a gap
    const lies = (p) => p.top === undefined && !p.y,
      y = pts.map((p) => p.top ?? c.land(p.x, p.z) + p.y),
      torn = (j) =>
        this.gaps.some(
          (g) =>
            (at[j] >= g[0] - 1.5 && at[j + 1] <= g[1] + 1.5) || (g[0] > at[j] - 1.5 && g[1] < at[j + 1] + 1.5)
        )
    const slope = pts.map((_, j) => {
      const l = j > 0 && !torn(j - 1) ? (y[j] - y[j - 1]) / (at[j] - at[j - 1]) : null,
        r = j < m - 1 && !torn(j) ? (y[j + 1] - y[j]) / (at[j + 1] - at[j]) : null
      if (l === null || r === null) return l ?? r ?? 0
      const p = at[j] - at[j - 1],
        q = at[j + 1] - at[j]
      return (l * q + r * p) / (p + q)
    })
    for (let i = 0; i < N; i++) {
      const u = i * h
      let j = 0
      while (j < m - 2 && at[j + 1] < u) j++
      const l = at[j + 1] - at[j],
        x = clamp((u - at[j]) / l),
        a = lies(pts[j]),
        b = lies(pts[j + 1])
      this.O[i] = (a && b ? 0 : a ? ease(x) : b ? 1 - ease(x) : 1) * this.T[i]
      this.Y[i] =
        y[j] * (2 * x ** 3 - 3 * x * x + 1) +
        slope[j] * l * (x ** 3 - 2 * x * x + x) +
        y[j + 1] * (3 * x * x - 2 * x ** 3) +
        slope[j + 1] * l * (x ** 3 - x * x)
      const g = Math.min(N - 1, i + Math.round(20 / h)),
        e = Math.max(0, i - Math.round(20 / h))
      this.B[i] =
        -clamp((this.A[g] - this.A[e]) * 0.223, -0.254, 0.254) *
        (d.bank ?? 1) *
        this.O[i] *
        ease(u / 16) *
        ease((long - u) / 16)
    }
    // s runs with the main road while both are one, and evenly in between
    const one = (i, g) => {
      const o = base(g, i)
      return o
        ? Math.abs(o.q) < o.half(o.u) && this.J[i] > 0.98
        : Math.abs(this.W[i]) < c.road.half(this.M[i]) && this.O[i] < 0.02
    }
    const e = this.n - 1
    let a = 0,
      b = e
    while (a < e - 1 && one(a, 1)) a++
    while (b > a + 1 && one(b, -1)) b--
    if (!this.begins && !one(0, 1)) this.M[0] = d.from
    if (!this.ends && !one(e, -1) && d.leave !== 'drop') this.M[e] = d.to
    const lap = (i, g) => {
        const o = base(g, i)
        return o ? o.s(o.u) : this.M[i]
      },
      sa = lap(a, 1),
      sb = lap(b, -1)
    for (let i = 0; i < N; i++)
      this.S[i] = i <= a ? lap(i, 1) : i >= b ? lap(i, -1) : lerp(sa, sb, (i - a) / (b - a))
    if (d.lap) {
      const l = f()
      for (let i = 0; i < N; i++) {
        const far = Math.min(i - a, b - i) * h
        l[i] = lerp(this.S[i], clamp(d.lap(this.X[i], this.Z[i]), sa, sb), ease(far / 20))
      }
      this.S.set(l)
    }
    for (let i = 1; i < N; i++) this.S[i] = Math.max(this.S[i], this.S[i - 1] + 0.2 * h * (d.lap ? 1 : 0.25))
    this.from = this.S[0]
    this.to = this.S[e]
    this.mid = (this.from + this.to) / 2
    this.reach =
      Math.max(...[...this.M].slice(0, e + 1).map((s) => Math.abs(s - this.mid)), (this.to - this.from) / 2) +
      6
    this.soft = d.soft ?? (d.kind === 'normal' || d.kind === 'catch')
    this.high = d.high ?? HIGH
    this.free = []
    this.L = f()
    this.R = f()
    this.TL = f()
    this.TR = f() // L, R: its apron on the left and on the right. TL, TR: the slope beyond its bank, see talus
    this.slim = Math.max(...[0.3, 0.5, 0.7].map((x) => this.half(x * long))) // half its width away from its flared mouths: as far as a rival lets himself be pushed there
    const beside = this.begins ?? this.ends
    this.hand =
      (beside ? beside.find(this.X[this.n >> 1], this.Z[this.n >> 1]).q : this.W[this.n >> 1]) < 0 ? -1 : 1 // on which side of the main road, or of the strip it belongs to, it runs
    this.W0 = this.begins ? base(1, 0).q : this.W[0]
    this.W1 = this.ends ? base(-1, this.n - 1).q : this.W[this.n - 1] // how far beside its road it begins and ends
    // Its ceiling. Where a low tunnel opens into a high hall it rises over some metres
    this.C = f().fill(Infinity)
    for (let i = 0; i < N; i++)
      for (const g of this.roof) if (i * h > g[0] && i * h < g[1]) this.C[i] = Math.min(this.C[i], g[2])
    for (let i = 1; i < N; i++)
      if (this.C[i] > this.C[i - 1] && this.roofed(i * h))
        this.C[i] = Math.min(this.C[i], this.C[i - 1] + 0.5 * h)
    for (let i = N - 1; i--;)
      if (this.C[i] > this.C[i + 1] && this.roofed(i * h))
        this.C[i] = Math.min(this.C[i], this.C[i + 1] + 0.5 * h)
    this.hits = { over: 0, back: 0, turn: 0, far: 0, guide: false, soft: this.soft, at: { x: 0, z: 0, a: 0 } }
    this.felt = { hold: 1, pace: 1, drag: 0, ice: 0, carry: 0 }
    this.out = { x: 0, y: 0, z: 0, a: 0 }
    for (let i = 0; i < this.n; i++) {
      const u = i * h,
        e = Math.max(0, u - 4),
        g = Math.min(this.long, u + 4),
        y = this.top(u, 0),
        on = !this.hole(u)
      let l = this.top(e, 0),
        r = this.top(g, 0)
      if (on && this.hole(g)) r = 2 * y - l
      else if (on && this.hole(e)) l = 2 * y - r
      this.F[i] = u >= 4 && u <= this.long - 4 ? 2 * y - l - r : 0 // the edge of a gap is no crest
      this.P[i] = (r - l) / (g - e)
    }
    this.pads = (d.pads ?? []).map(([x, q = 0]) => ({ u: x * long, q, s: this.s(x * long), x: LANE * k + q }))
    // laid(strip): the book's last word on heights and grounds, for a floor that no path describes
    this.mouths = []
    d.laid?.(this)
  }
  mix(T, u) {
    const f = clamp(u / this.h, 0, this.n - 1.0001),
      i = f | 0
    return T[i] + (T[i + 1] - T[i]) * (f - i)
  }
  half(u) {
    return this.mix(this.E, u)
  }
  apron(u, q) {
    return this.mix(q < 0 ? this.L : this.R, u)
  }
  slope(u, q) {
    return this.mix(q < 0 ? this.TL : this.TR, u)
  }
  wide(u, q) {
    return this.half(u) + this.apron(u, q)
  } // metres from its middle to where its ground ends on side q
  within(list, u) {
    for (let i = 0; i < list.length; i++) if (u > list[i][0] && u < list[i][1]) return true
    return false
  }
  hole(u) {
    return this.gaps.length > 0 && this.within(this.gaps, u)
  }
  roofed(u) {
    return this.roof.length > 0 && this.within(this.roof, u)
  }
  wall(u, q) {
    return (
      !this.within(this.shut[q < 0 ? 0 : 1], u) &&
      !this.loose(u, q) &&
      !(this.doors.length && this.door(u, q))
    )
  }
  // The way out of its wall on that side, if one is open there: another strip begins or ends
  door(u, q) {
    for (let i = 0; i < this.doors.length; i++) {
      const f = this.doors[i]
      if (q * f.q > 0 && u >= f.u0 && u <= f.u1 && (f.out || this.all.enter(f.r))) return f
    }
    return null
  }
  ceil(u) {
    return this.roofed(u) ? this.C[clamp(Math.round(u / this.h), 0, this.n - 1)] : Infinity
  }
  // The road it begins or ends on, whichever is nearer. null: the main road
  base(u) {
    return u < this.long / 2 ? this.begins : this.ends
  }
  // Height of its surface under (x,z), without forgetting who asked last
  over(x, z) {
    const { u, q } = this
    this.find(x, z)
    const y = this.top(this.u, this.q)
    this.u = u
    this.q = q
    return y
  }
  // Which side of the main road (or of the route it leaves) it lies on, at the end that is nearer to u: a way may leave to the left and come back from the right
  lies(u) {
    return u < this.long / 2 ? this.side0 : this.side1
  }
  loose(u, q) {
    for (let i = 0; i < this.free.length; i++) {
      const f = this.free[i]
      if (q * f.q > 0 && u >= f.u0 && u <= f.u1) return true
    }
    return false
  }
  own(u) {
    return this.mix(this.O, u)
  }
  open(t, lap = this.all?.lap ?? 0) {
    return !this.d.opens || t === undefined || !!this.d.opens(t, this.c, lap)
  }
  heading(u) {
    return this.mix(this.A, u)
  }
  // Height of its surface. Runs on level beyond the ends, over the gaps and outside the edges
  top(u, q) {
    const o = this.mix(this.O, u)
    const e = this.mix(this.E, u)
    let y = o > 0 ? this.mix(this.Y, u) + (q > e ? e : q < -e ? -e : q) * this.mix(this.B, u) : 0
    if (o < 1) {
      const a = this.mix(this.A, u),
        gx = this.mix(this.X, u) + q * Math.cos(a),
        gz = this.mix(this.Z, u) + q * Math.sin(a),
        g = this.d.deep ? this.c.bed(gx, gz) : this.c.ground(gx, gz)
      y = lerp(g, y, o)
    }
    if (this.J) {
      const j = this.mix(this.J, u)
      if (j > 0) {
        const a = this.mix(this.A, u),
          h = this.base(u)
        if (h)
          y = lerp(y, h.over(this.mix(this.X, u) + q * Math.cos(a), this.mix(this.Z, u) + q * Math.sin(a)), j)
      }
    }
    return this.d.rise ? y + this.d.rise(u / this.long, q, this.time) : y
  }
  point(u, q, out = this.out) {
    const a = this.mix(this.A, u)
    out.a = angle(a)
    out.x = this.mix(this.X, u) + q * Math.cos(a)
    out.z = this.mix(this.Z, u) + q * Math.sin(a)
    out.y = this.top(u, q)
    return out
  }
  inbox(x, z) {
    const b = this.box,
      m = this.c.turn ? b[0] + this.c.dx(x - b[0] - (b[1] - b[0]) / 2) + (b[1] - b[0]) / 2 : x
    return m > b[0] && m < b[1] && z > b[2] && z < b[3]
  }
  // (x,z) -> this.u, this.q. u is below 0 or above long beyond the ends
  find(x, z) {
    const { X, Z, n, c } = this
    let best = 1e18,
      k = 0
    for (let i = 0; i < n; i += 3) {
      const dx = c.dx(x - X[i]),
        dz = z - Z[i],
        d = dx * dx + dz * dz
      if (d < best) {
        best = d
        k = i
      }
    }
    best = 1e18
    let u = 0
    for (let i = Math.max(0, k - 4), e = Math.min(n - 2, k + 3); i <= e; i++) {
      const ex = X[i + 1] - X[i],
        ez = Z[i + 1] - Z[i],
        dx = c.dx(x - X[i]),
        dz = z - Z[i],
        r = (dx * ex + dz * ez) / (ex * ex + ez * ez),
        t = clamp(r),
        d = (dx - t * ex) ** 2 + (dz - t * ez) ** 2
      if (d < best) {
        best = d
        u = (i + ((i === 0 && r < 0) || (i === n - 2 && r > 1) ? r : t)) * this.h
      }
    }
    const a = this.mix(this.A, u)
    this.u = u
    this.q = c.dx(x - this.mix(X, u)) * Math.cos(a) + (z - this.mix(Z, u)) * Math.sin(a)
    return this
  }
  // Is there ground beyond its edge at (u,q)? Loose slope of its own, or the main road's. Beside a tunnel and its mouth stands rock
  lets(u, q, x, z) {
    if (this.d.under) return false
    if (this.roof.length && (this.roofed(u) || this.roofed(u + PORTAL) || this.roofed(u - PORTAL)))
      return false
    if (Math.abs(q) <= this.wide(u, q) + this.slope(u, q) + 0.3)
      return this.slope(u, q) > 0 || this.lets(u, q < 0 ? -99 : 99, x, z)
    const m = this.all.main(x, z, this.mix(this.M, u), Math.abs(q) > this.wide(u, q) + AWAY)
    return Math.abs(m.side) + KART <= this.c.road.limit(m.s, m.side)
  }
  // s of the lap <-> its own metres
  s(u) {
    return u <= 0 ? this.from + u : u >= this.long ? this.to + u - this.long : this.mix(this.S, u)
  }
  metre(s) {
    // s anywhere in the race
    const S = this.S,
      L = this.c.len
    s -= L * Math.round((s - this.mid) / L)
    if (s <= S[0]) return s - S[0]
    const n = this.n
    if (s >= S[n - 1]) return this.long + s - S[n - 1]
    let a = 0,
      b = n - 1
    while (b - a > 1) {
      const m = (a + b) >> 1
      if (S[m] <= s) a = m
      else b = m
    }
    return (a + (s - S[a]) / (S[b] - S[a])) * this.h
  }
  rate(u) {
    const i = clamp(Math.floor(u / this.h), 0, this.n - 2) | 0
    return (this.S[i + 1] - this.S[i]) / this.h
  }
  feel(u, q, t, v = 35) {
    const f = this.felt,
      d = this.d,
      x = clamp(u / this.long)
    f.hold = d.hold === undefined ? 1 : value(d.hold, x, q, t, v)
    f.pace = d.pace === undefined ? 1 : value(d.pace, x, q, t, v)
    f.drag = d.drag === undefined ? 0 : value(d.drag, x, q, t, v)
    f.ice = d.ice === undefined ? 0 : value(d.ice, x, q, t, v)
    f.carry = d.carry === undefined ? 0 : value(d.carry, x, q, t, v)
    if (this.slope(u, q) > 0 && Math.abs(q) > this.wide(u, q) + 0.2)
      f.drag = Math.max(f.drag, 0.1 * (Math.abs(v) - 13)) // on the slope under a raised route
    if (f.drag > 0) f.drag = Math.min(f.drag, BITE / Math.max(6, Math.abs(v) || 0))
    return f
  }
  covered(u) {
    let k = 0
    for (const g of this.cover) if (u > g[0] && u < g[1]) k = Math.max(k, g[2])
    return k
  }
  // Its walls, for a kart that reaches far metres to both sides and flies air metres high. Null where he is free
  touch(x, z, air, far) {
    this.find(x, z)
    const { u, q } = this,
      foot = this.d.step ? this.d.step(u) : 0
    let g = 0
    if (foot > 0 ? q + far > this.wide(u, 1) - foot : q + far > this.wide(u, 1) && this.wall(u, 1)) g = 1
    else if (q - far < -this.wide(u, -1) && this.wall(u, -1)) g = -1
    if (!g || (this.soft && air > this.high && (this.bowl || this.lets(u, q, x, z)))) return null // a bank holds nobody who flies over it, if there is ground behind
    const w = foot > 0 && g > 0 ? this.wide(u, g) - foot : this.wide(u, g),
      h = this.hits,
      a = this.mix(this.A, u),
      soft = (h.soft = this.soft || this.doors.some((f) => f.q * g > 0 && u > f.u0 - 8 && u < f.u1 + 8)),
      to =
        g *
        (soft
          ? Math.max(
              w - 0.17 - far,
              Math.abs(q) -
                (Math.abs(q) > w + 0.4 && Math.abs(q) < w + this.slope(u, g) + 0.5 && this.slope(u, g) > 0
                  ? SLIP
                  : Math.abs(q) > w + 2
                    ? SHOVE
                    : GIVE)
            )
          : w - 0.17 - far)
    h.over = q + g * far - g * w
    h.back = LANE * this.k + to + g * far
    h.far = far
    h.guide = air > RIM || (!!this.d.deep && u > this.d.lip)
    h.high = air > HIGH // he is over the bank. It may turn him, but takes no speed
    h.turn =
      foot > 0 && g > 0
        ? Math.atan((this.wide(u + 1, 1) - this.d.step(u + 1) - this.wide(u - 1, 1) + this.d.step(u - 1)) / 2)
        : g * Math.atan((this.wide(u + 1, g) - this.wide(u - 1, g)) / 2)
    h.at.a = angle(a)
    h.at.x = x + (to - q) * Math.cos(a)
    h.at.z = z + (to - q) * Math.sin(a)
    return h
  }
}

export class Routes {
  static of(c, book = c.data.routes ?? BOOK[c.id]) {
    if (typeof book === 'function') book = book(c)
    return book?.length ? new Routes(c, book) : null
  }
  constructor(c, book) {
    this.c = c
    this.time = this.lap = this.was = 0
    this.since = -1e9
    this.closed = null
    // First those that begin and end on the main road, then those that leave one of them
    const first = book.map((d, i) => (d.begin || d.end ? null : new Strip(c, d, i + 1))),
      host = (id) =>
        first.find((r) => r?.id === id) ??
        (() => {
          throw Error(
            'routes: no route ' + id + ' to begin or end on. It has to begin and end on the main road itself'
          )
        })()
    this.list = first.filter(Boolean)
    this.o = { s: 0, side: 0, a: 0, lane: 0, leap: false, gap: 0, x: 0, z: 0 } // shared: copy out what you need
    this.spot = { s: 0, side: 0, a: 0 }
    this.old = [-1, 1].map((q) =>
      Float32Array.from({ length: c.count }, (_, i) => c.road.limit(i * c.size, q))
    ) // the main road's limit as it was, see rim
    const N = c.count
    this.foot = [new Float32Array(N).fill(1e9), new Float32Array(N).fill(1e9)]
    this.back = [new Float32Array(N).fill(1e9), new Float32Array(N).fill(1e9)]
    this.tall = [new Float32Array(N), new Float32Array(N)]
    this.block = { over: 0, back: 0, turn: 0, far: 0, guide: false, soft: true }
    for (const r of this.list) {
      r.all = this
      if (r.d.enter === 'leap' || (r.d.kind === 'catch' && !r.gaps.length)) this.along(r)
    }
    if (first.includes(null)) {
      this.list = book.map((d, i) => {
        if (first[i]) return first[i]
        if (d.enter === 'leap' && d.begin)
          throw Error('routes: ' + d.id + ' leaves a route, so it has to begin as a lane. A gap may follow')
        const r = new Strip(c, d, i + 1, host)
        r.all = this
        return r
      })
      for (const r of this.list) if (!first[r.k - 1] && r.kind === 'catch' && !r.gaps.length) this.along(r)
      for (const r of this.list)
        for (const g of r.gaps) {
          const u = (g[0] + g[1]) / 2,
            p = r.point(u, 0, {})
          if (
            r.roofed(u) &&
            !r.begins &&
            !r.ends &&
            !this.list.some(
              (o) =>
                o !== r &&
                (o.find(p.x, p.z),
                o.u > 0 &&
                  o.u < o.long &&
                  o.roofed(o.u) &&
                  Math.abs(o.q) < o.half(o.u) &&
                  o.over(p.x, p.z) < p.y)
            )
          )
            throw Error('routes: nothing under the gap of ' + r.id + ' in its tunnel')
        }
    }
    for (const r of this.list)
      for (const [s, x] of r.d.shift ?? []) {
        const p = c.pads.find((p) => Math.abs(p.s - s) < 8)
        if (p) p.x = x
      }
    for (const r of this.list) {
      this.mouth(r)
      const both = [...r.mouths, ...r.gates],
        i = both.find((m) => m.end === 'in'),
        o = both.find((m) => m.end === 'out')
      r.inner = i && r.d.enter !== 'leap' ? i.u1 + 6 : 8
      r.side0 = i ? i.side : r.hand
      r.side1 = o ? o.side : r.hand
      r.outer = Math.max(o ? o.u0 - 6 : r.long - 12, ...r.gaps.map((g) => Math.min(r.long - 4, g[1] + 15)))
      const v = r.d.via?.at(-1)
      r.aim = v ? Math.sign(v[1]) : r.hand
    } // up to where one can still turn in, and from where he is through
    for (const r of this.list) if (r.d.fill) this.fill(r)
    this.widen()
    this.bank = [new Uint8Array(N), new Uint8Array(N)]
    for (const r of this.list)
      if (r.d.opens)
        for (const m of r.mouths)
          for (let s = m.s0 - 8; s <= m.s1 + 30; s += c.size) this.bank[m.side < 0 ? 0 : 1][this.node(s)] = 1
    // sides: on which side of the main road it goes over or beyond the barrier around its gaps, 1 left, 2 right
    for (const r of this.list) {
      r.sides = 0
      if (r.gaps.length)
        for (let u = Math.max(0, r.gaps[0][0] - 4); u < Math.min(r.long, r.gaps.at(-1)[1] + 12); u += 2)
          for (const q of [-1, 1]) {
            const p = r.point(u, q * r.half(u), {}),
              k = c.project(p.x, p.z, r.s(u))
            if (Math.abs(k.side) > c.road.limit(k.s, k.side) - 1) r.sides |= k.side < 0 ? 1 : 2
          }
    }
    for (const r of this.list) if (!r.d.bridge && r.d.kind !== 'catch') this.stand(r)
    for (const r of this.list) this.talus(r)
    for (const r of this.list)
      if (r.d.kind === 'catch' && !r.gaps.length) for (let u = 0; u <= r.long; u += 1) this.room(r, u)
    for (const r of this.list) r.d.trim?.(r, this)
    // slope: from where its ground ends, wherever that is by now
    for (const r of this.list)
      for (const [T, A] of [
        [r.TL, r.L],
        [r.TR, r.R],
      ])
        for (let i = 0; i < r.n; i++) if (T[i] > 0) T[i] = Math.max(0, T[i] - A[i])
  }
  // Where the main road's own barrier would stand: its limit without the room for those who fall
  rim(s, side) {
    const T = this.old[side < 0 ? 0 : 1],
      N = T.length,
      f = (((s % this.c.len) + this.c.len) % this.c.len) / this.c.size,
      i = Math.floor(f) % N
    return lerp(T[i], T[(i + 1) % N], f - Math.floor(f))
  }
  strip(side) {
    return this.list[laneOf(side) - 1]
  }
  far(a, b) {
    return this.strip(a)?.d.lands || this.strip(b)?.d.lands ? 110 : 45
  }
  // The water this one kart is in or over, or null: what the author wrote as `sea` for the route he is on
  sea(k) {
    return k.side > 500 ? (this.list[laneOf(k.side) - 1].d.sea ?? null) : null
  }
  // Has he just driven over the edge into the gap of his own road? Then he flies, however little it goes down there
  pit(k) {
    const r = this.strip(k.side)
    if (!r.gaps.length) return false
    r.find(k.x, k.z)
    return r.u >= 0 && r.u <= r.long && r.hole(r.u)
  }
  // Feeling ahead for a crest or a slope: is (x,z) past the edge of the road k is on, over its gap, past its end where another road goes on, or beside it where it falls away? An edge is no crest: up to it the road counts as if it went on, and he leaves it the way he was going
  beyond(k, x, z) {
    const r = this.strip(k.side).find(x, z),
      { u, q } = r
    return (
      u < 0 ||
      u > r.long ||
      r.hole(u) ||
      (Math.abs(q) > r.wide(u, q) + r.slope(u, q) && this.c.floor(k.side, x, z) < r.top(u, q) - 0.45)
    )
  }
  // Whether a kart at s, in his leap for route k, is still over its gap: there the main road's barrier does not count, on the side where the route lies. The other one holds him as ever
  leaps(k, s, side) {
    const r = this.list[k - 1],
      g = r.gaps.at(-1)
    return !!g && (r.sides & (side < 0 ? 1 : 2)) > 0 && r.metre(s) < g[1] + 12
  }
  node(s) {
    const N = this.c.count
    return ((Math.floor(s / this.c.size) % N) + N) % N
  }
  cap(s, q) {
    return this.foot[q < 0 ? 0 : 1][this.node(s)]
  }
  // The foot of a raised route, for a kart on the main road's ground that reaches far metres to the side. air: how high he flies over it
  flank(s, side, air, far) {
    const k = side < 0 ? 0 : 1,
      g = k ? 1 : -1,
      T = this.foot[k],
      U = this.back[k],
      i = this.node(s),
      j = (i + 1) % T.length
    if (T[i] > 1e8 || air > this.tall[k][i]) return null
    const f = s / this.c.size,
      v = f - Math.floor(f),
      to = T[j] > 1e8 ? T[i] : lerp(T[i], T[j], v),
      out = T[j] > 1e8 ? U[i] : lerp(U[i], U[j], v),
      x = side * g,
      w = this.block
    w.far = far
    w.turn = T[j] > 1e8 ? 0 : clamp(Math.atan(((T[j] - T[i]) * g) / this.c.size), -0.5, 0.5)
    if (x + far > to && x <= (to + out) / 2) {
      w.over = (x + far - to) * g
      w.back = Math.max(to - 0.17, x + far - SHOVE) * g
      return w
    }
    if (x - far < out && x > (to + out) / 2) {
      w.over = (x - far - out) * g
      w.back = Math.min(out + 0.17, x - far + SHOVE) * g
      w.turn = 0
      return w
    }
    return null
  }
  // lap: the leader's, from 0. What opens or shuts by lap does it for all at once, when he comes past the line
  tick(t, lap = 0) {
    this.time = t
    if (lap !== this.lap) {
      this.was = this.lap
      this.lap = lap
      this.since = t
    }
    for (let i = 0; i < this.list.length; i++) {
      const r = this.list[i]
      r.time = t
      if (r.d.deep) r.d.shut = !r.open(t)
      else if (r.begins?.d.deep) r.d.shut = r.begins.d.shut
    }
  }
  open(r, t = this.time) {
    return r.open(t) && !this.closed?.(r)
  }
  // Is the launch strip at metre u of r covered by lava, so that it is dark and pushes nobody? dark(u) of the author: seconds after the way was shut
  dead(r, u) {
    return !!r.d.dark && !!this.closed?.(r, r.d.dark(u))
  }
  // May he turn in right now? Who was already on his way to it when it shut still gets in: nobody drives at a wall that he could not expect
  enter(r) {
    const t = this.time - LATE
    return (r.open(this.time) || r.open(t, t < this.since ? this.was : this.lap)) && !this.closed?.(r, LATE)
  }
  // Beside a way in that can shut the ground is driven smooth: whoever comes too late and slides along the bank loses little
  trodden(s, side) {
    return !!this.bank[side < 0 ? 0 : 1][this.node(s)]
  }
  // A shut way in, and the ground where only the fallen get to, are banked with loose ground: it turns a kart along and does not stop him
  loam(s, side) {
    return !!this.bank[side < 0 ? 0 : 1][this.node(s)] || this.c.road.limit(s, side) > this.rim(s, side) + 1
  }
  // Nearest metre of the main road within 30 m of s. far: he may have flown a long way from where s was right. The same as course.project, without the garbage
  main(x, z, last, far = false) {
    const c = this.c,
      N = c.count,
      h = c.size,
      n = c.nodes,
      o = this.spot
    let best = 1e18,
      s = 0
    for (let i = far ? 0 : 3, j0 = Math.floor(last / h) - 12; i < 4; i++) {
      for (let j = j0; j < j0 + 25; j++) {
        const p = n[((j % N) + N) % N],
          q = n[(((j + 1) % N) + N) % N],
          dx = c.dx(q.x - p.x),
          dz = q.z - p.z,
          ex = c.dx(x - p.x),
          ez = z - p.z
        const u = clamp((ex * dx + ez * dz) / (dx * dx + dz * dz)),
          d = (ex - u * dx) ** 2 + (ez - u * dz) ** 2
        if (d < best) {
          best = d
          s = (j + u) * h
        }
      }
      if (s > j0 * h + 0.01 && s < (j0 + 25) * h - 0.01) break
      j0 += s <= j0 * h + 0.01 ? -24 : 24 // the nearest one lies at the end of what was searched: go on from there
    }
    const f = s / h,
      j = Math.floor(f),
      u = f - j,
      p = n[((j % N) + N) % N],
      q = n[(((j + 1) % N) + N) % N],
      a = p.a + angle(q.a - p.a) * u
    o.s = s
    o.a = a
    o.side = (c.dx(x - p.x) - u * c.dx(q.x - p.x)) * Math.cos(a) + (z - p.z - u * (q.z - p.z)) * Math.sin(a)
    return o
  }
  // Which road is under kart k, now that it stands at k.x, k.z? k.s and k.side: where it was a tick ago, k.y: how high it is, k.way: the route a rival wants.
  // -> {s, side, a} as course.project gives them, plus leap: he has just gone over the end or into a gap
  follow(k) {
    const c = this.c,
      L = c.len,
      o = this.o,
      x = k.x,
      z = k.z,
      on = laneOf(k.side),
      road = c.road
    o.leap = false
    o.gap = 0
    let hint = k.s,
      left = null,
      off = false,
      end = false,
      away = false // left: over its end or into its gap. off: over its edge
    if (on) {
      const r = this.list[on - 1].find(x, z),
        { u, q } = r,
        w = r.wide(u, q),
        lap = L * Math.round((k.s - r.mid) / L)
      const sky = r.d.sky ? this.drift(o, k, r, u, q, lap) : 0
      if (sky) return sky
      if (sky === 0 && u >= 0 && u <= r.long && !r.hole(u)) {
        const loose = r.loose(u, q) && (!r.J || Math.abs(q) <= w + 6)
        let stay =
          loose ||
          Math.abs(q) <= w ||
          (r.doors.length && Math.abs(q) <= w + KART + 0.5 && !!r.door(u, q)) ||
          (r.wall(u, q) &&
            (!r.soft ||
              Math.abs(q) <= w + r.slope(u, q) ||
              k.y - FEET <= r.top(u, q) + r.high ||
              !r.lets(u, q, x, z)))
        off = !stay
        if (stay && (r.J || r.doors.length)) {
          const t = this.turn(r, u, q, k)
          if (t) return this.put(o, t, t.u, t.q, L * Math.round((k.s - t.mid) / L))
        }
        // At his edge, and the main road takes him where both are still one
        if (
          stay &&
          !(r.d.deep ? u > r.d.lip : r.d.under) &&
          (loose || (Math.abs(q) + KART > w && (q * r.lies(u) < 0 || u < 14 || u > r.long - 14)))
        ) {
          const m = this.main(x, z, lap + r.mix(r.M, u), !!r.d.lands)
          if (Math.abs(q) > w + AWAY) this.main(x, z, lap + r.mix(r.M, u), true) // the same m, looked for further off
          // On the side of the road away from the route the main road always takes him. In the wedge before the tip of the island, beyond the route's own ground, he belongs to the main road as soon as he is within its rails: at the tip itself the two may lie far apart in height. The height of the route says nothing any more out there, it is only a plane drawn on
          if (
            (loose
              ? Math.abs(m.side) <=
                  road.half(m.s) -
                    (m.side * r.lies(u) < 0 ? -5 : r.kind === 'normal' && u < r.inner ? STAY : SURE) ||
                (Math.abs(q) > w && Math.abs(m.side) <= this.rim(m.s, m.side) - (c.id === 3 ? 1.2 : 0))
              : Math.abs(m.side) + KART <= this.rim(m.s, m.side)) &&
            (Math.abs(q) > w + 1
              ? k.y - FEET > c.ground(x, z) - 1.5
              : Math.abs(r.top(u, q) - c.ground(x, z)) <= STEP) &&
            !(m.side && road.gate(m.s) && road.wall(m.s, m.side, 0))
          )
            stay = false
        }
        if (stay) {
          // In the air he belongs to the highest floor below him, which may be another route's. A floor for the fallen gives way
          const feet = k.y - FEET
          let mine = r.top(u, q),
            pick = r,
            pu = u,
            pq = q
          const out = Math.abs(q) > w + (feet > mine + 0.3 ? 0 : 1) && (feet > mine + 0.3 || !r.wall(u, q)) // beyond his ground: what lies there for the fallen takes him. Not who rolls along a bank, it leads him back
          if (feet > mine + STEP || out)
            for (let i = 0; i < this.list.length; i++) {
              const f = this.list[i]
              if (f === r || f.d.shut || Math.abs(near(k.s - f.mid, L)) > f.reach || !f.inbox(x, z)) continue
              f.find(x, z)
              if (
                f.u < 0 ||
                f.u > f.long ||
                Math.abs(f.q) > f.half(f.u) + Math.min(0, f.apron(f.u, f.q)) ||
                f.hole(f.u)
              )
                continue
              const top = f.top(f.u, f.q)
              if (
                (top > mine + STEP ||
                  (out && f.kind === 'catch' && Math.abs(top - mine) < STEP) ||
                  (pick.kind === 'catch' && f.kind !== 'catch' && top > mine - STEP)) &&
                feet >= top - STEP
              ) {
                mine = top
                pick = f
                pu = f.u
                pq = f.q
              }
            }
          return this.put(o, pick, pu, pq, pick === r ? lap : L * Math.round((k.s - pick.mid) / L))
        }
      } else {
        const t = u < 0 ? r.begins : u > r.long ? r.ends : null // past its end he is on the strip that it ends on
        if (t) {
          t.find(x, z)
          if (t.u >= 0 && t.u <= t.long && Math.abs(t.q) <= t.wide(t.u, t.q) + 2) {
            o.leap = k.y - FEET > t.top(t.u, t.q) + STEP
            return this.put(o, t, t.u, t.q, L * Math.round((k.s - t.mid) / L))
          }
        }
        o.leap = true
        off = end = u > r.long && r.kind === 'catch'
        if (u >= 0 && u <= r.long) {
          left = r
          o.gap = r.k
          const roofed = r.roofed(u)
          if (
            Math.abs(q) <= (roofed ? w + 2 : w) &&
            k.y - FEET > r.top(u, q) - (roofed ? UNDER : STEP) &&
            (roofed || k.y - FEET > this.depth(r, x, z, r.top(u, q)) + 0.05)
          )
            return this.put(o, r, u, q, lap) // he is on his own road until he is lower than its edge, touches what lies down there, or is beside it: there only the rock of a tunnel leads him back
        }
      }
      if (r.roof.length && (left || off || o.leap) && r.roofed(clamp(u, 0, r.long)))
        return this.cave(o, k, r, u, q)
      hint = lap + r.mix(r.M, u)
      away = Math.abs(q) > w + AWAY
    }
    const m = this.main(x, z, hint, on > 0 && !!(this.list[on - 1].lone || this.list[on - 1].d.lands))
    if (away) this.main(x, z, hint, true)
    let best = -1e9,
      pick = null,
      pu = 0,
      pq = 0,
      low = 0,
      got = false
    for (let i = 0; i < this.list.length; i++) {
      const r = this.list[i]
      if (
        r === left ||
        r.d.shut ||
        (r.d.under && !r.d.deep && !(on && this.list[on - 1].d.under)) ||
        Math.abs(near((left?.d.front ? k.s : m.s) - r.mid, L)) > r.reach ||
        !r.inbox(x, z)
      )
        continue // in the middle of a hairpin the main road's metre is a matter of chance, his own is not
      r.find(x, z)
      const { u, q } = r,
        roll = !on && r.kind !== 'catch' && k.y - FEET <= r.top(u, q) + 0.3,
        w = (roll ? Math.max(r.wide(u, q), r.half(u)) : r.wide(u, q)) + r.slope(u, q) // roll: he comes from the main road's ground, then all of its width takes him, also what another strip stands on
      if (
        u < 0 ||
        u > r.long ||
        Math.abs(q) > (end ? Math.max(w, r.half(u)) : off && r.slope(u, q) > 0 ? w + 1.5 : w) ||
        r.hole(u)
      )
        continue
      if (r.d.deep && u > r.d.lip && c.sunk?.takes(k)) {
        pick = r
        pu = u
        pq = q
        best = 1e9
        continue
      } // he fell from the road into the same water
      if (r.d.deep && (u > r.d.lip || c.sunk || (!on && u > r.d.lip - 46 && Math.abs(q) > r.half(u))))
        continue // the only way in is down the ramp, and that goes with the shelf
      if (!got) {
        low = c.ground(x, z)
        got = true
      }
      const top = r.top(u, q)
      if (top > low + STEP) {
        if (k.y - FEET < top - STEP) continue
      } // a floor above: only for who comes from above
      else {
        if (top < low - (r.d.deep ? 0.03 : STEP)) {
          if (r.roofed(u) || (!r.d.deep && Math.abs(m.side) <= road.half(m.s))) continue
        } // lower and open: the land is cut away there. A tunnel only takes those who drive in, and the raised half of a road is no land
        else if (!off && k.y - FEET > top + HIGH && !(left?.d.front && r.kind === 'catch'))
          continue // flying over its mouth: later, when he is down
        else if (
          r.kind === 'catch' &&
          !on &&
          k.y - FEET <= top + 0.3 &&
          Math.abs(m.side) <= road.limit(m.s, m.side) + 0.5
        )
          continue // a floor for the fallen does not take who only rolls wide
        else if (r.kind === 'catch' && k.y - FEET > top + 0.3 && Math.abs(m.side) > road.half(m.s)); // whoever comes down on it is on it
        else if (
          (r.loose(u, q) && m.side * r.lies(u) < 0 && Math.abs(q) > r.half(u)) ||
          ((k.way !== r.k || (c.tide && m.side * r.hand < KART + 0.4)) &&
            Math.abs(m.side) <= road.half(m.s)) ||
          (!off && !r.loose(u, q) && Math.abs(q) + (r.apron(u, q) ? SURE : KART + SURE) > w && r.wall(u, q))
        )
          continue // both are one: the tarmac belongs to the main road
        if (!this.enter(r)) continue
      }
      const first = r.kind !== 'catch' ? 0 : on || k.y - FEET > top + 0.3 ? 0.3 : -0.6
      if (top + first > best) {
        best = top + first
        pick = r
        pu = u
        pq = q
      } // what is there for the fallen comes first for them, and last for who only rolls in
    }
    if (pick) {
      o.leap = false
      return this.put(o, pick, pu, pq, L * Math.round((m.s - pick.mid) / L))
    }
    // Over an edge where the main road's ground does not reach: he keeps his road until it does
    // The same where the main road's metres are others than his: inside a bend the lap would jump under him
    // If there is a floor for the fallen down there, he belongs to that at once, also from beyond its edge: its bank leads him in when he is down
    if (
      ((off && !end) || left?.lone) &&
      (Math.abs(m.side) > road.limit(m.s, m.side) + (c.id === 3 ? -1.2 : 0.5) ||
        (Math.abs(m.side) > road.half(m.s) && Math.abs(near(m.s - k.s, L)) > LEAST))
    ) {
      const r = this.list[on - 1].find(x, z)
      let best = WIDEST,
        f = null
      if (r.lone)
        for (let i = 0; i < this.list.length; i++) {
          const g = this.list[i]
          if (!g.bowl || Math.abs(near(k.s - g.mid, L)) > g.reach) continue
          g.find(x, z)
          const e = Math.abs(g.q) - (g.d.fill ? g.wide(g.u, g.q) : g.half(g.u))
          if (g.u >= 0 && g.u <= g.long && e < best) {
            best = e
            f = g
          }
        }
      if (f) {
        o.leap = k.y - FEET > f.top(f.u, f.q) + STEP
        return this.put(o, f, f.u, f.q, L * Math.round((k.s - f.mid) / L))
      }
      if (r.u >= 0 && r.u <= r.long) {
        o.leap = true
        return this.put(o, r, r.u, r.q, L * Math.round((k.s - r.mid) / L))
      }
    }
    o.s = m.s
    o.side = m.side
    o.a = m.a
    o.lane = 0
    return o
  }
  // The highest strip marked lands:true under (x,z), or r itself behind its gap. Its height, -1e9: only land there. this.below1: which one
  landing(r, x, z) {
    let best = -1e9
    this.down = null
    for (let i = 0; i < this.list.length; i++) {
      const f = this.list[i]
      if ((!f.d.lands && f !== r) || !f.inbox(x, z)) continue
      f.find(x, z)
      if (
        f.u < 0 ||
        f.u > f.long ||
        f.hole(f.u) ||
        (f === r && f.u < r.gaps[0][0]) ||
        Math.abs(f.q) > f.half(f.u)
      )
        continue
      const top = f.top(f.u, f.q)
      if (top > best) {
        best = top
        this.down = f
      }
    }
    const f = this.down
    if (f) f.find(x, z)
    return best
  }
  // k on strip r with a sky, at (u,q): 0 he is not in it, null: he is down on the land beside every strip, otherwise where he belongs
  drift(o, k, r, u, q, lap) {
    if (!(k.thrown > 0 || r.hole(u) || (u > r.gaps[0][0] && u <= r.long && Math.abs(q) > r.wide(u, q) + 1)))
      return 0
    const x = k.x,
      z = k.z,
      feet = k.y - FEET,
      top = this.landing(r, x, z),
      f = this.down
    if (f && feet <= top + 0.3)
      return this.put(o, f, f.u, f.q, this.c.len * Math.round((k.s - f.mid) / this.c.len))
    if (!f && feet <= this.c.ground(x, z) + 0.3) return null
    o.leap = !(k.thrown > 0)
    r.find(x, z)
    return this.put(o, r, u, q, lap)
  }
  put(o, r, u, q, lap) {
    o.s = lap + r.s(u)
    o.side = LANE * r.k + q
    o.a = angle(r.heading(u))
    o.lane = r.k
    return o
  }
  // Ground under (x,z) for something that is on that side: a route's own surface, going on beyond its edges
  floor(side, x, z) {
    const r = this.strip(side).find(x, z)
    if (r.d.sky && r.u > r.gaps[0][0] && (r.hole(r.u) || Math.abs(r.q) > r.wide(r.u, r.q) + 1)) {
      const y = this.landing(r, x, z)
      r.find(x, z)
      return y > -1e8 ? y : this.c.ground(x, z)
    }
    const y = r.top(r.u, r.q)
    if (r.hole(r.u) && r.u >= 0 && r.u <= r.long)
      return r.roofed(r.u) ? this.below(r, x, z, y) : this.depth(r, x, z, y)
    const e = r.apron(r.u, r.q) + r.slope(r.u, r.q)
    if (e <= 0) return y
    const o = Math.abs(r.q) - r.half(r.u)
    if (o <= 0) return y
    const h = r.J && r.base(r.u)
    return lerp(
      y,
      clamp(h ? h.over(x, z) : this.c.ground(x, z), y, r.slope(r.u, r.q) > 0 ? 1e9 : y + 0.5),
      ease(o / 1.5)
    ) // (not the raised half of a road) the island's own ground, down to the route over a metre and a half
  }
  // What lies under an open gap of r: the land, or the highest road over it that is lower than the gap
  depth(r, x, z, y) {
    let best = Math.min(this.c.ground(x, z), y)
    for (let i = 0; i < this.list.length; i++) {
      const f = this.list[i]
      if (f === r || !f.inbox(x, z)) continue
      f.find(x, z)
      if (
        f.u < 0 ||
        f.u > f.long ||
        f.roofed(f.u) ||
        Math.abs(f.q) > f.wide(f.u, f.q) + f.slope(f.u, f.q) ||
        f.hole(f.u)
      )
        continue
      const top = f.top(f.u, f.q)
      if (top < y - STEP && (top > best || f.kind === 'catch')) best = top
    }
    return best
  }
  // What lies under the gap of r in its tunnel
  below(r, x, z, y) {
    let best = -1e9
    for (let i = 0; i < this.list.length; i++) {
      const f = this.list[i]
      if (f === r || !f.roof.length || !f.inbox(x, z)) continue
      f.find(x, z)
      if (f.u < 0 || f.u > f.long || !f.roofed(f.u) || Math.abs(f.q) > f.wide(f.u, f.q) || f.hole(f.u))
        continue
      const top = f.top(f.u, f.q)
      if (top < y + STEP && top > best) best = top // the highest there is, also where the gap's own line dips a little under it
    }
    return best > -1e8 ? best : y - 6
  }
  // Ground for something at height y, whatever road it is on: the highest floor that is not above it. low: course.ground there
  under(x, z, y, low) {
    let best = low,
      deep = false,
      fits = false // fits: it is not above him
    for (let i = 0; i < this.list.length; i++) {
      const r = this.list[i]
      if (r.d.shut || !r.inbox(x, z)) continue
      r.find(x, z)
      if (r.u < 0 || r.u > r.long || Math.abs(r.q) > r.half(r.u) + 0.4 || r.hole(r.u)) continue
      const top = r.top(r.u, r.q)
      if (top < low - 0.02) {
        if (!r.roofed(r.u) || y < low - STEP) {
          const ok = top <= y + STEP
          if (!deep || (ok && (!fits || top > best)) || (!ok && !fits && top < best)) {
            best = top
            deep = true
            fits ||= ok
          }
        }
      } else if (top <= y + STEP && !deep && top > best) best = top
    }
    return best
  }
  // The floor over somebody's head, or Infinity: for the camera under a bridge
  // but: a road that does not count
  // The author's ceiling over somebody who flies in a tunnel, or Infinity: it comes down where a high hall ends, and the rock over it stops him. Where two meet, the higher one
  lid(x, z, y, floor = -Infinity) {
    // floor: what he flies over. A ceiling under that is the one of a tunnel below him
    let roof = -Infinity
    for (let i = 0; i < this.list.length; i++) {
      const r = this.list[i]
      if (!r.roof.length || !r.inbox(x, z)) continue
      r.find(x, z)
      if (r.u < 0 || r.u > r.long || !r.roofed(r.u) || Math.abs(r.q) > r.half(r.u) + 1) continue
      const top = r.top(r.u, r.q),
        e = top + r.ceil(r.u)
      if (top <= y + STEP && e < 1e9 && e > floor) roof = Math.max(roof, e)
    }
    return roof > -1e9 ? roof : Infinity
  }
  over(x, z, y, but = 0) {
    let best = Infinity,
      roof = -Infinity // roof: the ceiling of the tunnel he is in. Where two meet, the higher one
    for (let i = 0; i < this.list.length; i++) {
      const r = this.list[i]
      if (r.d.shut || !r.inbox(x, z)) continue
      r.find(x, z)
      if (r.u < 0 || r.u > r.long || Math.abs(r.q) > r.half(r.u) + 1) continue
      const top = r.top(r.u, r.q)
      if (r.roof.length && r.roofed(r.u) && top <= y + STEP) {
        const g = this.c.ground(x, z),
          e = top + r.ceil(r.u)
        if (g > y + STEP) roof = Math.max(roof, e < 1e9 ? e : g)
        else if (g < top && e > y - 1 && e < 1e9) roof = Math.max(roof, e)
      } // (g below its floor: a mountain that only stands in the picture)
      if (r.k !== but && !r.hole(r.u) && top > y + STEP) best = Math.min(best, top)
    }
    return roof > -1e9 ? Math.min(best, roof) : best
  }
  at(s, side) {
    const r = this.strip(side),
      L = this.c.len,
      p = r.point(r.metre(s), across(side), { x: 0, y: 0, z: 0, a: 0 })
    p.y += FEET
    if (this.c.turn) p.x += this.c.turn * Math.round((s - r.mid) / L)
    return p
  }
  // Puts e on the route of side, at s of the lap. Never into a gap: before it. Past either end the road goes on that the route begins or ends on; if that is the main one, only e.s and e.side are set and the answer is false
  lay(e, s, side) {
    let r = this.strip(side),
      u = r.metre(s),
      q = across(side)
    if (u < 0 || u > r.long) {
      const h = u < 0 ? r.begins : r.ends,
        over = u < 0 ? u : u - r.long,
        end = u < 0 ? 0 : r.long
      if (!h) {
        const w = this.c.road.half(s) - 1
        e.s = s
        const p = r.point(end, q)
        e.side = clamp(this.main(p.x, p.z, s).side, -w, w)
        return false
      }
      const p = r.point(end, q),
        x = p.x,
        z = p.z
      h.find(x, z)
      r = h
      u = clamp(h.u + over, 0, h.long)
      q = h.q
    }
    for (let i = 0; i < r.gaps.length; i++) {
      const g = r.gaps[i]
      if (u > g[0] - 2 && u < g[1] + 2) u = Math.max(1, g[0] - 3)
    }
    const p = r.point(u, q)
    e.x = p.x
    e.z = p.z
    e.a = r.heading(u)
    e.s = r.s(u) + this.c.len * Math.round((s - r.s(u)) / this.c.len)
    e.side = LANE * r.k + q
    return true
  }
  heading(s, k) {
    const r = this.list[k - 1],
      u = r.metre(s),
      h = u < 0 ? r.begins : u > r.long ? r.ends : null
    return h ? angle(h.heading(h.metre(s))) : u < 0 || u > r.long ? this.c.at(s).a : angle(r.heading(u))
  }
  rate(s, k) {
    const r = this.list[k - 1]
    return r.rate(r.metre(s))
  }
  // {a}: which way the road under kart k runs d metres ahead of him. Beyond its end: the main road
  way(k, d, o = (this.bearing ??= { a: 0 })) {
    const r = this.strip(k.side),
      u = r.metre(k.s) + d
    o.a =
      u <= r.long
        ? angle(r.heading(u))
        : r.ends && (o.u = r.ends.metre(r.to) + u - r.long) <= r.ends.long
          ? angle(r.ends.heading(o.u))
          : this.c.at(k.s + (r.long - u + d) * r.rate(r.long) + u - r.long).a
    return o
  }
  way2(k, d) {
    return this.way(k, d, (this.bearing2 ??= { a: 0 }))
  }
  // How far the road turns between d metres behind and d metres ahead of s
  arc(s, k, d) {
    const r = this.list[k - 1],
      u = r.metre(s)
    return r.heading(u + d) - r.heading(u - d)
  }
  shade(s, side) {
    const r = this.strip(side)
    return r.covered(r.metre(s))
  }
  // k's side as somebody on road `side` sees it, both at one height: where two roads part, two karts next to each other are on different ones. 1e6: not beside him at all
  seen(k, side) {
    const mine = laneOf(side),
      his = laneOf(k.side)
    if (mine === his) return k.side
    if (mine) {
      const r = this.list[mine - 1].find(k.x, k.z)
      if (r.u < -14 || r.u > r.long + 14 || Math.abs(r.q) > r.half(r.u) + 5) return 1e6
      return LANE * mine + r.q
    }
    const r = this.list[his - 1],
      m = this.main(k.x, k.z, this.c.len * Math.round((k.s - r.mid) / this.c.len) + r.mix(r.M, r.metre(k.s)))
    return Math.abs(m.side) > this.c.road.half(m.s) + 5 ? 1e6 : m.side
  }
  // Where the edge of the main road is open for r
  mouth(r) {
    const c = this.c,
      road = c.road
    for (const end of ['in', 'out']) {
      const h = end === 'in' ? r.begins : r.ends
      if (h) {
        this.gate(r, end, h)
        continue
      }
      let first = -1,
        last = -1,
        side = 1
      for (let i = 0; i < r.n; i++) {
        const u = (end === 'in' ? i : r.n - 1 - i) * r.h,
          j = end === 'in' ? i : r.n - 1 - i,
          m = r.M[j],
          o = r.W[j],
          w = r.E[j],
          g = o < 0 ? -1 : 1
        if (Math.abs(r.top(u, 0) - c.ground(r.X[j], r.Z[j])) > STEP) break
        const h = road.limit(m, g),
          out = Math.abs(o) + w,
          inner = Math.abs(o) - w
        if (first < 0 && out > h) {
          first = j
          side = g
        }
        if (inner > h) {
          break
        }
        if (first >= 0) last = j
      }
      // Between both nothing stands until there is an island worth the name, or a step
      if (first >= 0 && r.d.kind !== 'catch') {
        // a floor under a leap takes only those who fall
        const g = -side,
          q = g < 0 ? 0 : 1
        let e = -1
        for (let i = 0; i < r.n / 2; i++) {
          const j = end === 'in' ? i : r.n - 1 - i,
            u = j * r.h,
            p = r.point(u, g * r.E[j], {}),
            m = this.main(p.x, p.z, r.M[j]),
            apart = m.side * side - road.half(m.s)
          const step = p.y - c.ground(p.x, p.z),
            easy = r.d.kind === 'normal' && end === 'in'
          if (apart > (easy ? EASY : ISLAND) || step > 0.4 || step < (easy ? -1 : -0.4) || r.hole(u)) break
          e = j
          ;(g < 0 ? r.L : r.R)[j] = Math.max(0, apart) + 0.3
        }
        if (e >= 0) {
          const T = g < 0 ? r.L : r.R,
            most = T[e],
            far = Math.max(16, most * 6),
            d = end === 'in' ? 1 : -1
          for (let i = 1; i * r.h < far && e + d * i >= 0 && e + d * i < r.n; i++)
            T[e + d * i] = Math.max(T[e + d * i], most * (1 - (i * r.h) / far))
          r.free.push(end === 'in' ? { q: g, u0: 0, u1: e * r.h } : { q: g, u0: e * r.h, u1: r.long })
          if (end === 'in') last = Math.max(last, e)
          else last = last < 0 ? e : Math.min(last, e)
        }
      }
      if (first >= 0 && last >= 0) {
        const a = Math.min(first, last),
          b = Math.max(first, last)
        r.mouths.push({
          end,
          side,
          s0: r.M[a],
          s1: r.M[b],
          u0: end === 'in' ? 0 : a * r.h,
          u1: end === 'in' ? b * r.h : r.long,
        })
      }
    }
  }
  // The same where it leaves strip h or comes back to it
  gate(r, end, h) {
    const n = r.n,
      node = (i) => (end === 'in' ? i : n - 1 - i)
    let first = -1,
      last = -1,
      side = 1,
      far = 0
    for (let i = 0; i < n; i++) {
      const j = node(i),
        b = h.find(r.X[j], r.Z[j]),
        o = b.q,
        w = r.E[j],
        lim = h.half(b.u)
      if (Math.abs(o) > far) {
        far = Math.abs(o)
        side = o < 0 ? -1 : 1
      }
      if (Math.abs(r.top(j * r.h, 0) - h.over(r.X[j], r.Z[j])) > STEP) break
      if (first < 0 && Math.abs(o) + w > lim + 0.3) first = j
      if (Math.abs(o) - w > lim) break
      if (first >= 0) last = j
    }
    if (first < 0 || r.kind === 'catch') return
    const g = -side
    let e = -1
    for (let i = 0; i < n / 2; i++) {
      const j = node(i),
        u = j * r.h,
        p = r.point(u, g * r.E[j], {})
      h.find(p.x, p.z)
      const apart = h.q * side - h.half(h.u)
      if (
        apart > (r.kind === 'normal' && end === 'in' ? EASY : ISLAND) ||
        Math.abs(p.y - h.over(p.x, p.z)) > 0.4 ||
        r.hole(u)
      )
        break
      e = j
      ;(g < 0 ? r.L : r.R)[j] = Math.max(0, apart) + 0.3
    }
    if (e >= 0) {
      const T = g < 0 ? r.L : r.R,
        most = T[e],
        over = Math.max(16, most * 6),
        d = end === 'in' ? 1 : -1
      for (let i = 1; i * r.h < over && e + d * i >= 0 && e + d * i < n; i++)
        T[e + d * i] = Math.max(T[e + d * i], most * (1 - (i * r.h) / over))
      r.free.push(end === 'in' ? { q: g, u0: 0, u1: e * r.h } : { q: g, u0: e * r.h, u1: r.long })
      last = last < 0 ? e : end === 'in' ? Math.max(last, e) : Math.min(last, e)
    }
    if (last < 0) return
    const a = Math.min(first, last),
      b = Math.max(first, last),
      p = r.point(a * r.h, g * r.E[a], {}),
      q = r.point(b * r.h, g * r.E[b], {}),
      h0 = h.find(p.x, p.z).u,
      h1 = h.find(q.x, q.z).u
    r.gates.push({
      end,
      side,
      road: h.k,
      u0: end === 'in' ? 0 : a * r.h,
      u1: end === 'in' ? b * r.h : r.long,
      h0,
      h1,
    })
    h.doors.push({ r, q: side, u0: h0, u1: h1, out: end === 'out' })
  }
  // The strip kart k changes to from metre u of strip r: onto one that begins or ends there once he is over the edge or wants to go there, and back onto the one it came from once he is well in,
  // or past its middle: there only that one has a wall
  turn(r, u, q, k) {
    const x = k.x,
      z = k.z,
      y = r.top(u, q)
    for (let i = 0; i < r.doors.length; i++) {
      const f = r.doors[i],
        t = f.r,
        wants = k.way === t.k && !f.out
      if (
        u < f.u0 - 3 ||
        u > f.u1 + 3 ||
        (!wants && (q * f.q <= 0 || Math.abs(q) <= r.half(u))) ||
        (!f.out && !this.enter(t))
      )
        continue
      t.find(x, z)
      if (
        t.u < 0 ||
        t.u > t.long ||
        Math.abs(t.q) > (wants ? t.half(t.u) - 0.3 : t.wide(t.u, t.q)) ||
        t.hole(t.u)
      )
        continue
      if (Math.abs(t.top(t.u, t.q) - y) <= STEP) return t
    }
    const h = r.base(u)
    if (!h || (k.way === r.k && u < r.inner && Math.abs(q) <= r.half(u))) return null
    const loose = r.loose(u, q)
    if (!loose && !(Math.abs(q) + KART > r.wide(u, q) && (q * r.lies(u) < 0 || u < 14 || u > r.long - 14)))
      return null
    h.find(x, z)
    return h.u >= 0 &&
      h.u <= h.long &&
      Math.abs(h.q) <=
        h.half(h.u) -
          (loose ? (h.q * r.lies(u) < 0 ? -5 : r.kind === 'normal' && u < r.inner ? STAY : SURE) : KART) &&
      Math.abs(h.over(x, z) - y) <= STEP
      ? h
      : null
  }
  // Under a roof there is no main road: whoever falls there comes down on the highest strip below him. If there is none right below, the nearest lower one takes him while he falls, and its bank leads him in when he is down.
  // Only if there is no lower one at all he goes back to the strip that his came from
  cave(o, k, r, u, q) {
    const x = k.x,
      z = k.z,
      feet = k.y - FEET,
      L = this.c.len
    let best = -1e9,
      pick = null,
      pu = 0,
      pq = 0
    for (let i = 0; i < this.list.length; i++) {
      const f = this.list[i]
      if (f === r || !f.roof.length || !f.inbox(x, z)) continue
      f.find(x, z)
      if (f.u < 0 || f.u > f.long || !f.roofed(f.u) || Math.abs(f.q) > f.wide(f.u, f.q) || f.hole(f.u))
        continue
      const top = f.top(f.u, f.q)
      if (top <= feet + STEP && top > best) {
        best = top
        pick = f
        pu = f.u
        pq = f.q
      }
    }
    if (!pick) {
      let gap = 24 // m beside its edge at most
      for (let i = 0; i < this.list.length; i++) {
        const f = this.list[i]
        if (f === r || !f.roof.length || Math.abs(near(k.s - f.mid, L)) > f.reach) continue
        f.find(x, z)
        if (f.u < 0 || f.u > f.long || !f.roofed(f.u) || f.hole(f.u) || f.top(f.u, f.q) > feet + STEP)
          continue
        const e = Math.abs(f.q) - f.wide(f.u, f.q)
        if (e < gap) {
          gap = e
          pick = f
          pu = f.u
          pq = f.q
        }
      }
      if (pick) {
        o.leap = feet > pick.top(pu, pq) + STEP
        return this.put(o, pick, pu, pq, L * Math.round((k.s - pick.mid) / L))
      }
    }
    o.leap = !pick
    if (!pick) {
      pick = r.base(u) ?? r.begins ?? r.ends ?? r
      pick.find(x, z)
      pu = clamp(pick.u, 0, pick.long)
      pq = pick.q
    }
    return this.put(o, pick, pu, pq, L * Math.round((k.s - pick.mid) / L))
  }
  // The route beside r at its metre u, on side g of it: {o, u, q, room between both, side of o that faces r}. null: none within 24 m
  next(r, u, g, far = 24) {
    const p = r.point(u, g * r.half(u), {})
    let best = null
    for (const o of this.list) {
      if (o === r || o.d.kind === 'catch' || o.d.enter === 'leap') continue
      o.find(p.x, p.z)
      if (o.u <= 0 || o.u >= o.long || o.roofed(o.u) !== r.roofed(u)) continue // (a tunnel underneath is no neighbour)
      const room = Math.abs(o.q) - o.half(o.u)
      if (room > far || (best && room >= best.room)) continue
      const b = r.point(u, 0, {}),
        q = o.q,
        at = o.u
      o.find(b.x, b.z)
      if (o.q * q < 0 || Math.abs(o.q) < Math.abs(q)) continue // it has to face him
      best = { o, u: at, q, room, side: q < 0 ? -1 : 1 }
    }
    return best
  }
  // A route that one leaps onto counts its metres of the lap like the one beside it, so that a fall from one to the other neither wins nor loses any
  along(r) {
    if (r.d.lap) return
    const S = new Float64Array(r.n).fill(-1)
    let n = 0
    // Where it runs into the route it ends in, or into any other one or the main road, on one level with it, the metres of that one count: nobody jumps along the lap when he changes over
    const on = (i) => {
      const u = i * r.h,
        p = r.point(u, 0, {}),
        y = p.y
      for (const o of this.list) {
        if (o === r || (o !== r.ends && o.kind === 'catch')) continue
        o.find(p.x, p.z)
        if (
          o.u > 0 &&
          o.u < o.long &&
          Math.abs(o.q) < o.half(o.u) &&
          !o.hole(o.u) &&
          (o === r.ends || Math.abs(o.top(o.u, o.q) - y) <= STEP)
        )
          return o.s(o.u)
      }
      return !r.ends &&
        Math.abs(r.W[i]) < this.c.road.half(r.M[i]) &&
        Math.abs(y - this.c.ground(p.x, p.z)) <= STEP
        ? r.M[i]
        : -1
    }
    // Else the way it lies under: who falls from that one comes down here. Only then what runs beside it
    const under = (i) => {
      const u = i * r.h,
        p = r.point(u, 0, {}),
        y = p.y
      let best = -0.5,
        s = -1
      if (r.d.kind === 'catch')
        for (const o of this.list) {
          if (o === r || o.kind === 'catch') continue
          o.find(p.x, p.z)
          if (!(o.u > 0 && o.u < o.long)) continue
          const room = Math.abs(o.q) - o.half(o.u) - r.half(u)
          if (room < best && o.top(o.u, o.q) > y - STEP) {
            best = room
            s = o.s(o.u)
          }
        }
      // Where it reaches the main road as well, half way between both: one falls onto it from the one side and rolls onto it from the other
      const m = r.M[i],
        o = r.W[i]
      return s >= 0 && Math.abs(s - m) < 2 * AWAY && Math.abs(o) - r.E[i] < this.c.road.limit(m, o)
        ? (s + m) / 2
        : s
    }
    for (let i = 0; i < r.n; i++) {
      S[i] = on(i)
      if (S[i] < 0) S[i] = under(i)
      const w = S[i] < 0 ? (this.next(r, i * r.h, -1, 40) ?? this.next(r, i * r.h, 1, 40)) : null
      if (w) S[i] = w.o.s(w.u)
      if (S[i] >= 0) n++
    }
    if (n < r.n * 0.6) return
    const ends = [S.findIndex((x) => x >= 0), S.findLastIndex((x) => x >= 0)],
      rate = (S[ends[1]] - S[ends[0]]) / (ends[1] - ends[0])
    for (let i = 0; i < r.n; i++)
      if (S[i] < 0)
        S[i] =
          i < ends[0]
            ? S[ends[0]] - (ends[0] - i) * rate
            : i > ends[1]
              ? S[ends[1]] + (i - ends[1]) * rate
              : S[i - 1] + rate
    for (let k = 0; k < 3; k++) {
      const T = S.slice()
      for (let i = 0; i < r.n; i++) {
        let a = 0,
          b = 0
        for (let j = -4; j <= 4; j++) {
          const m = Math.min(-j + i < 0 ? 0 : 9, i, r.n - 1 - i, 4)
          if (Math.abs(j) <= m) {
            a += T[i + j]
            b++
          }
        }
        S[i] = a / b
      }
    }
    for (let i = 1; i < r.n; i++) S[i] = Math.max(S[i], S[i - 1] + 0.3 * r.h)
    r.S.set(S)
    for (const p of r.pads) p.s = r.s(p.u)
    r.from = S[0]
    r.to = S[r.n - 1]
    r.mid = (r.from + r.to) / 2
    r.reach = Math.max(...[...r.M].map((s) => Math.abs(s - r.mid)), (r.to - r.from) / 2) + 6
  }
  // Does the main road lie between the edge of r and the route beside it?
  parted(r, u, g, w) {
    const c = this.c,
      a = r.point(u, g * r.half(u), {}),
      b = w.o.point(w.u, w.side * w.o.half(w.u), {}),
      n = Math.max(1, Math.ceil(w.room))
    for (let i = 0; i <= n; i++) {
      const m = this.main(a.x + (c.dx(b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, r.mix(r.M, u))
      if (Math.abs(m.side) < c.road.half(m.s) + 0.5) return true
    }
    return false
  }
  // Below an open edge the slope up to the foot of the rock belongs to the route beside it: whoever falls is on that one at once, and its bank leads him down into it
  talus(r) {
    for (const g of [-1, 1])
      for (let i = 0; i < r.n; i++) {
        const u = i * r.h
        if (r.hole(u) || r.wall(u, g) || r.roofed(u)) continue
        const w = this.next(r, u, g, 16)
        if (!w || w.room < 0 || r.top(u, g * r.half(u)) < w.o.top(w.u, 0) + 1 || this.parted(r, u, g, w))
          continue
        const T = w.side < 0 ? w.o.TL : w.o.TR,
          k = w.u / w.o.h
        for (const j of [Math.floor(k), Math.ceil(k)]) if (j < w.o.n) T[j] = Math.max(T[j], w.room + 0.05)
        w.o.beside = true
      }
    for (const o of this.list)
      if (o.beside) {
        o.beside = false // no holes, and a slant where it begins and ends
        for (const T of [o.TL, o.TR]) {
          for (let i = 1; i < o.n; i++) T[i] = Math.max(T[i], T[i - 1] - SLANT * o.h)
          for (let i = o.n - 1; i--;) T[i] = Math.max(T[i], T[i + 1] - SLANT * o.h)
        }
      }
  }
  // A raised route stands on rock: whoever is lower than its surface goes round it, and before a leap onto it he is led past its front.
  // Not where it crosses the main road, nor over its own gaps. Then it takes its room from the routes beside it.
  stand(r) {
    const c = this.c,
      g = r.W[r.n >> 1] < 0 ? -1 : 1,
      k = g < 0 ? 0 : 1,
      T = this.foot[k],
      U = this.back[k],
      H = this.tall[k],
      n = T.length,
      own = new Set()
    const put = (s, x, y, h) => {
      const i = this.node(s)
      own.add(i)
      if (x < T[i]) {
        T[i] = x
        H[i] = h
      }
      U[i] = U[i] > 1e8 ? y : Math.max(U[i], y)
    }
    let s0 = 0,
      x0 = 0,
      y0 = 0,
      h0 = 0
    for (let u = 0; u <= r.long; u += 1) {
      if (r.hole(u)) continue
      const p = r.point(u, -g * r.half(u), {}),
        h = p.y - c.ground(p.x, p.z) - STEP - 0.3
      if (h < 0.4) continue
      const m = this.main(p.x, p.z, r.mix(r.M, u)),
        x = m.side * g,
        s = m.s,
        e = r.point(u, g * r.half(u), {}),
        y = this.main(e.x, e.z, r.mix(r.M, u)).side * g
      if (x < c.road.half(s) + KART) continue
      if (!h0) {
        s0 = s
        x0 = x
        y0 = y
        h0 = h
        this.room(r, u)
      }
      put(s, x, Math.max(y, x + 2), h)
      this.room(r, u)
    }
    if (!h0) return
    // The way to its front: a slant that leads past it on the inside
    if (r.d.enter === 'leap')
      for (let d = 0; d < FRONT; d += c.size)
        put(s0 - d, Math.max(this.rim(s0 - d, g), x0 - 1) + SLANT * d, y0 + 40, h0)
    for (const i of own)
      for (let d = 1; d < 8; d++) {
        const b = (i + d) % n
        if (T[b] < 1e8) break
        const e = [1, 2, 3, 4, 5, 6, 7, 8].find((q) => own.has((b + q) % n))
        if (!e) break
        const a = (b + n - 1) % n
        T[b] = T[a]
        U[b] = U[a]
        H[b] = H[a]
      }
  }
  // What stands inside the edge of another route takes its room: there its ground ends earlier
  room(r, u) {
    for (const o of this.list)
      if (o !== r && o.d.kind !== 'catch' && !(r.kind === 'catch' && o === r.ends))
        for (const q of [-1, 1]) {
          const p = r.point(u, 0, {})
          o.find(p.x, p.z)
          if (o.u <= 0 || o.u >= o.long || o.q * q < 0 || o.wall(o.u, q) === false) continue
          const e = [-1, 1]
            .map((d) => {
              const a = r.point(u, d * r.half(u), {})
              o.find(a.x, a.z)
              return [Math.abs(o.q), o.u, o.q * q]
            })
            .sort((a, b) => a[2] - b[2])[0]
          const w = o.half(e[1]),
            cut = w - (e[2] - 0.2)
          if (
            cut <= 0 ||
            cut > w * (r.d.kind === 'catch' ? 0.85 : 0.6) ||
            (r.d.kind !== 'catch' && r.top(u, 0) - o.top(e[1], 0) < 1) ||
            Math.abs(r.top(u, 0) - o.top(e[1], 0)) > (r.d.kind === 'catch' ? 1 : DEEP)
          )
            continue
          const L = q < 0 ? o.L : o.R,
            i0 = Math.round(e[1] / o.h)
          for (let i = Math.max(0, i0 - 8); i <= Math.min(o.n - 1, i0 + 8); i++)
            L[i] = Math.min(L[i], -cut + Math.max(0, Math.abs(i - e[1] / o.h) - 1) * o.h * 0.12)
        }
  }
  // Does a floor for the fallen lie there?
  // Ground from its edge on to the main road's own limit, on the side where that lies: whoever comes down between them lands on it, and has all of it before him
  fill(r) {
    const c = this.c,
      g = r.W[r.n >> 1] < 0 ? 1 : -1,
      A = g < 0 ? r.L : r.R,
      m = new Float32Array(r.n),
      step = 0.5 * r.h
    for (let i = 0; i < r.n; i++) {
      const u = i * r.h
      let x = 0
      for (; x < 30; x += 0.5) {
        const p = r.point(u, g * (r.E[i] + x + 0.5), {}),
          k = c.project(p.x, p.z)
        if (Math.abs(k.side) < c.road.limit(k.s, k.side) + 0.3) break
      }
      m[i] = x
    }
    for (let i = 1; i < r.n; i++) m[i] = Math.min(m[i], m[i - 1] + step)
    for (let i = r.n - 1; i--;) m[i] = Math.min(m[i], m[i + 1] + step)
    for (let i = 0; i < r.n; i++) A[i] = Math.max(A[i], m[i])
  }
  caught(x, z) {
    for (const o of this.list)
      if (o.kind === 'catch') {
        o.find(x, z)
        if (o.u > 0 && o.u < o.long && Math.abs(o.q) < (o.d.fill ? o.wide(o.u, o.q) : o.half(o.u))) return o
      }
    return null
  }
  // The main road's limit moves out where somebody can fall: beside open edges, under gaps and beyond an end in the air
  widen() {
    const c = this.c,
      road = c.road,
      N = c.count,
      h = c.size,
      need = [new Float64Array(N), new Float64Array(N)]
    let any = false
    const want = (s, side) => {
      const i = ((Math.round(s / h) % N) + N) % N,
        q = side < 0 ? 0 : 1
      need[q][i] = Math.max(need[q][i], Math.min(WIDEST, Math.abs(side)))
    }
    // A route high over the inside of a bend, where the main road's ground cannot reach: floors for the fallen (bowl) lie under most of its open edges. Neither of them moves the limit
    for (const r of this.list) {
      if (r.kind === 'catch' || r.roof.length) continue
      const under = new Set()
      let n = 0,
        yes = 0
      for (let i = 0; i < r.n; i++) {
        const u = i * r.h,
          w = r.E[i],
          o = r.W[i],
          g = o < 0 ? -1 : 1
        if (r.hole(u) || (r.wall(u, -1) && r.wall(u, 1)) || r.top(u, 0) < c.ground(r.X[i], r.Z[i]) + 1)
          continue
        for (const q of [-1, 1]) {
          if (r.wall(u, q)) continue
          n++
          const p = r.point(u, q * (w + 2), {}),
            f = this.caught(p.x, p.z)
          if (f && Math.abs(o) - w > road.limit(r.M[i], g) + 4) {
            yes++
            under.add(f)
          }
        }
      }
      if (yes > n / 2) {
        r.lone = true
        for (const f of under) f.bowl = true
      }
    }
    for (const r of this.list)
      for (let i = 0; i < r.n; i++) {
        const u = i * r.h,
          o = r.W[i],
          w = r.E[i],
          hole = r.hole(u),
          g = o < 0 ? -1 : 1
        if (r.roofed(u) || r.lone || r.bowl || r.d.lands || (r.d.sky && u >= r.gaps[0][0])) continue
        // Where a floor for the fallen runs beside the main road at its height, its ground is open for whoever rolls wide: rough, and he stays on the main road
        if (
          r.d.kind === 'catch' &&
          r.d.leave === 'lane' &&
          !hole &&
          Math.abs(o) - w < road.limit(r.M[i], g) &&
          Math.abs(r.top(u, 0) - c.ground(r.X[i], r.Z[i])) < STEP
        ) {
          want(r.M[i], o + g * w)
          continue
        }
        if ((!hole && r.top(u, 0) < c.ground(r.X[i], r.Z[i]) + 0.3) || (hole && this.caught(r.X[i], r.Z[i])))
          continue
        if (!hole && r.wall(u, -1) && r.wall(u, 1) && !(r.d.enter === 'leap' && u < 4)) continue
        const outer = hole || !r.wall(u, g)
        want(r.M[i], o + g * (outer ? w + CATCH : 1 - w))
      }
    // Under the way to a leap: from where he takes off to where it lands
    for (const r of this.list)
      if (r.d.enter === 'leap') {
        const v = r.d.via?.at(-1) ?? [r.from - 30, 0],
          p = c.at(v[0], v[1]),
          n = Math.ceil(Math.hypot(r.X[0] - p.x, r.Z[0] - p.z) / 2)
        for (let i = 0, s = v[0]; i <= n; i++) {
          const m = this.main(lerp(p.x, r.X[0], i / n), lerp(p.z, r.Z[0], i / n), s)
          s = m.s
          want(s, m.side + Math.sign(m.side || 1) * (i < n ? CATCH : 0))
        }
      }
    for (let q = 0; q < 2; q++) {
      const T = need[q]
      if (!T.some((x) => x)) continue
      any = true
      for (let k = 0; k < 2; k++) {
        for (let i = 0; i < 2 * N; i++) T[i % N] = Math.max(T[i % N], T[(i + N - 1) % N] - LEAD * h)
        for (let i = 2 * N; i--;) T[i % N] = Math.max(T[i % N], T[(i + 1) % N] - LEAD * h)
      }
      for (let i = 0; i < N; i++) {
        // Not over the middle of the bend, and not onto another stretch of road
        const bend = road.data ? road.bend(i) * (q ? 1 : -1) : 0
        if (bend > 0) T[i] = Math.min(T[i], 0.92 / bend)
        const was = road.limit(i * h, q ? 1 : -1)
        if (T[i] <= was + 0.05) continue
        const p = c.nodes[i],
          g = q ? 1 : -1
        let most = T[i]
        for (let d = was + 2; d <= T[i] + 4; d += 2) {
          const e = c.project(p.x + g * d * Math.cos(p.a), p.z + g * d * Math.sin(p.a))
          if (Math.abs(near(e.s - i * h, c.len)) > 18) {
            most = Math.max(was, d - 6)
            break
          }
        }
        // Out there every point still has to belong to this metre of the road
        for (const L = c.len + i * h; most > was; most = Math.max(was, most - 1)) {
          const x = p.x + g * most * Math.cos(p.a),
            z = p.z + g * most * Math.sin(p.a),
            e = c.project(x, z, L - 0.8),
            f = c.project(x, z, L + 0.8)
          if (Math.abs(e.s - L) < 0.8 && Math.abs(f.s - L) < 0.8 && Math.abs(e.side - g * most) < 0.1) break
        }
        T[i] = most
      }
      // Once more, so that no cap leaves a corner sticking out
      const S = T.map((x, i) =>
        Math.min(
          x,
          ...[1, 2, 3, 4, 5, 6].flatMap((k) =>
            [T[(i + k) % N] || 1e9, T[(i + N - k) % N] || 1e9].map((y) => y + k * h)
          )
        )
      )
      for (let i = 0; i < N; i++) road.push(i, q, S[i])
    }
    this.any = any
  }
}
