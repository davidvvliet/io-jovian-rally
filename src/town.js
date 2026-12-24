// Small sounds of a place, quiet and only near by. So far for Juniper Heights: a train that hums over the bend, lawn sprinklers, a fountain, a gong and four friendly notes before the start. Nobody speaks
//   town(tools)                 the sounds, for the bank
//   const v=new Town(rush); v.update(t,p,race)
// The course says what there is: course.hear=[{kind:'sprinkler',x,y,z}, {kind:'fountain',x,y,z}, {kind:'train',at:seconds=>({x,y,z})}], metres of the flat plan like the karts. at() gets race.time. Without the list it is silent
// The evening, by the clock of the town (juniper-day.js: hour 0 afternoon, .5 sundown, 1 night), the same for everybody in a race: the sprinklers run dry one arm after the other, the crickets in the gardens begin, and on a porch some way back a radio plays. No words in it
// The gardens are where the sprinklers and the low hedges stand; the porch is in a garden that has one but lies PORCH metres off the road. Nobody has to say more than that
// course.fronts=[[side -1|1, from s, to s]] are rows of houses along the lap, WALL metres from its middle: they give the engine and the tyres back, each side by itself, as late as the way there and back is long
import { day } from './clocks.js'
const WALL = 18.4,
  BACK = 0.2,
  EDGE = 5,
  PORCH = [35, 90],
  APART = 200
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
  // What sounds at which moment, looked up instead of asked for at every sample: a list for every slot of `wide` seconds. on(o): from, to
  const slots = (list, on, wide, len) =>
    Array.from({ length: Math.ceil(len / wide) + 1 }, (_, i) =>
      list.filter((o) => {
        const [a, b] = on(o)
        return a < (i + 1) * wide && b > i * wide
      })
    )
  // Snowy tree crickets, five of them in one hedge. They keep time with each other, and their time is the warmth of the air: as many chirps in eight seconds as degrees above five. Six chirps in 3.2 s make 20 degrees, a mild night. One chirp is eight strokes of the wing: two, three, three
  // And two of the small dark ones in the grass, higher and each for himself
  {
    const V = [],
      put = (f, at, n, a, pan, gaps) => {
        for (let i = 0; i < n; i++) V.push([f, at + (3.2 * i) / n, a, pan, gaps])
      },
      S = [0, 0.021, 0.056, 0.077, 0.098, 0.133, 0.154, 0.175],
      G = [0, 0.034, 0.068]
    ;[
      [2710, 0.1, 1, -0.5],
      [2655, 0.128, 0.7, 0.6],
      [2768, 0.085, 0.55, -0.9],
      [2690, 0.152, 0.45, 0.15],
      [2742, 0.117, 0.35, 0.9],
    ].forEach(([f, at, a, q]) => put(f, at, 6, a, q, S))
    put(4420, 0.31, 5, 0.3, 0.75, G)
    put(4530, 0.05, 4, 0.22, -0.7, G)
    let ear = 0
    loop(
      'tCrick',
      3.2,
      () => {
        const side = ear++ % 2 ? 1 : -1,
          W = [
            ...V,
            ...V.map(([f, at, ...o]) => [f, at - 3.2, ...o]),
            ...V.map(([f, at, ...o]) => [f, at + 3.2, ...o]),
          ],
          now = slots(W, (o) => [o[1], o[1] + 0.22], 0.02, 3.4)
        return (t) => {
          let y = 0
          for (const [f, at, a, q, gaps] of now[(t / 0.02) | 0]) {
            const w = t - at
            if (w >= 0 && w < 0.22)
              for (const g of gaps) {
                const u = (w - g) / 0.0165
                if (u > 0 && u < 1)
                  y += a * sqrt(0.5 + 0.5 * q * side) * sin(TAU * f * w) * sin(PI * u) ** 1.3
              }
          }
          return tanh(0.62 * y)
        }
      },
      1
    )
  }
  // A radio on a porch, two gardens away: a clarinet and a guitar out of a speaker as wide as a hand. A little tune of our own, on the five notes that lie in every chord of the town's own song
  loop('tRadio', 10.24, () => {
    const q = 0.64,
      T = [
        [0, 1.5, 69],
        [1.5, 0.5, 72],
        [2, 1.75, 74],
        [4, 1, 72],
        [5, 0.75, 69],
        [6, 1.8, 67],
        [8, 1.5, 65],
        [9.5, 0.5, 67],
        [10, 1, 69],
        [11, 0.9, 62],
        [12, 3, 65],
      ],
      C = [
        [0, [53, 57, 60, 62]],
        [4, [53, 57, 60, 62]],
        [8, [50, 57, 60, 65]],
        [12, [53, 57, 60, 62]],
      ],
      hz = (n) => 440 * 2 ** ((n - 69) / 12),
      a = band(0.9),
      h = low(0.1),
      l = low(0.34),
      n1 = dull(0.2)
    const S = []
    for (const [at, N] of C) {
      for (const k of [1, 2.5, 3])
        N.forEach((n, i) =>
          S.push([(at + k) * q + i * 0.011, 0.6 - i * 0.011, 0.15, 7, 300, hz(n), 0.5, 0.25])
        )
      for (const k of [0, 2]) S.push([(at + k) * q, 0.8, 0.34, 4.5, 120, hz(N[0] - (k ? 5 : 0)), 0.5, 0])
    }
    const notes = slots(T, ([at, len]) => [at * q, (at + len) * q + 0.12], 0.05, 10.5),
      strings = slots(S, (s) => [s[0], s[0] + s[1]], 0.05, 10.5)
    return (t) => {
      let y = 0
      const m = (t / 0.05) | 0
      for (const [at, len, n] of notes[m]) {
        const u = t - at * q,
          L = len * q
        if (u > 0 && u < L + 0.12) {
          const f = hz(n) * (1 + 0.0045 * sin(TAU * 5.1 * u) * min(1, u * 3)),
            e = min(1, u / 0.05) * (u < L ? 1 - (0.25 * u) / L : 0.75 * exp(-34 * (u - L)))
          y +=
            e *
            (0.6 * sin(TAU * f * u) +
              0.3 * sin(TAU * 3 * f * u) +
              0.13 * sin(TAU * 5 * f * u) +
              0.05 * sin(TAU * 2 * f * u))
        }
      }
      for (const [at, len, v, d, on, f, b, c] of strings[m]) {
        const w = t - at
        if (w > 0 && w < len)
          y +=
            v *
            exp(-d * w) *
            min(1, w * on) *
            (sin(TAU * f * w) + b * sin(TAU * 2 * f * w) + (c ? c * sin(TAU * 3 * f * w) : 0))
      }
      const x = tanh(1.5 * y),
        z = x - h(x)
      return tanh(1.5 * l(z) + 0.55 * a(z, 1150) + 0.05 * n1(noise()))
    }
  })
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
const CRICK = { level: 0.2, half: 24, reach: 95 },
  RADIO = { level: 0.24, half: 42, reach: 150 },
  go = (x, a, b) => {
    const t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  }
