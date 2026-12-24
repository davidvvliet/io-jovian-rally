// Callisto's road changes while you race. Dark dust lies on hard, bright ice: it grips. Every kart sweeps some of it away and
// throws it to both sides. The bare ice rolls faster and holds less, so the line everybody takes gets quicker and more
// dangerous with every lap, and the grip is beside it. The strike on the last lap throws new dust over everything.
//   const d=new Dust(course)              one for each race; course.road asks it through `skin`. strew(course) does both
//   d.step(dt,karts,at)                   once per tick, karts in a fixed order: player, then rivals by number. at: seconds since the strike or null
//   d.lie(s,side)                         how much lies there: 0 bare ice, 1 as on the first lap, more where it was thrown
//   d.lean(k,s,o)                         a rival looks for ice on the straights and for grip in the bends
//   d.look() -> Uint8Array                for the ground shader, across x along, two numbers each: how much (160 = 1) and how it slopes
//                                         to the side (128 = level). d.fresh says that it has changed
// Nothing here uses chance after the start: the same karts give the same road
export const WIDE = 11.25,
  CELL = 0.375 // metres from the middle to the edge of the map, and one cell across
// hold: share of the grip on bare ice. slide: a long slide digs its edges in and keeps its speed there (GRIP.carve in tyres.js): ice is for sliding
// edge: with this much dust or less it is ice, up to that much it is not. Close together, so that one sees and feels where a lane ends
export const ICE = { hold: 0.78, pace: 1.09, slide: 1, edge: [0.32, 0.82] },
  THICK = { hold: 1.04, drag: 0.3, most: 1.35 } // thick dust: a little more grip, and it brakes. Whoever runs wide pays, whoever keeps to the swept line does not (pays.mjs)
// At -140 degrees ice is not slippery: it has to be warmed first. A wheel that only rolls or brakes stands on cold ice, and that holds. Full gas or a slide melt a film under
// themselves (that is ICE.hold), and front wheels that stand across and scrub straight on make it wet. So a clean line pays: slow down before the bend, roll through it, gas once it opens
// hold: grip on cold ice. wet: under scrubbing front wheels, for who does not slide. melt, freeze: s it takes
export const COLD = { hold: 0.93, wet: 0.78, melt: 0.3, freeze: 0.18 }
// What the ice under him holds more or less than ICE.hold, as a share of the grip. A slide has its edges dug in and is not asked
export const chill = (k, input, ice, dt) => {
  const to = k.drift
    ? 0
    : 1 - Math.min(1, Math.max(input.brake ? 0 : +input.gas || 0, k.boost > 0 ? 1 : 0, 2 * k.wash))
  k.cold += (to - k.cold) * Math.min(1, dt / (to < k.cold ? COLD.melt : COLD.freeze))
  return ice * ((COLD.hold - ICE.hold) * k.cold - (k.drift ? 0 : (ICE.hold - COLD.wet) * k.wash))
}
export const SWEEP = {
  wheel: 0.95,
  half: 0.45,
  take: 0.6,
  wash: 0.45,
  slide: 1.7,
  boost: 1.5,
  throw: 0.55,
  far: 1.5,
  behind: 2.6,
} // take: share of what lies there that one pass of a wheel takes
const M = Math.round((2 * WIDE) / CELL),
  wrap = (n, m) => ((n % m) + m) % m,
  ease = (x) => {
    x = x < 0 ? 0 : x > 1 ? 1 : x
    return x * x * (3 - 2 * x)
  }
