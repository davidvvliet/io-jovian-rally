// Radiation for the ear. It is the first warning there is: nobody has to look at the bar.
//   crackle(tools)                 its sounds, for the bank
//   const g=new Geiger(rush)
//   g.update(t,p,race,go)          every picture. Reads p.dose 0..1 (what comes in here and now), p.red 0..1 (1: it shorts out), p.fried (seconds left), race.wave {in: seconds, k: strength}
// Under a roof (p.roof 0..1) the alarm falls silent, and while the red runs into the gold (p.lee 0..1) one hears that and nothing else
//   g.fx(name,strength,kart)       'fry' the kart shorts out, 'boot' it comes back
// Its dice are its own. The race does not know that somebody is counting
const PI = Math.PI,
  TAU = 2 * PI,
  { sin, exp, min, max, tanh, abs } = Math,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
export function crackle({ once, loop, dull, band, noise, crack, embers, SR }) {
  // One tick of the tube: a spark and the little membrane that says it
  once(
    'gTick',
    0.034,
    () => (t) =>
      tanh(
        2.4 *
          (0.7 * crack(t, 1300) +
            0.9 * sin(TAU * 2150 * t) * exp(-330 * t) +
            0.45 * sin(TAU * 3400 * t + 1) * exp(-520 * t))
      )
  )
  // Red: the ticks run into one another
  loop(
    'gRattle',
    1.4,
    () => {
      let c = 9
      const wait = () => 0.004 + 0.034 * abs(noise()) ** 1.6
      let next = 0,
        v = 1
      return (t) => {
        c += 1 / SR
        if (c > next) {
          c = 0
          next = wait()
          v = 0.45 + 0.55 * abs(noise())
        }
        return tanh(
          2.1 *
            v *
            (0.6 * noise() * exp(-1100 * c) +
              0.9 * sin(TAU * 2150 * c) * exp(-300 * c) +
              0.5 * sin(TAU * 3100 * c) * exp(-420 * c))
        )
      }
    },
    1
  )
  // The store is over the top: coils under too much current
  loop(
    'gHum',
    1,
    () => {
      const b = band(3)
      return (t) => {
        let y = 0
        for (let h = 1; h < 9; h++) y += sin(TAU * 110 * h * t + h * h) / h ** 0.8
        const g = 0.5 + 0.5 * sin(TAU * 10 * t)
        return tanh(0.75 * y * (0.55 + 0.45 * g * g) + 0.6 * b(noise(), 1700) * g ** 4)
      }
    },
    0,
    1
  )
  // Shelter: what was too much runs back into the bar, thick and warm. A3, all in whole hertz
  loop(
    'gPour',
    2,
    () => {
      const a = dull(0.022),
        b = band(2.2)
      return (t) => {
        const m = 1 + 0.13 * sin(TAU * 1.5 * t) + 0.09 * sin(TAU * 3.5 * t + 1),
          q = 0.6 + 0.4 * sin(TAU * 2 * t + 2)
        return tanh(
          0.62 *
            m *
            (0.4 * sin(TAU * 110 * t) +
              0.7 * sin(TAU * 220 * t) +
              0.62 * q * sin(TAU * 330 * t + 0.4) +
              0.52 * sin(TAU * 441 * t + 1) +
              0.4 * q * sin(TAU * 660 * t) +
              0.2 * sin(TAU * 881 * t + 2)) +
            1.5 * a(noise()) +
            0.16 * b(noise(), 380) * m
        )
      }
    },
    0,
    1
  )
  // The wave comes over the land. Far away it is only felt
  loop(
    'gSwell',
    3,
    () => {
      const a = dull(0.012),
        b = dull(0.05),
        p = noise()
      return (t) =>
        tanh(
          1.5 *
            (9 * a(noise()) +
              0.55 * sin(TAU * 41 * t + p) +
              0.42 * sin(TAU * (41 + 2 / 3) * t) +
              0.3 * sin(TAU * 82 * t + 2 * p) * (1 + sin(((TAU * t) / 3) * 2)) +
              1.6 * b(noise()) * (0.6 + 0.4 * sin(TAU * t + p)))
        )
    },
    1
  )
  // Whistlers: lightning sends them along the field lines of a planet, the high tones arrive first. Radio telescopes hear them at Jupiter just like this
  once('gWhistle', 1.7, () => {
    let p = 0,
      q = 0
    const b = band(9)
    return (t) => {
      const f = 520 + 3300 * exp(-2.6 * t),
        g = 430 + 2500 * exp(-2.0 * max(0, t - 0.22))
      p += (TAU * f) / SR
      q += (TAU * g) / SR
      const e = min(1, t * 14) * exp(-2.1 * t)
      return (
        0.45 * sin(p) * e +
        (t > 0.22 ? 0.29 * sin(q) * min(1, (t - 0.22) * 12) * exp(-2.4 * (t - 0.22)) : 0) +
        0.16 * b(noise(), f) * e
      )
    }
  })
  // It is here
  once(
    'gFront',
    1.7,
    () => {
      const a = band(0.9),
        b = dull(0.045),
        e = embers(0.02, 0.8)
      return (t) => {
        const u = t < 0.3 ? (t / 0.3) ** 2.6 : exp(-2.6 * (t - 0.3))
        return tanh(
          1.8 * a(noise(), 260 + 2400 * u) * u +
            4.2 * b(noise()) * u +
            0.9 * sin(TAU * (38 * t + 1.4 * (1 - exp(-6 * t)))) * u +
            0.7 * e(u)
        )
      }
    },
    1
  )
  // An arc jumps
  once(
    'gArc',
    0.5,
    () => {
      const b = band(1.6)
      let on = 0,
        c = 0
      return (t) => {
        if (--c < 0) {
          on = noise() > -0.1 ? 0.4 + 0.6 * abs(noise()) : 0
          c = SR * (0.002 + 0.011 * abs(noise()))
        }
        return tanh(
          2.2 * b(noise(), 2300) * on * exp(-6 * t) +
            0.9 * noise() * exp(-90 * t) +
            1.0 * sin(TAU * 100 * t + 3 * sin(TAU * 50 * t)) * exp(-8 * t) * on
        )
      }
    },
    1
  )
  // The machine dies: the turbine runs down, sparks fall, the last relay lets go
  once('gDown', 1.25, () => {
    const e = embers(0.006, 0.9),
      b = dull(0.05)
    let p = 0
    return (t) => {
      const f = 40 + 560 * exp(-3.6 * t) * (1 + 0.07 * sin(TAU * 17 * t) * min(1, t * 3))
      p += (TAU * f) / SR
      const cut = t > 0.5 && (t * 13) % 1 < 0.35 ? 0.35 : 1
      return tanh(
        (0.8 * sin(p) + 0.5 * sin(2 * p) + 0.33 * sin(3 * p) + 0.2 * sin(5 * p)) * exp(-1.5 * t) * cut +
          1.3 * b(noise()) * exp(-9 * t) +
          0.8 * e(exp(-2.2 * t)) +
          (t > 1.08 ? 1.4 * crack(t - 1.08, 260) + 0.8 * sin(TAU * 150 * t) * exp(-60 * (t - 1.08)) : 0)
      )
    }
  })
  // And wakes again: two relays, the pump, it catches
  once('gBoot', 0.95, () => {
    const b = band(1.4)
    let p = 0
    return (t) => {
      const u = min(1, t / 0.8),
        f = 70 + 520 * u ** 2.2
      p += (TAU * f * (1 + 0.02 * sin(TAU * 24 * t))) / SR
      const k = (s) =>
        t < s ? 0 : 1.1 * crack(t - s, 300) + 0.8 * sin(TAU * 210 * (t - s)) * exp(-70 * (t - s))
      return tanh(
        k(0) +
          k(0.13) * 0.8 +
          (t > 0.13
            ? (0.55 * sin(p) + 0.3 * sin(2 * p) + 0.18 * sin(3 * p)) *
              u *
              (t < 0.8 ? 1 : exp(-14 * (t - 0.8)))
            : 0) +
          0.8 * b(noise(), 500 + 1700 * u) * u * u * (t < 0.8 ? 1 : exp(-9 * (t - 0.8))) * 0.8
      )
    }
  })
}
export class Geiger {
  constructor(rush) {
    this.r = rush
    this.clear()
  }
  clear() {
    this.next = 0
    this.known = 0
    this.calm = 0
    this.told = 0
    this.near = 9
    this.dark = 0
    this.roof = 0
    this.lee = 0
  }
  dice() {
    return (this.seed = (Math.imul(this.seed || 31337, 1664525) + 1013904223) >>> 0) / 4294967296
  }
  fx(name, strength, kart) {
    if (name !== 'fry' && name !== 'boot') return false
    const r = this.r,
      t = r.ctx.currentTime
    if (kart) {
      if (name === 'fry') r.near(kart, 'gArc', 0.5)
      return true
    }
    if (name === 'fry') {
      r.shot('gArc', 0.62, { rank: 3 })
      r.shot('gDown', 0.62, { rank: 3 })
      r.shot('rBoom', 0.4, { rate: 0.8, rank: 3 })
      this.dark = 1
      r.lid.frequency.setTargetAtTime(230, t, 0.05)
      r.duck.gain.setTargetAtTime(0.55, t, 0.05) // everything is far away now
    } else {
      r.shot('gBoot', 0.5, { rank: 3 })
      r.shot('gArc', 0.2, { at: 0.8, rate: 1.3 })
      this.light(t + 0.62)
    }
    return true
  }
  light(t) {
    this.dark = 0
    const r = this.r
    r.lid.frequency.setTargetAtTime(r.open, t, 0.1)
    r.duck.gain.setTargetAtTime(1, t, 0.1)
  }
  update(t, p, race, go) {
    const r = this.r,
      dose = go && !(p.fried > 0) ? clamp(p.dose || 0) : 0,
      red = dose >= 0 && go && !(p.fried > 0) ? clamp(p.red || 0) : 0,
      w = race.wave
    if (this.dark && t > this.dark && !(p.fried > 0) && this.was) this.light(t)
    this.was = p.fried > 0 // should nobody say 'boot'
    // What does not change is not worth much noise. Every change is told at full strength
    if (abs(dose - this.known) > 0.12 || red > 0) {
      this.known = dose
      this.calm = 0
    } else this.calm = min(1, this.calm + 0.004)
    if (dose > 0.01) {
      const often = 1.6 + 24 * dose ** 1.5 // ticks a second. By chance, as in nature: the next one never knows of the last one
      if (this.next < t) this.next = t - (Math.log(1 - this.dice() * 0.999) / often) * 0.5
      while (this.next < t + 0.05) {
        r.shot('gTick', (0.5 + 0.3 * this.dice()) * (1 - 0.45 * this.calm) * (red > 0 ? 0.7 : 1), {
          at: this.next - t,
          rate: 0.86 + 0.3 * this.dice(),
          pan: (this.dice() - 0.5) * 0.7,
          rank: 2,
        })
        this.next += max(0.012, -Math.log(1 - this.dice() * 0.999) / often)
      }
    }
    const lee = go && !(p.fried > 0) ? clamp(p.lee || 0) : 0,
      open = 1 - (this.roof += (clamp(p.roof || 0) - this.roof) * 0.16)
    this.lee += (lee - this.lee) * (lee > this.lee ? 0.3 : 0.07)
    // Mostly he burns while it runs, and then it only runs as fast as he makes room. It sinks as it empties, and comes to rest on the lowest note of the bar
    r.set(
      'pour',
      'gPour',
      t,
      this.lee > 0.015 ? 0.34 * Math.sqrt(this.lee) : 0,
      this.lee > 0.015 ? 2 ** ((r.scale()[0] - 12 - 57 + 7 * red) / 12) : 1,
      undefined,
      0.06,
      r.hits,
      2
    )
    r.set(
      'rattle',
      'gRattle',
      t,
      red > 0 ? (0.17 + 0.22 * red) * open : 0,
      0.85 + 0.55 * red,
      undefined,
      0.05,
      r.hits,
      3
    )
    r.set(
      'hum',
      'gHum',
      t,
      red > 0 ? (0.05 + 0.17 * red * red) * open : 0,
      0.75 * 2 ** (red * 1.25),
      undefined,
      0.05,
      r.hits,
      3
    )
    // The wave: four seconds of warning. Heard from afar, felt when near, and then over you
    const left = w ? w.in : 9,
      k = w ? (w.k ?? 1) : 0
    if (!go) {
      r.set('swell', 'gSwell', t, 0)
      return
    }
    const come = left > 0 ? clamp(1 - left / 4.5) ** 1.8 : clamp(1 + left / 2.2) * 0.8
    r.set('swell', 'gSwell', t, 0.52 * k * come, 0.7 + 0.5 * come, undefined, 0.12, r.hits, 2)
    if (left < 4.3 && left > 1 && t > this.told) {
      this.told = t + 6
      r.shot('gWhistle', 0.2 * k, { pan: -0.6, pan2: 0.5, rank: 2 })
      r.shot('gWhistle', 0.13 * k, { at: 0.7, rate: 0.8, pan: 0.6, pan2: -0.3, rank: 0 })
    }
    if (left < 0.3 && this.near >= 0.3)
      r.shot('gFront', 0.62 * k, { at: max(0, left - 0.3), rank: 2, pan: -0.5, pan2: 0.5 })
    this.near = left
  }
}
