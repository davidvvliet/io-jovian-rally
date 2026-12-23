// The evening shower of Juniper Heights, by the race clock (juniper-day.js): rain on the road, on the glass over the windows, on a roof overhead; wet tyres; the creek that rises; and the round door in the end wall
//   shower(tools)             the sounds, for the bank
//   const w=new Rain(rush); w.update(t,p,c,race,go,v)      w.slick: how much a slide still squeals on a wet road
import { day, CREEK, DOOR, parked } from './clocks.js'
import { shore, TURN } from './juniper.js'
const PI = Math.PI,
  TAU = 2 * PI,
  { sin, cos, exp, abs, min, max, tanh, hypot, sqrt, round } = Math,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  go_ = (x, a, b) => {
    const t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  }
export function shower({ once, loop, dull, low, band, noise, crack, SR }) {
  // Drops that are heard one by one: rate a second, lo to hi hertz, ring: how fast each dies, rise: how far its bubble climbs
  const drops = (n, rate, lo, hi, ring, rise = 0) => {
    const v = Array.from({ length: n }, () => ({ t: 9, f: 1, a: 0 }))
    let k = 0
    return () => {
      if (noise() * 0.5 + 0.5 < rate / SR) {
        const q = v[(k = (k + 1) % n)]
        q.t = 0
        q.f = lo * (hi / lo) ** (noise() * 0.5 + 0.5)
        q.a = (0.2 + 0.8 * noise() ** 2) * (noise() > 0 ? 1 : -1)
      }
      let y = 0
      for (const q of v)
        if (q.t < 6 / ring) {
          y += q.a * sin(TAU * (q.f * q.t + rise * q.f * q.t * q.t)) * exp(-ring * q.t)
          q.t += 1 / SR
        }
      return y
    }
  }
  // On asphalt: wide, soft, no single drop
  loop(
    'wRain',
    2.6,
    () => {
      const a = band(0.6),
        b = band(0.8),
        h = low(0.3),
        g = low(0.0008)
      return (t) => {
        const n = noise()
        return tanh(
          (0.52 * a(n, 3400) + 0.26 * b(noise(), 900) + 0.26 * (n - h(n))) * (0.85 + 6 * g(noise()))
        )
      }
    },
    1
  )
  // On glass: hard, bright, and nine metres of hollow under it
  loop(
    'wGlass',
    2.4,
    () => {
      const a = drops(10, 330, 2300, 6200, 300),
        b = drops(8, 95, 210, 520, 46),
        h = band(0.8)
      return (t) => tanh(0.62 * a() + 0.46 * b() + 0.2 * h(noise(), 4200))
    },
    1
  )
  // On a roof overhead: only the drumming comes through
  loop(
    'wRoof',
    2.2,
    () => {
      const a = drops(9, 130, 130, 430, 60),
        d = dull(0.05),
        g = low(0.001)
      return (t) => tanh(0.62 * a() + 1.7 * d(noise()) * (0.8 + 7 * g(noise())))
    },
    1
  )
  // Tyres on a wet road: the water is pressed out and thrown up behind
  loop(
    'wTyre',
    1.7,
    () => {
      const a = band(0.8),
        b = band(1.1),
        h = low(0.36),
        g = low(0.004)
      return (t) => {
        const n = noise()
        return tanh(
          (0.6 * a(n, 1900) + 0.34 * b(noise(), 4100) + 0.2 * (n - h(n))) * (0.72 + 3.2 * abs(g(noise())) * 4)
        )
      }
    },
    1
  )
  // The creek: stones, and pools that gurgle
  loop(
    'wCreek',
    3,
    () => {
      const a = band(0.7),
        d = dull(0.08),
        v = drops(10, 42, 240, 1100, 26, 2.4),
        g = low(0.0009)
      return (t) => tanh(0.5 * a(noise(), 720) * (0.85 + 8 * g(noise())) + 1.4 * d(noise()) + 0.42 * v())
    },
    1
  )
  // Ten leaves of steel turn on their hinges: slow gearing, load on it. And when they have swung home
  loop(
    'wDoor',
    2,
    () => {
      const d = dull(0.02),
        b = band(9),
        g = low(0.0012)
      return (t) => {
        const w = 0.72 + 0.28 * sin(TAU * 7 * t)
        return tanh(
          w *
            (0.6 * sin(TAU * 49 * t) +
              0.42 * sin(TAU * 73.5 * t + 0.4) +
              0.3 * sin(TAU * 147 * t + 1) +
              0.18 * sin(TAU * 220.5 * t)) +
            2.4 * d(noise()) +
            0.55 * b(noise(), 310 + 40 * sin(TAU * t)) * (0.7 + 6 * abs(g(noise())))
        )
      }
    },
    0,
    1
  )
  once('wHome', 1.7, () => {
    const d = dull(0.03)
    return (t) =>
      tanh(
        1.4 * sin(TAU * (41 * t + 1.6 * (1 - exp(-18 * t)))) * exp(-3.4 * t) +
          0.5 * sin(TAU * 97 * t) * exp(-5 * t) +
          0.26 * sin(TAU * 163 * t) * exp(-7 * t) +
          3 * d(noise()) * exp(-7 * t)
      )
  })
  // Open it hums: a wide mouth, and the fans that hold the air in before it. Very low, very slow
  loop(
    'wHum',
    4,
    () => {
      const d = dull(0.016)
      return (t) =>
        tanh(
          0.55 * sin(TAU * 55 * t) +
            0.5 * sin(TAU * 55.25 * t) +
            0.34 * sin(TAU * 82.5 * t + 0.5) +
            0.26 * sin(TAU * 110.5 * t + 1) +
            0.22 * sin(TAU * 165 * t) +
            0.16 * sin(TAU * 220.25 * t + 2) +
            0.09 * sin(TAU * 330.5 * t) +
            1.5 * d(noise())
        )
    },
    0,
    1
  )
}
const over = (x) => shore(x) < -1 && ((round((x - TURN / 6) / (TURN / 3)) % 3) + 3) % 3 === 0 // over a window that is glazed: the others carry steel, as in juniper.js
export class Rain {
  constructor(rush) {
    this.r = rush
    this.now = {}
    this.clear()
  }
  clear() {
    this.slick = 1
    this.door = null
    this.k = 0
  }
  update(t, p, c, race, go, v) {
    const r = this.r
    this.slick = 1
    if (c.id !== 118) return
    const d = day(race.time, this.now, race.laps),
      pl = r.place,
      w = pl.here,
      air = r.hull.v,
      inside = pl.roof && air > 0.02,
      glass = !w && over(p.x) ? 1 : 0
    this.k += (glass - this.k) * 0.2
    const open = inside ? 0.1 : 1,
      near = r.air,
      k = clamp(v / 38, 0, 1.4),
      wet = (d.wet || 0) * air * (inside ? 0 : 1),
      rain = (d.rain || 0) * air
    r.set(
      'rain',
      'wRain',
      t,
      0.18 * rain * open * (1 - 0.55 * this.k),
      0.94 + 0.1 * k,
      undefined,
      0.1,
      near,
      1
    )
    r.set('glass', 'wGlass', t, 0.25 * rain * open * this.k, 1, undefined, 0.07, near, 1)
    r.set('drum', 'wRoof', t, inside ? 0.34 * rain : 0, 1, undefined, 0.05, near, 1)
    // After the shower the water runs off: it stays wet, but it hisses less
    const rolls = go && !(p.air > 0.1) ? 1 : 0,
      soft = r.ground.under ? 0.4 : 1
    this.slick = 1 - 0.5 * wet
    r.set(
      'wet',
      'wTyre',
      t,
      rolls * 0.135 * wet * (0.55 + 0.45 * rain) * soft * k ** 1.3 * (1 + 0.35 * (p.drift ? 1 : 0)),
      0.62 + 0.45 * k,
      undefined,
      0.05,
      near,
      1
    )
    this.creek(t, p, c, d, rain)
    this.gate(t, p, c, race, d)
    if (parked) this.car(t, p, race, w)
  }
  // The car in the garage hovers in its bay and hums to itself, the same note as the great door. When it changes over the hum rises a little
  car(t, p, race, w) {
    const r = this.r
    let v = 0,
      pan = 0,
      lean = 0
    if (w?.r.id === 'garage') {
      const h = parked(w.r, race.time, race.cpu?.seed ?? 0),
        q = w.r.point(h.u, h.q, (this.bay ??= {})),
        e = r.place.hear(p, q.x, q.y + 0.6, q.z, 8)
      v = 0.08 * e.v
      pan = e.pan
      lean = Math.abs(h.lean)
    }
    r.set('parkedcar', 'wHum', t, v * (1 + 0.5 * lean), 2 * (1 + 0.05 * lean), pan * 0.8, 0.07, r.town.out, 1)
  }
  // The nearest place of the creek
  creek(t, p, c, d, rain) {
    const r = this.r,
      x = p.x,
      z = p.z
    if (!CREEK) return
    let b = 1e9,
      X = 0,
      Z = 0
    for (let i = 1; i < CREEK.length; i++) {
      const [ax, az] = CREEK[i - 1],
        [bx, bz] = CREEK[i],
        qx = c.dx(ax - x),
        qz = az - z,
        ex = bx - ax,
        ez = bz - az,
        k = clamp(-(qx * ex + qz * ez) / (ex * ex + ez * ez)),
        dx = qx + ex * k,
        dz = qz + ez * k,
        q = hypot(dx, dz)
      if (q < b) ((b = q), (X = dx), (Z = dz))
    }
    const f = d.flood || 0,
      D = hypot(b, (p.y || 0) + 1),
      half = 11 + 7 * f,
      v = D < 85 ? ((0.22 + 0.17 * f + 0.05 * rain) * go_(85 - D, 0, 35)) / (1 + (D / half) ** 2) : 0
    r.set(
      'creek',
      'wCreek',
      t,
      v,
      1 - 0.2 * f,
      clamp((X * cos(p.heading) + Z * sin(p.heading)) / (b + 7), -1, 1) * 0.85,
      0.08,
      r.town.out,
      1
    )
  }
  // The door turns open once, while the karts wait and roll off. Only where there is a way through it
  gate(t, p, c, race, d) {
    const r = this.r
    if (!DOOR || !r.hull.plugged) return
    const x = c.dx(DOOR.x - p.x),
      z = DOOR.z - p.z,
      D = hypot(x, z, DOOR.y - (p.y || 0)),
      pan = clamp((x * cos(p.heading) + z * sin(p.heading)) / (D + 30), -1, 1),
      now = d.door ?? 1,
      was = this.door
    this.door = now
    const turn = was === null ? 0 : clamp(((now - was) * 60) / 0.33)
    this.turning = (this.turning || 0) + (turn - (this.turning || 0)) * 0.15
    r.set(
      'door',
      'wDoor',
      t,
      (0.34 * this.turning) / (1 + (D / 230) ** 2),
      0.8 + 0.28 * this.turning,
      pan * 0.6,
      0.08,
      r.town.out,
      2
    )
    if (was !== null && was < 0.995 && now >= 0.995)
      r.shot('wHome', 0.5 / (1 + (D / 230) ** 2), { at: D / 340, pan: pan * 0.6, rank: 2, bus: r.town.out }) // it is that far away
    r.set(
      'doorhum',
      'wHum',
      t,
      D < 190 ? (0.2 * go_(190 - D, 0, 90)) / (1 + (max(0, D - 22) / 42) ** 2) : 0,
      1,
      pan * 0.6,
      0.1,
      r.town.out,
      1
    )
  }
}
