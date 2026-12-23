// What the wheels roll on. The main road is asphalt, that is in audio.js; every way beside it has a floor of its own, and the lava of the tide lies on the road too
//   ground(tools)                    the sounds, for the bank
//   const g=new Ground(rush); g.update(t,p,c,race,on,v)      once a picture. on: 0..1 the wheels touch and roll
//   g.under                          the name of the floor, null on asphalt.   g.rubber 0..1 do tyres squeal on it.   g.grit 0..1 how much is left of the asphalt's own noise
// An author may name the floor himself: ground:'sand' or ground:(u,race time)=>'sand' in his entry of routebook.js. Otherwise FLOORS below says it
import { flood, CAVES, tread } from './clocks.js'
import { pressure } from './hull.js'
const PI = Math.PI,
  TAU = 2 * PI,
  { sin, exp, abs, min, max, tanh } = Math,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
export function ground({ once, loop, dull, low, band, noise, crack, embers, SR }) {
  // Grains that ring: rate a second, lo to hi hertz, ring: how fast each one dies
  const grains = (n, rate, lo, hi, ring) => {
    const v = Array.from({ length: n }, () => ({ t: 9, f: 1, a: 0 }))
    let k = 0
    return () => {
      if (noise() * 0.5 + 0.5 < rate / SR) {
        const q = v[(k = (k + 1) % n)]
        q.t = 0
        q.f = lo * (hi / lo) ** (noise() * 0.5 + 0.5)
        q.a = (0.25 + 0.75 * abs(noise())) * (noise() > 0 ? 1 : -1)
      }
      let y = 0
      for (const q of v)
        if (q.t < 6 / ring) {
          y += q.a * sin(TAU * q.f * q.t) * exp(-ring * q.t)
          q.t += 1 / SR
        }
      return y
    }
  }
  // Volcanic ash, knee deep: it swallows everything above 700 Hz. What is left is a soft push of air
  loop('gAsh', 1.7, () => {
    const a = dull(0.055),
      b = band(0.7),
      g = low(0.0022)
    return (t) => tanh((3.6 * a(noise()) + 0.42 * b(noise(), 430)) * (0.75 + 13 * g(noise())))
  })
  // Sulphur sand, dry and fine: many small grains, no single one to be heard
  loop('gSand', 1.5, () => {
    const a = band(0.8),
      b = band(1.3),
      g = low(0.006),
      r = grains(8, 900, 1700, 4200, 420),
      d = dull(0.05)
    return (t) =>
      tanh(
        0.62 * a(noise(), 2500) * (0.7 + 4 * g(noise())) +
          0.25 * b(noise(), 1150) +
          0.3 * r() +
          1.1 * d(noise())
      )
  })
  // Slag is glass foam: it breaks, and the pieces clink
  loop('gSlag', 1.9, () => {
    const r = grains(9, 150, 1500, 5200, 150),
      q = grains(6, 70, 420, 1100, 70),
      a = band(0.9),
      e = embers(0.006, 0.9),
      d = dull(0.06)
    return (t) => tanh(0.52 * r() + 0.5 * q() + 0.5 * e() + 0.24 * a(noise(), 1300) + 1.5 * d(noise()))
  })
  // Gravel: stones against stones, and against the floor of the kart
  loop('gGravel', 1.6, () => {
    const r = grains(9, 210, 380, 1500, 95),
      q = grains(4, 16, 150, 260, 45),
      a = band(0.8),
      d = dull(0.045)
    return (t) => tanh(0.55 * r() + 0.55 * q() + 0.3 * a(noise(), 820) + 1.9 * d(noise()))
  })
  // Short lawn: soft, and a little damp. And a ford: stones, and water that is thrown against the floor of the kart
  loop('gLawn', 1.6, () => {
    const a = dull(0.09),
      b = band(0.7),
      g = low(0.004)
    return (t) => tanh((2.2 * a(noise()) + 0.55 * b(noise(), 1250)) * (0.75 + 7 * abs(g(noise()))))
  })
  loop(
    'gFord',
    1.8,
    () => {
      const r = grains(8, 120, 300, 1100, 90),
        a = band(0.8),
        b = band(0.9),
        g = low(0.003),
        d = dull(0.06)
      return (t) => {
        const s = 0.5 + 10 * abs(g(noise()))
        return tanh(0.42 * r() + (0.62 * a(noise(), 1500) + 0.34 * b(noise(), 3600)) * s + 1.4 * d(noise()))
      }
    },
    1
  )
  // Boards laid across the way: every joint knocks, wood on wood, and the hollow below answers. 40 of them a second at 20 m/s
  loop('gPlank', 2, () => {
    const v = Array.from({ length: 6 }, () => ({ t: 9, f: 1, a: 0 })),
      d = dull(0.05),
      b = band(1.1)
    let k = 0,
      n = 0,
      next = 0
    return (t) => {
      if (n++ >= next) {
        next += (SR / 40) * (1 + 0.1 * noise())
        const q = v[(k = (k + 1) % 6)]
        q.t = 0
        q.f = 190 * 2.1 ** (noise() * 0.5 + 0.5)
        q.a = 0.5 + 0.5 * abs(noise())
      }
      let y = 0
      for (const q of v)
        if (q.t < 0.12) {
          y +=
            q.a *
            (sin(TAU * q.f * q.t) + 0.55 * sin(TAU * 2.76 * q.f * q.t) * exp(-60 * q.t)) *
            exp(-46 * q.t)
          q.t += 1 / SR
        }
      return tanh(0.62 * y + 1.3 * d(noise()) + 0.16 * b(noise(), 900))
    }
  })
  // Wet mud: it holds the wheel, lets go and slaps against the floor
  loop('gMud', 1.9, () => {
    const a = band(1.5),
      b = dull(0.05),
      h = band(0.9),
      g = low(0.003)
    let s = 0
    return (t) => {
      const w = abs(g(noise())) * 13
      s += (min(1.6, w) - s) * 0.0012
      return tanh(
        1.5 * a(noise(), 210 + 190 * s) * (0.25 + 1.1 * s) +
          2.3 * b(noise()) * (0.5 + 0.6 * s) +
          0.26 * h(noise(), 1500) * s * s
      )
    }
  })
  // The skin of lava that has just set: it gives, it sticks, and the rubber sizzles on it
  loop('gSkin', 1.8, () => {
    const a = band(2.6),
      b = low(0.5),
      e = embers(0.004, 0.93),
      g = low(0.0014)
    return (t) => {
      const s = abs(sin(TAU * t * 7.777)) ** 3,
        h = noise()
      return tanh(
        2.3 * a(noise(), 230 + 190 * s) * (0.25 + 0.75 * s) +
          0.34 * (h - b(h)) * (0.6 + 9 * g(noise())) +
          0.6 * e()
      )
    }
  })
  // Smooth lava, ropes frozen in long folds: hardly a hiss, and the folds come up through the frame
  loop('gSmooth', 1.6, () => {
    const d = dull(0.05),
      a = band(1)
    return (t) =>
      tanh(
        (0.34 * sin(TAU * 45 * t + 2.2 * sin(TAU * 5 * t)) +
          0.24 * sin(TAU * 135 * t + 3 * sin(TAU * 5 * t)) +
          0.2 * sin(TAU * 270 * t + 4 * sin(TAU * 5 * t))) *
          (0.6 + 0.4 * sin(TAU * 2.5 * t)) +
          1.0 * d(noise()) +
          0.42 * a(noise(), 760)
      )
  })
  // A crust breaks under a kart that lands on it: a hollow blow, three cracks, flakes
  once(
    'gCrust',
    0.75,
    () => {
      const n = dull(0.09),
        b = band(1.6),
        r = grains(8, 260, 700, 2600, 90)
      return (t) => {
        let y =
          0.95 * sin(TAU * (63 * t + 1.1 * (1 - exp(-32 * t)))) * exp(-10 * t) +
          0.5 * sin(TAU * (171 * t + 0.9 * (1 - exp(-32 * t)))) * exp(-15 * t) +
          1.7 * n(noise()) * exp(-13 * t)
        for (const [s, v] of [
          [0, 1],
          [0.041, 0.7],
          [0.112, 0.5],
        ]) {
          const u = t - s
          if (u > 0) y += v * (0.9 * crack(u, 130) + 1.7 * b(noise(), 780 - (260 * s) / 0.1) * exp(-42 * u))
        }
        return tanh(1.15 * (y + 0.55 * r() * exp(-6 * t)))
      }
    },
    1
  )
  // The tyres go into the skin of the lake: it tears, it hisses, it lets go slowly
  once(
    'gSear',
    1.5,
    () => {
      const a = band(1.3),
        l = low(0.42),
        e = embers(0.012, 0.9)
      return (t) => {
        const h = noise(),
          k = min(1, t * 70)
        return tanh(
          k *
            (1.5 * a(noise(), 260 + 240 * exp(-9 * t)) * exp(-7 * t) +
              1.05 * (h - l(h)) * exp(-3.1 * t) * (0.8 + 0.2 * sin(TAU * 17 * t)) +
              0.8 * e(exp(-2.6 * t)) +
              0.5 * sin(TAU * (70 * t + 0.6 * (1 - exp(-20 * t)))) * exp(-9 * t))
        )
      }
    },
    1
  )
}
// loop, level at 38 m/s, rubber: squeal, scrub: how much louder a slide makes it, rate
const KIND = {
  ash: { loop: 'gAsh', level: 0.25, rubber: 0, scrub: 0.9 },
  sand: { loop: 'gSand', level: 0.17, rubber: 0, scrub: 1.0 },
  slag: { loop: 'gSlag', level: 0.17, rubber: 0, scrub: 0.8 },
  gravel: { loop: 'gGravel', level: 0.18, rubber: 0, scrub: 0.8 },
  skin: { loop: 'gSkin', level: 0.24, rubber: 0, scrub: 0.4, rate: 0.9 },
  smooth: { loop: 'gSmooth', level: 0.2, rubber: 0.6, scrub: 0.3 },
  plate: { loop: 'gSlag', level: 0.13, rubber: 0, scrub: 0.6, rate: 0.62 },
  // Juniper Heights: short lawn, gravel under a hand of water, and out there steel plates and grating. A net only gives
  lawn: { loop: 'gLawn', level: 0.18, rubber: 0, scrub: 0.6 },
  ford: { loop: 'gFord', level: 0.2, rubber: 0, scrub: 0.5 },
  planks: { loop: 'gPlank', level: 0.27, rubber: 0.35, scrub: 0.4, tone: 20 },
  mud: { loop: 'gMud', level: 0.42, rubber: 0, scrub: 0.6 },
  deck: { loop: 'oDeck', level: 0.13, rubber: 0.25, scrub: 0.5 },
  grate: { loop: 'oGrate', level: 0.055, rubber: 0, scrub: 0.2, tone: 30 },
  net: { loop: 'oDeck', level: 0.08, rubber: 0, scrub: 0.2, rate: 0.6 },
  // Callisto: dust trodden into ice, rubble where people come down, the melt of the great crater, and the steel of the rail
  trod: { loop: 'gSand', level: 0.15, rubber: 0.3, scrub: 0.9, rate: 0.8 },
  rubble: { loop: 'gGravel', level: 0.17, rubber: 0, scrub: 0.8, rate: 0.85 },
  melt: { loop: 'frost', level: 0.075, rubber: 0, scrub: 1.1, rate: 0.9 },
  rail: { loop: 'oGrate', level: 0.05, rubber: 0, scrub: 0.1, tone: 30 },
  // Ganymede: tyres sing on clean ice, hum along the grooves, and in a polished furrow there is nearly nothing. Loose frost comes on top, see rift.js
  bare: { loop: 'frost', level: 0.13, rubber: 0.4, scrub: 0.9, rate: 1.25 },
  groove: { loop: 'oGrate', level: 0.055, rubber: 0.3, scrub: 0.3, tone: 34 },
  glide: { loop: 'frost', level: 0.028, rubber: 0.1, scrub: 0.8, rate: 1.5 },
  crust: { loop: 'gGravel', level: 0.14, rubber: 0, scrub: 0.7, rate: 1.3 },
}
// By map and route. u: metres of the way, t: race clock
// Io's leap over the lake: slag up to the edge, then the plates, ash where the lake ends (cave.js: shore). [edge, shore] in metres of that way
const leaps = new WeakMap(),
  leap = (r, c) => {
    if (leaps.has(r)) return leaps.get(r)
    const S = CAVES.tube?.raft,
      bed = S && c.road.routes.list.find((q) => q.id === S.bed)
    let e = 0,
      to = 1e9
    while (e < r.long && !r.hole(e)) e++
    if (bed) {
      const b = bed.point(S.shore, 0, {})
      let d = 1e9
      for (let u = e; u <= r.long; u++) {
        const p = r.point(u, 0, {}),
          n = (p.x - b.x) ** 2 + (p.z - b.z) ** 2
        if (n < d) ((d = n), (to = u))
      }
    }
    const o = [e, to]
    leaps.set(r, o)
    return o
  }