export class Town {
  constructor(rush) {
    this.r = rush
    this.now = {}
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
  // Where the evening sits. Worked out once for a map, while the karts stand at the start
  yards(c, list) {
    const off = (o) => c.project(o.x, o.z),
      near = [],
      porch = []
    for (const o of list)
      if (o.kind === 'sprinkler') {
        const m = off(o),
          d = abs(m.side)
        if (d < PORCH[0]) near.push(o)
        else if (d < PORCH[1] && porch.every((q) => abs(c.dx(q.x - o.x)) + abs(q.z - o.z) > APART))
          porch.push(o)
      }
    for (const h of c.near ?? [])
      if (h.h < 3 && !h.over) {
        const q = c.at(h.s, h.x * 1.2)
        near.push({ x: q.x, y: q.y || 0, z: q.z })
      }
    this.list = list
    this.gardens = near
    this.porches = porch
  }
  // Whoever chirps falls silent when something heavy comes close. So they are ahead of him and behind him, hardly ever beside him
  night(t, p, race, list, hour) {
    const r = this.r,
      c = race.course
    if (this.list !== list) this.yards(c, list)
    const dark = go(hour, 0.42, 0.85),
      lit = go(hour, 0.55, 0.8)
    let e = 0,
      m = 0,
      pan = 0
    if (dark)
      for (const o of this.gardens) {
        const q = r.place.hear(p, o.x, o.y || 0, o.z, CRICK.half)
        if (q.d > CRICK.reach) continue
        const v = q.v * clamp((CRICK.reach - q.d) / 30) * (0.35 + 0.65 * clamp((q.d - 12) / 16))
        e += v * v
        m += v
        pan += v * q.pan
      }
    r.set(
      'crickets',
      'tCrick',
      t,
      dark * CRICK.level * min(1.3, sqrt(e)),
      1,
      m ? (0.75 * pan) / m : undefined,
      0.12,
      this.out,
      0
    )
    let best = null
    if (lit)
      for (const o of this.porches) {
        const q = r.place.hear(p, o.x, (o.y || 0) + 1, o.z, RADIO.half)
        if (q.d < RADIO.reach && q.d < (best?.d ?? 1e9)) best = q
      }
    r.set(
      'porch',
      'tRadio',
      t,
      best ? lit * RADIO.level * best.v * clamp((RADIO.reach - best.d) / 40) : 0,
      2 ** ((r.band.up || 0) / 12),
      best ? best.pan * 0.85 : undefined,
      0.12,
      this.out,
      0
    )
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
    const hour = day(race.time || 0, this.now, race.laps).hour || 0
    this.night(t, p, race, list, hour)
    const water = 1 - go(hour, 0.12, 0.5)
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
        v = b
          ? (LEVEL[k] * (k === 'sprinkler' ? water : 1) * clamp((REACH[k] - b.d) / (REACH[k] * 0.4))) /
            (1 + (b.d * b.d) / HALF[k])
          : 0
      // Its pitch bends as it goes by: how fast it comes nearer, from the last time
      const w = b && this[k]?.o === b.o ? clamp((this[k].d - b.d) / max(0.02, t - this[k].t), -60, 60) : 0
      this[k] = b ? { o: b.o, d: b.d, t } : null
      r.set(
        'town' + k,
        LOOP[k],
        t,
        v,
        (k === 'sprinkler' ? 0.55 + 0.45 * water : 1) / (1 - w / 340),
        b ? clamp((b.x * co + b.z * si) / (b.d + 4), -1, 1) * 0.9 : undefined,
        0.08,
        this.out,
        1
      )
    }
  }
}
