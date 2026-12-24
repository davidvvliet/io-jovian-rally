// Ganymede: the rift and the aurora that stands in it, the lamps of its tunnels, the loose frost beside bare ice, and the fault that slips between the laps
//   glow(tools)                    the sounds, for the bank
//   const g=new Rift(rush); g.shape(t,p,c,w) before the echo and the floor, g.update(t,p,race,go) after them
//   g.near, g.wide how much comes back from the ice round him.   g.light 0..1 how far inside the aurora, its wheels almost float
//   g.soft 0..1 how deep his wheels stand in loose frost.   g.calm 0..1 how much of the theme rests: down there only the pad and the low voice go on
// There is no air on Ganymede (hull.js). So the walls answer through the ice: at 3.8 km/s that is quick, and only the low part comes back. Fine ice that the wheels throw up ticks on the frame, where there is air that is the wind.
// Crackle and tone of the aurora are what his radio picks up. Real: Galileo's plasma wave instrument recorded such noise when it flew by in 1996
// Everything goes by the race clock and the places of the karts: the curtain is where curtain.js says, and the slip is worked out here by the rule of ganymede-fault.js, because that one hangs on the picture
import { CURTAIN, curtain, inside, reach, deep, SLIP } from './clocks.js'
// deep() also answers for the foot of the scarp. That dust has a floor of its own in ground.js, so only the two lanes with a furrow ask here
const PI = Math.PI,
  TAU = 2 * PI,
  { sin, exp, abs, min, max, tanh, hypot, round, floor, ceil } = Math,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  go_ = (x, a, b) => {
    const t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  }
const TRENCH = new Set(['rift', 'cut']),
  WHEELS = 1.29,
  ICE = 3800,
  STEP = 3 // m from the middle of a kart to its wheels; m/s of a wave in cold ice; m from one measure of the walls to the next