// Juniper's creek: the far bank in metres of its bed. Water until 7 m before it (metres of the bed), then the cobbles of the slipway, then grass
const banks = new WeakMap(),
  bank = (r, c) => {
    let to = banks.get(r)
    if (to !== undefined) return to
    to = 1e9
    const k = c.road.routes.list.find((q) => q.id === 'creek'),
      e = k?.gaps?.[0]?.[1]
    if (e) {
      const b = k.point(e, 0, {})
      let d = 1e9
      for (let u = 0; u <= r.long; u++) {
        const p = r.point(u, 0, {}),
          n = c.dx(p.x - b.x) ** 2 + (p.z - b.z) ** 2
        if (n < d) ((d = n), (to = u))
      }
    }
    banks.set(r, to)
    return to
  }
const LIES = { grass: 'lawn', gravel: 'gravel', water: 'ford', planks: 'planks', steel: 'deck' },
  spot = {},
  lies = (old) => (u, t, r, c, k) => {
    if (!tread) return old(u, t, r, c)
    let { x, z } = k
    if (x === undefined) ({ x, z } = r.point(u, k.side - 1000 * r.k, spot))
    const n = tread(c, k.s, k.side, x, z)
    return n === 'dirt' ? (r.id === 'garage' ? 'sand' : 'mud') : (LIES[n] ?? null)
  } // the ball field is dry, the bank of the creek is not
