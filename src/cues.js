// What a race tells the ear. No words on the screen say what one just did well: this does. Six sounds for skill, each short, each its own shape, all out of one family (a small bell)
//   stage of the slide     one bell, a step higher every time                       (rush.js)
//   perfect release        a ratchet, two bells upwards                             (rush.js)
//   slides linked          a tooth, one bell
//   slipstream             the wind goes away and a breath is drawn; let go: it comes out again, one bell
//   clean landing          the springs, and two bells at once, a fifth
//   the tap at the edge    one bell, high and short
// The rest is what really makes a noise: bodies, springs, rock. Loudness against the engine: a hard hit +8 dB, a bell +2 to +5, pickups 0
//   objects(tools)                       the sounds, for the bank
//   const c=new Cues(rush)
//   c.fx(name,strength,kart,label)       true if it is one of these. kart: who, 0 or nothing the player. Others are heard from where they are
const PI = Math.PI,
  TAU = 2 * PI,
  { sin, exp, abs, min, max, tanh } = Math,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
export function objects({ once, loop, dull, low, band, noise, crack, embers, bell, SR }) {
  const thump =
    (f, d, a = 1) =>
    (t) =>
      a * sin(TAU * (f * t + f * 0.022 * (1 - exp(-45 * t)))) * exp(-d * t)
  // Sheet metal: partials that belong to nothing. bright moves them
  const sheet = (bright, d) =>
    bell(
      [213, 347, 491, 743, 1108, 1571, 2213, 3167].map((f, i) => [
        f * bright * (1 + 0.02 * noise()),
        (i < 3 ? 0.5 : 0.34) * exp(-i * 0.18),
        d * (1 + i * 0.42),
      ])
    )
  // Stones that fall: every one rings by itself. rate: how many a second at the beginning
  const rain = (rate, lo, hi, ring) => {
    const v = Array.from({ length: 7 }, () => ({ t: 9, f: 1, a: 0 }))
    let k = 0
    return (t, fall) => {
      if (noise() * 0.5 + 0.5 < (rate * exp(-fall * t)) / SR) {
        const q = v[(k = (k + 1) % 7)]
        q.t = 0
        q.f = lo * (hi / lo) ** (noise() * 0.5 + 0.5)
        q.a = 0.35 + 0.65 * abs(noise())
      }
      let y = 0
      for (const q of v)
        if (q.t < 0.2) {
          y += q.a * sin(TAU * q.f * q.t) * exp(-ring * q.t)
          q.t += 1 / SR
        }
      return y
    }
  }
  once('cBump', 0.32, () => {
    const a = thump(92, 19),
      s = sheet(1.1, 17),
      n = dull(0.24)
    return (t) => tanh(1.5 * a(t) + 0.6 * s(t) + 1.5 * n(noise()) * exp(-42 * t) + 0.4 * crack(t, 260))
  })
  once(
    'cCrash',
    0.8,
    () => {
      const a = thump(66, 9),
        s = sheet(0.82, 8),
        q = sheet(1.37, 13),
        b = band(1.1)
      return (t) =>
        tanh(
          1.7 * a(t) +
            0.75 * s(t) +
            0.4 * q(t - 0.034) +
            1.4 * b(noise(), 800 + 700 * exp(-9 * t)) * exp(-9 * t) +
            0.6 * crack(t, 130)
        )
    },
    1
  )
  once(
    'cStone',
    0.95,
    () => {
      const n = dull(0.055),
        r = rain(85, 220, 1300, 40)
      return (t) =>
        tanh(
          4.4 * n(noise()) * exp(-6.5 * t) +
            1.1 * sin(TAU * (58 * t + 0.8 * (1 - exp(-30 * t)))) * exp(-9 * t) +
            0.7 * r(t, 3) +
            0.8 * crack(t, 110)
        )
    },
    1
  )
  // Off the ramp, and the wheels back on the ground. cHeavy: from very high
  once('cLift', 0.34, () => {
    const b = band(1.1)
    return (t) =>
      tanh(
        1.0 * sin(TAU * (84 * t + 190 * t * t)) * exp(-9 * t) * min(1, t * 120) +
          1.0 * b(noise(), 500 + 3600 * t) * exp(-9 * t) * min(1, t * 60)
      )
  })
  once('cLand', 0.38, () => {
    const a = thump(78, 15, 1.2),
      n = dull(0.2)
    return (t) =>
      tanh(
        a(t) +
          1.4 * n(noise()) * exp(-26 * t) +
          0.35 * sin(TAU * (560 * t + 6 * exp(-20 * t))) * exp(-24 * t) * (0.6 + 0.4 * noise()) +
          0.5 * (t > 0.055 ? sin(TAU * 118 * (t - 0.055)) * exp(-26 * (t - 0.055)) : 0)
      )
  })
  once(
    'cHeavy',
    0.95,
    () => {
      const a = thump(47, 6, 1.4),
        n = dull(0.07)
      return (t) => tanh(1.5 * a(t) + 3.2 * n(noise()) * exp(-6 * t) + 0.4 * crack(t, 140))
    },
    1
  )
  // The air behind another kart: a breath drawn in, and let out
  once(
    'cDraw',
    0.5,
    () => {
      const a = band(1.6),
        b = band(3)
      return (t) => {
        const u = t / 0.5,
          e = sin(PI * u ** 0.8) ** 2
        return tanh(1.5 * a(noise(), 420 + 900 * u) * e + 0.7 * b(noise(), 840 + 1800 * u) * e)
      }
    },
    1
  )
  once(
    'cGust',
    0.7,
    () => {
      const a = band(1),
        b = dull(0.05)
      return (t) => {
        const e = min(1, t / 0.05) ** 2 * exp(-5.5 * t)
        return tanh(1.8 * a(noise(), 1700 * exp(-2.6 * t) + 240) * e + 3 * b(noise()) * e)
      }
    },
    1
  )
  // On the rail
  loop(
    'cGrind',
    1.3,
    () => {
      const a = band(7),
        b = band(9),
        c = band(1)
      return (t) => {
        const w = 1 + 0.05 * sin(((TAU * t) / 1.3) * 9),
          g = 0.72 + 0.28 * sin(((TAU * t) / 1.3) * 47)
        return tanh(
          1.2 * g * (1.1 * a(noise(), 820 * w) + 0.6 * b(noise(), 2140 * w) + 0.35 * c(noise(), 3300))
        )
      }
    },
    1
  )
  // Rock under load: it sticks and slips, slower than one likes. And when it gives, dry
  once(
    'cCreak',
    2.1,
    () => {
      const a = band(12),
        b = band(8),
        n = dull(0.03)
      let c = 0,
        v = 0,
        w = 0.02
      return (t) => {
        c += 1 / SR
        if (c > w) {
          c = 0
          v = 0.5 + 0.5 * abs(noise())
          w = 0.012 + 0.05 * abs(noise()) * (1 - (0.55 * t) / 2.1)
        }
        const x = v * exp(-190 * c) * (1 + 0.8 * noise()),
          e = sin(PI * min(1, t / 2.1)) ** 0.7
        return tanh((3.2 * a(x, 150 + 60 * t) + 2.4 * b(x, 410 + 130 * t) + 3 * n(noise())) * e)
      }
    },
    1
  )
  once('cKnock', 0.24, () => {
    const a = thump(128, 24, 1.2),
      r = rain(60, 300, 900, 60)
    return (t) => tanh(1.4 * a(t) + 0.6 * r(t, 9) + 0.7 * crack(t, 190))
  })
  // The board on the screen: a steel plate falls into its place, a small relay, a shutter
  once('cSlab', 0.5, () => {
    const a = thump(66, 10, 1.2),
      s = sheet(0.95, 16)
    return (t) => tanh(1.3 * a(t) + 0.45 * s(t) + 0.5 * crack(t, 170))
  })
  once('cTick', 0.03, () => (t) => tanh(1.3 * sin(TAU * 1420 * t) * exp(-190 * t) + 0.6 * crack(t, 900)))
  once('cShut', 0.26, () => {
    const s = bell([
      [1890, 0.4, 50],
      [3120, 0.3, 70],
      [4730, 0.15, 90],
    ])
    return (t) =>
      tanh(
        1.3 *
          (s(t) +
            0.5 * crack(t, 240) +
            (t > 0.085 ? 0.8 * s(t - 0.085) : 0) +
            0.6 * crack(t - 0.085, 200) +
            0.6 * sin(TAU * 130 * t) * exp(-34 * t))
      )
  })
}
const VOLCANO = [-29, -258, 260, 5.2e6] // where Io blows (blast.js, VENT): x, z, metres up to which nothing is missing, hertz times metres that get through
export class Cues {
  constructor(rush) {
    this.r = rush
    this.clear()
  }
  clear() {
    this.quiet = {}
    this.behind = 0
    this.rank = null
    this.turn = 0
  }
  once(k, t, gap) {
    if (t < (this.quiet[k] || 0)) return false
    this.quiet[k] = t + gap
    return true
  } // not again within so many seconds
  // The slipstream has no event of its own when it begins
  update(t, p, go) {
    const d = go ? p.draft || 0 : 0
    if (d > 0.5 && !this.behind) {
      this.behind = 1
      if (this.once('draw', t, 2.5)) this.r.shot('cDraw', 0.42, { rank: 2 })
    } else if (d < 0.12) this.behind = 0
    this.placed(t)
  }
  // A place won or lost: two notes, at most every 1.2 s. What changes meanwhile waits, and then only the last state counts. Back where he was: nothing to tell
  placed(t) {
    const r = this.r,
      now = r.race?.place
    if (!this.turn || now === undefined || !this.once('place', t, 1.2)) return
    const up = this.rank === null ? this.turn > 0 : now < this.rank,
      same = this.rank === now
    this.turn = 0
    this.rank = now
    if (same) return
    if (up) r.ring(3, 0.17, { rank: 2 })
    else r.ring(1, 0.13, { up: 0.5, len: 0.3, rank: 1 })
  }
  fx(name, strength = 1, kart = 0, label) {
    const r = this.r,
      t = r.ctx.currentTime,
      s = clamp(strength),
      d = () => r.dice(),
      hit = (n, l, o) => r.shot(n, l, { rank: 2, ...o })
    if (kart) {
      if (name === 'crash' || name === 'bump') r.near(kart, name === 'bump' ? 'cBump' : 'cCrash', 0.45 * s)
      return KNOWN.has(name)
    }
    switch (name) {
      case 'bump':
        if (this.once('bump', t, 0.07)) hit('cBump', 0.22 + 0.32 * s, { rate: 1.22 - 0.34 * s + 0.1 * d() })
        return true
      case 'crash': {
        if (r.race && r.place.head(r.race.player)) {
          hit('cKnock', 0.5, { rate: 0.75, rank: 3 })
          hit('cStone', 0.34, { at: 0.02, rate: 1.25 })
          return true
        } // his head at the rock
        const h = r.race?.cpu?.hits?.last?.(0)
        if (s > 0.55) {
          hit('cCrash', 0.24 + 0.28 * s, { rate: 1.12 - 0.2 * s, rank: 3 })
          r.press(0.2 * s, 0.06)
        } else hit('cBump', 0.24 + 0.4 * s, { rate: 0.9 })
        if (h?.spin > 2) hit('rChirp', 0.26, { at: 0.06, rate: 0.8 })
        return true
      }
      case 'erupt':
        if (r.race?.course.id === 0) r.s.off = r.place.through(r.race.player, ...VOLCANO)
        return false // the old sound, from the volcano ahead of the grid. Who starts his last lap is 260 m away and has all of it
      case 'bomb':
        hit('cStone', 0.6, { rate: 0.8, rank: 3 })
        hit('rBoom', 0.4, { rate: 0.8, rank: 3 })
        r.press(0.35, 0.1)
        return true
      // Off the ground and back
      case 'jump':
        hit('cLift', 0.3)
        return true
      case 'leap':
        hit('cLift', 0.4, { rate: 0.72 })
        hit('cGust', 0.34, { at: 0.05, rate: 0.6 })
        return true
      case 'trick':
        r.ring(5, 0.27, { len: 0.22, rank: 3 })
        return true
      case 'land': {
        const f = r.race && r.ground.at(r.race.course, r.race.player, r.race.time, r.place.here) // what he comes down on. No race yet: the sound has only just been let go or switched on, update() comes after this step
        if (f === 'skin') {
          hit('gSear', 0.5)
          hit('cLand', 0.22, { rate: 0.8 })
        } else if (f === 'plate' || f === 'crust') {
          hit('gCrust', 0.52, { rate: f === 'crust' ? 1.2 : 1 })
          hit('cLand', 0.2, { rate: 0.85 })
        } else if (f === 'ford') {
          hit('gFord', 0.42, { len: 0.7, rate: 0.72 })
          hit('cLand', 0.2, { rate: 0.8 })
        } else
          hit('cLand', (0.26 + 0.14 * s) * (f === 'ash' || f === 'sand' || f === 'mud' ? 0.7 : 1), {
            rate: (f === 'ash' || f === 'sand' || f === 'mud' ? 0.8 : 0.96) + 0.1 * d(),
          })
        return true
      }
      case 'clean':
        r.ring(0, 0.25, { at: 0.03, rank: 3 })
        r.ring(2, 0.25, { at: 0.03, rank: 3 })
        return true
      case 'touchdown':
      case 'heavy':
        hit('cHeavy', name === 'heavy' ? 0.3 : 0.46, { rate: name === 'heavy' ? 1.15 : 0.95 })
        return true
      // Two slides in one, and out of the slipstream
      case 'link':
        hit('rClick', 0.2, { rate: 0.86 + 0.1 * s })
        r.ring(1 + min(3, strength), 0.26, { len: 0.3, rank: 3 })
        return true
      case 'slipshot':
        hit('cGust', 0.46)
        r.ring(4, 0.24, { at: 0.05, rank: 3 })
        return true
      // The bar is full (bank): three steps of the chord. star and ring only exist in older builds
      case 'star':
        r.ring(4, 0.13, { len: 0.22, rank: 1 })
        r.ring(6, 0.15, { at: 0.045, len: 0.4, rank: 1 })
        return true
      case 'bank':
      case 'ring':
        for (let i = 0; i < 3; i++) r.ring(2 * i, 0.19, { at: 0.06 * i, len: 0.35, rank: 2 })
        return true
      case 'covered':
        hit('cTick', 0.24, { rate: 0.6, rank: 1 })
        return true
      case 'place':
        this.turn = strength
        this.placed(t)
        return true
      case 'lap':
        for (let i = 0; i < 2; i++) r.ring(2 + 2 * i, 0.2, { at: 0.1 * i, rank: 2 })
        return true
      // Io's rock. The groan says four seconds before: the road will move. Then two knocks, evenly, before every thrust
      case 'groan':
        if (!r.race?.course.tide) return false
        hit('cCreak', 0.34, { rank: 3 })
        return true
      case 'squeeze':
        hit('cCreak', 0.56, { rate: 0.72, rank: 3 })
        hit('gSwell', 0.3, { rate: 0.9, len: 3.2, rank: 2 })
        return true
      case 'crack':
        hit('cKnock', 0.46, { rank: 3 })
        return true
      case 'heave':
        hit('cStone', 0.58, { rate: 0.72, rank: 3 })
        hit('rBoom', 0.34, { rate: 0.7, rank: 3 })
        return true
      case 'sink':
        if (!r.race?.course.tide) return false
        hit('cCreak', 0.1, { rate: 0.62, rank: 1 })
        return true
      case 'shut':
        hit('cKnock', 0.36, { rate: 0.6 })
        return true
      // The board: slam FINAL LAP and the name of the place, freeze the finish stands still. What else it moves is silent
      case 'slam':
        if (r.s.hush > 0) return false
        hit('cSlab', 0.2 + 0.26 * s, { rate: 1.35 - 0.4 * s, rank: s > 0.8 ? 3 : 2 })
        return true
      case 'tick':
      case 'stamp':
        return true
      case 'freeze':
        hit('cShut', 0.36, { rank: 3 })
        return true
      case 'reset':
        hit('cDraw', 0.36, { rate: 1.3 })
        r.ring(0, 0.12, { at: 0.3, rank: 1 })
        return true
      case 'win':
        for (const [i, n, l] of [
          [0, 0, 0.16],
          [1, 2, 0.16],
          [2, 4, 0.16],
          [3, 7, 0.8],
          [3, 4, 0.8],
          [3, 2, 0.8],
        ])
          r.brass(n, 0.24, { at: 0.03 + 0.13 * i, len: l })
        return true
      case 'select':
        r.ring(2, 0.13, { len: 0.16 })
        r.ring(4, 0.15, { at: 0.042, len: 0.25 })
        return true
    }
    return false
  }
}
const KNOWN = new Set(['crash', 'bump', 'land', 'clean', 'link', 'slipshot', 'trick', 'jump', 'heavy'])
