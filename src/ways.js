// How a driver takes a route: his line from the main road through it and back, and how fast. Planned once per course, like racingLine in rivals.js.
// A way has its own metres w: the last `lead` metres of the main road before the route, the route, and `tail` metres of the main road after it.
//   way.fill(o,k,s,ahead)   the line `ahead` metres after s for kart k: o.d (in the side of the road he is on), o.m, o.k, o.v, o.c. false: none of his business
//   way.least, way.hop      m/s at the edge of its gaps, or at the take-off of the leap onto it, below which he falls short. 0: nothing to leap. hop: only with a hop at the edge
//   way.gain                s it saves against the main line by plan, without boosts
//   way.spot(w,out)         {x,z,a} of the line, for test drivers
import { clamp, lerp, TAU } from './mesh.js'
import { holds, fade } from './tyres.js'
import { LANE, STEP, jets, laneOf } from './routes.js'
import { relax, loaded, pull } from './rivals.js'

const SPACE = 2.5,
  LEADS = 95,
  TAILS = 60,
  angle = (a) => a - TAU * Math.round(a / TAU),
  ease = (x) => {
    x = clamp(x)
    return x * x * (3 - 2 * x)
  }
const INSET = [1.95, 1.25] // m from a wall and from an open edge that he keeps the middle of his kart
// When each level takes a route of a kind, and how often he then gets it wrong. Rookie, Sport, Pro, Expert
const RUN = 5,
  LAND = 6 // m before a gap from which on his line is straight, and m behind it to where he comes down
const CALM = 0.94 // of the planned speed: a route has no run-off to use up
export const TASTE = {
  normal: [0.6, 0.65, 0.65, 0.6],
  risky: [0.04, 0.3, 0.5, 0.65],
  master: [0, 0.04, 0.6, 1.05],
}
export const BOTCH = { normal: [0, 0, 0, 0], risky: [1, 0.35, 0.22, 0.1], master: [1, 1, 0.18, 0.12] }

