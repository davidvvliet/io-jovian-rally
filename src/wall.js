// Callisto's crater wall. From 740 to 900 m the road runs round the inside of the big crater, and the run-off on the outside
// curves up into its wall. The higher the faster, but it is the long way round. Speed decides how high one gets, the way in and the way out
// decide whether it pays. Too slow, and the slope takes you down again.
//   const w=new Wall(course)      after course.road is there
//   w.light(s,side) -> [r,g,b]    the low sun on its slope: warm where it faces it, cold where it turns away
//   w.lift(x,z)                   how much higher the ground is there, part of course.height
//   w.steep(s,side)               its slope: dust.js lets nothing lie on it
//   w.skin(f,s,side)              what it does to the tyres: f.hold f.pace f.bank
//   w.lead(s,side,travel,dt)      how far the curve turns the kart away from the rail, radians
// No boost and no sign: the wall itself pays. It carries part of the force of the bend, so the tyres have less to do and scrub off less speed,
// nothing lies on it, and what the climb takes the way down gives back. best.mjs measures what it is worth
// high: a good ride, metres. lead: how hard the curve turns a kart that runs up it along itself, without taking speed: it gets as high as it came out fast,
// about v/lead metres
const SUN = [-0.3018, 0.1979, -0.9332] // callisto.js
export const RIM = {
  from: 738,
  to: 898,
  in: 26,
  out: 34,
  foot: 4.5,
  curve: 0.1,
  high: 2,
  grip: 2,
  pace: 0.6,
  lead: 4.7,
}
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  ease = (x) => {
    x = clamp(x)
    return x * x * (3 - 2 * x)
  },
  wrap = (n, m) => ((n % m) + m) % m
export class Wall {
  constructor(c) {
    this.c = c
    const n = c.nodes,
      N = n.length,
      h = c.size,
      near = [],
      a = Math.floor((RIM.from - 10) / h),
      b = Math.ceil((RIM.to + 10) / h)
    let x0 = 1e9,
      x1 = -1e9,
      z0 = 1e9,
      z1 = -1e9
    for (let i = a; i <= b; i++) {
      const p = n[i % N]
      near.push(p)
      for (const o of [0, 64]) {
        const x = p.x + Math.cos(p.a) * o,
          z = p.z + Math.sin(p.a) * o
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        z0 = Math.min(z0, z)
        z1 = Math.max(z1, z)
      }
    }
    this.x = Math.floor(x0)
    this.z = Math.floor(z0)
    this.w = Math.ceil(x1) - this.x + 2
    this.d = Math.ceil(z1) - this.z + 2
    this.map = new Float32Array(this.w * this.d)
    const other = n.filter((_, i) => i < a - 6 || i > b + 6)
    for (let j = 0; j < this.d; j++)
      for (let i = 0; i < this.w; i++) {
        const x = this.x + i,
          z = this.z + j
        let best = 1e9,
          k = 0
        for (let q = 0; q < near.length; q++) {
          const e = (near[q].x - x) ** 2 + (near[q].z - z) ** 2
          if (e < best) {
            best = e
            k = q
          }
        }
        const p = near[k],
          side = (x - p.x) * Math.cos(p.a) + (z - p.z) * Math.sin(p.a),
          s = (a + k) * h + (x - p.x) * Math.sin(p.a) - (z - p.z) * Math.cos(p.a)
        if (side <= RIM.foot) continue
        let y = this.up(s, side)
        if (y < 0.004) continue
        let free = 1e9
        for (const o of other) {
          const e = (o.x - x) ** 2 + (o.z - z) ** 2
          if (e < free) free = e
        }
        this.map[j * this.w + i] = y * ease((Math.sqrt(free) - 13) / 14)
      }
  }
  full(s) {
    return ease((s - RIM.from) / RIM.in) * ease((RIM.to - s) / RIM.out)
  }
  // Slope of the wall across the road, metres up per metre out
  steep(s, side) {
    const o = side - RIM.foot
    return o > 0 ? 2 * RIM.curve * this.full(s) * o : 0
  }
  // Up to the rail a curve that gets steeper all the time, behind it the land rolls over and comes down again
  up(s, side) {
    const o = side - RIM.foot,
      k = RIM.curve * this.full(s)
    if (o <= 0 || !k) return 0
    const top = this.c.road.limit(s, 1) + 1.4 - RIM.foot
    return o <= top
      ? k * o * o
      : (k * top * top + 2 * k * top * 3 * (1 - Math.exp((top - o) / 3))) * (1 - ease((o - top - 12) / 30))
  }
  light(s, side) {
    const a = this.c.at(s).a,
      k = this.steep(s, side),
      e = (-k * Math.cos(a) * SUN[0] + SUN[1] - k * Math.sin(a) * SUN[2]) / Math.sqrt(1 + k * k),
      d = Math.max(0, e)
    const h = clamp((side - RIM.foot) / 8.7) * this.full(s),
      t = h * h * (0.35 + 1.5 * Math.max(0, -e)) // the sun behind the wall: it shines through, the more the thinner the ice
    return [0.4 + 1.95 * d + 0.78 * t, 0.46 + 1.6 * d + 1.08 * t, 0.56 + 1.15 * d + 1.24 * t]
  }
  lift(x, z) {
    const u = x - this.x,
      v = z - this.z
    if (u < 0 || v < 0 || u >= this.w - 1 || v >= this.d - 1) return 0
    const i = u | 0,
      j = v | 0,
      q = j * this.w + i,
      a = u - i,
      b = v - j,
      m = this.map
    return (m[q] * (1 - a) + m[q + 1] * a) * (1 - b) + (m[q + this.w] * (1 - a) + m[q + this.w + 1] * a) * b
  }
  skin(f, s, side) {
    s = wrap(s, this.c.len)
    const o = side - RIM.foot
    if (o <= 0 || side > 500 || s <= RIM.from || s >= RIM.to) return
    const k = RIM.curve * this.full(s),
      steep = 2 * k * o,
      sin = steep / Math.sqrt(1 + steep * steep)
    f.bank = -Math.atan(steep) // the right side is the high one
    f.hold *= 1 + RIM.grip * sin
    f.pace *= 1 + RIM.pace * clamp((k * o * o) / RIM.high) // the higher, the faster
  }
  lead(s, side, travel, dt) {
    s = wrap(s, this.c.len)
    const o = side - RIM.foot
    if (o <= 0 || side > 500 || s <= RIM.from || s >= RIM.to) return 0
    const a = travel - this.c.road.heading(s, 0),
      out = Math.atan2(Math.sin(a), Math.cos(a))
    if (out <= 0) return 0
    return out * (1 - Math.exp(-RIM.lead * 2 * RIM.curve * this.full(s) * o * dt))
  }
}