export const STRIKE = { s: 698, off: -26, speed: 150, more: 1.12 } // where the rock comes down beside the road, how fast the dust front runs, how much it leaves
// The dust of a new race goes onto the road, together with what the crater wall does to the tyres. Before the rivals plan their speeds: who has raced here before would else plan on the swept road of his last race, and drive another race than everybody else
// A course that nobody has raced on yet gets the same (late: only when somebody asks), so that a plan made before the first race is no other one either
export function strew(c, late = false) {
  let d = late ? null : new Dust(c)
  c.road.skin = (f, s, side, t) => {
    d ??= new Dust(c)
    d.skin(f, s, side, t)
    f.bank = 0
    c.wall.skin(f, s, side)
  }
  return d
}
export class Dust {
  constructor(c) {
    this.c = c
    this.n = c.count
    this.h = c.len / c.count
    this.d = new Float32Array(this.n * M)
    this.pic = new Uint8Array(this.n * M * 2)
    this.fresh = true
    this.done = null
    // As it has settled: thinner on the crown of the road, a good deal thicker along the edges, in long soft drifts
    let q = 71993
    const rnd = () => {
      q = Math.imul(q ^ (q >>> 15), 1 | q)
      q ^= q + Math.imul(q ^ (q >>> 7), 61 | q)
      return ((q ^ (q >>> 14)) >>> 0) / 4294967296
    }
    const K = 48,
      A = Array.from({ length: K * 6 }, rnd),
      at = (i, j) => A[wrap(i, K) * 6 + Math.min(5, j)]
    this.rest = new Float32Array(this.n * M)
    for (let i = 0; i < this.n; i++)
      for (let j = 0; j < M; j++) {
        const u = (i / this.n) * K,
          v = (j / (M - 1)) * 4,
          a = Math.floor(u),
          b = Math.floor(v),
          x = ease(u - a),
          y = ease(v - b),
          w =
            (at(a, b) * (1 - x) + at(a + 1, b) * x) * (1 - y) +
            (at(a, b + 1) * (1 - x) + at(a + 1, b + 1) * x) * y
        const o = Math.abs((j + 0.5) * CELL - WIDE)
        this.rest[i * M + j] = 0.93 + 0.1 * w + 0.35 * ease((o - 4.5) / 4)
      }
    // Nothing stays lying on a slope: the crater wall is bare ice from the first lap to the last
    this.most = new Float32Array(this.n * M).fill(THICK.most)
    if (c.wall)
      for (let i = 0; i < this.n; i++)
        for (let j = 0; j < M; j++) {
          const k = ease((c.wall.steep((i + 0.5) * this.h, (j + 0.5) * CELL - WIDE) - 0.1) / 0.24),
            p = i * M + j
          this.most[p] += (0.1 - THICK.most) * k
          this.rest[p] = Math.min(this.rest[p], this.most[p])
        }
    this.d.set(this.rest)
    for (let i = 0; i < this.n; i++) this.paint(i)
    this.planned = true // rivals plan once, on the road as it is now
  }
  // The picture shows what a kart feels there (under), so the edge one sees is the edge one feels
  paint(i) {
    const { d, pic } = this,
      a = i * M,
      e = M - 1
    for (let j = 0; j <= e; j++) {
      const l = j - OUT,
        r = j + OUT,
        L = l < 0 ? d[a] : d[a + (l | 0)] * (1 - l + (l | 0)) + d[a + (l | 0) + 1] * (l - (l | 0)),
        R = r >= e ? d[a + e] : d[a + (r | 0)] * (1 - r + (r | 0)) + d[a + (r | 0) + 1] * (r - (r | 0)),
        k = (a + j) * 2
      pic[k] = Math.min(255, (0.34 * L + 0.32 * d[a + j] + 0.34 * R) * 160 + 0.5)
      pic[k + 1] = Math.max(
        0,
        Math.min(255, 128.5 + 96 * (d[a + (j ? j - 1 : 0)] - d[a + (j < e ? j + 1 : e)]))
      )
    }
    this.fresh = true
  }
  look() {
    return this.pic
  }
  lie(s, side, d = this.d) {
    const f = wrap(s, this.c.len) / this.h - 0.5,
      i = Math.floor(f),
      u = f - i,
      g = Math.min(M - 1.001, Math.max(0, (side + WIDE) / CELL - 0.5)),
      j = Math.floor(g),
      v = g - j,
      a = wrap(i, this.n) * M + j,
      b = wrap(i + 1, this.n) * M + j
    return (d[a] * (1 - v) + d[a + 1] * v) * (1 - u) + (d[b] * (1 - v) + d[b + 1] * v) * u
  }
  // What a kart stands on: both wheel tracks and the ground between them, so that no edge is sharper than a kart is wide
  under(s, side, d = this.d) {
    return (
      0.34 * this.lie(s, side - SWEEP.wheel, d) +
      0.32 * this.lie(s, side, d) +
      0.34 * this.lie(s, side + SWEEP.wheel, d)
    )
  }
  // Beside the road its shoulder brakes a kart already, .74 v: the dust that lies there may not come on top, or the ground would brake harder than the brakes (stop.mjs)
  // Without a time somebody plans: he gets the road as every race begins, not as the last race left it. A plan is kept, so it may not depend on who drove here before
  skin(f, s, side, t) {
    const d = this.under(s, side, t === undefined ? this.rest : this.d),
      ice = ease((ICE.edge[1] - d) / (ICE.edge[1] - ICE.edge[0])),
      more = d > 1 ? (d - 1) / (THICK.most - 1) : 0
    f.hold = 1 - (1 - ICE.hold) * ice + (THICK.hold - 1) * more
    f.pace = 1 + (ICE.pace - 1) * ice
    f.drag = more > 0 ? THICK.drag * more * (1 - ease(Math.abs(side) - this.c.road.half(s) + 0.5)) : 0
    f.ice = ICE.slide * ice
  }
  sweep(k, dt) {
    if (k.air > 0 || k.fly > 0 || k.leap || Math.abs(k.side) > WIDE + 1) return
    const v = Math.abs(k.speed)
    if (!(v > 2)) return
    // Behind the rear wheels: nobody drives on ice that he has only just laid bare himself
    const i = Math.floor(wrap(k.s - SWEEP.behind, this.c.len) / this.h) % this.n,
      d = this.d,
      go = ((v * dt) / this.h) * (k.drift ? SWEEP.slide : 1) * (k.boost > 0 ? SWEEP.boost : 1)
    const x = (k.side + WIDE) / CELL - 0.5,
      r = (SWEEP.wheel + SWEEP.half + 0.4) / CELL,
      a = Math.max(0, Math.ceil(x - r)),
      b = Math.min(M - 1, Math.floor(x + r))
    let got = 0
    for (let j = a; j <= b; j++) {
      const o = Math.abs(j - x) * CELL,
        w = ease(1.35 - Math.abs(o - SWEEP.wheel) / SWEEP.half),
        t =
          (1 - Math.pow(1 - (SWEEP.take * w + SWEEP.wash * (o < SWEEP.wheel ? 1 : 0) * (1 - w)), go)) *
          d[i * M + j]
      d[i * M + j] -= t
      got += t
    }
    // It lands beside the kart, most of it close by, in a slide on the outside
    const n = Math.round(SWEEP.far / CELL),
      c = k.drift ? Math.sign(k.drift) : 0
    let sum = 0
    for (let q = 1; q <= n; q++) sum += 1 - (q - 1) / n
    for (let q = 1; q <= n; q++)
      for (const e of SIDES) {
        const j = e < 0 ? a - q : b + q
        if (j < 0 || j >= M) continue
        const p = i * M + j
        d[p] = Math.min(
          this.most[p],
          d[p] + (got * SWEEP.throw * 0.5 * (1 - c * e * 0.7) * (1 - (q - 1) / n)) / sum
        )
      }
    this.paint(i)
  }
  step(dt, karts, at) {
    for (let i = 0; i < karts.length; i++) this.sweep(karts[i], dt)
    if (at !== null && at !== undefined) this.fall(at)
  }
  // The front of the dust runs out from the strike. Behind it lies more than on the first lap
  fall(at) {
    if (!this.done) {
      this.done = new Uint8Array(this.n)
      const p = this.c.at(STRIKE.s, STRIKE.off)
      this.dist = Float32Array.from({ length: this.n }, (_, i) => {
        const q = this.c.at((i + 0.5) * this.h)
        return Math.hypot(q.x - p.x, q.z - p.z)
      })
      this.left = this.n
    }
    if (!this.left) return
    const r = at * STRIKE.speed
    for (let i = 0; i < this.n; i++) {
      if (this.done[i] || this.dist[i] > r) continue
      this.done[i] = 1
      this.left--
      const near = ease(1 - this.dist[i] / 260)
      for (let j = 0; j < M; j++) {
        const p = i * M + j
        this.d[p] = Math.min(
          this.most[p],
          Math.max(this.d[p], this.rest[p] * (0.97 + (STRIKE.more - 0.97) * near))
        )
      }
      this.paint(i)
    }
  }
  // k.lean: metres beside the line he would take on the first lap. Slow, so that nobody swerves into his neighbour
  seek(k, s, line, bend, dt) {
    const o = line + (k.lean || 0),
      here = this.under(s, o),
      L = this.under(s, o - 1.1),
      R = this.under(s, o + 1.1),
      grip = Math.abs(bend) > 0.017 ? 1 : -1
    let want = 0
    if (Math.abs(L - here) + Math.abs(R - here) > 0.06) want = grip * (R - L)
    const go = Math.max(-1.3, Math.min(1.3, want * 5)) - (k.lean || 0) * 0.25
    k.lean = Math.max(-2.6, Math.min(2.6, (k.lean || 0) + go * dt))
  }
}
const SIDES = [-1, 1],
  OUT = SWEEP.wheel / CELL
export const ACROSS = M