// The road that a route leaves and comes back to, as its line sees it: place, his own line there, how wide it is and what it is made of. h: the way along another route, null: the main road.
// A side way is short, and its host ends before the last metres of its line: from there on (and before it begins) it is the main road again
const bed = (course, main, mix, h) => {
  const own = {
    at: (s) => course.at(s),
    spot: (s, x) => course.at(s, x),
    half: (s) => course.road.half(s),
    feel: (s, x) => course.road.feel(s, x),
    D: (s) => mix(main.D, s),
    V: (s) => mix(main.V, s),
    K: (s) => mix(main.K, s),
  }
  if (!h) return own
  const r = h.r,
    on = (s) => {
      const u = r.metre(s)
      return u >= 0 && u <= r.long
    },
    get = (A, s) => {
      const f = clamp((h.lead + r.metre(s)) / h.h, 0, h.n - 1.001),
        i = f | 0
      return lerp(A[i], A[i + 1], f - i)
    }
  return {
    at: (s) => (on(s) ? r.point(r.metre(s), 0, {}) : own.at(s)),
    spot: (s, x) => (on(s) ? r.point(r.metre(s), x, {}) : own.spot(s, x)),
    half: (s) => (on(s) ? r.half(r.metre(s)) : own.half(s)),
    feel: (s, x) => (on(s) ? r.feel(r.metre(s), x) : own.feel(s, x)),
    D: (s) => (on(s) ? get(h.D, s) : own.D(s)),
    V: (s) => get(h.V, s),
    K: (s) => get(h.K, s),
    on,
  }
}
// All of them, those that others leave first
export function waysOf(course, T, plan) {
  const list = course.road.routes.list,
    out = []
  for (const side of [false, true])
    for (const r of list)
      if (!!(r.begins || r.ends) === side)
        out[r.k - 1] = r.kind === 'catch' ? new Floor(course, T, r) : new Way(course, T, r, plan, out)
  return out
}
export class Way {
  constructor(course, T, r, plan, ways = []) {
    const main = plan.lines[0],
      N = course.count,
      G = pull(course, T),
      mix = (A, s) => {
        const f = (((s % course.len) + course.len) % course.len) / course.size,
          i = Math.floor(f) % N
        return lerp(A[i], A[(i + 1) % N], f - Math.floor(f))
      }
    this.r = r
    this.k = r.k
    const via = r.d.enter === 'leap' ? (r.d.via ?? []) : [],
      ramps =
        via.length || r.begins
          ? []
          : course.jumps.filter((j) => r.from - j.s > 6 && r.from - j.s < LEADS + 20),
      room = r.begins ? r.begins.metre(r.from) - 4 : 1e9,
      lead = (this.lead = via.length
        ? Math.max(LEADS, r.from - via[0][0] + 45)
        : Math.min(room, Math.max(LEADS, ...ramps.map((j) => r.from - j.s + 40)))),
      h = (this.h = SPACE),
      a = Math.round(lead / h),
      b = a + Math.max(4, Math.round(r.long / h)),
      n = (this.n = b + 1 + Math.round(TAILS / h)),
      f = () => new Float64Array(n)
    this.wide = r.long / (b - a) // the route's own spacing, near enough to h
    const g = { n, h, step: 0, X: f(), Z: f(), U: f(), V: f(), px: f(), pz: f(), W: f() },
      d = f(),
      lo = f(),
      hi = f(),
      w = f().fill(1),
      air = new Uint8Array(n),
      fall = f(),
      on = []
    this.a = a
    this.b = b
    if (lead < 40)
      throw Error(
        'routes: ' +
          r.id +
          ' leaves ' +
          r.begins.id +
          ' too early: nobody could choose it. ' +
          Math.round(room) +
          ' m after it begins, 40 are needed'
      )
    const before = bed(course, main, mix, r.begins && ways[r.begins.k - 1]),
      after = bed(course, main, mix, r.ends && ways[r.ends.k - 1]),
      other = r.begins ? before : after // other: what he drives along if he does not take it
    this.home = r.begins?.k ?? 0
    this.back = r.ends?.k ?? 0
    for (let i = 0; i < n; i++) {
      const strip = i >= a && i <= b,
        u = (i - a) * this.wide,
        s = i < a ? r.from - (a - i) * h : r.to + (i - b) * h
      if (strip) {
        const p = r.point(Math.min(u, r.long), 0),
          v = Math.min(u, r.long),
          e = r.half(v)
        g.X[i] = p.x
        g.Z[i] = p.z
        g.U[i] = Math.cos(p.a)
        g.V[i] = Math.sin(p.a)
        lo[i] = -Math.max(0, e - INSET[r.wall(v, -1) ? 0 : 1])
        hi[i] = Math.max(0, e - INSET[r.wall(v, 1) ? 0 : 1])
        if (r.hole(v)) {
          air[i] = 1
          w[i] = 2.5
        } else fall[i] = r.mix(r.F, v)
        on.push({ hold: 1, ice: 0, ...pick(r.feel(v, 0)) })
      } else {
        const R = i < a ? before : after,
          p = R.at(s),
          e = Math.max(0, R.half(s) - 1.9)
        g.X[i] = p.x
        g.Z[i] = p.z
        g.U[i] = Math.cos(p.a)
        g.V[i] = Math.sin(p.a)
        lo[i] = -e
        hi[i] = e
        // Beside a block that Io's tide has raised: well clear of its face, on the side the route is on
        // Only if the mouth is close behind it: further on there is time to change over
        if (!via.length && !R.on && course.tide?.split(s) && !(r.from > course.tide.split(s).to + 45)) {
          if (r.W[i < a ? 0 : r.n - 1] > 0) lo[i] = Math.min(hi[i], 3.2)
          else hi[i] = Math.max(lo[i], -3.2)
        }
        const own = R.D(s),
          far = i < a ? (a - i) / a : (i - b) / (n - 1 - b)
        d[i] = clamp(lerp(i < a ? r.W0 : r.W1, own, ease(far)), lo[i], hi[i])
        const q = R.spot(s - 4, own).y,
          t = R.spot(s + 4, own).y
        fall[i] = 2 * R.spot(s, own).y - q - t
        on.push(pick(R.feel(s, d[i])))
      }
    }
    // The way to a leap: through the points its author gave, then straight through the air. Where he takes off and comes down: so that he has to turn least before and after
    if (r.d.enter === 'leap') {
      const points = via.length ? via : [[r.from - 30, 0]],
        [s0, x0, slack = 0.5] = points.at(-1),
        first = (this.off = clamp(a - Math.round((r.from - s0) / h), 3, a - 1)),
        fly = first + 1,
        down = a + Math.round(6 / this.wide)
      for (const [s, x, free = 0.5] of points.slice(0, -1)) {
        const i = clamp(a - Math.round((r.from - s) / h), 2, first - 2)
        for (let k = -1; k <= 0; k++) {
          lo[i + k] = x - free
          hi[i + k] = x + free
          d[i + k] = x
        }
      }
      this.spot0 = s0
      this.ramp = course.jumps.some((j) => Math.abs(j.s - s0) < 8)
      let best = 1e9,
        P = null,
        Q = null
      for (let i = -2; i <= 2; i++)
        for (let k = -4; k <= 4; k++) {
          const e = r.half(6) - 1.7,
            p = course.at(s0, x0 + (slack * i) / 2),
            q = r.point(6, (e * k) / 4, {}),
            t = Math.atan2(q.x - p.x, -(q.z - p.z)),
            cost = 1.6 * angle(t - p.a) ** 2 + angle(q.a - t) ** 2 + 0.004 * (k / 4) ** 2
          if (cost < best) {
            best = cost
            P = this.from = p
            Q = this.onto = q
            this.takeoff = angle(t - p.a)
            this.landing = angle(q.a - t)
          }
        }
      const tx = Q.x - P.x,
        tz = Q.z - P.z
      for (let i = first; i <= down; i++) {
        d[i] = ((P.x - g.X[i]) * tz - (P.z - g.Z[i]) * tx) / (g.U[i] * tz - g.V[i] * tx)
        lo[i] = hi[i] = d[i]
        if (i >= fly && i < a) air[i] = 1
      }
    }
    // The same over every gap further on: nobody can follow a bend in the air. A few metres before the edge he points at where he wants to come down
    const flights = []
    for (const [u0, u1] of r.gaps) {
      // (a long flight, `sky`, is steered on the way)
      if (r.d.sky || u1 > r.long - 8 || u0 < 12) continue
      const i0 = Math.max(a + 2, a + Math.floor((u0 - RUN) / this.wide)),
        i1 = Math.min(b - 2, a + Math.ceil((u1 + LAND) / this.wide)),
        v0 = (i0 - a) * this.wide,
        v1 = (i1 - a) * this.wide,
        from = r.heading(Math.max(0, v0 - 10)),
        to = r.heading(Math.min(r.long, v1 + 12))
      if (flights.length && i0 <= flights.at(-1)[1]) continue
      let best = 1e9,
        P = null,
        Q = null
      for (let j = -4; j <= 4; j++)
        for (let k = -4; k <= 4; k++) {
          const p = r.point(v0, ((r.half(v0) - 1.7) * j) / 4, {}),
            q = r.point(v1, ((r.half(v1) - 1.7) * k) / 4, {}),
            t = Math.atan2(q.x - p.x, -(q.z - p.z))
          let cost =
            (r.d.bend ? 1.3 : 1.6) * angle(t - from) ** 2 +
            (r.d.bend ? 1.3 : 1) * angle(to - t) ** 2 +
            0.004 * ((j / 4) ** 2 + (k / 4) ** 2)
          for (const u of [u0, u1 + 1]) {
            const w = (u - v0) / (v1 - v0)
            r.find(lerp(p.x, q.x, w), lerp(p.z, q.z, w))
            cost += Math.max(0, Math.abs(r.q) - r.half(u) + 1.2)
          } // over the edges themselves he has to be on the road
          if (cost < best) {
            best = cost
            P = p
            Q = q
          }
        }
      const tx = Q.x - P.x,
        tz = Q.z - P.z
      for (let i = i0; i <= i1; i++)
        d[i] = lo[i] = hi[i] = ((P.x - g.X[i]) * tz - (P.z - g.Z[i]) * tx) / (g.U[i] * tz - g.V[i] * tx)
      flights.push([i0, i1])
    }
    for (const i of [0, 1, n - 2, n - 1]) lo[i] = hi[i] = d[i]
    relax(g, d, lo, hi, w, 1e-4, this.off === undefined ? 500 : 1500)
    // Where it runs, how it bends, and how fast that goes
    const X = (this.X = f()),
      Z = (this.Z = f()),
      K = (this.K = f()),
      V = (this.V = f()),
      C = (this.C = f()),
      D = (this.D = f()),
      E = (this.E = f()),
      G0 = (this.G = r.begins || r.ends ? f() : this.E),
      raw = f(),
      ds = f()
    for (let i = 0; i < n; i++) {
      X[i] = g.X[i] + d[i] * g.U[i]
      Z[i] = g.Z[i] + d[i] * g.V[i]
    }
    const down = this.off === undefined ? 0 : a + Math.round(6 / this.wide) // evenly through the air: the main road's nodes end where the route's begin
    if (down)
      for (let i = this.off; i <= down; i++) {
        const u = (i - this.off) / (down - this.off)
        X[i] = lerp(this.from.x, this.onto.x, u)
        Z[i] = lerp(this.from.z, this.onto.z, u)
      }
    for (let i = 0; i < n - 1; i++) ds[i] = Math.hypot(X[i + 1] - X[i], Z[i + 1] - Z[i])
    ds[n - 1] = h
    for (let i = 1; i < n - 1; i++) {
      const p = Math.atan2(X[i] - X[i - 1], -(Z[i] - Z[i - 1])),
        q = Math.atan2(X[i + 1] - X[i], -(Z[i + 1] - Z[i]))
      raw[i] = (2 * angle(q - p)) / (ds[i - 1] + ds[i])
    }
    for (let i = 1; i < n - 1; i++) K[i] = (raw[i - 1] + 2 * raw[i] + raw[i + 1]) / 4
    // Where he comes down from a leap the line has a kink. He turns through it over the next metres, not at one point: no reason to brake before the leap
    if (down) {
      const i1 = Math.min(n - 3, down + Math.round(18 / this.wide)),
        way = (i) => Math.atan2(X[i + 1] - X[i], -(Z[i + 1] - Z[i])),
        k = angle(way(i1) - way(down - 1)) / ((i1 - down + 1) * h)
      for (let i = this.off + 1; i < down; i++) K[i] = 0
      for (let i = down; i <= i1; i++) K[i] = k
      this.soft = [down, i1, k]
    }
    for (const [i0, i1] of flights) {
      const i2 = Math.min(n - 3, i1 + Math.round(18 / this.wide)),
        way = (i) => Math.atan2(X[i + 1] - X[i], -(Z[i + 1] - Z[i])),
        k = angle(way(i2) - way(i1 - 1)) / ((i2 - i1 + 1) * h)
      for (let i = i0 + 1; i < i1; i++) K[i] = 0
      for (let i = i1; i <= i2; i++) K[i] = k
    }
    const ceiling = (k, fall, on) => {
      const ok = (v) => v * v * k < 0.95 * holds(v, loaded(T, fall, v, G), on.hold, 1, 0.7 * on.ice)
      if (ok(58)) return 70
      let a = 7,
        b = 58
      for (let i = 0; i < 11; i++) {
        const v = (a + b) / 2
        if (ok(v)) a = v
        else b = v
      }
      return a
    }
    for (let i = 0; i < n; i++) {
      V[i] = air[i]
        ? Math.min(70, Math.sqrt(24 / (Math.abs(K[i]) + 1e-5)))
        : ceiling(Math.abs(K[i]), fall[i], on[i])
      C[i] = K[i]
    }
    r.d.planned?.(this, air)
    V[n - 1] = Math.min(V[n - 1], after.V(r.to + (n - 1 - b) * h))
    V[0] = Math.min(V[0], before.V(r.from - lead))
    for (let i = n - 1; i--;) {
      const u = clamp((V[i + 1] ** 2 * Math.abs(K[i + 1])) / holds(V[i + 1], 1, 1, 1)),
        v = Math.sqrt(V[i + 1] ** 2 + (air[i] ? 0 : 2 * 0.72 * T.brake * (1 - 0.7 * u * u) * ds[i]))
      if (v < V[i]) {
        V[i] = v
        C[i] = C[i + 1]
      }
    }
    // The same line as seen from the main road and from the route
    let s = r.from - lead
    for (let i = 0; i < n; i++) {
      const m = course.road.routes.main(
        X[i],
        Z[i],
        i > a && i < b ? r.mix(r.M, (i - a) * this.wide) : i <= a ? r.from - (a - i) * h : r.to + (i - b) * h
      )
      s = m.s
      G0[i] = m.side
      const o = i <= (a + b) >> 1 ? r.begins : r.ends
      E[i] = o ? o.find(X[i], Z[i]).q : m.side
      r.find(X[i], Z[i])
      D[i] = r.q
    }
    const slope = (A) =>
      A.map(
        (_, i) =>
          (A[Math.min(n - 1, i + 1)] - A[Math.max(0, i - 1)]) /
          ((Math.min(n - 1, i + 1) - Math.max(0, i - 1)) * h)
      )
    this.DM = slope(D)
    this.EM = slope(E)
    this.GM = G0 === E ? this.EM : slope(G0)
    this.air = air
    this.ds = ds
    // What it saves by plan
    const drive = (count, V, K, ds, air, pace) => {
      let v = V[0],
        t = 0
      for (let i = 0; i < count - 1; i++) {
        const a = air(i)
          ? 0
          : v < T.top * pace(i)
            ? T.accel * fade(v, T.top * pace(i))
            : -T.bleed * (v - T.top * pace(i)) - 0.08 * Math.abs(K[i]) * v * v
        t += ds(i) / v
        v = Math.min(Math.sqrt(Math.max(25, v * v + 2 * a * ds(i))), V[i + 1])
      }
      return t
    }
    const m = Math.round((r.to + TAILS - r.from + lead) / h) + 1,
      W = (f) => Float64Array.from({ length: m }, (_, i) => f(r.from - lead + i * h)),
      MV = W(other.V),
      MK = W(other.K),
      p = W((s) => other.spot(s, other.D(s)).x),
      q = W((s) => other.spot(s, other.D(s)).z)
    this.main = drive(
      m,
      MV,
      MK,
      (i) => Math.hypot(p[i + 1] - p[i], q[i + 1] - q[i]),
      () => 0,
      () => 1
    )
    this.time = drive(
      n,
      V,
      K,
      (i) => ds[i],
      (i) => air[i],
      (i) => (i >= a && i <= b ? r.feel((i - a) * this.wide, 0).pace : 1)
    )
    this.gain = this.main - this.time
    // The slowest take-off that gets him over, and whether he has to hop at the edge for it
    this.least = 0
    this.hop = false
    const over = (y0, rise, ramp, far, to) => {
      const go = (hop) => {
        for (let v = 14; v < 58; v += 0.5) {
          const w = hop ? v * 0.955 : v,
            t = far / w,
            y =
              y0 +
              (hop
                ? jets(rise * v, v)
                : (ramp ? Math.max(3, 0.15 * v) : 0) + clamp(rise * v, -6, ramp ? 9 : 0.3 * v)) *
                t -
              (G * t * t) / 2
          if (y >= to - STEP) return v
        }
        return 99
      }
      let v = go(false)
      if (v > T.top * 0.98 && !ramp) {
        v = go(true)
        this.hop = true
      }
      this.least = Math.max(this.least, v)
    }
    if (!r.d.sky)
      for (const [u0, u1] of r.gaps)
        if (u1 < r.long)
          over(r.top(u0, 0), (r.top(u0, 0) - r.top(u0 - 3, 0)) / 3, false, u1 - u0, r.top(u1, 0))
    if (via.length) {
      const [s, x] = via.at(-1),
        p = course.at(s, x),
        q = course.at(s - 3, x),
        j = course.jumps.some((j) => Math.abs(j.s - s) < 5)
      over(
        p.y - 0.32 + (j ? 1.05 : 0) + (r.d.up ?? 0),
        (p.y - q.y) / 3,
        j,
        Math.hypot(r.X[0] - p.x, r.Z[0] - p.z),
        r.top(0, 0)
      )
    }
  }
  // Metres to his next edge, 1e9 if there is none
  edge(u) {
    if (this.off !== undefined && u < 0) return this.off * this.h - this.lead - u
    for (const g of this.r.gaps) if (g[0] > u) return g[0] - u
    return 1e9
  }
  fill(o, k, s, ahead) {
    const w = this.lead + this.r.metre(s) + ahead,
      f = w / this.h,
      i = Math.floor(f)
    if (i < 0 || i >= this.n - 1) return false
    // As seen from the road he is on: this route, the one it leaves or comes back to, or the main road
    const u = f - i,
      j = i + 1,
      lane = laneOf(k.side),
      on = lane === this.k,
      A = on ? this.D : lane ? this.E : this.G,
      M = on ? this.DM : lane ? this.EM : this.GM
    o.d = A[i] + (A[j] - A[i]) * u + LANE * lane
    o.m = M[i] + (M[j] - M[i]) * u
    o.k = this.K[i] + (this.K[j] - this.K[i]) * u
    o.v = (this.V[i] + (this.V[j] - this.V[i]) * u) * (i > this.a - 4 && i < this.b ? CALM : 1)
    o.c = this.C[i]
    return true
  }
  spot(w, out = {}) {
    const f = clamp(w / this.h, 0, this.n - 1.001),
      i = f | 0,
      u = f - i
    out.x = lerp(this.X[i], this.X[i + 1], u)
    out.z = lerp(this.Z[i], this.Z[i + 1], u)
    out.a = Math.atan2(this.X[i + 1] - this.X[i], -(this.Z[i + 1] - this.Z[i]))
    return out
  }
}
// A floor for the fallen: along its middle until it lets him go. Nobody chooses it
export class Floor {
  constructor(course, T, r) {
    this.strip = r
    this.k = r.k
    this.lead = -1e9
    this.least = 0
    this.hop = false
    this.gain = 0
    this.G = pull(course, T)
    this.T = T
  }
  edge() {
    return 1e9
  }
  fill(o, k, s, ahead) {
    if (k.side < 500) return false
    const r = this.strip,
      u = clamp(r.metre(s) + ahead, 0, r.long)
    o.d = LANE * this.k
    o.m = 0
    o.k = r.mix(r.K, u)
    o.c = o.k
    o.v = Math.min(this.T.top, Math.sqrt(11 / (Math.abs(o.k) + 1e-5)))
    return true
  }
}
const pick = (f) => ({ hold: f.hold, ice: f.ice })