const GRAIN = 0.8 // so that the main road is as loud as it was with wind
const TONE = 2 ** ((51 - 45) / 12) // the tonic of Parallax, D sharp. It lies in every chord of the song or a whole step beside it
export function glow({ once, loop, dull, low, band, noise, crack, SR }) {
  // What the ice gives back, low and round. Near: walls 5 m away, the answers run into each other and make the kart sound thicker
  const back = (len, hits, soft, tail) => () => {
    const a = dull(0.05),
      b = dull(0.05),
      c = low(0.019),
      d = low(0.019)
    return (t) => {
      let y = 0
      for (const [s, v] of hits) {
        const u = (t - s) / soft
        if (u > 0 && u < 2) y += (v * (1 - abs(1 - u))) / soft / SR
      }
      const z = b(a(40 * y + tail(t) * noise()))
      const x = z - c(z)
      return (x - d(x)) * min(1, (len - t) / 0.05)
    }
  }
  once(
    'xNear',
    0.24,
    back(
      0.24,
      [
        [0.0029, 1],
        [0.0034, 0.8],
        [0.0047, 0.7],
        [0.0061, 0.62],
        [0.0079, 0.5],
        [0.0098, 0.42],
        [0.0126, 0.34],
        [0.0159, 0.27],
        [0.0204, 0.2],
        [0.0262, 0.15],
        [0.0335, 0.1],
      ],
      0.0008,
      (t) => 0.1 * exp(-26 * t)
    )
  )
  // Wide: the walls stand back, it thins out, and then dull blows come home from far along the canyon, one after the other
  once(
    'xWide',
    0.62,
    back(
      0.62,
      [
        [0.0074, 0.55],
        [0.0142, 0.4],
        [0.0231, 0.26],
        [0.062, 0.42],
        [0.071, 0.26],
        [0.118, 0.38],
        [0.131, 0.2],
        [0.187, 0.27],
        [0.204, 0.15],
        [0.292, 0.18],
        [0.41, 0.1],
      ],
      0.003,
      (t) => 0.035 * exp(-6 * t)
    )
  )
  // Fine ice on the frame: hundreds of small ticks, a few larger grains among them that one feels in the floor
  loop(
    'xGrain',
    2.3,
    () => {
      const v = Array.from({ length: 22 }, () => ({ t: 9, f: 1, a: 0, d: 1 })),
        q = Array.from({ length: 9 }, () => ({ t: 9, f: 1, a: 0, d: 1 })),
        g = low(0.0016),
        h = band(0.7)
      let k = 0,
        j = 0
      const hit = (l, i, f, a, d) => {
          const o = l[i]
          o.t = 0
          o.f = f
          o.a = a * (noise() > 0 ? 1 : -1)
          o.d = d
        },
        ring = (l, end) => {
          let y = 0
          for (const o of l)
            if (o.t < end) {
              y += o.a * sin(TAU * o.f * o.t) * exp(-o.d * o.t)
              o.t += 1 / SR
            }
          return y
        }
      return (t) => {
        const m = clamp(1 + 16 * g(noise()), 0.45, 1.6)
        if (noise() * 0.5 + 0.5 < (760 * m) / SR)
          hit(
            v,
            (k = (k + 1) % 22),
            1200 * 4.4 ** abs(noise()),
            0.1 + 0.9 * abs(noise()) ** 2.5,
            360 + 700 * abs(noise())
          )
        if (noise() * 0.5 + 0.5 < (72 * m) / SR)
          hit(
            q,
            (j = (j + 1) % 9),
            58 * 1.9 ** abs(noise()),
            0.3 + 0.7 * abs(noise()),
            26 + 34 * abs(noise())
          )
        return tanh(0.42 * ring(v, 0.014) + 0.5 * ring(q, 0.13) + 0.16 * h(noise(), 2600) * m)
      }
    },
    1
  )
  // Static on wool: tiny sparks, never two alike, that come in flocks
  loop(
    'xWool',
    2.6,
    () => {
      const v = Array.from({ length: 10 }, () => ({ t: 9, f: 1, a: 0, d: 1 })),
        g = low(0.0011),
        h = low(0.35)
      let k = 0
      return (t) => {
        const flock = clamp(0.35 + 30 * g(noise()), 0.04, 1.6)
        if (noise() * 0.5 + 0.5 < (95 * flock) / SR) {
          const q = v[(k = (k + 1) % 10)]
          q.t = 0
          q.f = 1500 + 4300 * abs(noise())
          q.a = (0.12 + 0.88 * abs(noise()) ** 3) * (noise() > 0 ? 1 : -1)
          q.d = 420 + 900 * abs(noise())
        }
        let y = 0
        for (const q of v)
          if (q.t < 0.016) {
            y += q.a * (sin(TAU * q.f * q.t) + 0.5 * noise()) * exp(-q.d * q.t)
            q.t += 1 / SR
          }
        const n = noise()
        return tanh(1.25 * y + 0.035 * (n - h(n)) * (0.5 + flock))
      }
    },
    1
  )
  // One low tone that is held, A2, like a glass that is rubbed very slowly: pairs a quarter of a hertz apart, so it swells and never stands still
  loop(
    'xTone',
    4,
    () => (t) =>
      tanh(
        0.52 * sin(TAU * 110 * t) +
          0.4 * sin(TAU * 110.25 * t + 1) +
          0.26 * sin(TAU * 220 * t + 0.4) +
          0.22 * sin(TAU * 220.5 * t + 2) +
          0.13 * sin(TAU * 330.25 * t + 1) +
          0.1 * sin(TAU * 440.5 * t) +
          0.05 * sin(TAU * 660.25 * t + 2)
      ),
    0,
    1
  )
  // A caged lamp on a long cable
  loop(
    'xLamp',
    1,
    () => (t) =>
      tanh(
        (0.26 * sin(TAU * 100 * t) +
          0.36 * sin(TAU * 200 * t + 0.7) +
          0.28 * sin(TAU * 400 * t + 2) +
          0.32 * sin(TAU * 600 * t + 1) +
          0.3 * sin(TAU * 900 * t + 0.3) +
          0.24 * sin(TAU * 1200 * t + 1) +
          0.16 * sin(TAU * 1700 * t) +
          0.09 * sin(TAU * 2300 * t + 2)) *
          (0.86 + 0.14 * sin(TAU * 50 * t))
      ),
    0,
    1
  )
  // The fault slips, felt through the wheels: it tears loose, runs for .22 s, sticks, tears loose again at .42 s, runs until .9 s and stands. While it runs the ice groans: it sticks and slips many times a second
  once('xSlip', 2.2, () => {
    const a = dull(0.03),
      b = band(1.1),
      c = low(0.12)
    let p = 0
    return (t) => {
      const one = t < 0.22 ? sin(PI * min(1, t / 0.22)) ** 0.6 : 0,
        two = t > 0.42 && t < 0.9 ? sin((PI * (t - 0.42)) / 0.48) ** 0.6 : 0,
        run = 0.8 * one + two
      p += (TAU * (t < 0.4 ? 92 - 90 * t : 78 - 46 * (t - 0.42))) / SR
      let y =
        run *
          (0.75 * sin(p) +
            0.48 * sin(2 * p + 0.7) +
            0.34 * sin(3 * p + 2) +
            0.2 * sin(5 * p + 1) +
            1.1 * b(noise(), 230)) +
        2.6 * a(noise()) * (run + 0.5 * exp(-3 * max(0, t - 0.9)) * min(1, t * 4))
      for (const [s, v, f] of [
        [0, 1, 64],
        [0.42, 1.15, 52],
        [0.9, 0.85, 43],
      ]) {
        const u = t - s
        if (u >= 0)
          y +=
            v *
            (1.25 * sin(TAU * (f * u + 1.1 * (1 - exp(-34 * u)))) * exp(-7.5 * u) * min(1, u * 500) +
              1.5 * c(crack(u, 60)))
      }
      return tanh(0.95 * y)
    }
  })
}
const walls = new WeakMap(),
  lamps = new WeakMap()
