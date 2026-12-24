// Where one is, for the ear: under a roof or in the open, and what a place sounds of by itself. Going in and coming out is half of it
//   places(tools)                    the sounds, for the bank
//   const q=new Place(rush); q.update(t,p,race,go)
//   q.here {r,u}                     the way he is on and his metre of it, null on the main road.   q.out 0..1 how open to the sky it is.   q.hall 0..1 how wide the room is
//   q.to(k)                          0..1 how much of kart k comes through the rock
//   q.through(p,x,z,full,clear)      something big breaks at x,z: how strong, how late and how dull it gets here through the ground. q.deep: the way into it
// Rooms need no list: a way that says roofed(u) is a room, ceil(u) says how high it is. Below 12 m, or without a number, a bore, short and hard, above it a hall.
// Everything goes by race.time and the place of the kart, nothing by the picture. In sulphur dioxide at 130 degrees sound runs 255 m/s, not 343: Io's echoes come late
import { surge, fall, CAVES } from './clocks.js'
import { pressure } from './hull.js'
const PI = Math.PI,
  TAU = 2 * PI,
  { sin, cos, exp, abs, min, max, sqrt, tanh, hypot, SQRT2 } = Math,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  go = (x, a, b) => {
    const t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  }
export function places({ once, loop, dull, low, band, noise, crack, embers, SR }) {
  // Echoes. Bore: walls 4 m to both sides, 7 m over him: a hard flutter from side to side, gone after half a second
  once(
    'iBore',
    0.55,
    () => {
      const a = low(0.45),
        hits = [
          [0.016, 0.9, 1],
          [0.029, 0.55, 0],
          [0.032, 0.62, -1],
          [0.047, 0.5, 1],
          [0.058, 0.36, 0],
          [0.063, 0.42, -1],
          [0.079, 0.3, 1],
          [0.095, 0.24, -1],
        ]
      let side = 0
      return (t) => {
        let y = 0
        for (const [s, v] of hits) {
          const u = t - s
          if (u >= 0 && u < 0.0011) y += v * (1 - u / 0.0011)
        }
        return 1.0 * y + 0.3 * a(noise()) * exp(-11 * t) * min(1, t / 0.012)
      }
    },
    1
  )
  // Hall: 42 m to the far wall. First nothing, then the near rock, a third of a second later the whole wall, and it gets darker the longer it hangs
  once(
    'iHall',
    1.15,
    () => {
      let y = 0,
        z = 0
      return (t) => {
        const k = 0.05 + 0.42 * exp(-2.6 * t)
        y += (noise() - y) * k
        z += (y - z) * min(1, k * 2.2)
        const e =
          t < 0.05 ? 0 : min(1, (t - 0.05) / 0.06) * exp(-2.35 * t) + 0.9 * exp(-(((t - 0.31) / 0.035) ** 2))
        return z * e * (1 + 0.5 * k) * min(1, (1.15 - t) / 0.29)
      }
    },
    1
  )
  // The volcano: far down it roars without end, and every now and then it throws something up
  loop(
    'pVolcano',
    5,
    () => {
      const a = dull(0.018),
        b = band(0.7),
        c = band(1.1),
        e = embers(0.002, 0.95),
        g = low(0.0005),
        blow = [
          [0.2, 1],
          [1.15, 0.55],
          [1.9, 0.85],
          [2.75, 0.5],
          [3.3, 1.1],
          [4.3, 0.7],
        ]
      return (t) => {
        let k = 0
        for (const [s, v] of blow) {
          const u = t - s
          if (u > 0) k += v * min(1, u * 16) * exp(-3.4 * u)
        }
        return tanh(
          3.6 * a(noise()) * (0.62 + 0.75 * k + 14 * g(noise())) +
            1.15 * b(noise(), 230 + 190 * k) * (0.4 + k) +
            0.5 * c(noise(), 880) * (0.12 + k) +
            0.55 * e(k)
        )
      }
    },
    1
  )
  // The mouth breathes: warm gas out of a hall behind a pipe of eight metres
  loop(
    'pDraught',
    3.6,
    () => {
      const a = band(8),
        d = band(8),
        b = band(7),
        c = band(0.8),
        g = low(0.0007)
      return (t) => {
        const s = 0.7 + 0.22 * sin((TAU * t) / 3.6) + 0.14 * sin(((TAU * t) / 3.6) * 3 + 1) + 9 * g(noise())
        return tanh(
          (1.0 * a(noise(), 104) + 1.15 * d(noise(), 208) + 0.62 * b(noise(), 313) + 0.42 * c(noise(), 520)) *
            s
        )
      }
    },
    1
  )
  // The lake. Bubbles as wide as a kart push up through something thicker than honey: they swell, tear, and the skin claps shut. Small ones in between
  const big = [],
    small = []
  let ear = 0
  for (let t = 0.15; t < 5.1; t += 0.34 + 0.34 * abs(noise()))
    big.push([t, 46 + 44 * abs(noise()), 0.55 + 0.45 * abs(noise()), 0.4 * noise()])
  for (let t = 0.05; t < 5.2; t += 0.05 + 0.16 * abs(noise()))
    small.push([t, 170 + 260 * abs(noise()) ** 1.5, 0.16 + 0.3 * abs(noise()), 0.8 * noise()])
  loop(
    'pLake',
    5.2,
    () => {
      const a = dull(0.022),
        b = band(1.4),
        e = embers(0.0012, 0.94),
        q = ear++ % 2 ? 1 : -1
      return (t) => {
        let y = 0
        for (const [s, f, V, p] of big) {
          const u = t - s,
            v = V * (1 + q * p)
          if (u > 0 && u < 0.7) {
            const h = TAU * (f * u + f * 1.5 * u * u)
            y +=
              v *
              (0.55 * sin(h) + 0.34 * sin(2 * h + 0.5) + 0.3 * sin(4 * h + 1)) *
              sin(PI * min(1, u / 0.3)) ** 2
            const w = u - 0.27
            if (w > 0)
              y +=
                v *
                (1.7 * b(noise(), 470) * exp(-24 * w) +
                  0.55 * sin(TAU * (236 * w + 0.7 * (1 - exp(-40 * w)))) * exp(-22 * w))
          }
        }
        for (const [s, f, V, p] of small) {
          const u = t - s,
            v = V * (1 + q * p)
          if (u > 0 && u < 0.13)
            y += v * sin(TAU * (f * u + f * 2.4 * u * u)) * exp(-24 * u) * min(1, u * 220)
        }
        return tanh(1.0 * y + 1.1 * a(noise()) + 0.4 * e())
      }
    },
    1
  )
  // Lava that runs in a gutter: thick, so every gurgle takes its time, and flakes of glass on it that tick
  loop('pRun', 2.8, () => {
    const a = band(1.1),
      b = dull(0.06),
      g = low(0.0012),
      e = embers(0.0016, 0.86),
      v = Array.from({ length: 9 }, () => ({ t: 9, f: 1, a: 0, d: 20 }))
    let k = 0
    return (t) => {
      if (noise() * 0.5 + 0.5 < 24 / SR) {
        const q = v[(k = (k + 1) % 9)]
        q.t = 0
        q.f = 150 + 470 * abs(noise()) ** 1.4
        q.a = 0.35 + 0.65 * abs(noise())
        q.d = 13 + 20 * abs(noise())
      }
      let y = 0
      for (const q of v)
        if (q.t < 0.3) {
          y += q.a * sin(TAU * (q.f * q.t + q.f * 1.1 * q.t * q.t)) * exp(-q.d * q.t) * min(1, q.t * 130)
          q.t += 1 / SR
        }
      return tanh(0.66 * y + 0.55 * a(noise(), 540) * (0.6 + 11 * g(noise())) + 1.5 * b(noise()) + 0.42 * e())
    }
  })
  // A tongue of lava has come down on the rock: a deep blow, the crust cracks, it spits
  once(
    'pShut',
    1.3,
    () => {
      const c = band(2.2),
        l = low(0.4)
      return (t) => {
        let y =
          1.35 * sin(TAU * (49 * t + 1.3 * (1 - exp(-26 * t)))) * exp(-6.5 * t) * min(1, t * 400) +
          0.9 * crack(t, 90)
        for (const [s, v, f] of [
          [0.05, 0.6, 900],
          [0.13, 0.8, 620],
          [0.24, 0.5, 1150],
          [0.41, 0.4, 800],
        ]) {
          const w = t - s
          if (w > 0 && w < 0.12) y += v * (0.9 * c(noise(), f) * exp(-48 * w) + 0.6 * crack(w, 190))
        }
        for (const s of [0.02, 0.19, 0.36, 0.6]) {
          const w = t - s
          if (w > 0 && w < 0.4) {
            const h = noise()
            y += 0.42 * (h - l(h)) * exp(-11 * w) * min(1, w * 90)
          }
        }
        return tanh(y)
      }
    },
    1
  )
}
// Io's volcano (routes/world0/SOUND.md). Where things are is read from cave.js, so that it is always where one sees it; and so is the lava over its mouth: fall(race time) there says how much is shut, 0..1
const GROUND = 3000 // m/s of a blow in ice or rock
const BREATH = 0.36,
  STEP = 0.03 // how fast it has to move (a second) to count as moving
