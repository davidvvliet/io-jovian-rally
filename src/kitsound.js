// What the power-ups and the skill moves sound like: rock and fire, gas, fields and thunder. Everything is worked out here, nothing is recorded
//   forge(sample,noise)              puts these sounds into the bank of audio.js, after its own
//   const k=new KitSound(sound)      sound: the engine in audio.js
//   k.fx(name,strength,kart)         true if the cue is one of ours. kart: whose it is, 0 the player
//   k.update(race,t)                 every frame, race null when nothing is to be heard: loops that follow what is on the road. race.kit may be missing
import { RULES } from './kit.js'
const SR = 22050,
  PI = Math.PI,
  TAU = 2 * PI,
  { sin, cos, exp, abs, min, max, tanh, hypot } = Math,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)

export function forge(sample, noise) {
  // make() runs when the sound is baked, so that all of them can wait in the queue of the title screen
  const once = (name, len, make) => {
    let f
    sample(name, len, (t) => (f ??= make())(t))
  }
  // A loop: its end is faded into its beginning. tone: what is the same in both adds up twice, so it is faded more
  const loop = (name, len, make, tone) =>
    once(name, len, () => {
      const f = make(),
        n = Math.round(len * SR),
        e = Math.round(0.07 * SR),
        d = new Float32Array(n + e)
      for (let i = 0; i < n + e; i++) d[i] = f(i / SR)
      for (let i = 0; i < e; i++) {
        const u = i / e,
          k = tone ? 1 : 0.5
        d[i] = d[i] * u ** k + d[n + i] * (1 - u) ** k
      }
      return (t) => d[Math.round(t * SR)] || 0
    })
  const low = (k) => {
    let y = 0
    return (x) => (y += (x - y) * k)
  }
  const dull = (k) => {
    const a = low(k),
      b = low(k)
    return (x) => b(a(x))
  }
  // Air through a narrow place: a resonance that may move while it sounds. f below 3500
  const band = (q) => {
    let l = 0,
      b = 0
    return (x, f) => {
      const w = 2 * sin((PI * min(f, 3500)) / SR)
      l += w * b
      b += w * (x - l - b / q)
      return b
    }
  }
  // A piece of metal: [Hz, loudness, how fast it dies]. The partials do not fit together, so it clangs and does not sing
  const metal = (list) => (t) => {
    if (t < 0) return 0
    let y = 0
    for (const [f, a, d] of list) {
      const e = d * t
      if (e < 7) y += a * sin(TAU * f * t) * exp(-e)
    }
    return y
  }
  const crack = (t, d) => (t < 0 ? 0 : noise() * exp(-d * t))
  // Mains current through something too small for it: a hundred short bursts a second
  const buzz = (t, sharp = 6, hz = 100) => {
    const u = (t * hz) % 1
    return exp(-sharp * u) * (1 - 2 * u)
  }
  // A blow against a taut steel cable: the high tones run ahead of the low ones
  const lash = (t, c = 0.9) => (t < 0 ? 0 : sin((-TAU * c) / (t + 0.012)) * min(1, t * 900) * exp(-13 * t))

  // Things that burst in a fire: single cracks at random, each its own size
  const embers = (rate, fall = 0.8) => {
    let c = 0
    return (v = 1) => {
      if (noise() > 1 - rate) c = (noise() > 0 ? 1 : -1) * (0.35 + 0.65 * abs(noise())) * v
      c *= fall
      return c
    }
  }
  // A choir without people: one turn of a sung vowel (f: the tone, F: [Hz, width, loudness] of the throat), read by three voices that never quite agree
  const sung = (f, F) => {
    const n = 1024,
      w = new Float32Array(n + 1)
    let top = 0
    for (let h = 1; h * f < 5200; h++) {
      let a = 0
      for (const [c, b, g] of F) a += g * exp(-(((h * f - c) / b) ** 2))
      a = a / h ** 0.35 + 0.0
      for (let i = 0; i < n; i++) w[i] += a * sin((TAU * h * i) / n + h * h * 0.7)
    }
    for (let i = 0; i < n; i++) top = max(top, abs(w[i]))
    for (let i = 0; i < n; i++) w[i] /= top
    w[n] = w[0]
    return (p) => {
      const x = (p - Math.floor(p)) * n,
        i = x | 0
      return w[i] + (w[i + 1] - w[i]) * (x - i)
    }
  }
  const AH = [
      [640, 190, 1],
      [1080, 170, 0.62],
      [2550, 260, 0.2],
      [180, 140, 0.55],
    ],
    OO = [
      [330, 130, 1],
      [760, 170, 0.32],
      [2300, 240, 0.05],
      [140, 110, 0.6],
    ]
  // The voices of the field: A and E, low to high, and a B that makes it wide. off: how far apart the three singers are, in Hz (multiples of 1/len, so that it can run in a circle)
  const choir = (
    F,
    off,
    notes = [
      [110, 0.9],
      [165, 0.7],
      [220, 0.62],
      [247, 0.26],
      [330, 0.4],
    ]
  ) => {
    const v = notes.map(([f, a], i) => [sung(f, F), f, a, i * 0.37])
    return (t, bend = 0) => {
      let y = 0
      for (const [w, f, a, q] of v)
        y +=
          a *
          (w(f * t + bend * f + q) +
            0.8 * w((f - off) * t + bend * f + q * 2.1) +
            0.8 * w((f + off) * t + bend * f + q * 3.3))
      return y * 0.22
    }
  }
  // A whistler: what lightning becomes on its long way along a field line, the high tones first. Voyager heard them at the ring of plasma round Io. It is more breath than tone. D: how far it came
  const whistler = (D, t0) => {
    let p = 0
    const a = band(13),
      b = band(26)
    return (t) => {
      if (t < 0) return 0
      const f = min(3400, (D / (t + t0)) ** 2)
      p += (TAU * f) / SR
      return 1.5 * a(noise(), f) + 1.1 * b(noise(), f * 0.985) + 0.16 * sin(p)
    }
  }

  // Taken: the air closes where it hung, and it goes home into the slot with one clear tone that slides up a fifth
  once('kCore', 0.8, () => {
    const air = band(2.2),
      soft = dull(0.3),
      body = metal([
        [392, 0.2, 7],
        [587, 0.11, 9],
        [1176, 0.045, 13],
      ])
    return (t) => {
      const f = t < 0.11 ? 392 * t + 891 * t * t : 53.9 + 588 * (t - 0.11),
        rush = air(noise(), 500 + 2600 * min(1, t / 0.13)) * exp(-9 * abs(t - 0.09))
      return tanh(
        1.35 *
          (0.34 * rush +
            0.5 * sin(TAU * (62 * t + 0.5 * (1 - exp(-48 * t)))) * exp(-15 * t) +
            0.17 * sin(TAU * f) * min(1, t * 90) * exp(-6.5 * t) +
            body(t - 0.11) +
            0.12 * soft(noise()) * exp(-12 * t))
      )
    }
  })
  // The slot: a bolt goes home and locks
  once('kLatch', 0.3, () => {
    const a = metal([
        [1390, 0.3, 85],
        [2270, 0.22, 95],
        [3710, 0.13, 120],
        [236, 0.34, 60],
      ]),
      b = metal([
        [1130, 0.34, 62],
        [1985, 0.24, 70],
        [3120, 0.16, 90],
        [178, 0.48, 46],
      ]),
      s = dull(0.4)
    return (t) =>
      tanh(
        1.5 *
          (a(t) +
            0.4 * crack(t, 420) +
            b(t - 0.095) +
            0.55 * crack(t - 0.095, 330) +
            (t < 0.095 ? s(noise()) * 0.1 : 0))
      )
  })
  // The meteor comes down: the air catches fire, and it rolls away over the hills
  once('kFall', 1.5, () => {
    const a = dull(0.055),
      b = dull(0.2),
      w = band(1.1),
      e = embers(0.01, 0.86),
      g = low(0.002)
    return (t) => {
      const v = min(1, t * 26) * exp(-2.5 * t),
        f = 1 + 9 * g(noise())
      return (
        tanh(
          1.5 *
            (1.2 * sin(TAU * (33 * t + 1.5 * (1 - exp(-16 * t)))) * exp(-4.4 * t) +
              5.2 * a(noise()) * v * f +
              1.05 * b(noise()) * v +
              0.85 * w(noise(), 1500 * exp(-3.1 * t) + 210) * v +
              1.0 * e(1.2 * exp(-1.6 * t)))
        ) * min(1, (1.5 - t) * 5)
      )
    }
  })
  // On its way: it rumbles, it flutters, it cracks. Rough, and it carries
  loop('kBlaze', 1.2, () => {
    const a = dull(0.07),
      b = band(1.6),
      c = band(3.2),
      e = embers(0.012, 0.82),
      g = low(0.006)
    return (t) => {
      const f = 0.62 + 0.38 * sin(TAU * 10 * t) * sin(TAU * 23.3333 * t) + 7 * g(noise())
      return tanh(
        1.7 *
          (3.0 * a(noise()) * f + 0.62 * b(noise(), 470) * f + 0.6 * c(noise(), 1250) * (1.3 - f) + 0.8 * e())
      )
    }
  })
  // A rock off the rail: a dull blow, stone on steel, and bits of it that fall down the road
  once('kStone', 0.75, () => {
    const k = metal([
        [142, 0.5, 24],
        [318, 0.42, 38],
        [569, 0.36, 52],
        [911, 0.3, 66],
        [1480, 0.2, 85],
        [2210, 0.12, 110],
      ]),
      bits = Array.from({ length: 16 }, () => {
        const t = 0.05 + 0.55 * noise() ** 2
        return [
          t,
          500 + 1500 * abs(noise()),
          (0.1 + 0.2 * abs(noise())) * exp(-2.6 * t),
          90 + 120 * abs(noise()),
        ]
      }),
      s = dull(0.25)
    return (t) => {
      let y = k(t) + 0.9 * crack(t, 75) + 1.3 * s(noise()) * exp(-11 * t)
      for (const [h, f, a, d] of bits) {
        const u = t - h
        if (u > 0 && u * d < 7) y += a * (sin(TAU * f * u) + 0.8 * noise()) * exp(-d * u)
      }
      return tanh(1.4 * y) * min(1, (0.75 - t) * 12)
    }
  })
  // Rock under load: single cracks, closer and closer together
  once('kCrack', 0.55, () => {
    const list = []
    let t = 0,
      g = 0.075
    while (t < 0.46) {
      list.push([t, 95 + 230 * abs(noise()), 0.4 + 0.5 * abs(noise())])
      t += g * (0.5 + 0.8 * abs(noise()))
      g *= 0.86
      g = max(g, 0.012)
    }
    const s = dull(0.3)
    return (t) => {
      let y = (s(noise()) * 0.5 * t) / 0.5
      for (const [a, f, v] of list) {
        const u = t - a
        if (u > 0 && u < 0.06)
          y += v * (sin(TAU * f * u) * 0.8 + noise() * 0.75 * exp(-140 * u)) * exp(-62 * u)
      }
      return tanh(1.3 * y) * min(1, (0.55 - t) * 30)
    }
  })
  // The vent blows: the road is gone, and what was below it wants out
  once('kBlow', 1.2, () => {
    const s = dull(0.5),
      w = dull(0.055),
      r = band(1.2)
    return (t) =>
      tanh(
        1.5 * crack(t, 60) +
          1.2 * sin(TAU * (34 * t + 0.9 * (1 - exp(-26 * t)))) * exp(-4.2 * t) +
          2.4 * w(noise()) * exp(-2.3 * t) +
          0.8 * s(noise()) * exp(-6.5 * t) +
          0.55 * r(noise(), 420 + 900 * exp(-5 * t)) * exp(-2.7 * t)
      ) * min(1, (1.2 - t) * 6)
  })
  loop('kRoar', 1.6, () => {
    const a = dull(0.1),
      b = band(1.4),
      c = low(0.0016),
      d = low(0.004)
    return (t) => {
      const g = 1 + 16 * c(noise()),
        h = 1 + 9 * d(noise())
      return tanh(2.6 * a(noise()) * g + 0.8 * b(noise(), 205) * h + 0.13 * noise() * h)
    }
  })
  // The magnetosphere opens: a choir that breathes in, and the crowns light up at both poles
  once('kChoir', 1.7, () => {
    const c = choir(AH, 1.3),
      s = band(3),
      e = embers(0.006, 0.7)
    return (t) => {
      const v = min(1, t * 5) ** 1.5 * exp(-1.15 * max(0, t - 0.35))
      return (
        tanh(
          1.35 *
            (c(t, -0.045 * exp(-7 * t)) * v +
              0.3 * s(noise(), 700 + 2300 * min(1, t * 2.6)) * sin(PI * min(1, t / 0.75)) ** 2 * 0.8 +
              0.3 * e(exp(-3 * t)) +
              0.7 * sin(TAU * (36 * t + 0.5 * (1 - exp(-30 * t)))) * exp(-8 * t))
        ) * min(1, (1.7 - t) * 2.6)
      )
    }
  })
  loop(
    'kHalo',
    2,
    () => {
      const c = choir(OO, 1.5),
        s = band(5)
      return (t) =>
        tanh(
          1.15 * c(t) * (0.86 + 0.14 * sin(TAU * 1 * t)) +
            0.1 * s(noise(), 1500 + 500 * sin(TAU * 0.5 * t)) * (1 + sin(TAU * 1.5 * t))
        )
    },
    1
  )
  // Thrown back: the whole field rings like a bell the size of a world
  once('kParry', 1.5, () => {
    const c = choir(AH, 2.3, [
        [110, 1],
        [165, 0.8],
        [220, 0.8],
        [330, 0.6],
        [440, 0.4],
      ]),
      k = metal([
        [98, 0.4, 5],
        [233, 0.22, 7],
        [467, 0.17, 9],
        [911, 0.11, 13],
      ]),
      s = dull(0.4)
    return (t) =>
      tanh(
        1.5 * crack(t, 75) +
          k(t) +
          1.35 * c(t, 0.03 * (1 - exp(-6 * t))) * exp(-2.7 * t) * min(1, t * 60) +
          1.0 * sin(TAU * (44 * t + 0.8 * (1 - exp(-32 * t)))) * exp(-8 * t) +
          1.6 * s(noise()) * buzz(t, 4) * exp(-7 * t)
      ) * min(1, (1.5 - t) * 5)
  })
  // It took the blow and is gone: a thud, and the choir sinks and falls apart
  once('kBlock', 0.8, () => {
    const c = choir(AH, 3.1),
      s = dull(0.3)
    let g = 1
    return (t) => {
      if (noise() > 0.985) g = noise() > -0.1 ? 1 : 0.15
      return (
        tanh(
          1.1 * sin(TAU * (52 * t + 0.5 * (1 - exp(-40 * t)))) * exp(-13 * t) +
            0.7 * crack(t, 85) +
            1.3 * c(t, -0.16 * t * t - 0.02 * t) * (t < 0.09 ? 1 : g) * exp(-4.4 * t) +
            0.8 * s(noise()) * exp(-12 * t)
        ) * min(1, (0.8 - t) * 9)
      )
    }
  })
  // The flux tube: a spark jumps across, and the current begins to sing
  once('kArc', 0.85, () => {
    const s = dull(0.55),
      b = band(2.2)
    let p = 0
    return (t) => {
      const f = 370 * (1 + 1.4 * exp(-9 * t))
      p += (TAU * f) / SR
      const v = min(1, t * 14) * exp(-3 * t)
      return (
        tanh(
          1.4 *
            (1.1 * crack(t, 110) +
              1.5 * s(noise()) * buzz(t, 8, 120) * exp(-9 * t) +
              0.7 * b(noise(), 2700 * exp(-3 * t) + 500) * exp(-8 * t) +
              v * (0.42 * sin(p) + 0.3 * sin(p * 1.5 + 0.4) + 0.2 * sin(p * 2.007) + 0.12 * sin(p * 3.01)) +
              0.8 * sin(TAU * (48 * t + 0.6 * (1 - exp(-40 * t)))) * exp(-12 * t))
        ) * min(1, (0.85 - t) * 8)
      )
    }
  })
  // It sings: a few clear tones that beat against each other, and under them the hum of two million amperes
  loop(
    'kSing',
    1,
    () => {
      const s = dull(0.5),
        e = embers(0.004, 0.6)
      return (t) => {
        let y = 0
        for (const [f, a, b] of [
          [93, 0.42, 2],
          [186, 0.26, 3],
          [370, 0.24, 3],
          [373, 0.2, 5],
          [555, 0.17, 4],
          [559, 0.13, 7],
          [741, 0.1, 6],
          [1112, 0.07, 9],
          [1483, 0.04, 11],
        ])
          y += a * sin(TAU * f * t + f) * (0.72 + 0.28 * sin(TAU * b * t + f))
        return tanh(1.15 * y + 0.34 * s(noise()) * buzz(t, 9, 93) * (1 + 0.6 * sin(TAU * 3 * t)) + 0.35 * e())
      }
    },
    1
  )
  // It breaks: a crack, and a whistler that runs off along the field
  once('kSnap', 1.1, () => {
    const a = whistler(17, 0.28),
      b = whistler(17, 0.28),
      s = dull(0.5)
    return (t) =>
      tanh(
        1.7 * crack(t, 95) +
          1.0 * sin(TAU * (50 * t + 0.7 * (1 - exp(-34 * t)))) * exp(-10 * t) +
          1.4 * s(noise()) * buzz(t, 6, 140) * exp(-10 * t) +
          0.23 * a(t - 0.02) * exp(-3.0 * t) +
          0.12 * b(t - 0.15) * exp(-3.0 * t)
      ) * min(1, (1.1 - t) * 7)
  })
  // Let go on purpose: the same, softer, and without the crack
  once('kCast', 0.8, () => {
    const a = whistler(14.5, 0.27),
      s = dull(0.45)
    return (t) =>
      tanh(
        0.55 * crack(t, 200) +
          1.1 * s(noise()) * buzz(t, 7, 120) * exp(-13 * t) +
          0.26 * a(t - 0.01) * exp(-4 * t) * min(1, t * 40) +
          0.6 * sin(TAU * (60 * t + 0.4 * (1 - exp(-40 * t)))) * exp(-16 * t)
      ) * min(1, (0.8 - t) * 9)
  })
  // The black hole opens: everything is pulled in, faster and faster, then there is only weight
  once('kSink', 1.7, () => {
    const a = band(1.5),
      s = dull(0.09),
      c = dull(0.05)
    let p = 0
    return (t) => {
      const d = 0.24,
        in_ = t < d ? (t / d) ** 2.4 : exp(-15 * (t - d)),
        u = t - d
      p += (TAU * (t < d ? 60 + 260 * (t / d) ** 3 : 40)) / SR
      return (
        tanh(
          1.6 * a(noise(), 300 + 2600 * in_) * in_ +
            (t < d ? 0.45 * sin(p) * in_ : 0) +
            (u > 0
              ? 1.7 * sin(TAU * (21 * u + 3.1 * (1 - exp(-7 * u)))) * exp(-2.1 * u) +
                1.9 * s(noise()) * exp(-4 * u) +
                2.6 * c(noise()) * exp(-1.6 * u)
              : 0) +
            0.35 * a(noise(), 700 * exp(-3 * t) + 90) * exp(-2 * t)
        ) * min(1, (1.7 - t) * 4)
      )
    }
  })
  loop(
    'kDeep',
    1,
    () => {
      const b = band(2.2),
        s = dull(0.05)
      return (t) => {
        const g = 0.72 + 0.28 * sin(TAU * 4 * t)
        return tanh(
          1.5 *
            (0.55 * sin(TAU * 33 * t) +
              0.42 * sin(TAU * 49 * t + 0.6 * sin(TAU * 2 * t)) +
              0.26 * sin(TAU * 98 * t) +
              0.13 * sin(TAU * 147 * t)) *
            g +
            0.62 * b(noise(), 260 + 150 * sin(TAU * 2 * t)) * g +
            1.1 * s(noise())
        )
      }
    },
    1
  )
  // Swung round something heavy and let go
  once('kSling', 0.8, () => {
    const a = band(1.7),
      s = dull(0.12)
    let p = 0
    return (t) => {
      const u = t / 0.8,
        v = sin(PI * u ** 0.62) ** 1.5
      p += (TAU * (54 + 70 * u)) / SR
      return tanh(1.7 * a(noise(), 260 + 2500 * u * u) * v + 1.2 * s(noise()) * v + 0.45 * sin(p) * v)
    }
  })
  // The solar flare: a piece of the sun lets go. It roars and flutters like a fire as wide as a town, and it spits
  once('kFlare', 1.95, () => {
    const a = dull(0.06),
      b = dull(0.2),
      w = band(1.0),
      h = band(2.4),
      e = embers(0.022, 0.8),
      g = low(0.004)
    return (t) => {
      const v = min(1, t * 16) * (t > 1.5 ? exp(-6.5 * (t - 1.5)) : 1) * (1 + 0.8 * exp(-5 * t)),
        f = 1 + 12 * g(noise()) + 0.22 * sin(TAU * 11 * t) * sin(TAU * 4.3 * t)
      return (
        tanh(
          1.0 * crack(t, 34) +
            1.2 * sin(TAU * (36 * t + 1.2 * (1 - exp(-18 * t)))) * exp(-5 * t) +
            v *
              (4.4 * a(noise()) * f +
                1.15 * b(noise()) * f +
                0.55 * w(noise(), 300 + 1500 * exp(-6 * t) + 240 * sin(PI * min(1, t / 1.9))) +
                0.16 * h(noise(), 2100) * f +
                0.7 * e())
        ) * min(1, (1.95 - t) * 8)
      )
    }
  })
  // The great red storm gathers: thunder far away that rolls from one end of the sky to the other, and the wind gets up
  once('kFar', 3.6, () => {
    const a = dull(0.03),
      b = dull(0.09),
      w = band(4),
      roll = [
        [0.0, 0.55],
        [0.22, 0.8],
        [0.55, 1],
        [0.85, 0.7],
        [1.25, 0.95],
        [1.7, 0.55],
        [2.1, 0.6],
        [2.6, 0.35],
      ]
    return (t) => {
      let r = 0
      for (const [s, v] of roll) {
        const u = t - s
        if (u > 0) r += v * min(1, u * 9) * exp(-3.4 * u)
      }
      return (
        tanh(
          1.25 *
            (9.5 * a(noise()) * r +
              1.7 * b(noise()) * r * exp(-0.8 * t) +
              0.2 *
                w(noise(), 330 + 170 * sin((PI * t) / 3.6) + 40 * sin(TAU * 1.3 * t)) *
                sin(PI * min(1, t / 3.6)))
        ) * min(1, (3.6 - t) * 2)
      )
    }
  })
  // Wind that turns, and charge in it: it hisses before it strikes
  loop(
    'kGale',
    1,
    () => {
      const b = band(2.4),
        s = dull(0.55),
        w = band(3.4)
      let g = 1
      return (t) => {
        if (noise() > 0.997) g = 0.35 + 0.65 * abs(noise())
        return tanh(
          1.5 *
            (w(noise(), 520 + 260 * sin(TAU * t)) * (0.75 + 0.25 * sin(TAU * 2 * t)) * 0.85 +
              (b(noise(), 2600) * buzz(t, 7) * 1.2 +
                s(noise()) * buzz(t + 0.004, 11) * 0.75 +
                0.16 * sin(TAU * 100 * t)) *
                g)
        )
      }
    },
    1
  )
  // Lightning close by: it tears, it breaks, it rolls away over the hills
  once('kBolt', 2.6, () => {
    const a = dull(0.3),
      b = dull(0.055),
      roll = [
        [0.1, 1],
        [0.34, 0.62],
        [0.58, 0.75],
        [0.93, 0.44],
        [1.32, 0.36],
        [1.75, 0.2],
      ]
    let c = 0
    return (t) => {
      let r = 0
      for (const [s, v] of roll) {
        const u = t - s
        if (u > 0) r += v * min(1, u * 22) * exp(-4.6 * u)
      }
      if (noise() > 0.94 - 0.1 * exp(-9 * t)) c = noise() * 1.7
      c *= 0.72
      return (
        tanh(
          2.6 * crack(t, 70) +
            c * exp(-13 * t) * 1.5 +
            (t > 0.05 ? 1.5 * crack(t - 0.05, 34) : 0) +
            1.3 * sin(TAU * (33 * t + 0.8 * (1 - exp(-20 * t)))) * exp(-3.4 * t) +
            4.6 * b(noise()) * r +
            0.75 * a(noise()) * r * exp(-1.8 * t)
        ) * min(1, (2.6 - t) * 3)
      )
    }
  })
  // Struck: the frame takes it, and the current goes
  once('kHit', 0.95, () => {
    const k = metal([
        [88, 0.6, 9],
        [227, 0.42, 10],
        [381, 0.34, 12],
        [644, 0.26, 15],
        [1113, 0.18, 19],
        [1890, 0.12, 26],
      ]),
      s = dull(0.3)
    let p = 0,
      g = 1
    return (t) => {
      p += (96 - 62 * min(1, max(0, t - 0.12) * 1.4)) / SR
      if (noise() > 0.988) g = noise() > -0.2 ? 1 : 0.05
      const u = p % 1
      return (
        tanh(
          1.4 *
            (k(t) +
              1.1 * crack(t, 58) +
              1.2 * s(noise()) * exp(-9 * t) +
              (t > 0.1 ? 0.62 * exp(-4 * u) * (1 - 2 * u) * g * exp(-3.3 * (t - 0.1)) : 0))
        ) * min(1, (0.95 - t) * 8)
      )
    }
  })
  // A slide that is about to pay: tyres and coil begin to sing. Its pitch is moved by the time that is left
  loop(
    'kRise',
    0.5,
    () => {
      const b = band(30),
        c = band(18)
      return (t) =>
        tanh(
          2.1 * b(noise(), 900) +
            1.2 * c(noise(), 1810) +
            0.16 * sin(TAU * 450 * t) * (1 + 0.5 * sin(TAU * 50 * t)) +
            0.1 * sin(TAU * 906 * t)
        )
    },
    1
  )
  // One tooth of a ratchet; a puff of gas under pressure; a turn through the air; dampers taking a landing
  once('kTick', 0.16, () => {
    const k = metal([
      [1270, 0.4, 70],
      [2130, 0.3, 80],
      [3560, 0.18, 100],
      [318, 0.42, 75],
    ])
    return (t) => tanh(1.6 * (k(t) + 0.6 * crack(t, 400)))
  })
  once('kPop', 0.34, () => {
    const a = band(1.1),
      s = dull(0.5)
    return (t) =>
      tanh(
        1.1 * sin(TAU * (62 * t + 0.5 * (1 - exp(-60 * t)))) * exp(-24 * t) +
          1.3 * a(noise(), 2300 * exp(-7 * t) + 380) * exp(-11 * t) * min(1, t * 260) +
          0.6 * s(noise()) * exp(-26 * t)
      ) * min(1, (0.34 - t) * 20)
  })
  once('kTurn', 0.46, () => {
    const a = band(1.8)
    return (t) => {
      const u = t / 0.46
      return tanh(2 * a(noise(), 420 + 1500 * sin(PI * u) ** 2) * sin(PI * u) ** 1.6)
    }
  })
  once('kDamp', 0.42, () => {
    const s = dull(0.5),
      a = band(1.3)
    return (t) =>
      tanh(
        1.25 * sin(TAU * (47 * t + 0.45 * (1 - exp(-45 * t)))) * exp(-17 * t) +
          0.6 * s(noise()) * exp(-40 * t) +
          (t > 0.05
            ? 0.8 *
              a(noise(), 2700 - 1900 * (t - 0.05) * 2.4) *
              exp(-9.5 * (t - 0.05)) *
              min(1, (t - 0.05) * 45)
            : 0)
      ) * min(1, (0.42 - t) * 14)
  })
}
const sq = (x) => x * x

