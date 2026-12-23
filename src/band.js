// The band. It plays the themes of audio.js (every map keeps its own, note for note) with the instruments of a racing game of 2003: big drums, a bass that growls,
// surf guitar, strings, vibraphone. It does four things with the race and no more: it begins with the light, it goes one step up on the last lap,
// it lets go of the ground when the kart does, and at the line it falls back to strings. Everything else is left to the tune.
//   strings(tools)             its instruments, for the bank
//   const b=new Band(rush)     takes over the notes while a race runs. Title, garage and film keep theirs
//   b.fx(name)                 go: the light
//   b.update(t,p,race,go)      every picture
const PI = Math.PI,
  TAU = 2 * PI,
  { sin, cos, exp, abs, min, max, tanh, round, floor } = Math,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
export function strings({
  once,
  loop,
  dull,
  low,
  band,
  noise,
  crack,
  embers,
  bell,
  put,
  add,
  early,
  lot,
  samples,
  SR,
}) {
  const saw = (p, d) => {
    p -= floor(p)
    let y = 2 * p - 1
    if (p < d) {
      const t = p / d
      y -= t + t - t * t - 1
    } else if (p > 1 - d) {
      const t = (p - 1) / d
      y -= t * t + t + t + 1
    }
    return y
  } // without the edges that would fold back as false tones
  const lp = (q) => {
    let l = 0,
      b = 0
    return (x, f) => {
      const w = 2 * sin((PI * min(f, 9000)) / SR)
      l += w * b
      const h = x - l - b / q
      b += w * h
      return l
    }
  }
  // Drums. Every one was hit in the same room
  const kick = (t) =>
    tanh(
      2.5 * sin(TAU * (46 * t + 1.25 * (1 - exp(-42 * t)))) * exp(-8.5 * t) +
        0.9 * sin(TAU * (150 * t + 0.5 * (1 - exp(-90 * t)))) * exp(-34 * t)
    )
  once('bKick', 0.4, () => {
    const n = dull(0.2)
    return (t) => kick(t) + 0.5 * crack(t, 520) + 0.8 * n(noise()) * exp(-60 * t)
  })
  const snare = () => {
    const a = band(0.9),
      b = band(1.6)
    return (t) =>
      tanh(
        1.1 * sin(TAU * (188 * t + 0.35 * (1 - exp(-120 * t)))) * exp(-21 * t) +
          0.55 * sin(TAU * 331 * t) * exp(-30 * t) +
          1.5 * a(noise(), 2100) * exp(-23 * t) +
          0.9 * b(noise(), 5200) * exp(-17 * t) +
          0.8 * crack(t, 330)
      )
  }
  once(
    'bSnare',
    0.36,
    () => {
      const s = snare(),
        a = dull(0.35)
      return (t) =>
        s(t) + 0.62 * a(noise()) * (t < 0.17 ? exp(-3 * t) : 0.6 * exp(-70 * (t - 0.17))) * min(1, t * 200)
    },
    1
  ) // and the gate shuts behind it
  const hat = () => {
    let a = 0,
      b = 0
    return () => {
      const n = noise()
      a += (n - a) * 0.72
      const h = n - a
      b += (h - b) * 0.9
      return h
    }
  }
  once('bHat', 0.07, () => {
    const h = hat()
    return (t) => 1.5 * h() * exp(-62 * t)
  })
  once('bOpen', 0.42, () => {
    const h = hat()
    return (t) => 1.4 * h() * exp(-9 * t) * (1 + 0.2 * sin(TAU * 5300 * t))
  })
  const metal = (t) => {
    let y = 0
    for (const f of [2093, 2711, 3301, 4217, 5479, 6733]) y += sin(TAU * f * t + 3 * sin(TAU * f * 0.271 * t))
    return y / 6
  }
  once(
    'bCrash',
    1.7,
    () => {
      const h = hat(),
        b = band(0.8)
      return (t) =>
        tanh((1.0 * h() + 0.8 * b(noise(), 4300) + 0.8 * metal(t)) * (exp(-2.6 * t) + 0.7 * exp(-16 * t)))
    },
    1
  )
  once(
    'bRev',
    1.5,
    () => {
      const h = hat(),
        b = band(0.8)
      return (t) => {
        const u = t / 1.5
        return (
          tanh((0.9 * h() + 1.2 * b(noise(), 900 + 5200 * u * u) + 0.5 * metal(t)) * u ** 3.2) *
          (u > 0.985 ? (1 - u) / 0.015 : 1)
        )
      }
    },
    1
  )
  once('bTom', 0.42, () => {
    const n = dull(0.3)
    return (t) =>
      tanh(
        1.9 * sin(TAU * (92 * t + 0.95 * (1 - exp(-22 * t)))) * exp(-9 * t) + 0.7 * n(noise()) * exp(-40 * t)
      )
  })
  // Two bars of a drummer each, as one would have cut them off an old record: kick and snare from above, the ghost notes, the hats, the room, all squeezed through one hot channel. Sixteen steps of a tenth of a second
  const kit = {},
    m = (k, len, f) =>
      early(() =>
        add(() => {
          const n = round(len * SR),
            d = (kit[k] = new Float32Array(n))
          for (let i = 0; i < n; i++) d[i] = f(i / SR)
        })
      ),
    h = hat(),
    o = hat(),
    s = snare(),
    r = hat()
  m('k', 0.3, kick)
  m('s', 0.3, s)
  m('h', 0.06, (t) => 1.3 * h() * exp(-75 * t))
  m('o', 0.3, (t) => 1.2 * o() * exp(-11 * t))
  m('r', 0.35, (t) => (0.7 * metal(t) + 0.5 * r()) * exp(-9 * t))
  m('t', 0.3, (t) => tanh(1.6 * sin(TAU * (118 * t + 0.8 * (1 - exp(-26 * t)))) * exp(-11 * t)))
  m('u', 0.45, (t) =>
    tanh(1.9 * sin(TAU * (74 * t + 0.8 * (1 - exp(-22 * t)))) * exp(-7.5 * t) + 0.3 * crack(t, 200))
  )
  m('i', 0.07, (t) => tanh(1.1 * sin(TAU * 1130 * t) * exp(-75 * t) + 0.6 * crack(t, 260)))
  const w = band(0.8),
    y = band(1.1),
    z = band(5),
    q = dull(0.3)
  m('f', 0.6, (t) => tanh(2.1 * sin(TAU * (58 * t + 0.5 * (1 - exp(-40 * t)))) * exp(-11 * t)))
  m(
    'b',
    0.24,
    (t) =>
      (1.2 * w(noise(), 3100) + 0.7 * q(noise())) * exp(-22 * t) * min(1, t * 300) +
      0.35 * sin(TAU * 210 * t) * exp(-36 * t)
  )
  m('w', 0.42, (t) => 0.55 * y(noise(), 4200) * sin(PI * min(1, t / 0.42)) ** 1.6)
  m('c', 0.5, (t) => (0.55 * metal(t) + 0.35 * r()) * (0.35 * exp(-5 * t) + 0.8 * exp(-26 * t)))
  m(
    'p',
    0.12,
    (t) => 2.6 * z(noise(), 1750) * (exp(-95 * t) + (t > 0.011 ? 0.9 * exp(-70 * (t - 0.011)) : 0))
  )
  const loopOf = (name, swing, bars, S = 0.1, hot = 1) =>
    lot(name, () => {
      const sides = []
      const n = round(S * 16 * bars.length * SR),
        x = new Float32Array(n)
      bars.forEach((bar, b) => {
        for (const k in bar)
          add(() => {
            const row = bar[k].replaceAll(' ', '')
            for (let i = 0; i < 16; i++) {
              const v = row[i] === '.' ? 0 : row[i] === 'x' ? 1 : +row[i] / 10
              if (!v) continue
              const smp = kit[k === 'g' ? 's' : k],
                at = round((b * 16 + i + (i % 2 ? swing : 0) + 0.05 * noise() + 0.05) * S * SR),
                rate = 1 + 0.03 * noise()
              for (let j = 0; j * rate < smp.length - 1; j++)
                x[(at + j) % n] +=
                  v *
                  smp[floor(j * rate)] *
                  ({ h: 0.36, r: 0.3, g: 0.8, o: 0.34, c: 0.42, w: 0.5, p: 0.62, i: 0.4 }[k] ?? 0.9)
            }
          })
      })
      for (const side of [0, 1]) {
        const D = (side ? [1153, 1777, 2339] : [1259, 1621, 2543]).map((d) => new Float32Array(d)),
          I = [0, 0, 0],
          y = new Float32Array(n)
        let e = 0,
          dc = 0
        for (const keep of [0, 1])
          for (let a = 0; a < n; a += 16384)
            add(() => {
              for (let i = a; i < min(n, a + 16384); i++) {
                let w = 0
                for (let q = 0; q < 3; q++) {
                  const o = D[q][I[q]]
                  w += o
                  D[q][I[q]] = x[i] * 0.5 + o * 0.52
                  I[q] = (I[q] + 1) % D[q].length
                }
                let v = x[i] + 0.3 * w
                dc += (v - dc) * 0.028
                v -= dc
                e = max(abs(v), e * 0.99975)
                v = hot ? tanh((1.9 * v) / (0.35 + 0.8 * e)) : tanh(1.25 * v)
                if (keep) y[i] = v * 0.62
              }
            })
        add(() => {
          sides.push(y)
          if (side) put(name, sides)
        })
      }
    })
  loopOf('bRock', 0, [
    {
      k: 'x... ..5. x.x. ....',
      s: '.... x... .... x...',
      g: '...1 ...2 .1.. ..2.',
      h: '9.5. 9.5. 9.5. 9...',
      o: '.... .... .... ..9.',
    },
    {
      k: 'x... ..5. x.x. ..7.',
      s: '.... x... .... x..3',
      g: '...1 ...2 .1.. .3..',
      r: '9.6. 9.6. 9.6. 9.6.',
      h: '..3. ..3. ..3. ..3.',
    },
  ])
  loopOf('bFunk', 0.16, [
    {
      k: 'x..7 .... ..x. .5..',
      s: '.... x... .... x...',
      g: '..2. .1.3 .2.. .2.3',
      h: '9393 9393 9393 93.3',
      o: '.... .... .... ..8.',
    },
    {
      k: 'x..7 ..5. ..x5 ....',
      s: '.... x... .... x.4.',
      g: '.12. ...3 .2.1 .3.4',
      h: '9393 9393 9.93 9393',
      o: '.... .... .8.. ....',
    },
  ])
  loopOf('bStep', 0.06, [
    {
      k: 'x... .... ..x. ....',
      s: '.... x... .... x...',
      g: '..2. .1.4 .2.. ..41',
      h: '8484 8484 8484 8484',
      r: '9... 6... 9... 6...',
    },
    {
      k: 'x.4. .... .xx. ....',
      s: '.... x... .... x.5.',
      g: '...2 .1.4 .4.2 .3.5',
      h: '8484 8484 8484 8484',
      r: '9... 6... 9... 6...',
    },
  ])
  // Toms from wall to wall, a rim, hardly a cymbal. Then brushes that stir and tap, a small ride, and somebody snaps his fingers. Those are laid down at their own speed, so they keep their air
  loopOf('bTribe', 0, [
    {
      k: 'x... ..x. x... ....',
      s: '.... 7... .... 8...',
      u: '...7 .... .8.. x.6.',
      t: '.... ..7. ...6 .5.8',
      i: '5.3. .43. 5.3. .4.3',
    },
    {
      k: 'x... ..x. x..7 ....',
      s: '.... 7... .... 8..4',
      u: '..6. ...8 .... x.8.',
      t: '...7 .5.. .7.6 .5.9',
      i: '5.3. .43. 5.3. .4.3',
    },
  ])
  loopOf(
    'bBrush',
    0.24,
    [
      {
        f: '5... .... 5... ....',
        b: '...2 9..3 ...2 9.4.',
        w: '8... 8... 8... 8...',
        c: '9.4. 9.79 9.4. 9.79',
        p: '.... 8... .... 8...',
      },
      {
        f: '5... .... 5... ..4.',
        b: '...2 9..3 ..32 9..5',
        w: '8... 8... 8... 8...',
        c: '9.4. 9.79 9.4. 9.79',
        p: '.... 8... .... 8...',
      },
    ],
    15 / 116,
    0
  )
  // Bass. One that bites and lets go, one that crawls. A1
  once('bBass', 1.1, () => {
    const f = lp(3.6)
    let p = 0
    return (t) => {
      p += 55 / SR
      const x = 0.8 * saw(p, 55 / SR) + 0.6 * saw(p * 1.007, 55 / SR)
      return (
        tanh(
          1.5 * f(x, 170 + 2300 * exp(-7 * t)) * (0.35 + 0.65 * exp(-1.4 * t)) +
            0.85 * sin(TAU * p) * exp(-0.7 * t)
        ) * min(1, t * 600)
      )
    }
  })
  loop(
    'bReese',
    2,
    () => {
      const f = lp(1.2)
      return (t) => {
        const y =
          saw(54.5 * t, 54.5 / SR) + saw(55.5 * t + 0.3, 55.5 / SR) + 0.7 * saw(110 * t + 0.6, 110 / SR)
        return tanh(1.2 * f(y, 520 + 260 * sin(TAU * t)) + 0.8 * sin(TAU * 55 * t))
      }
    },
    0,
    1
  )
  // Guitars: strings that are plucked, then a small amplifier with a spring in it, or a big one that is far too loud
  const pluck = (f, bright, hold) => {
    const N = SR / f - 0.163,
      n = Math.ceil(N),
      d = new Float32Array(n + 2)
    let i = 0,
      y = 0,
      c = 0,
      l = 0
    for (let j = 0; j < d.length; j++) {
      c += (noise() - c) * bright
      d[j] = c
    }
    const x = n - N
    return () => {
      const a = d[i],
        v = a * (1 - x) + d[(i + 1) % n] * x
      l += (v - l) * 0.86
      d[i] = l * hold
      i = (i + 1) % n
      return a
    }
  }
  once('bTwang', 1.5, () => {
    const s = pluck(220, 0.75, 0.9975),
      u = pluck(220.7, 0.6, 0.9968),
      D = [1511, 1867, 2447].map((n) => new Float32Array(n)),
      I = [0, 0, 0]
    let hp = 0
    return (t) => {
      const x =
        tanh(2.1 * (s() + 0.6 * u())) * min(1, t * 900) * (1 - 0.22 * sin(TAU * 7.5 * t) * min(1, t * 3))
      let w = 0
      for (let q = 0; q < 3; q++) {
        const o = D[q][I[q]]
        w += o * (q % 2 ? -1 : 1)
        D[q][I[q]] = 0.36 * x + o * 0.7
        I[q] = (I[q] + 1) % D[q].length
      }
      hp += (w - hp) * 0.06
      return 0.72 * x + 0.42 * (w - hp)
    }
  })
  const amp = (list, bright, hold) => {
    const s = list.map((f) => pluck(f, bright, hold)),
      a = low(0.42),
      b = low(0.42)
    let hp = 0,
      h2 = 0
    return () => {
      let x = 0
      for (const q of s) x += q()
      hp += (x - hp) * 0.018
      let y = tanh(5.5 * (x - hp))
      y = tanh(2.2 * (y + 0.18 * y * y))
      const z = b(a(y))
      h2 += (z - h2) * 0.012
      return z - h2
    }
  }
  once(
    'bChug',
    0.24,
    () => {
      const a = amp([110, 165, 220.6], 0.8, 0.972)
      return (t) => a() * min(1, t * 500) * exp(-7 * t) * 0.95
    },
    1
  )
  // A double bass, plucked: more finger and wood than string. A1
  once('bUpright', 1.15, () => {
    const s = pluck(55, 0.3, 0.9962),
      f = low(0.16),
      n = dull(0.1)
    return (t) =>
      tanh(
        1.9 * f(s()) * min(1, t * 420) +
          (0.62 * sin(TAU * 55 * t) +
            0.42 * sin(TAU * 110 * t) * exp(-2 * t) +
            0.2 * sin(TAU * 165 * t) * exp(-4 * t)) *
            exp(-1.6 * t) *
            min(1, t * 160) +
          1.5 * n(noise()) * exp(-48 * t)
      )
  })
  // A vibraphone: bars of aluminium, tuned one to four, felt on the mallets, and the motor runs. A4
  once('bVibes', 2.1, () => {
    const b = bell([
        [440, 0.66, 1.7],
        [1760, 0.22, 4.6],
        [4405, 0.07, 15],
      ]),
      n = dull(0.2)
    return (t) =>
      tanh(
        1.05 * b(t) * min(1, t * 700) * (0.8 + 0.2 * cos(TAU * 5.4 * t)) + 0.35 * n(noise()) * exp(-120 * t)
      )
  })
  // A hand in the air in front of an aerial: nearly a pure tone, with a throat, always trembling a little. A4
  loop(
    'bThere',
    1,
    () => (t) => {
      const p = 440 * t + 0.215 * sin(TAU * 6 * t)
      let y = 0
      for (const [h, a] of [
        [1, 0.8],
        [2, 0.26],
        [3, 0.15],
        [4, 0.05],
        [5, 0.03],
      ])
        y += a * sin(TAU * h * p + h * 0.4)
      return 0.78 * y * (0.93 + 0.07 * sin(TAU * 6 * t + 1))
    },
    0,
    1
  )
  once(
    'bTap',
    0.26,
    () => {
      const a = band(1),
        b = dull(0.3)
      return (t) =>
        tanh(
          (1.5 * a(noise(), 2600) + 0.9 * b(noise())) *
            (exp(-24 * t) + 0.35 * exp(-9 * t)) *
            min(1, t * 300) +
            0.5 * sin(TAU * 205 * t) * exp(-34 * t)
        )
    },
    1
  )
  // Lead, brass, strings, bell. A3
  loop(
    'bLead',
    1,
    () => {
      const f = lp(1.1)
      return (t) => {
        const v = (0.25 * sin(TAU * 5 * t)) / PI,
          y =
            saw(219 * t + v, 0.005) +
            saw(221 * t + v + 0.4, 0.005) +
            0.6 * saw(440 * t + 2 * v + 0.2, 0.01) +
            0.5 * (saw(110 * t + 0.1, 0.0025) - saw(110 * t + 0.45, 0.0025))
        return tanh(0.62 * f(y, 3300))
      }
    },
    0,
    1
  )
  once('bBrass', 0.62, () => {
    const f = lp(1)
    return (t) => {
      let y = 0
      for (const [q, v] of [
        [220, 1],
        [221.3, 0.9],
        [219, 0.8],
        [440.8, 0.55],
        [110.2, 0.5],
      ])
        y += v * saw(q * t * (1 - 0.012 * exp(-60 * t)) + v, q / SR)
      return (
        tanh(0.8 * f(y, 500 + 3900 * (1 - exp(-46 * t)) * exp(-2.6 * t))) * min(1, t * 300) * exp(-2.6 * t)
      )
    }
  })
  loop(
    'bStrings',
    2.5,
    () => {
      const f = lp(0.8),
        k = [0, 1, 2, 3, 4].map((i) => [220 + (i - 2) * 0.8, abs(noise())])
      return (t) => {
        let y = 0
        for (const [q, p] of k)
          y += saw(q * t + p + 0.02 * sin(((TAU * ((2 + p * 3) | 0) * 2 * t) / 2.5) * 2), q / SR)
        return 0.36 * f(y, 2500)
      }
    },
    1,
    1
  )
  once('bBell', 1.5, () => {
    const b = bell([
      [440, 0.6, 3],
      [880, 0.22, 5],
      [1322, 0.22, 6.5],
      [2210, 0.12, 11],
      [3530, 0.07, 18],
    ])
    return (t) => tanh(1.2 * b(t) + 0.1 * crack(t, 300))
  })
  once('bPluck', 0.34, () => {
    const f = lp(2.4)
    return (t) =>
      tanh(1.2 * f(saw(220 * t, 0.005) + saw(220.8 * t + 0.5, 0.005), 260 + 3800 * exp(-15 * t))) *
      exp(-7 * t) *
      min(1, t * 900)
  })
  // Everybody at once: brass, basses, kettledrum, cymbal, one hall. Only root and fifth, so it is right over every chord
  once(
    'bHit',
    1.25,
    () => {
      const f = lp(0.9),
        h = hat(),
        D = [2503, 3119].map((n) => new Float32Array(n)),
        I = [0, 0],
        d = noise() * 0.004
      return (t) => {
        let y = 0
        for (const [q, v] of [
          [110, 1],
          [110.5, 0.8],
          [165.2, 0.7],
          [219.6, 0.9],
          [220.9, 0.8],
          [330.6, 0.55],
          [440.4, 0.6],
          [659.2, 0.25],
          [880.9, 0.25],
        ])
          y += v * saw(q * (1 + d) * t + v * 3, q / SR)
        let x =
          0.42 * f(y, 900 + 4200 * exp(-7 * t)) * exp(-4.2 * t) * min(1, t * 400) +
          0.55 * sin(TAU * (82 * t + 0.6 * (1 - exp(-30 * t)))) * exp(-7 * t) +
          0.35 * h() * exp(-9 * t)
        let w = 0
        for (let q = 0; q < 2; q++) {
          const o = D[q][I[q]]
          w += o
          D[q][I[q]] = 0.4 * x + 0.62 * o
          I[q] = (I[q] + 1) % D[q].length
        }
        return tanh(1.25 * (x + 0.5 * w))
      }
    },
    1
  )
}
// How a theme is dressed. By its tempo, for that is how the song tells who it is
const DRESS = {
  148: {
    loop: 'bRock',
    drums: 0.27,
    bass: 'bBass',
    low: 0.36,
    lead: ['bLead', 'bTwang', 'bStrings'],
    comp: 'chug',
    arp: 'bPluck',
    pad: 0.11,
  }, // Io, Redline: straight on, a guitar with the palm on it
  142: {
    loop: 'bTribe',
    drums: 0.34,
    bass: 'bBass',
    low: 0.38,
    lead: ['bTwang', 'bLead', 'bStrings'],
    comp: 'chug',
    arp: null,
    pad: 0.07,
    under: 1,
  }, // Lava Tube: its relative from below. Toms from wall to wall, and the tune has a shadow an octave down
  160: {
    loop: 'bStep',
    drums: 0.3,
    bass: 'bReese',
    low: 0.24,
    lead: ['bBell', 'bLead', 'bStrings'],
    comp: 'pluck',
    arp: 'bBell',
    pad: 0.16,
    gain: 1.06,
  }, // Europa: broken drums, glass, a bass that crawls under the ice
  133: {
    loop: 'bFunk',
    drums: 0.32,
    bass: 'bBass',
    low: 0.38,
    lead: ['bTwang', 'bBrass', 'bBell'],
    comp: 'pluck',
    arp: 'bPluck',
    pad: 0.11,
    gain: 1.17,
  }, // Ganymede: big drums, and the guitar has the tune
  153: {
    loop: 'bRock',
    drums: 0.25,
    bass: 'bBass',
    low: 0.35,
    lead: ['bTwang', 'bBrass'],
    comp: 'surf',
    arp: 'bBell',
    pad: 0.09,
    gain: 1.15,
  }, // Callisto: surf, very fast, in salt and frost
  116: {
    loop: 'bBrush',
    drums: 0.8,
    bass: 'bUpright',
    low: 0.62,
    lead: ['bThere', 'bVibes', 'bThere'],
    comp: 'lounge',
    arp: null,
    pad: 0.09,
    walk: 1,
  }, // Juniper Heights: brushes, a double bass that walks, vibraphone, and a theremin that sings
  128: {
    loop: 'bFunk',
    drums: 0.27,
    bass: 'bReese',
    low: 0.27,
    lead: ['bBell', 'bStrings'],
    comp: 'pluck',
    arp: 'bPluck',
    pad: 0.17,
    gain: 1.08,
  }, // Under the Ice: slow, wide
  166: {
    loop: 'bStep',
    drums: 0.3,
    bass: 'bReese',
    low: 0.24,
    lead: ['bLead', 'bBell'],
    comp: 'pluck',
    arp: 'bPluck',
    pad: 0.14,
    gain: 1.08,
  }, // Ring Run: weightless
}
const REF = {
  bBass: 33,
  bReese: 33,
  bChug: 45,
  bLead: 57,
  bBrass: 57,
  bStrings: 57,
  bBell: 69,
  bPluck: 57,
  bTwang: 57,
  bHit: 45,
  bUpright: 33,
  bVibes: 69,
  bThere: 69,
}
const TRIM = 0.52,
  LOUD = {
    bLead: 0.24,
    bTwang: 0.52,
    bBrass: 0.36,
    bStrings: 0.24,
    bBell: 0.4,
    bPluck: 0.34,
    bVibes: 0.6,
    bThere: 0.29,
  }
