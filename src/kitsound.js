// What the power-ups and the skill moves sound like: metal, air and electricity. Everything is worked out here, nothing is recorded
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

  // The core: thick glass gives way, the plasma discharges, the rings fall apart
  once('kCore', 0.8, () => {
    const bits = Array.from({ length: 34 }, (_, i) => {
      const t = i < 9 ? abs(noise()) * 0.012 : 0.02 + 0.4 * noise() ** 2
      return [
        t,
        2100 + 4300 * abs(noise()),
        (0.1 + 0.16 * abs(noise())) * exp(-4 * t),
        60 + 130 * abs(noise()),
      ]
    })
    const ring = metal([
        [611, 0.16, 19],
        [1433, 0.12, 23],
        [2287, 0.08, 27],
      ]),
      soft = dull(0.35)
    return (t) => {
      let y = 0.75 * crack(t, 190) + 0.55 * sin(TAU * (58 * t + 0.55 * (1 - exp(-55 * t)))) * exp(-17 * t)
      for (const [s, f, a, d] of bits) {
        const u = t - s
        if (u > 0 && u * d < 7) y += a * (sin(TAU * f * u) + 0.5 * noise()) * exp(-d * u)
      }
      return tanh(1.25 * (y + ring(t - 0.03) + soft(noise()) * buzz(t, 5, 130 - 60 * t) * 1.9 * exp(-8 * t)))
    }
  })
  // The slot looks for something: a steel drum runs out over its pawl. A click for each of the 14 pictures slot.js lets pass, at that moment; kLatch is the last one
  once('kReel', RULES.spin, () => {
    const S = RULES.spin,
      at = Array.from({ length: 13 }, (_, i) => S * (1 - Math.sqrt((13 - i) / 14))),
      a = metal([
        [905, 0.3, 120],
        [2140, 0.26, 140],
        [3380, 0.17, 170],
      ]),
      b = metal([
        [760, 0.3, 105],
        [1830, 0.26, 125],
        [2960, 0.17, 150],
      ]),
      s = dull(0.3)
    return (t) => {
      let y = s(noise()) * buzz(t, 4, 150 * (1 - t / S) + 45) * 0.9 * (1 - t / S)
      at.forEach((h, i) => {
        const u = t - h
        if (u > 0 && u < 0.06) y += (i % 2 ? a : b)(u) + 0.5 * crack(u, 700)
      })
      return tanh(1.3 * y) * min(1, (S - t) * 60)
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
  // The slug leaves: current into two rails, everything in the first three milliseconds, then the rails ring
  once('kRail', 1, () => {
    const rail = metal([
        [309, 0.22, 8],
        [417, 0.2, 7],
        [741, 0.17, 9],
        [1192, 0.13, 11],
        [1723, 0.1, 13],
        [2566, 0.07, 17],
        [3418, 0.05, 22],
      ]),
      air = band(1.1),
      low1 = dull(0.22)
    return (t) =>
      tanh(
        2.1 * crack(t, 95) +
          1.15 * sin(TAU * (41 * t + 1.35 * (1 - exp(-38 * t)))) * exp(-7.5 * t) +
          rail(t - 0.004) * (1 + 0.25 * sin(TAU * 31 * t)) +
          0.55 * low1(noise()) * exp(-9 * t) +
          0.42 * air(noise(), 3300 * exp(-3.6 * t) + 240) * exp(-4.2 * t) * min(1, t * 70)
      ) * min(1, (1 - t) * 14)
  })
  // In flight: air torn apart by a needle. Rough, and it carries
  loop('kDart', 0.6, () => {
    const a = band(5),
      b = band(9),
      c = dull(0.2)
    return (t) => {
      const r = 0.55 + 0.45 * sin(TAU * 70 * t) * sin(TAU * 23.33 * t)
      return tanh(
        1.5 * (a(noise(), 1180) * 0.62 * r + b(noise(), 2360) * 0.42 * (1.2 - r) + c(noise()) * 0.55)
      )
    }
  })
  // Off the rail: a clang, sparks, and the whine of something bent that spins away
  once('kRico', 0.6, () => {
    const k = metal([
      [487, 0.34, 24],
      [1171, 0.28, 28],
      [1829, 0.2, 30],
      [2741, 0.15, 36],
      [3930, 0.1, 44],
    ])
    let p = 0
    return (t) => {
      p += (TAU * (1050 + 1750 * exp(-3.4 * t) + 90 * sin(TAU * 41 * t))) / SR
      return (
        tanh(
          1.4 *
            (k(t) +
              0.8 * crack(t, 130) +
              0.2 * sin(p) * (0.6 + 0.4 * sin(TAU * 41 * t)) * exp(-6 * t) * min(1, t * 60) +
              0.1 * crack(t, 11))
        ) * min(1, (0.6 - t) * 20)
      )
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
  // The field: a contactor closes, a coil takes the current, and the hum settles
  once('kField', 0.9, () => {
    const k = metal([
      [173, 0.5, 42],
      [402, 0.32, 48],
      [937, 0.22, 62],
      [1580, 0.12, 80],
    ])
    return (t) => {
      let y = 0
      const v = min(1, t * 9) * (0.42 + 0.58 * exp(-5 * t))
      for (let h = 1; h < 17; h++)
        y +=
          (sin(TAU * (100 * h * t + 1.1 * (1 - exp(-9 * t)) * h * 0.35)) /
            h ** (0.75 + 1.6 * min(1, t * 2.6))) *
          (h % 2 ? 0.75 : 1)
      return (
        tanh(
          k(t) +
            0.5 * crack(t, 240) +
            0.55 * y * v +
            0.35 * noise() * buzz(t, 9) * exp(-7 * t) * min(1, t * 30)
        ) * min(1, (0.9 - t) * 5)
      )
    }
  })
  loop(
    'kHum',
    0.5,
    () => {
      let c = 0
      return (t) => {
        c = noise() > 0.9965 ? 0.8 : c * 0.985
        let y = 0
        for (const [h, a] of [
          [1, 0.3],
          [2, 0.6],
          [3, 0.16],
          [4, 0.26],
          [6, 0.17],
          [8, 0.1],
          [11, 0.06],
          [14, 0.05],
        ])
          y += a * sin(TAU * 100 * h * t + h)
        return tanh(y + c * noise() * 0.4)
      }
    },
    1
  )
  // Thrown back: the heaviest clang of all, with the whole field in it
  once('kParry', 1, () => {
    const k = metal([
        [131, 0.42, 5],
        [287, 0.36, 6],
        [466, 0.3, 8],
        [903, 0.24, 10],
        [1391, 0.18, 12],
        [2203, 0.13, 15],
        [3307, 0.09, 20],
      ]),
      s = dull(0.4)
    return (t) =>
      tanh(
        1.5 * crack(t, 75) +
          k(t) * (1 + 0.35 * sin(TAU * 19 * t)) +
          0.8 * sin(TAU * (44 * t + 0.8 * (1 - exp(-32 * t)))) * exp(-9 * t) +
          1.6 * s(noise()) * buzz(t, 4) * exp(-7 * t)
      ) * min(1, (1 - t) * 8)
  })
  // It took the blow and is gone: a thud, and the hum falls apart
  once('kBlock', 0.6, () => {
    let p = 0,
      g = 1,
      s = dull(0.3)
    return (t) => {
      p += (100 - 70 * min(1, t * 2)) / SR
      if (noise() > 0.985) g = noise() > 0 ? 1 : 0.1
      const u = p % 1
      return (
        tanh(
          1.1 * sin(TAU * (52 * t + 0.5 * (1 - exp(-40 * t)))) * exp(-13 * t) +
            0.7 * crack(t, 85) +
            0.9 * exp(-5 * u) * (1 - 2 * u) * g * exp(-7 * t) +
            0.8 * s(noise()) * exp(-12 * t)
        ) * min(1, (0.6 - t) * 12)
      )
    }
  })
  // The tow: gas throws the grapple, the cable runs out over its teeth, and it bites
  once('kHook', 0.75, () => {
    const go = metal([
        [211, 0.4, 50],
        [655, 0.24, 60],
        [1490, 0.16, 85],
      ]),
      bite = metal([
        [268, 0.44, 17],
        [573, 0.32, 19],
        [1088, 0.26, 23],
        [1934, 0.18, 28],
        [2871, 0.12, 36],
      ]),
      s = dull(0.38)
    let p = 0
    return (t) => {
      p += (118 - 70 * min(1, t / 0.16)) / SR
      const u = p % 1,
        run = t < 0.16 ? exp(-9 * u) * (noise() * 0.55 + sin((TAU * 2350 * u) / 80) * 0.4) : 0
      return (
        tanh(
          1.35 *
            (go(t) +
              1.1 * s(noise()) * exp(-24 * t) +
              run * 0.6 +
              bite(t - 0.16) +
              0.7 * crack(t - 0.16, 150) +
              0.3 * lash(t - 0.17))
        ) * min(1, (0.75 - t) * 12)
      )
    }
  })
  // Steel under load: it groans more than it hums
  loop(
    'kCable',
    1,
    () => {
      const b = band(14),
        l = low(0.003)
      let s = 0
      return (t) => {
        s += l(noise()) * 0.9
        let y = 0
        for (const [h, a] of [
          [1, 0.4],
          [2, 0.34],
          [3, 0.22],
          [4, 0.13],
          [5, 0.12],
          [7, 0.07],
        ])
          y += a * sin(TAU * 92 * h * t + 0.5 * sin(TAU * 3 * t) * h)
        return tanh(1.1 * y * (0.8 + 0.2 * sin(TAU * 5 * t)) + 0.8 * b(noise(), 760 + 120 * sin(TAU * 2 * t)))
      }
    },
    1
  )
  // It breaks. Two loose ends, and one of them comes back
  once('kSnap', 0.8, () => {
    const k = metal([
        [702, 0.34, 26],
        [1613, 0.28, 30],
        [2480, 0.2, 34],
        [3642, 0.14, 42],
      ]),
      a = band(1.6)
    return (t) => {
      const u = t - 0.05
      return (
        tanh(
          2 * crack(t, 120) +
            k(t) +
            0.42 * lash(t, 1.1) +
            0.32 * lash(t - 0.035, 0.5) +
            (u > 0
              ? 1.05 * a(noise(), 500 + 2700 * exp(-sq((u - 0.13) * 13))) * exp(-sq((u - 0.13) * 8.5))
              : 0) +
            1.2 * crack(t - 0.21, 210)
        ) * min(1, (0.8 - t) * 12)
      )
    }
  })
  // Let go on purpose: the claw opens, the cable is wound in
  once('kCast', 0.5, () => {
    const k = metal([
        [344, 0.4, 38],
        [861, 0.3, 46],
        [1722, 0.2, 55],
        [2960, 0.13, 70],
      ]),
      s = dull(0.45)
    let p = 0
    return (t) => {
      p += (46 + 150 * min(1, t / 0.4)) / SR
      const u = p % 1
      return (
        tanh(
          1.4 *
            (k(t) +
              0.7 * crack(t, 220) +
              0.8 * s(noise()) * exp(-13 * t) +
              (t > 0.05
                ? exp(-10 * u) *
                  (noise() * 0.5 + sin((TAU * 2700 * u) / 110) * 0.45) *
                  0.42 *
                  exp(-5 * (t - 0.05))
                : 0))
        ) * min(1, (0.5 - t) * 14)
      )
    }
  })
  // The well opens: for a moment everything is pulled in, then there is only weight
  once('kSink', 1.4, () => {
    const a = band(1.5),
      s = dull(0.09)
    return (t) => {
      const in_ = t < 0.16 ? (t / 0.16) ** 2.4 : exp(-15 * (t - 0.16)),
        u = t - 0.16
      return (
        tanh(
          1.6 * a(noise(), 300 + 2600 * in_) * in_ +
            (u > 0
              ? 1.5 * sin(TAU * (24 * u + 2.9 * (1 - exp(-7.5 * u)))) * exp(-2.6 * u) +
                1.9 * s(noise()) * exp(-4 * u)
              : 0) +
            0.35 * a(noise(), 700 * exp(-3 * t) + 90) * exp(-2 * t)
        ) * min(1, (1.4 - t) * 5)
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
  // Overburn: a bang, then everything the tanks have. The crackle is what makes it a jet and not a wind
  once('kAfter', 1.95, () => {
    const a = dull(0.17),
      b = band(1.1),
      h = band(16)
    let c = 0
    return (t) => {
      const v = min(1, t * 28) * (t > 1.5 ? exp(-6.5 * (t - 1.5)) : 1) * (1 + 0.7 * exp(-7 * t))
      if (noise() > 0.972) c = -(0.5 + abs(noise()))
      c *= 0.8
      return (
        tanh(
          1.3 * crack(t, 42) +
            1.1 * sin(TAU * (39 * t + 0.9 * (1 - exp(-24 * t)))) * exp(-6 * t) +
            v *
              (1.75 * a(noise()) +
                0.75 * b(noise(), 330) +
                0.62 * c +
                0.3 * h(noise(), 820 + 640 * min(1, t * 1.3)))
        ) * min(1, (1.95 - t) * 8)
      )
    }
  })
  // Charge in the air: it hisses before it strikes
  loop(
    'kCharge',
    0.5,
    () => {
      const b = band(2.4),
        s = dull(0.55)
      let g = 1
      return (t) => {
        if (noise() > 0.997) g = 0.45 + 0.55 * abs(noise())
        return tanh(
          1.7 *
            (b(noise(), 2600) * buzz(t, 7) * 1.5 +
              s(noise()) * buzz(t + 0.004, 11) * 0.9 +
              0.22 * sin(TAU * 100 * t) +
              0.14 * sin(TAU * 200 * t)) *
            g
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
  slug: [['kRail', 0.62, 1]],
  bounce: [['kRico', 0.46, 1]],
  vent: [
    ['kLatch', 0.2, 0.62],
    ['kCrack', 0.5, 0.92, 0.05],
  ],
  field: [['kField', 0.46, 1]],
  parry: [
    ['kParry', 0.66, 1],
    ['kRail', 0.3, 1.25, 0.05],
  ],
  block: [
    ['kBlock', 0.56, 1],
    ['kParry', 0.2, 0.72],
  ],
  tow: [['kHook', 0.64, 1]],
  castoff: [['kCast', 0.66, 1]],
  cut: [['kSnap', 0.6, 1]],
  well: [
    ['kPop', 0.4, 0.62],
    ['kTurn', 0.34, 0.55, 0.06, 1.1],
  ],
  sling: [['kSling', 0.46, 1]],
  burn: [['kAfter', 0.6, 1]],
  mark: [['kBolt', 0.2, 0.55]], // far away, over Jupiter
  strike: [['kBolt', 0.74, 1]],
  dodge: [
    ['kTurn', 0.36, 1.35],
    ['kLatch', 0.22, 1.3, 0.16],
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
    if (p.itemWait > 0 && !(this.wait > 0)) this.shot('kReel', 0.44)
    this.wait = p.itemWait
    const live = kit.live,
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
          this.shot('kBlow', 0.72 * Math.sqrt(a.gain), 1, 0, 1, a.pan)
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
        'kDart',
        t,
        0.14 + 0.62 * warnAt ** 1.5,
        (0.62 + 0.75 * warnAt) * this.bend[live.indexOf(warn)],
        side / 3.2
      )
    } else this.set('warn', '', t, 0)
    if (dart) {
      const a = this.where(dart.x, dart.z)
      this.set('dart', 'kDart', t, 0.34 * a.gain, 1.05 * this.bend[live.indexOf(dart)], a.pan)
    } else this.set('dart', '', t, 0)
    if (v1) {
      const a = this.where(v1.x, v1.z)
      this.set('roar', 'kRoar', t, 0.62 * g1, 1.02 * this.bend[live.indexOf(v1)], a.pan)
    } else this.set('roar', '', t, 0)
    if (v2) {
      const a = this.where(v2.x, v2.z)
      this.set('roar2', 'kRoar', t, 0.46 * g2, 0.89 * this.bend[live.indexOf(v2)], a.pan)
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
        'kCharge',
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
        'kCable',
        t,
        cable.age > 0.16 ? 0.2 : 0,
        1.45 - 0.75 * clamp(l / 80),
        o ? clamp((ox * cos(p.heading) + (o.z - p.z) * sin(p.heading)) / 12, -0.4, 0.4) : 0
      )
    } else this.set('cable', '', t, 0)
    this.set('hum', 'kHum', t, p.field > 0 ? 0.1 + (p.field < 1 ? 0.05 * sin(p.field * 40) : 0) : 0, 1)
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
