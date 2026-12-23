// The ocean under Europa's ice. The calmest place of the game: the whole sea, very low; the current, the nearer its middle the clearer; bubbles; and now and then the ice, far above
//   deep(tools)               the sounds, for the bank
//   const s=new Sea(rush); s.update(t,p,race,go,v)      s.fx(name,strength)
// Everything by the place of the kart: race.shelf (shelf.js) says where the current runs, and .stacks where the black smokers stand ([x, z, height, thickness], metres). The dice for the ice are its own, the race does not know them
const PI = Math.PI,
  TAU = 2 * PI,
  { sin, cos, exp, abs, min, max, tanh, sqrt } = Math,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
export function deep({ once, loop, dull, low, band, noise, crack, embers, SR }) {
  // Bubbles: each one sings the note of its size and rises a little as it shrinks
  const bubbles = (n, rate, lo, hi, ring) => {
    const v = Array.from({ length: n }, () => ({ t: 9, f: 1, a: 0 }))
    let k = 0
    return (much = 1) => {
      if (noise() * 0.5 + 0.5 < (rate * much) / SR) {
        const q = v[(k = (k + 1) % n)]
        q.t = 0
        q.f = lo * (hi / lo) ** (noise() * 0.5 + 0.5)
        q.a = 0.2 + 0.8 * noise() ** 2
      }
      let y = 0
      for (const q of v)
        if (q.t < 6 / ring) {
          y += q.a * sin(TAU * (q.f * q.t + q.f * 1.9 * q.t * q.t)) * exp(-ring * q.t) * min(1, q.t * 400)
          q.t += 1 / SR
        }
      return y
    }
  }
  loop(
    'eSea',
    6,
    () => {
      const a = dull(0.006),
        b = dull(0.028),
        p = noise() * PI
      return (t) =>
        tanh(
          9 * a(noise()) * (1 + 0.35 * sin((TAU * t) / 6 + p)) +
            1.5 * b(noise()) * (0.6 + 0.4 * sin((TAU * t) / 3 + 2 * p)) +
            0.16 * sin(TAU * 55 * t + p) * (1 + sin((TAU * t) / 6)) +
            0.1 * sin(TAU * 82.5 * t + 2 * p) * (1 + sin((TAU * t) / 3 + 1)) +
            0.05 * sin(TAU * 165 * t) * (1 + sin((TAU * t) / 6 + 2))
        )
    },
    1
  )
  loop(
    'eStream',
    3,
    () => {
      const a = band(0.9),
        b = band(1.6),
        g = low(0.0006)
      return (t) =>
        tanh(
          0.75 * a(noise(), 340 + 60 * sin((TAU * t) / 3)) * (0.9 + 9 * g(noise())) +
            0.32 * b(noise(), 820 + 130 * sin((TAU * t) / 1.5 + 1))
        )
    },
    1
  )
  loop(
    'eBub',
    2.8,
    () => {
      const v = bubbles(12, 34, 260, 1300, 24),
        d = dull(0.05)
      return (t) => tanh(0.62 * v() + 0.7 * d(noise()))
    },
    1
  )
  // A sheet of ice kilometres wide does not crack, it sings: the high tones run ahead in it, so what was a crack arrives as a falling whistle. And when it bends, it groans
  once(
    'eSing',
    2.6,
    () => {
      let p = 0,
        q = 0
      const tail = low(0.12)
      return (t) => {
        const f = 170 + 2600 * exp(-7.5 * t),
          g = 190 + 2300 * exp(-5.2 * max(0, t - 0.11))
        p += (TAU * f) / SR
        q += (TAU * g) / SR
        return tail(
          0.8 * sin(p) * min(1, t * 90) * exp(-2.6 * t) +
            (t > 0.11 ? 0.45 * sin(q) * min(1, (t - 0.11) * 60) * exp(-1.9 * (t - 0.11)) : 0)
        )
      }
    },
    1
  )
  once(
    'eGroan',
    3.6,
    () => {
      let p = 0
      const a = dull(0.03)
      return (t) => {
        const e = sin(PI * min(1, t / 3.6)) ** 1.6,
          f = 74 + 16 * sin((TAU * t) / 3.6) + 3 * sin(TAU * 1.7 * t)
        p += (TAU * f) / SR
        return tanh(
          e *
            (0.7 * sin(p) +
              0.42 * sin(2 * p + 0.6) +
              0.26 * sin(3 * p + 2) * (0.6 + 0.4 * sin(TAU * 5 * t)) +
              0.14 * sin(5 * p)) +
            1.6 * e * a(noise())
        )
      }
    },
    1
  )
  // Into the water: a slap, the hole behind him that falls shut, and bubbles
  once(
    'eSplash',
    2.4,
    () => {
      const h = low(0.22),
        d = dull(0.03),
        a = band(1),
        v = bubbles(14, 120, 170, 1100, 17)
      return (t) => {
        const n = noise()
        return tanh(
          1.1 * (n - h(n)) * exp(-19 * t) +
            1.5 * a(noise(), 2600 * exp(-9 * t) + 260) * exp(-7 * t) +
            5 * d(noise()) * exp(-3.4 * t) +
            1.15 * sin(TAU * (52 * t + 1.6 * (1 - exp(-16 * t)))) * exp(-6 * t) +
            (t > 0.17
              ? 0.9 * sin(TAU * (96 * (t - 0.17) + 80 * (t - 0.17) ** 2)) * exp(-9 * (t - 0.17))
              : 0) +
            0.9 * v(exp(-1.6 * t)) * min(1, t * 5) * exp(-0.9 * t)
        )
      }
    },
    1
  )
  // The geyser: water and steam through a chimney of ice
  loop(
    'eSpout',
    1.8,
    () => {
      const a = dull(0.045),
        b = band(0.8),
        c = band(1),
        g = low(0.003)
      return (t) => {
        const s = 0.8 + 7 * abs(g(noise()))
        return tanh(3.6 * a(noise()) * s + 0.7 * b(noise(), 620) * s + 0.34 * c(noise(), 2400))
      }
    },
    1
  )
  // A black smoker: hot water that roars out of a pipe of stone. Very low, and in the roar a few tones, because a pipe has some of its own; and it seethes at the mouth
  loop('eSmoke', 3.4, () => {
    const a = dull(0.02),
      b = [
        [71, 9],
        [118, 12],
        [187, 14],
      ].map(([f, q]) => [band(q), f]),
      c = band(1.5),
      g = low(0.002),
      v = bubbles(8, 22, 380, 1500, 30)
    return (t) => {
      const n = noise(),
        s = 0.8 + 6 * abs(g(noise()))
      let y = 0
      for (const [q, f] of b) y += q(n, f)
      return tanh(2.6 * a(n) * s + 0.85 * y + 0.34 * c(noise(), 430) * s + 0.22 * v())
    }
  })
  // Held breath, before it takes him: the water draws back
  once(
    'eGasp',
    0.62,
    () => {
      const a = band(1.2),
        d = dull(0.05)
      return (t) => {
        const u = min(1, t / 0.5)
        return tanh(
          (1.7 * a(noise(), 260 + 1500 * u * u) * u ** 2 + 2.6 * d(noise()) * u) *
            (t < 0.5 ? 1 : exp(-40 * (t - 0.5)))
        )
      }
    },
    1
  )
  // Wheels back on the ice, and what came up with him comes down as snow and splinters
  once(
    'eFall',
    1.9,
    () => {
      const v = Array.from({ length: 12 }, () => ({ t: 9, f: 1, a: 0 })),
        h = low(0.4)
      let k = 0
      return (t) => {
        if (noise() * 0.5 + 0.5 < (130 * exp(-2.4 * t)) / SR) {
          const q = v[(k = (k + 1) % 12)]
          q.t = 0
          q.f = 1300 + 3600 * abs(noise())
          q.a = (0.3 + 0.7 * abs(noise())) * exp(-1.2 * t)
        }
        let y = 0
        for (const q of v)
          if (q.t < 0.05) {
            y += q.a * sin(TAU * q.f * q.t) * exp(-95 * q.t)
            q.t += 1 / SR
          }
        const n = noise()
        return tanh(0.55 * y + 0.36 * (n - h(n)) * exp(-2.6 * t) + 0.5 * crack(t, 110))
      }
    },
    1
  )
}
export class Sea {
  constructor(rush) {
    this.r = rush
    this.clear()
  }
  clear() {
    this.next = 0
    this.fresh = 0
    this.hot = -9
  }
  dice() {
    return (this.seed = (Math.imul(this.seed || 8191, 1664525) + 1013904223) >>> 0) / 4294967296
  }
  update(t, p, race, go, v) {
    const r = this.r,
      h = r.hull,
      wet = h.land && go && p.wet ? 1 : 0
    r.set('sea', 'eSea', t, wet * 0.3, 1, undefined, 0.25, r.hits, 2)
    if (!h.land) return
    // The current, as in shelf.js: in its middle it carries, beside it the water stands
    let core = 0
    if (wet && race.shelf?.flow) {
      const f = race.shelf.flow(p),
        e = abs(f.x - f.m) / f.half
      core = 1 / (1 + (e / 0.5) ** 2)
    }
    this.core = core
    const k = clamp(v / 40, 0, 1.3)
    r.set('stream', 'eStream', t, wet * (0.03 + 0.13 * core) * k, 0.72 + 0.42 * k, undefined, 0.16, r.hits, 1)
    r.set(
      'bubbles',
      'eBub',
      t,
      wet * (0.035 + 0.05 * (p.drift ? 1 : 0) + 0.12 * max(0, 1 - (t - this.fresh) / 2.5)) * (0.4 + 0.6 * k),
      0.85 + 0.2 * k,
      undefined,
      0.14,
      r.hits,
      1
    )
    // The geyser, and after 'upwell' the push of hot water out of a slit in the ground: the same water, much less of it
    const push = wet ? 0.3 * exp(-(t - this.hot) / 0.5) : 0
    r.set(
      'spout',
      'eSpout',
      t,
      h.spout && go ? 0.46 : push > 0.01 ? push : 0,
      h.spout ? 0.9 + 0.25 * clamp((p.leap?.t % 1000 || 0) / 60) : 1.2,
      undefined,
      h.spout ? 0.05 : 0.018,
      r.hits,
      3
    )
    // The chimneys go by, each on its side; a thin one sounds higher
    let e = 0,
      m = 0,
      pan = 0,
      rate = 0
    if (wet)
      for (const [x, z, , f] of race.shelf?.stacks ?? []) {
        const q = r.place.hear(p, x, p.y, z, 5)
        if (q.d < 70) {
          e += q.v * q.v
          m += q.v
          pan += q.v * q.pan
          rate += q.v * (1.42 - 0.42 * clamp(f, 0.4, 1.6))
        }
      }
    r.set(
      'smokers',
      'eSmoke',
      t,
      0.4 * min(1.2, sqrt(e)),
      m ? rate / m : 1,
      m ? (0.8 * pan) / m : 0,
      0.04,
      r.hits,
      2
    )
    // The ice above, by chance, and never twice in a row soon
    if (!wet) {
      this.next = 0
      return
    }
    if (!this.next) this.next = t + 2.2 + 2 * this.dice()
    if (t >= this.next) {
      const sings = this.dice() < 0.6,
        pan = 1.5 * this.dice() - 0.75
      r.shot(sings ? 'eSing' : 'eGroan', (sings ? 0.1 : 0.17) * (0.7 + 0.6 * this.dice()), {
        rate: 0.72 + 0.5 * this.dice(),
        pan,
        rank: 1,
        bus: r.hits,
      })
      this.next = t + 4.5 + 6 * this.dice()
    }
  }
  fx(name, strength = 1) {
    const r = this.r,
      t = r.ctx.currentTime
    if (!r.hull.land) return false
    switch (name) {
      case 'drop':
        r.shot('cLift', 0.26, { rate: 0.6, rank: 2, bus: r.hull.tell })
        return true // over the lip, and then nothing
      case 'splash':
        this.fresh = t
        r.shot('eSplash', 0.62, { rank: 3, bus: r.hits })
        return true
      case 'upwell':
        this.hot = this.fresh = t
        return true
      case 'gasp':
        r.shot('eGasp', 0.5, { rank: 3, bus: r.hits })
        return true
      case 'column':
        r.shot('cHeavy', 0.52, { rank: 3, bus: r.hits })
        r.shot('eFall', 0.3, { at: 0.03, rank: 2, bus: r.hits })
        return true
    }
    return false
  }
}