export class Band {
  constructor(rush) {
    this.r = rush
    const s = (this.s = rush.s),
      old = s.tick.bind(s)
    s.tick = (song, bar, i, t, step, lift) => {
      if ((s.state === 'drive' || s.state === 'pause') && DRESS[song.bpm] && s.samples.bHit)
        this.tick(song, bar, i, t, step, lift)
      else old(song, bar, i, t, step, lift)
    }
    this.clear()
  }
  gain = 1
  clear() {
    this.up = 0
    this.from = 0
    this.wait = 0
    this.started = false
    this.over = 0
    this.rise = 0
    this.sky = 0
    this.wet = 0
    if (this.aloft) {
      this.aloft = 0
      this.r.thin.frequency.setTargetAtTime(12, this.r.ctx.currentTime, 0.05)
    }
  }
  // One note or one drum. len: how long it is held; after that it fades within tail
  note(
    name,
    t,
    level,
    {
      bus = this.s.mix.music,
      midi,
      len,
      tail = 0.05,
      attack = 0.002,
      rate = 1,
      from = 0,
      rank = 3,
      bend,
      glide = 0.05,
    } = {}
  ) {
    const s = this.s,
      c = s.ctx,
      b = s.samples[name]
    if (!b || !this.r.room(rank)) return
    if (midi !== undefined) rate *= 2 ** ((midi + this.up - REF[name]) / 12)
    const x = c.createBufferSource(),
      g = c.createGain(),
      e = t + (len ?? (b.duration - from) / rate),
      hold = /Lead|Reese|Strings|There/.test(name)
    x.buffer = b
    x.loop = hold
    x.playbackRate.setValueAtTime(bend ? rate * bend : rate, t)
    if (bend) x.playbackRate.exponentialRampToValueAtTime(rate, t + glide)
    level *= TRIM * this.gain
    g.gain.value = 0
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(level, t + attack)
    if (len !== undefined) {
      g.gain.setValueAtTime(level, max(t + attack, e))
      g.gain.linearRampToValueAtTime(0, max(t + attack, e) + tail)
    }
    x.connect(g)
    g.connect(bus)
    s.voices.add(x)
    x.onended = () => {
      s.voices.delete(x)
      x.disconnect()
      g.disconnect()
    }
    x.start(t, from)
    if (len !== undefined) x.stop(max(t + attack, e) + tail + 0.01)
  }
  fx(name, strength, kart) {
    if (kart) return
    const s = this.s,
      t = s.ctx.currentTime
    if (name === 'win') this.over ||= 1
    if (name === 'go' && !this.started) {
      // The song begins with the light, not a moment later
      this.started = true
      s.step = 0
      s.nextBeat = t + 0.02
      s.schedule()
    }
  }
  // Eight steps a bar: root, up or down through the chord, and the last one leans on the next root from a semitone away
  walk(song, bar, i, n, step, S) {
    const q = i >> 1,
      bars = song.bars,
      next = bars[((this.s.step >> 4) + 1) % bars.length].chord[0],
      low = (x) => {
        while (x > 50) x -= 12
        while (x < 37) x += 12
        return x
      },
      root = low(bar.chord[0]),
      goal = low(next)
    if (bar.bridge && q % 4) return
    const tones = [...new Set(bar.chord.slice(1).map((x) => (((x - root) % 12) + 12) % 12))]
        .filter((x) => x > 2)
        .sort((a, b) => a - b),
      V = tones.includes(6) && !tones.includes(7) ? 6 : 7,
      up = bar.row % 2 === 0,
      path = up
        ? [0, tones[0], V, tones.at(-1), 12, tones.at(-1), V]
        : [12, tones.at(-1), V, tones[0], 0, tones[0], V]
    const midi = q === 7 ? goal + (root + V > goal ? 1 : -1) : root + path[q]
    n(S.bass, S.low * (q % 2 ? 0.8 : 1), { midi, len: step * (bar.bridge ? 7 : 1.75), tail: 0.05 })
  }
  update(t, p, race, go) {
    if (race !== this.race) {
      this.race = race
      this.clear()
    }
    // The last second and a half before the light a cymbal is drawn in, and stops where the song begins
    if (race.count > 0 && race.count < 1.45 && !this.rise) {
      this.rise = 1
      this.note('bRev', t + 0.004, 0.3, {
        from: max(0, 1.5 - race.count),
        len: race.count - 0.03,
        tail: 0.02,
      })
    }
    // High in the air the ground drops out of the music. When the wheels are back, so is the bass, with a cymbal
    const r = this.r,
      f = r.thin.frequency
    this.sky = p.air > 0.1 ? this.sky + (t - (this.last ?? t)) : 0
    this.last = t
    if (this.sky > 0.42 && !this.aloft) {
      this.aloft = t
      f.setTargetAtTime(620, t, 0.16)
    } else if (this.aloft && !(p.air > 0.1)) {
      f.setTargetAtTime(12, t, 0.012)
      if (t - this.aloft > 0.35) {
        this.note('bCrash', t + 0.004, 0.3, { bus: this.s.mix.hats, rank: 2 })
        this.note('bKick', t + 0.004, 0.45)
      }
      this.aloft = 0
    }
    // Under water one hears it through the water
    const wet = p.wet ? 1 : 0
    if (wet !== this.wet && !r.hull.land) {
      this.wet = wet
      r.open = wet ? 3200 : 20000
      r.lid.frequency.setTargetAtTime(r.open, t, wet ? 0.06 : 0.25)
    }
  }
  tick(song, bar, i, t, step, lift) {
    const S = DRESS[song.bpm]
    this.gain = S.gain || 1
    const s = this.s,
      m = s.mix,
      { notes, chord, row, response, bridge, fill } = bar,
      race = this.race,
      calm = this.r.rift.calm,
      rest = 1 - calm,
      on = (name, l, o) => this.note(name, t, l, o),
      n = calm
        ? (name, l, o) => {
            if (rest > 0.03) on(name, l * rest, o)
          }
        : on // rift.js: a place where the theme rests. The pad and the low voice go on
    const counting = !this.started && (!race || race.count > 0)
    // One step up for the last lap, on the first beat of a bar, together with the crash. Before that a cymbal that is sucked into it
    if (lift && !this.up) {
      if (!this.wait) {
        this.wait = 1
        const left = (16 - i) * step
        if (left > 0.5)
          this.note('bRev', t + max(0, left - 1.5), 0.34, {
            from: max(0, 1.5 - left),
            len: min(1.5, left) - 0.01,
            tail: 0.01,
            rank: 2,
          })
      }
      if (!i && this.wait > 1) {
        this.up = 2
        n('bHit', 0.46, { midi: chord[0] > 43 ? chord[0] : chord[0] + 12 })
        n('bCrash', 0.32)
      } else this.wait++
    }
    if (counting) {
      // The grid: a foot on the hat and the bass on one note
      if (i % 4 === 0) n('bHat', 0.24, { bus: m.hats })
      if (i % 8 === 0) n(S.bass, S.low * 0.7, { midi: chord[0] - (chord[0] > 44 ? 12 : 0), len: step * 3 })
      return
    }
    const late = this.up > 0,
      rolling = fill && i >= 12
    if (this.over) {
      // Over the line: everybody once more, then only the strings and the record, far away
      if (this.over === 1) {
        this.over = 2
        n('bHit', 0.46, { midi: chord[0] > 44 ? chord[0] : chord[0] + 12 })
        n('bCrash', 0.32, { bus: m.hats })
      }
      if (!i)
        for (const k of [1, 3])
          n('bStrings', 0.16, {
            bus: k === 1 ? m.keys : m.answer,
            midi: chord[k],
            len: step * 15.2,
            attack: 0.09,
            tail: 0.2,
          })
      if (!(i & 3) && s.samples[S.loop])
        this.note(S.loop, t, S.drums * 0.55, {
          rate: 0.1 / step,
          from: ((row % 2) * 16 + i) * 0.1,
          len: step * 4 - 0.004,
          tail: 0.006,
          attack: 0.001,
        })
      if (i === 0 || i === 8)
        n(S.bass, S.low * 0.8, { midi: chord[0] - (chord[0] > 44 ? 12 : 0), len: step * 7 })
      return
    }
    // Drums. The old record underneath, kick and snare of the theme on top
    if (!(i & 3) && !(rolling && !S.walk) && !(bridge && !S.under && !S.walk)) {
      const L = s.samples[S.loop],
        part = ((row % 2) * 16 + i) * 0.1
      if (L && rest > 0.03)
        this.note(S.loop, t, S.drums * (bridge ? 0.6 : 1) * rest, {
          rate: 0.1 / step,
          from: part,
          len: step * 4 - 0.004,
          tail: 0.006,
          attack: 0.001,
          rank: 3,
        })
    }
    if (S.walk) {
      if (rolling) n('bTap', 0.2 + 0.06 * (i - 11), { rate: 1.05 - 0.04 * (i - 12) })
    } // brushes only, all the way
    else if (!bridge && !rolling) {
      if (song.kick[i] === 'x') n('bKick', 0.46)
      if (song.snare[i] === 'x') n('bSnare', 0.27)
    } else if (bridge && !rolling && !S.under) {
      if (!i) n('bKick', 0.42)
      if (i % 4 === 2) n('bHat', 0.13, { bus: m.hats, rank: 0 })
    } // The bridge is where one can breathe: no drums, tune, strings, bass
    else if (rolling) {
      n(i < 14 ? 'bSnare' : 'bTom', 0.16 + 0.07 * (i - 11), { rate: i < 14 ? 1 : 1.25 - 0.2 * (i - 14) })
      if (i === 12) n('bKick', 0.45)
    }
    if (!i && !row) n('bCrash', S.walk ? 0.13 : 0.24, { bus: m.hats, rank: 1 })
    if (late && i % 4 === 2 && !rolling && !bridge && !S.walk)
      n('bOpen', 0.15, { bus: m.hats, len: step * 1.2, rank: 1 })
    // Bass
    if (S.walk) {
      if (i % 2 === 0) this.walk(song, bar, i, n, step, S)
    } else {
      const line = bridge ? '0-----.7h---.7..' : song.bass,
        q = line[i]
      if (q !== '.' && q !== '-') {
        let len = 1
        while (line[i + len] === '-') len++
        const root = chord[0] - (chord[0] > 44 ? 12 : 0)
        on(S.bass, S.low * (q === '0' ? 1 : 0.82) * (1 - 0.25 * calm), {
          midi: root + (q === 'h' ? 12 : +q),
          len: step * (len - 0.15),
          tail: 0.03,
        })
      }
    }
    // Chords
    const comp = bridge ? i === 0 : song.comp[i] === 'x',
      root = chord[0] > 47 ? chord[0] - 12 : chord[0]
    if (comp) {
      if (S.comp === 'lounge') {
        const vibes = S.lead[song.lead.indexOf(bar.lead)] === 'bVibes'
        if (!bridge)
          for (const k of vibes ? [2, 4] : [1, 2, 4])
            n(vibes ? 'bTwang' : 'bVibes', vibes ? 0.19 : 0.18, {
              bus: m.keys,
              midi: chord[k] + (vibes ? 0 : 12),
              len: step * (vibes ? 0.8 : 2.4),
              tail: 0.09,
              rank: 1,
            })
      } else if (S.comp === 'chug' && !bridge)
        n('bChug', 0.22, { bus: m.keys, midi: root + (root < 40 ? 12 : 0), len: step * 1.3, rank: 2 })
      else if (S.comp === 'surf' && !bridge)
        for (const k of [2, 4]) n('bTwang', 0.17, { bus: m.keys, midi: chord[k], len: step * 0.7, rank: 1 })
      else if (!bridge)
        for (const k of [1, 2, 4]) n('bPluck', 0.17, { bus: m.keys, midi: chord[k] + 12, rank: 1 })
    }
    if (!i)
      for (const k of bridge || S.pad > 0.12 || calm > 0.5 ? [1, 3] : [2])
        on('bStrings', S.pad * (bridge ? 1.3 : 1) * (late ? 1.25 : 1) * (1 + 0.8 * calm), {
          bus: k === 1 ? m.keys : m.answer,
          midi: chord[k],
          len: step * 15.2,
          attack: 0.09,
          tail: 0.2,
          rank: 1,
        })
    // The second line runs through the chord
    if (S.arp && (bridge || row % 4 >= 2 || response || late) && i % 2 === 0)
      n(S.arp, 0.115 * (S.arp === 'bTwang' ? 1.3 : 1), {
        bus: m.answer,
        midi: chord[[1, 3, 2, 4, 3, 4, 2, 3][i >> 1]] + 12,
        len: step * 1.4,
        tail: 0.08,
        rank: 0,
      })
    // The tune
    if (notes[i] !== '.' && notes[i] !== '-') {
      let len = 1
      while (notes[i + len] === '-') len++
      const midi = 60 + song.key + 'c.d.ef.gyaxbC.D.EF.GYAXB'.indexOf(notes[i]),
        name = S.lead[song.lead.indexOf(bar.lead)] ?? S.lead[0],
        long = step * (len - 0.15)
      n(name, LOUD[name] * (len === 1 ? 0.88 : 1), {
        bus: m.melody,
        midi,
        len:
          name === 'bTwang' || name === 'bBell' ? max(long, 0.22) : name === 'bVibes' ? max(long, 0.5) : long,
        tail: name === 'bStrings' ? 0.12 : name === 'bVibes' ? 0.2 : name === 'bThere' ? 0.09 : 0.05,
        attack: name === 'bStrings' || name === 'bThere' ? 0.03 : 0.003,
        bend:
          name === 'bLead' || name === 'bBrass'
            ? 0.962
            : name === 'bThere'
              ? 2 ** (clamp((this.from || midi - 5) - midi, -9, 9) / 12)
              : undefined,
        glide: name === 'bThere' ? 0.1 : 0.05,
      })
      this.from = midi
      if (S.under && (response || late))
        n(name, LOUD[name] * 0.6, { bus: m.answer, midi: midi - 12, len: long, rank: 1 })
      else if ((response || late) && len >= 2) {
        // a second voice below it, in the chord
        let h = midi - 12
        for (let j = 1; j <= 4; j++) h = max(h, chord[j] + 12 * floor((midi - 3 - chord[j]) / 12))
        n('bStrings', 0.16, { bus: m.answer, midi: h, len: long, tail: 0.08, attack: 0.03, rank: 1 })
      }
    }
  }
}
