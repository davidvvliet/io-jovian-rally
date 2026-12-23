// Small sounds of a place, quiet and only near by. So far for Juniper Heights: a train that hums over the bend, lawn sprinklers, a fountain, a gong and four friendly notes before the start. Nobody speaks
//   town(tools)                 the sounds, for the bank
//   const v=new Town(rush); v.update(t,p,race)
// The course says what there is: course.hear=[{kind:'sprinkler',x,y,z}, {kind:'fountain',x,y,z}, {kind:'train',at:seconds=>({x,y,z})}], metres of the flat plan like the karts. at() gets race.time. Without the list it is silent
// course.fronts=[[side -1|1, from s, to s]] are rows of houses along the lap, WALL metres from its middle: they give the engine and the tyres back, each side by itself, as late as the way there and back is long
const WALL = 18.4,
  BACK = 0.2,
  EDGE = 5
const PI = Math.PI,
  TAU = 2 * PI,
  { sin, cos, exp, abs, min, max, sqrt, tanh } = Math,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
export function town({ once, loop, dull, low, band, noise, crack, bell, SR }) {
  // It glides on magnets: a warm fifth, a little air, and the coils it passes, one after the other
  loop(
    'tTrain',
    2,
    () => {
      const a = dull(0.035),
        b = band(1.2)
      return (t) => {
        let y = 0
        for (const [f, v] of [
          [92, 0.5],
          [92.5, 0.4],
          [138, 0.3],
          [184, 0.26],
          [276, 0.13],
          [368, 0.07],
        ])
          y += v * sin(TAU * f * t)
        return tanh(0.62 * y * (0.82 + 0.18 * sin(TAU * 6 * t)) + 2.2 * a(noise()) + 0.1 * b(noise(), 1300))
      }
    },
    0,
    1
  )
  // An arm that swings, and drops that fall on grass: eight clicks one way, a whirr back
  loop(
    'tSpray',
    1.6,
    () => {
      const a = band(1.1),
        b = low(0.4)
      return (t) => {
        const back = t > 1.28,
          k = back ? 0.04 : 0.16,
          u = t % k
        return tanh(
          (back ? 0.5 : 1) * (1.6 * a(noise(), 3300) * exp(-26 * u) + 0.5 * crack(u, 190)) +
            0.22 * b(noise()) * (0.7 + 0.3 * sin((TAU * t) / 1.6))
        )
      }
    },
    1
  )
  // A fountain: water that falls into a stone bowl, and in it the drops one can tell apart
  loop(
    'tFount',
    2.4,
    () => {
      const a = band(0.8),
        b = dull(0.1),
        g = low(0.001),
        v = Array.from({ length: 9 }, () => ({ t: 9, f: 1, a: 0 }))
      let k = 0
      return (t) => {
        if (noise() * 0.5 + 0.5 < 55 / SR) {
          const q = v[(k = (k + 1) % 9)]
          q.t = 0
          q.f = 520 + 1500 * abs(noise()) ** 1.6
          q.a = 0.3 + 0.7 * abs(noise())
        }
        let y = 0
        for (const q of v)
          if (q.t < 0.09) {
            y += q.a * sin(TAU * (q.f * q.t + q.f * 2.2 * q.t * q.t)) * exp(-52 * q.t)
            q.t += 1 / SR
          }
        return tanh(0.75 * a(noise(), 2100) * (0.9 + 9 * g(noise())) + 1.5 * b(noise()) + 0.34 * y)
      }
    },
    1
  )
  // A soft gong, struck with felt: it swells before it fades
  once('tGong', 3.6, () => {
    const g = bell([
      [131, 0.5, 1.1],
      [197.3, 0.3, 1.3],
      [262.9, 0.26, 1.5],
      [351, 0.16, 2.1],
      [418.7, 0.13, 2.6],
      [561, 0.09, 3.6],
      [742, 0.06, 5],
    ])
    return (t) => tanh(g(t) * (1 - 0.75 * exp(-9 * t)) * (1 + 0.1 * sin(TAU * 1.7 * t)))
  })
}
const REACH = { sprinkler: 42, train: 95, fountain: 75 },
  LOOP = { sprinkler: 'tSpray', train: 'tTrain', fountain: 'tFount' },
  LEVEL = { sprinkler: 0.34, train: 0.25, fountain: 0.22 },
  HALF = { sprinkler: 90, train: 500, fountain: 220 }