// What a cue is made of: [sound, loudness, speed, seconds later, speed at the end]. Speeds other than 1 make things larger or smaller
const CUES = {
  core: [['kCore', 1.15, 1]],
  item: [['kLatch', 0.72, 1]],
  slug: [['kFall', 0.66, 1]],
  bounce: [['kStone', 0.56, 1]],
  vent: [
    ['kPop', 0.26, 0.7],
    ['kCrack', 0.5, 0.92, 0.05],
  ],
  field: [['kChoir', 0.5, 1]],
  parry: [
    ['kParry', 0.66, 1],
    ['kFall', 0.3, 1.25, 0.05],
  ],
  block: [['kBlock', 0.6, 1]],
  tow: [['kArc', 0.56, 1]],
  castoff: [['kCast', 0.6, 1]],
  cut: [['kSnap', 0.48, 1]],
  well: [
    ['kPop', 0.3, 0.62],
    ['kTurn', 0.26, 0.55, 0.06, 1.1],
  ],
  sling: [['kSling', 0.46, 1]],
  burn: [['kFlare', 0.64, 1]],
  mark: [['kFar', 0.62, 1]], // far away, and it rolls
  strike: [['kBolt', 0.74, 1]],
  dodge: [
    ['kTurn', 0.255, 1.35],
    ['kLatch', 0.155, 1.3, 0.16],
  ], // it went by, and a cell of the battery is full
  struck: [['kHit', 0.58, 1]],
  ride: [
    ['kPop', 0.4, 0.7],
    ['kSling', 0.32, 0.85, 0.02],
  ],
  // Skill moves. link and side get their number below
  tone: [['kTick', 0.42, 1.55]], // the sparks change colour: now
  snap: [
    ['kTick', 0.74, 1.05],
    ['kTick', 0.58, 1.32, 0.045],
    ['kPop', 0.44, 1.18, 0.012],
  ],
  link: [
    ['kTick', 0.62, 0.9],
    ['kTick', 0.46, 0.9, 0.055],
  ],
  slipshot: [
    ['kSling', 0.38, 1.5],
    ['kPop', 0.24, 1.3, 0.3],
  ],
  roll: [['kTurn', 0.34, 0.9]],
  spin: [
    ['kTurn', 0.34, 1.15],
    ['kTurn', 0.26, 1.4, 0.15],
  ],
  clean: [['kDamp', 0.42, 1]],
  heavy: [
    ['kHit', 0.32, 0.78],
    ['kDamp', 0.3, 0.7],
  ],
  side: [['kPop', 0.62, 1.5]],
}
// The geyser speaks with the voice of the moon it stands on: lava is deep, water hisses, the black smoker rumbles under all that ice, and air out of a torn hull is the highest
const VOICE = { 0: 0.92, 1: 1.28, 2: 1.2, 3: 0.95, 4: 0.62, 5: 0.86, 6: 1, 118: 1.5 }
const NEAR = 75,
  FASTEST = 142 // m to where a rival's power-up can be heard; m/s for the change of pitch, as rivalMix has it