// The places of a cave: metres of its way, and rounds [x, height, z, radius] on the map. Null where this build has no such hall
function volcano(c) {
  const S = CAVES.tube,
    list = c.road.routes?.list ?? [],
    T = list.find((r) => r.id === 'tube')
  if (!S?.hall || S.map !== c.id || !T || !T.roofed((S.hall.u0 + S.hall.u1) / 2)) return null
  const h = S.hall,
    [a, b] = S.run ?? [1, 0],
    lake = [[h.x, S.lake, h.z, h.r]],
    bed = S.raft && list.find((r) => r.id === S.raft.bed)
  if (bed)
    for (let u = 6; u < S.raft.shore; u += 12) {
      const p = bed.point(u, 0, {})
      lake.push([p.x, S.lake, p.z, bed.wide(u, 1)])
    } // the lake reaches into the bay where the leap ends
  return {
    T,
    mouth: T.point(S.mouth, 0, {}),
    crater: [S.cone[0], 48, S.cone[1]],
    lake,
    gutter: [a, a + 12, b - 10, b],
    side: S.run?.[2] ?? 1,
    sky: S.sky ?? [],
  }
}
export class Place {
  constructor(rush) {
    const r = (this.r = rush),
      c = (this.c = rush.ctx),
      gain = (to, v = 1) => {
        const g = c.createGain()
        g.gain.value = v
        g.connect(to)
        return g
      }
    // far: what sounds outside. Rock lets little of it through, and only the deep part
    this.lid = c.createBiquadFilter()
    this.lid.type = 'lowpass'
    this.lid.Q.value = 0.3
    this.lid.frequency.value = 16000
    this.far = gain(this.lid)
    this.lid.connect(r.dip)
    this.spots = gain(r.world)
    this.rooms = null
    this.clear()
  }
  clear() {
    this.empty()
    this.here = null
    this.out = 1
    this.hall = 0
    this.breeze = 1
    this.roof = false
    this.wet = 0
    this.runs = false
    this.opens = false
    this.since = 0
    this.last = -9
  }
  // The echo stands ready before the start. Two rooms, each an answer of its own; only plugged in while it is heard. A weak device gets the two taps of audio.js instead
  // Without air only what is in the ice comes back, the kart and its wheels; what he hears in his helmet does not. Two short rooms, light enough for a phone
  build(ice) {
    const c = this.c,
      S = this.r.s.samples,
      R = this.r,
      want = ice
        ? [
            ['near', 'xNear'],
            ['wide', 'xWide'],
          ]
        : [
            ['bore', 'iBore'],
            ['hall', 'iHall'],
          ]
    if (this.rooms?.[want[0][0]] || want.some(([, n]) => !S[n]) || !c.createConvolver) return
    // At the rate of the device, and of one strength: what comes back is as strong as what goes in
    const fit = (b) => {
      const n = Math.round(b.duration * c.sampleRate),
        o = c.createBuffer(b.numberOfChannels, n, c.sampleRate),
        k = b.sampleRate / c.sampleRate
      for (let q = 0; q < b.numberOfChannels; q++) {
        const a = b.getChannelData(q),
          d = o.getChannelData(q)
        for (let i = 0; i < n; i++) {
          const x = i * k,
            j = x | 0
          d[i] = a[j] + ((a[j + 1] || 0) - a[j]) * (x - j)
        }
        let e = 0
        for (let i = 0; i < n; i++) e += d[i] * d[i]
        e = 1 / sqrt(e || 1)
        for (let i = 0; i < n; i++) d[i] *= e
      }
      return o
    }
    const first = !this.rooms,
      feed = (this.feed ??= c.createGain()),
      wet = (this.home ??= c.createGain())
    this.wet = wet
    if (first) wet.connect(R.dip)
    this.rooms ??= {}
    for (const [k, n] of want) {
      const v = c.createConvolver(),
        g = c.createGain()
      v.normalize = false
      v.buffer = fit(S[n])
      g.gain.value = 0
      feed.connect(g)
      v.connect(wet)
      this.rooms[k] = { v, g, on: false, off: 0 }
    }
    if (first) {
      for (const n of [R.s.chassis, R.world]) n.connect(feed)
      this.loose = [R.hits, R.s.mix.fx].map((n) => {
        const g = c.createGain()
        g.gain.value = ice ? 0 : 1
        n.connect(g)
        g.connect(feed)
        return g
      })
    }
  }
  // Nobody drives any more, or somewhere else: no room answers, not even the clicks of the menu
  empty() {
    for (const k in this.rooms ?? {}) this.room(k, 0, this.r.ctx.currentTime)
  }
  room(k, level, t) {
    const q = this.rooms?.[k]
    if (!q) return
    if (level > 0.002) {
      if (!q.on) {
        q.g.connect(q.v)
        q.on = true
      }
      q.off = 0
      q.g.gain.setTargetAtTime(level, t, 0.06)
    } else if (q.on) {
      if (!q.off) {
        q.off = t
        q.g.gain.setTargetAtTime(0, t, 0.05)
      } else if (t - q.off > 3) {
        q.g.disconnect(q.v)
        q.on = false
      }
    }
  }
  // The way under a kart
  way(c, k) {
    if (!(k.side > 500)) return null
    const r = c.road.routes?.strip(k.side)
    return r ? { r, u: clamp(r.metre(k.s), 0, r.long) } : null
  }
  // A roof one hears: rock or a house. Where there is no air, the town overhead is none
  covered(w) {
    return !!w && w.r.roofed(w.u) && !w.r.d.under && !w.r.d.deep && pressure(w.r, w.u) > 0.02
  }
  // How much of another kart gets here: little through rock, nothing where one of the two has no air
  to(k) {
    const c = this.r.race.course
    if (this.r.hull.land) return this.r.hull.carries(k)
    if (!c.road.routes) return 1
    const w = this.way(c, k)
    return (this.covered(w) === this.roof ? 1 : 0.1) * (w ? pressure(w.r, w.u) : 1) * this.r.hull.v
  }
  // Is he up at the ceiling? Then it is rock he hits and not a rail
  head(p) {
    const w = this.here
    return !!w && this.covered(w) && p.air > 0.1 && p.y - w.r.point(w.u, 0, {}).y > 2
  }
  update(t, p, race, go_) {
    const R = this.r,
      c = race.course,
      dt = clamp(t - (this.at ?? t), 0, 0.1)
    this.at = t
    if (this.course !== c) {
      this.course = c
      const list = c.road.routes?.list ?? []
      this.any = list.some((r) => r.roof?.length)
      this.cave = volcano(c)
      this.tube = this.cave?.T ?? null
      this.frozen = c.id === 2 && list.length > 0
      for (const g of this.loose ?? []) g.gain.setTargetAtTime(this.frozen ? 0 : 1, t, 0.05)
      if (this.frozen) {
        this.room('bore', 0, t)
        this.room('hall', 0, t)
      } else {
        this.room('near', 0, t)
        this.room('wide', 0, t)
      }
    }
    if (this.any && (!R.weak || this.frozen)) this.build(this.frozen)
    const w = (this.here = this.way(c, p)),
      roof = (this.roof = this.covered(w)),
      high = roof ? (w.r.ceil?.(w.u) ?? 0) : 0,
      wide = high > 12 && high < 1e3 ? 1 : 0,
      k = 1 - exp(-dt / 0.09)
    let out = roof ? 0 : 1
    if (roof && this.cave)
      for (const [x, z, r] of this.cave.sky) out = max(out, 0.6 * (1 - hypot(p.x - x, p.z - z) / (r + 3.5))) // the hole in the roof
    this.out += (out - this.out) * k
    this.hall += (wide - this.hall) * k
    const inside = 1 - this.out,
      ice = R.rift
    ice.shape(t, p, c, w, race)
    this.breeze = 1 - 0.45 * (roof ? 1 : 0)
    // Under water the ceiling is far away. Only where such a way is hardly wider than a kart, rock answers from both sides
    const slit = w?.r.d.under ? 1 - go(w.r.half(w.u), 1.8, 4.2) : 0
    if (this.frozen) {
      if (this.any) {
        this.room('near', roof ? 0.16 : ice.near, t)
        this.room('wide', roof ? 0 : ice.wide, t)
      }
    } else if (this.any) {
      const fly = p.air > 0.1 ? 1.25 : 1,
        air = w ? pressure(w.r, w.u) : 1
      this.room('bore', roof && !wide ? 0.135 * air : 0.12 * slit, t)
      this.room('hall', roof ? (wide ? 0.135 * fly : 0.035) : 0, t)
      if (!this.rooms?.bore) R.s.send.gain.setTargetAtTime(roof ? (wide ? 0.42 : 0.55) : 0.45 * slit, t, 0.05)
    }
    const o = this.out
    this.far.gain.setTargetAtTime(0.16 + 0.84 * o, t, 0.05)
    this.lid.frequency.setTargetAtTime(260 + 15000 * o * o, t, 0.05)
    if (this.tube) this.io(t, p, race, inside)
  }
  // Loudness and side of a point: near is how far off it is half as loud
  // The ground carries it: 3 km/s in ice, not much more in rock, so it is a tenth of a second late at most. As strong as the way is short (1/distance; full: metres up to which nothing is missing),
  // and the longer the way the duller, because what is high dies first (clear: hertz times metres that are left). Near by a crack and a blow, far away a rumble
  // What stands in the middle of the picture is as loud as without the panner, hence SQRT2. Two of them at once are always the same thing at the same place, so one way in is enough
  through(p, x, z, full, clear) {
    const c = this.c,
      R = this.r,
      t = c.currentTime,
      q = this.hear(p, x, p.y, z, full),
      land = R.hull.land
    if (!this.deep) {
      this.deep = c.createGain()
      this.dull = c.createBiquadFilter()
      this.dull.type = 'lowpass'
      this.dull.Q.value = 0.3
      this.from = c.createStereoPanner()
      this.deep.connect(this.dull)
      this.dull.connect(this.from)
    }
    if (this.into !== land) {
      this.into = land
      this.from.disconnect()
      this.from.connect(land ? R.world : R.s.mix.fx)
    }
    q.k = min(1, full / max(1, q.d))
    q.lag = q.d / GROUND
    this.deep.gain.setValueAtTime(q.k * SQRT2, t)
    this.dull.frequency.setValueAtTime(clamp(clear / max(1, q.d), 180, 20000), t)
    this.from.pan.setValueAtTime(q.pan * 0.6 * clamp(q.d / 60), t)
    q.node = this.deep
    return q
  }
  hear(p, x, y, z, near) {
    const c = this.r.race.course,
      dx = c.dx(x - p.x),
      dz = z - p.z,
      d = hypot(dx, y - p.y, dz)
    return {
      d,
      v: 1 / (1 + (d / near) ** 2),
      pan: clamp((dx * cos(p.heading) + dz * sin(p.heading)) / (d + near * 0.5), -1, 1),
    }
  }
  io(t, p, race, inside) {
    const R = this.r,
      T = this.tube,
      C = this.cave,
      now = race.time,
      w = this.here,
      shut = fall(now, race.course),
      pace = (fall(now + 0.05, race.course) - fall(now - 0.05, race.course)) / 0.1,
      [a, b, e] = C.crater,
      V = this.hear(p, a, b, e, 170),
      force = sqrt(surge(race.time))
    R.set('volcano', 'pVolcano', t, 0.5 * force * V.v, 0.86 + 0.14 * force, V.pan * 0.7, 0.09, this.far, 1)
    const m = C.mouth,
      M = this.hear(p, m.x, m.y + 3, m.z, 17)
    // Open it breathes, shut it runs down over the mouth
    R.set(
      'draught',
      'pDraught',
      t,
      M.d < 95 ? BREATH * (1 - shut) * M.v * go(95 - M.d, 0, 40) : 0,
      1,
      M.pan * 0.7,
      0.07,
      this.spots,
      1
    )
    R.set('overmouth', 'pRun', t, M.d < 80 ? 0.42 * shut * M.v : 0, 0.62, M.pan * 0.7, 0.07, this.spots, 1)
    // It closes in steps, and as fast as it comes one hears it. Each step ends on the rock with a blow, the last one with the deepest. Heard from the main road: too late, stay out
    const v = (0.62 / (1 + (M.d / 42) ** 2)) * go(130 - M.d, 0, 50),
      runs = pace > STEP
    R.set(
      'pours',
      'pLake',
      t,
      M.d < 130 ? v * min(1.1, 1.5 * sqrt(max(0, pace))) : 0,
      1.25 + 0.5 * min(1, pace),
      M.pan * 0.6,
      0.09,
      this.spots,
      2
    )
    if (runs && !this.runs) this.since = shut
    else if (!runs && this.runs && shut > 0.05 && now - this.last < 0.3) {
      const last = shut > 0.97,
        k = last ? 1 : 0.35 + 0.8 * (shut - this.since)
      R.shot('pShut', max(0.005, v) * k, {
        rate: last ? 0.92 : 1.25,
        rank: 2,
        pan: M.pan * 0.6,
        bus: this.spots,
      })
    }
    if (pace < -STEP && !this.opens && shut > 0.5 && M.v > 0.12)
      R.shot('cStone', 0.4 * M.v, { rate: 0.66, rank: 1, pan: M.pan * 0.6, bus: this.spots })
    this.runs = runs
    this.opens = pace < -STEP
    this.last = now
    // The lake below, from the first metre of the bore on; loudest down on it
    let far = 1e9,
      X = 0,
      Y = 0,
      Z = 0
    for (const q of C.lake) {
      const f = max(0, hypot(p.x - q[0], p.z - q[2]) - q[3])
      if (f < far) (([X, Y, Z] = q), (far = f))
    }
    const L = 1 / (1 + (far / 16) ** 2 + ((p.y - Y) / 17) ** 2),
      lp = this.hear(p, X, Y, Z, 20).pan
    R.set('lake', 'pLake', t, this.roof ? 0.34 * L : 0, 1, lp * 0.45, 0.1, this.spots, 1)
    // The gutter beside the lane
    const g = w && w.r === T ? w.u : w ? T.metre(p.s) : 0,
      k = this.roof && g ? go(g, C.gutter[0], C.gutter[1]) * (1 - go(g, C.gutter[2], C.gutter[3])) : 0
    if (k > 0) {
      const n = T.point(g, C.side * (T.half(g) + 1.4), (this.n ??= {})),
        G = this.hear(p, n.x, n.y, n.z, 6)
      R.set('gutter', 'pRun', t, 0.22 * k * G.v, 1, G.pan, 0.05, this.spots, 1)
    } else if (R.loops.gutter) R.set('gutter', 'pRun', t, 0)
  }
}