// How high the ice stands beside a way, every three metres of it, the mean of both sides
const high = (c, r, u) => {
  let H = walls.get(r)
  if (!H) {
    H = []
    const n = ceil(r.long / STEP)
    for (let i = 0; i <= n; i++) {
      const m = min(r.long, i * STEP),
        h = r.half(m) + 4
      let d = 0
      for (const q of [-1, 1]) {
        const a = r.point(m, q * h, {})
        d += max(0, c.land(a.x, a.z) - a.y) / 2
      }
      H.push(d)
    }
    walls.set(r, H)
  }
  const x = clamp(u / STEP, 0, H.length - 1),
    i = min(H.length - 2, floor(x))
  return H[i] + (H[i + 1] - H[i]) * (x - i)
}
// Where the lamps hang (ganymede-ways.js): 5 m inside each end of a roof, one about every 14 m between, left and right in turn, 4.5 m up
const hung = (r) => {
  let l = lamps.get(r)
  if (!l) {
    l = []
    ;(r.d.roof ?? []).forEach(([a, b], k) => {
      a = a * r.long + 5
      b = b * r.long - 5
      const n = max(2, round((b - a + 10) / 14))
      for (let i = 0; i < n; i++) {
        const u = a + ((b - a) * i) / (n - 1),
          s = (i + k) & 1 ? 1 : -1,
          p = r.point(u, s * r.half(u), {})
        l.push([u, p.x, p.y + 4.5, p.z])
      }
    })
    lamps.set(r, l)
  }
  return l
}
// The main road goes between two walls of ice as well, where the slabs hang across it: 0..1 how much of them stands beside him
const pass = (c, at) => {
  const s = ((at % c.len) + c.len) % c.len
  let k = 0
  for (const [, a, z] of c.road.data?.cleft?.walls ?? [])
    k += 0.5 * go_(s, a - 4, a + 18) * (1 - go_(s, z - 18, z + 4))
  return min(1, k)
}
export class Rift {
  constructor(rush) {
    this.r = rush
    this.clear()
  }
  clear() {
    this.near = this.wide = this.light = this.soft = this.calm = 0
    this.time = undefined
    this.at = null
    this.lap = 0
    this.heard = true
    this.last = null
  }
  sunk(c, w) {
    return w && c.land && TRENCH.has(w.r.id) ? high(c, w.r, w.u) : 0
  }
  shape(t, p, c, w, race) {
    const dt = clamp(t - (this.last ?? t), 0, 0.1)
    this.last = t
    if (c.id !== 2) {
      this.near = this.wide = this.light = this.soft = this.calm = 0
      return
    }
    const id = w?.r.id,
      u = w ? w.u : 0,
      q = w ? p.side - 1000 * w.r.k : 0,
      x = w ? u / w.r.long : 0,
      h = this.sunk(c, w),
      d = min(1, (1.3 * h) / (h + 4)),
      wide = w ? go_(w.r.half(u), 5.7, 6.6) : 0
    this.near = 0.145 * d * (1 - wide) + (w ? 0 : 0.1 * pass(c, p.s))
    this.wide = 0.125 * d * wide
    const k = id === 'rift' ? reach(u) : 0
    this.light = k ? inside(u, q, race.time) : 0
    this.soft = k
      ? clamp(k - this.light)
      : id === 'hot' || id === 'polish'
        ? (deep(w.r.k, x, q - WHEELS) + deep(w.r.k, x, q + WHEELS)) / 2
        : 0
    // The theme. On the last lap the second groove is where it takes breath, and in the aurora behind it everything is there again. A rescue moves a kart at once, the music takes a second
    const rest =
      id === 'rift'
        ? go_(u, 100, 140) * (1 - go_(u, 400, 450))
        : id === 'groove2'
          ? 0.7 * go_(x, 0.35, 0.75) * (1 - go_(x, 0.9, 1))
          : 0
    this.calm += clamp(rest - this.calm, -dt / 0.9, dt / 0.9)
  }
  update(t, p, race, go) {
    const r = this.r,
      c = race.course
    if (c.id !== 2) return
    const w = r.place.here,
      id = w?.r.id,
      u = w ? w.u : 0,
      now = race.time,
      v = clamp(p.speed / 38, 0, 1.4),
      on = go && p.air <= 0.1 ? 1 : 0
    // The curtain: where it stands is where one hears it from. It is heard from the tunnel already. Inside it is all round him
    let wool = 0,
      tone = 0,
      rate = 1,
      pan = 0,
      up = 1
    const radio = r.hull.tell
    if (id === 'rift' && CURTAIN) {
      const q = p.side - 1000 * w.r.k,
        x = curtain(max(u, CURTAIN.from), now) - q,
        k = max(reach(u), u < CURTAIN.from + 14 ? 0.45 * go_(u, 146, 192) : 0),
        near = 1 / (1 + (max(0, abs(x) - CURTAIN.wide) / 3.5) ** 2),
        i = this.light
      wool = k * (0.1 * near + 0.26 * i)
      tone = k * (0.028 + 0.034 * near + 0.088 * i)
      rate = 0.92 + 0.22 * i
      pan = clamp(x / 6) * 0.8
      if (x < 0) pan = -clamp(-x / 6) * 0.8
      pan *= 1 - i
    } else if (id === 'hot') {
      // up here it is thin, and it flickers
      const k = go_(u, 38, 54) * (1 - go_(u, 203, 220)),
        f = clamp(
          0.5 + 0.5 * sin(now * 5.1) * sin(now * 3.17 + 1) + 0.35 * sin(now * 11.3 + 2) * sin(now * 1.9)
        )
      wool = k * (0.15 + 0.23 * f)
      tone = k * (0.045 + 0.06 * f)
      rate = 1.32
      pan = 0.5 * sin(now * 0.9) * sin(now * 2.3 + 1)
      up = 2
    }
    r.set('wool', 'xWool', t, wool, rate, pan, 0.05, radio, 2)
    r.set('light', 'xTone', t, tone, TONE * up * 2 ** ((r.band.up || 0) / 12), pan * 0.6, 0.09, radio, 2)
    // As the wind on the other maps, but only while the wheels are down: nothing falls from the sky here. Behind another kart there is more of it, not less
    const pace = (max(0, p.speed * (race.pace || 1)) * clamp(race.slow ?? 1)) / 38,
      k = min(2.1, pace)
    r.set(
      'grain',
      'xGrain',
      t,
      r.hull.land
        ? GRAIN * min(0.4, 0.19 * k ** 1.6) * on * (1 + 0.5 * (p.draft || 0)) * (1 - 0.65 * this.light)
        : 0,
      0.66 + 0.38 * k,
      undefined,
      on ? 0.06 : 0.03,
      r.world,
      2
    )
    // Loose frost: it swallows everything, and the motor has to work
    r.set(
      'frostbed',
      'gAsh',
      t,
      go && !(p.air > 0.1) ? 0.42 * v ** 0.8 * on * this.soft * (1 + 0.7 * (p.drift ? 0.6 : 0)) : 0,
      0.5 + 0.45 * v,
      undefined,
      0.05,
      r.world,
      2
    )
    // The lamps go by, and whoever drives on the road above is a rumble in the ice
    let L = null,
      far = 20
    if (id === 'rift')
      for (const l of hung(w.r)) {
        const e = abs(l[0] - u)
        if (e < far) {
          far = e
          L = l
        }
      }
    if (L) {
      const H = r.place.hear(p, L[1], L[2], L[3], 3)
      r.set('lamp', 'xLamp', t, 7.5 * H.v ** 2, 1, H.pan, 0.018, r.world, 1)
    } else if (r.loops.lamp) r.set('lamp', 'xLamp', t, 0)
    let sum = 0,
      top = 0,
      side = 0
    if (id === 'rift' && r.place.roof)
      for (const k of race.cars ?? []) {
        if (k.side > 500 || k.rescue) continue
        const H = r.place.hear(p, k.x, k.y, k.z, 15),
          e = H.v * min(1.2, abs(k.speed) / 38) * (k.air > 0.1 ? 0 : 1)
        if (H.d > 60) continue
        sum += e
        if (e > top) {
          top = e
          side = H.pan
        }
      }
    if (sum > 0.02 || r.loops.above)
      r.set('above', 'fRoar', t, 0.55 * min(1, sum), 0.36, side * 0.5, 0.1, r.world, 1)
    this.fault(t, p, c, race)
  }
  // Ice never slips back: a leader who is knocked over the line backwards and comes again changes nothing. It slips when the first kart passes metre `seen` of the lap; while the player is near it (from, to) it waits for him. Who drives in one of the grooves has his own one, and for him the ice holds still until he is out. When a race begins, or nobody has listened for a while, nothing slips
  fault(t, p, c, race) {
    if (!SLIP) return
    const r = this.r,
      S = SLIP,
      l = c.len,
      now = race.time
    let lead = p.s
    for (const k of race.cars ?? []) lead = max(lead, k.s)
    const me = ((p.s % l) + l) % l,
      own = /^groove(\d)/.exec(r.place.here?.r.id),
      want = own ? +own[1] : clamp(floor((lead - (me > S.from && me < S.to ? 0 : S.seen)) / l), 0, 2)
    if (this.time === undefined || now < this.time || now - this.time > 0.5) {
      this.lap = want
      this.at = null
    } else if (want > this.lap) {
      this.lap = want
      this.at = now
      this.heard = false
    }
    this.time = now
    const e = this.at === null ? 99 : now - this.at
    if (e > 9.5) {
      if (r.loops.patter) r.set('patter', 'gGravel', t, 0)
      return
    }
    const X = 25,
      b = c.at(S.at + S.lean * X, X),
      d = hypot(c.dx(b.x - p.x), b.z - p.z)
    // Through the ice and the wheels: who is in the air hears nothing, who comes down in the middle of it the rest
    if (!this.heard && e >= d / ICE && !(p.air > 0.1)) {
      this.heard = true
      const a = e - d / ICE
      if (a < 1)
        r.shot('xSlip', 0.75 / (1 + (d / 230) ** 2), { from: a > 0.05 ? a : 0, rank: 3, bus: r.hits })
    }
    // Without air every grain flies its own arc, and at 1.4 m/s2 that takes its time
    r.set(
      'patter',
      'gGravel',
      t,
      p.air > 0.1 ? 0 : (0.46 / (1 + (d / 42) ** 2)) * go_(e, 1.1, 2.6) * (1 - go_(e, 6, 9)),
      1.5,
      undefined,
      0.08,
      r.world,
      1
    )
  }
}