const FLOORS = {
  0: {
    gully: 'sand',
    low: (u, t) => (flood(t) > 0.35 ? 'skin' : 'gravel'),
    slag: 'slag',
    slagfloor: 'slag',
    terrace: 'smooth',
    ash: 'ash',
    tube: (u) => (u < (CAVES.tube?.end ?? 1e9) + 3 ? 'ash' : 'sand'),
    rafts: (u, t, r, c) => {
      const [e, to] = leap(r, c)
      return u <= e ? 'slag' : u < to ? 'plate' : 'ash'
    },
    lakebed: (u) => (u < (CAVES.tube?.raft?.shore ?? 56) ? 'skin' : 'ash'),
  },
  // The book says itself where the rail pulls and where the crater is ice
  3: {
    step: 'trod',
    dish: 'trod',
    rims: 'trod',
    crater: (u, t, r) => (r.d.ice?.(clamp(u / r.long)) > 0 ? 'melt' : 'trod'),
    base: (u, t, r) => (r.d.haul?.(clamp(u / r.long)) > 0 ? 'rail' : 'trod'),
    knobs: 'rubble',
    near: 'rubble',
    far: 'rubble',
    outer: 'rubble',
    valley: 'rubble',
    floor: 'rubble',
    ejecta: 'rubble',
  },
  // Ganymede: clean ice, the long grooves, polished furrows, and the hard dark crust on top of the scarp
  2: {
    rift: 'bare',
    cut: 'bare',
    groove0: 'groove',
    groove1: 'groove',
    groove2: 'groove',
    hot: (u, t, r) => (u < 0.2 * r.long || u > 0.86 * r.long ? 'bare' : 'glide'),
    polish: (u, t, r) => (u < 0.24 * r.long || u > 0.84 * r.long ? 'bare' : 'glide'),
    scarp: 'crust',
    foot: (u) => (u > 5 && u < 152 ? 'ash' : 'crust'),
  },
  // Juniper's own map (juniper-floor.js) says for every wheel what is drawn there. Without it, an older build, the creek goes by its banks
  118: {
    creek: lies(() => 'lawn'),
    bed: lies((u, t, r, c) => {
      const e = bank(r, c)
      return u < e - 7 ? 'ford' : u < e + 1 ? 'gravel' : 'lawn'
    }),
    garage: lies(() => null),
    roofs: lies(() => 'gravel'),
    lawn: lies(() => 'lawn'),
    hull: (u, t, r) => (pressure(r, u) < 1 ? 'deck' : null),
    tether: 'grate',
    net: 'net',
  },
}
export class Ground {
  constructor(rush) {
    this.r = rush
    this.clear()
  }
  clear() {
    this.under = null
    this.rubber = 1
    this.grit = 1
    this.kerb = 1
  }
  // The floor under a kart: a name of KIND, or null
  at(c, k, t, where) {
    if (k.side > 500) {
      const r = where?.r ?? c.road.routes?.strip(k.side)
      if (!r) return null
      const f = r.d.ground ?? FLOORS[c.id]?.[r.id]
      return typeof f === 'function' ? f(where?.u ?? r.metre(k.s), t, r, c, k) : (f ?? null)
    }
    return c.tide?.rub(k.s, k.side, t) > 0.12 ? 'skin' : null
  }
  update(t, p, c, race, on, v) {
    const r = this.r,
      n = (this.under = this.at(c, p, race.time, r.place?.here)),
      k = KIND[n],
      ice = r.rift,
      bare = (1 - ice.soft) * (1 - 0.65 * ice.light)
    this.rubber = (k ? k.rubber : 1) * bare
    this.grit = k ? 0 : 1
    this.kerb = p.side > 500 ? 0 : 1
    const w = clamp(v / 38, 0, 1.4),
      slip = max(
        p.drift ? 0.6 + 0.4 * abs(p.steer || 0) : 0,
        clamp(abs(p.loose || 0)),
        0.35 * clamp(p.wash || 0)
      )
    for (const q in KIND) {
      const f = KIND[q],
        mine = q === n && on > 0
      if (!mine && !r.loops['floor' + q]) continue
      r.set(
        'floor' + q,
        f.loop,
        t,
        mine ? f.level * w ** 0.8 * on * bare * (1 + f.scrub * slip) : 0,
        f.tone ? clamp(v / f.tone, 0.2, 2.2) : (f.rate || 1) * (0.5 + 0.5 * w),
        undefined,
        mine ? 0.035 : 0.06
      )
    }
  }
}