export class Town {
  constructor(rush) {
    this.r = rush
    this.next = 0
    this.out = rush.ctx.createGain()
    this.out.connect(rush.world)
  }
  clear() {
    this.next = 0
    for (const w of this.walls ?? []) w.g.setTargetAtTime(0, this.r.ctx.currentTime, 0.05)
  }
  // The walls of the street. Built when there is one, silent between the houses
  street(t, p, c) {
    const r = this.r,
      x = r.ctx
    if (!c.fronts?.length || (r.weak && !this.walls)) return
    this.walls ??= [-1, 1].map((side) => {
      const g = x.createGain(),
        l = x.createBiquadFilter(),
        d = x.createDelay(0.3),
        o = x.createStereoPanner()
      g.gain.value = 0
      l.type = 'lowpass'
      l.frequency.value = 2600
      l.Q.value = 0.3
      d.delayTime.value = 0.09
      o.pan.value = side * 0.8
      r.s.chassis.connect(g)
      g.connect(l)
      l.connect(d)
      d.connect(o)
      o.connect(r.world)
      return { side, g: g.gain, d: d.delayTime }
    })
    const L = c.len,
      s = ((p.s % L) + L) % L,
      out = p.side > 500
    for (const w of this.walls) {
      let e = 0
      if (!out)
        for (const [side, a, b] of c.fronts)
          if (side === w.side) e = max(e, min(clamp((s - a) / EDGE + 0.5), clamp((b - s) / EDGE + 0.5)))
      const far = clamp(WALL - w.side * p.side, 5, 30)
      w.g.setTargetAtTime(BACK * e * min(1.4, WALL / far), t, 0.03)
      if (!out) w.d.setTargetAtTime((2 * far) / 343, t, 0.06)
    }
  }
  update(t, p, race) {
    const r = this.r,
      list = race.course.hear
    if (!race.course.turn) return
    // The town says hello while the karts stand there: up to the tonic, half a step back, down to the third
    if (this.rung !== race && race.count > 0) {
      this.rung = race
      if (race.count > 1.9 && !(race.time > 0)) {
        r.shot('tGong', 0.16, { rank: 2, bus: this.out })
        ;[72, 77, 76, 69].forEach((n, i) => {
          const q = r.shot('bVibes', 0.15, {
            at: 0.05 + 0.17 * i,
            rate: 2 ** ((n - 69) / 12),
            len: 1.6,
            rank: 2,
            bus: this.out,
            pan: -0.25 + 0.17 * i,
          })
        })
      }
    }
    this.street(t, p, race.course)
    if (!list || t < this.next) return
    this.next = t + 0.045
    const c = race.course,
      co = cos(p.heading),
      si = sin(p.heading),
      best = {}
    for (const o of list) {
      const q = o.at ? o.at(race.time) : o
      if (!q) continue
      const x = c.dx(q.x - p.x),
        z = q.z - p.z,
        y = (q.y || 0) - (p.y || 0),
        d = sqrt(x * x + y * y + z * z)
      if (d < REACH[o.kind] && d < (best[o.kind]?.d ?? 1e9)) best[o.kind] = { x, z, d, o }
    }
    for (const k in LOOP) {
      const b = best[k],
        v = b ? (LEVEL[k] * clamp((REACH[k] - b.d) / (REACH[k] * 0.4))) / (1 + (b.d * b.d) / HALF[k]) : 0
      // Its pitch bends as it goes by: how fast it comes nearer, from the last time
      const w = b && this[k]?.o === b.o ? clamp((this[k].d - b.d) / max(0.02, t - this[k].t), -60, 60) : 0
      this[k] = b ? { o: b.o, d: b.d, t } : null
      r.set(
        'town' + k,
        LOOP[k],
        t,
        v,
        1 / (1 - w / 340),
        b ? clamp((b.x * co + b.z * si) / (b.d + 4), -1, 1) * 0.9 : undefined,
        0.08,
        this.out,
        1
      )
    }
  }
}