export class KitSound {
  constructor(sound) {
    this.s = sound
    this.race = null
    this.next = this.last = 0
    this.voices = {}
    this.after = null
    this.was = []
    this.gap = []
    this.bend = [] // per entry of the pool: was it there, how far away, how its pitch is bent
    this.quiet = {}
    this.at = { pan: 0, gain: 1 }
  }
  // All of it goes through a limiter: three bolts and a hit in one tick must not crush the engine and the music
  get out() {
    if (this.ctx !== this.s.ctx) {
      const c = (this.ctx = this.s.ctx),
        a = (this.bus = c.createGain()),
        l = c.createDynamicsCompressor(),
        b = c.createGain()
      a.gain.value = 0.86
      l.threshold.value = -8
      l.knee.value = 4
      l.ratio.value = 14
      l.attack.value = 0.0015
      l.release.value = 0.17
      b.gain.value = 0.54 // the limiter of the browser makes everything louder by itself, by 60 % of what it may take away
      a.connect(l)
      l.connect(b)
      b.connect(this.s.mix.fx)
      this.end = b
    }
    return this.bus
  }
  // Where something is, as the player hears it
  dx(x) {
    const c = this.race.course
    return c.dx ? c.dx(x) : x
  } // on the station x of two things side by side may differ by a full turn
  where(x, z, range = NEAR) {
    const p = this.race.player,
      c = cos(p.heading),
      s = sin(p.heading),
      dx = this.dx(x - p.x),
      dz = z - p.z,
      d = hypot(dx, dz),
      a = this.at
    a.d = d
    a.pan = (0.92 * (dx * c + dz * s)) / Math.sqrt(d * d + 6)
    a.gain = clamp((range - d) / 14) / (1 + (d * d) / 260)
    return a
  }
  shot(name, level, rate = 1, later = 0, end = rate, pan = 0) {
    const { ctx, samples } = this.s,
      out = this.out,
      buf = samples[name]
    if (!buf || level < 0.004) return null
    const t = ctx.currentTime + 0.004 + later,
      src = ctx.createBufferSource(),
      g = ctx.createGain()
    let side = null
    src.buffer = buf
    src.playbackRate.setValueAtTime(rate, t)
    if (end !== rate) src.playbackRate.exponentialRampToValueAtTime(end, t + buf.duration / max(rate, end))
    g.gain.value = level
    src.connect(g)
    if (abs(pan) > 0.02) {
      side = ctx.createStereoPanner()
      side.pan.value = clamp(pan, -1, 1)
      g.connect(side)
      side.connect(out)
    } else g.connect(out)
    src.onended = () => {
      src.disconnect()
      g.disconnect()
      side?.disconnect()
    }
    src.start(t)
    return { src, gain: g.gain }
  }
  fx(name, strength = 1, kart = 0) {
    const cue = CUES[name]
    if (!cue) return false
    const now = this.s.ctx.currentTime,
      race = this.race
    let pan = 0,
      gain = 1,
      rate = 1
    if (kart || name === 'bounce') {
      let k = race?.cars[kart - 1]
      if (!race) return true
      if (name === 'bounce') k = race.kit?.live.find((e) => e.on && e.type === 1 && e.owner === kart) ?? k // it is heard where the slug is, not where it was fired
      if (!k) return true
      const a = this.where(k.x, k.z)
      pan = a.pan
      gain = a.gain * (name === 'strike' ? 1.6 : 0.9)
      if (gain < 0.02 || now < (this.quiet[name] || 0)) return true
      this.quiet[name] = now + 0.05 // three bolts in one tick are one thunder
    }
    if (name === 'bounce') gain *= 0.5 + 0.5 * strength
    else if (name === 'castoff') ((gain *= 0.7 + 0.3 * strength), (rate = 0.94 + 0.14 * strength))
    else if (name === 'tone' && strength > 1) rate = 1.3
    else if (name === 'link')
      rate = [1, 1, 1.22, 1.48][strength] ?? 1 // each bend one tooth further
    else if (name === 'snap' && strength > 1) gain = 1.25
    else if (name === 'side')
      pan = -0.75 * strength // the jet blows on the other side
    else if (name === 'roll') pan = -0.5
    else if (name === 'heavy' || name === 'struck') gain *= 0.6 + 0.4 * clamp(strength)
    cue.forEach(([n, level, r = 1, later = 0, end], i) => {
      const v = this.shot(
        n,
        level * gain,
        r * rate,
        later,
        (end ?? r) * rate,
        name === 'spin' ? (i ? 0.55 : -0.55) : pan
      )
      if (name === 'burn' && !kart) this.after = v
    })
    return true
  }
  // Loops, each made when it is first needed. key: what it follows
  set(key, name, t, level, rate = 1, pan = 0) {
    let v = this.voices[key]
    if (!level && !v?.on) return
    if (!v) {
      const p = this.s.ctx.createStereoPanner()
      p.connect(this.out)
      v = this.voices[key] = { ...this.s.loop(name, p), pan: p.pan, on: 0 }
    }
    v.on = level
    v.volume.setTargetAtTime(level, t, level ? 0.035 : 0.05)
    if (level) {
      v.rate.setTargetAtTime(rate, t, 0.04)
      v.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.03)
    }
  }
  update(race, t) {
    if (race !== this.race) {
      this.race = race
      this.was.length = this.gap.length = 0
      this.next = 0
      for (const k in this.voices) this.set(k, '', t, 0)
      this.hush(t)
    }
    if (!race || t < this.next) return
    this.next = t + 0.024
    const p = race.player,
      kit = race.kit,
      due = p.drift && p.due < 0.35 ? 1 - p.due / 0.35 : 0
    // Let go within .12 s after the sparks change colour: the tone climbs over the last .35 s and is there when they do. The second colour lies higher
    this.set(
      'due',
      'kRise',
      t,
      due > 0 ? 0.05 + 0.2 * due * due : 0,
      (0.82 + 0.62 * due) * (p.charge > 0.6 ? 1.22 : 1)
    )
    this.set('surge', 'kRoar', t, p.surge > 0.03 ? 0.17 * min(1, p.surge) : 0, 1.5 + 0.35 * (p.surge || 0))
    if (!kit) return
    this.wait = p.itemWait
    const mouth = VOICE[race.course.id] ?? 1,
      live = kit.live,
      L = race.course.len,
      dt = race.time - this.last
    this.last = race.time
    let warn = null,
      warnAt = 0,
      dart = null,
      dartAt = 0,
      v1 = null,
      v2 = null,
      g1 = 0,
      g2 = 0,
      well = null,
      wellAt = 0,
      ring = null,
      ringAt = 0,
      cable = null
    for (let i = 0; i < live.length; i++) {
      const e = live[i],
        was = this.was[i]
      if (!e.on) {
        this.was[i] = 0
        continue
      }
      const a = this.where(e.x, e.z),
        before = this.gap[i]
      this.gap[i] = a.d
      this.bend[i] = was && dt > 0 && dt < 0.2 ? 1 + clamp((before - a.d) / dt / FASTEST, -0.3, 0.3) : 1 // coming or going
      const phase = e.phase + 1
      this.was[i] = phase
      if (e.type === 1) {
        let d = p.s - e.s
        d -= L * Math.round(d / L)
        const close = e.q - max(0, p.speed),
          left = d / close
        // From behind, and it can still hit: that is a warning. slot.js decides whether it can (miss)
        if (d > 0 && close > 3 && left < 3.2 && !e.miss && !(e.owner === 0 && e.age < 0.7)) {
          const w = 1 - left / 3.2
          if (w > warnAt) {
            warnAt = w
            warn = e
          }
        } else if (a.gain > dartAt) {
          dartAt = a.gain
          dart = e
        }
      } else if (e.type === 2) {
        if (was === 1 && phase === 2 && a.gain > 0.02)
          this.shot('kBlow', 0.72 * Math.sqrt(a.gain), mouth, 0, mouth, a.pan)
        if (e.phase) {
          const g = a.gain * clamp((e.life - e.age) / 0.8)
          if (g > g1) {
            v2 = v1
            g2 = g1
            v1 = e
            g1 = g
          } else if (g > g2) {
            v2 = e
            g2 = g
          }
        }
      } else if (e.type === 5) {
        if (was === 1 && phase === 2 && a.gain > 0.02)
          this.shot('kSink', 0.7 * Math.sqrt(a.gain), 1, 0, 1, a.pan)
        const g = a.gain * clamp((e.life - e.age) / 0.4) * (e.phase ? 1 : 0.25)
        if (g > wellAt) {
          wellAt = g
          well = e
        }
      } else if (e.type === 7 && e.phase < 2) {
        const g = e.target === 0 ? 2 : a.gain * 0.35
        if (g > ringAt) {
          ringAt = g
          ring = e
        }
      } else if (e.type === 4 && (e.owner === 0 || e.target === 0)) cable = e
    }
    // The warning comes from the side on which the slug will pass: across the road, for in a bend a slug far behind lies on the inside of it, whatever lane it is in.
    // In the middle of the head means: it is behind us, move
    if (warn) {
      const side = warn.side - p.side
      this.set(
        'warn',
        'kBlaze',
        t,
        0.14 + 0.62 * warnAt ** 1.5,
        (0.62 + 0.75 * warnAt) * this.bend[live.indexOf(warn)],
        side / 3.2
      )
    } else this.set('warn', '', t, 0)
    if (dart) {
      const a = this.where(dart.x, dart.z)
      this.set('dart', 'kBlaze', t, 0.34 * a.gain, 1.05 * this.bend[live.indexOf(dart)], a.pan)
    } else this.set('dart', '', t, 0)
    if (v1) {
      const a = this.where(v1.x, v1.z)
      this.set('roar', 'kRoar', t, 0.62 * g1, 1.02 * mouth * this.bend[live.indexOf(v1)], a.pan)
    } else this.set('roar', '', t, 0)
    if (v2) {
      const a = this.where(v2.x, v2.z)
      this.set('roar2', 'kRoar', t, 0.46 * g2, 0.89 * mouth * this.bend[live.indexOf(v2)], a.pan)
    } else this.set('roar2', '', t, 0)
    if (well) {
      const a = this.where(well.x, well.z)
      this.set(
        'deep',
        'kDeep',
        t,
        0.66 * Math.sqrt(wellAt),
        (0.9 + 0.5 * wellAt) * this.bend[live.indexOf(well)],
        a.pan
      )
    } else this.set('deep', '', t, 0)
    // A ring on us sizzles in both ears; when it stops the current climbs until it strikes
    if (ring) {
      const mine = ring.target === 0,
        R = RULES.storm,
        run = ring.phase ? clamp((ring.age - R.follow) / R.lock) : 0,
        a = this.where(ring.x, ring.z)
      this.set(
        'charge',
        'kGale',
        t,
        mine ? (ring.phase ? 0.42 + 0.34 * run : 0.17 + 0.2 * clamp(ring.age / R.follow)) : 0.12 * ringAt,
        ring.phase ? 1.25 + 0.85 * run : 0.72 + 0.28 * clamp(ring.age / R.follow),
        mine ? a.pan * 0.35 : a.pan
      )
    } else this.set('charge', '', t, 0)
    if (cable) {
      const o = cable.owner === 0 ? kit.karts[cable.target] : kit.karts[cable.owner],
        ox = o ? this.dx(o.x - p.x) : 0,
        l = o ? hypot(ox, o.z - p.z) : 30
      this.set(
        'cable',
        'kSing',
        t,
        cable.age > 0.16 ? 0.2 : 0,
        1.45 - 0.75 * clamp(l / 80),
        o ? clamp((ox * cos(p.heading) + (o.z - p.z) * sin(p.heading)) / 12, -0.4, 0.4) : 0
      )
    } else this.set('cable', '', t, 0)
    this.set('hum', 'kHalo', t, p.field > 0 ? 0.15 + (p.field < 1 ? 0.07 * sin(p.field * 40) : 0) : 0, 1)
    if (this.after && !(p.burn > 0)) this.hush(t)
  }
  // Overburn ends with the fuel, also when something has put it out early
  hush(t) {
    const a = this.after
    this.after = null
    if (a) {
      a.gain.setTargetAtTime(0, t, 0.07)
      try {
        a.src.stop(t + 0.5)
      } catch {}
    }
  }
}
