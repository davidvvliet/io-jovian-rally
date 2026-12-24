// Speed, boost and slide for the ear, and who may be loud when. Sits on top of audio.js. Every sound is worked out here, nothing is recorded.
//   brew(samples,queue,ctx)                puts these sounds into the bank of audio.js
//   const r=new Rush(sound)                once the graph of audio.js stands. Puts a limiter behind everything and a lid over the music
//   r.fx(name,strength,kart,label)         true if the cue is ours
//   r.update(t,race,rolling)               every picture, race null outside a race
// It reads the race and never writes to it, and its dice are its own: the same race stays the same race with and without sound.
// May be there or not: race.pace (clock of the class, 1 to 1.45), race.slow (slow motion, 1 is normal), course.near [{s,x,h}] (more things to whoosh past)
import { angle } from './course.js'
import { kartOf, player } from './karts.js'
import { Motor, VOICES, cast, revs, HIGH } from './motor.js'
import { Geiger, crackle } from './geiger.js'
import { Band, strings } from './band.js'
import { Cues, objects } from './cues.js'
import { Town, town } from './town.js'
import { Ground, ground } from './ground.js'
import { Place, places } from './place.js'
import { Hull, steel } from './hull.js'
import { Rain, shower } from './rain.js'
import { Sea, deep as sea } from './sea.js'
import { Moon, motor as rail } from './moon.js'
import { Rift, glow } from './rift.js'
const SR = 44100,
  PI = Math.PI,
  TAU = 2 * PI,
  { sin, cos, exp, abs, min, max, tanh, hypot, sqrt, sign, round } = Math,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  near = (d, l) => d - l * round(d / l)

// Sounds that only some maps need: they are baked when such a map is on show and dropped when another one is. What is not in this list is there on every map
const HOME = {
  0: 'bRock bChug gAsh gSlag gSkin gSmooth gCrust gSear gSand gGravel gPour pVolcano pDraught pLake pRun pShut',
  1: 'bStep bReese eSea eStream eBub eSmoke eSing eGroan eSplash eSpout eGasp eFall eOpen eCalve fRoar fRattle gPour',
  2: 'bFunk gAsh gGravel gCrust oGrate fRoar fRattle xWool xTone xLamp xSlip xGrain xNear xWide gPour',
  3: 'bRock gSand gGravel oGrate eFall jRail fRoar fRattle',
  4: 'bFunk bReese',
  5: 'bTribe bChug',
  6: 'bStep bReese',
  118: 'bBrush bUpright bTap bVibes bThere tTrain tSpray tFount tGong tCrick tRadio wRain wGlass wRoof wTyre wCreek wDoor wHome wHum oJoint oSill oDeck oGrate gLawn gFord gGravel gSand gPlank gMud',
}
const homes = new Map()
for (const id in HOME) for (const n of HOME[id].split(' ')) homes.set(n, (homes.get(n) || new Set()).add(+id))

// samples.need(id): the sounds of this map, please. main.js says it as soon as the map is on show, rush.js when a race begins
export function brew(samples, queue, ctx) {
  // Every row of jobs has dice of its own, so a sound is the same whatever was baked before it. first: engines, tyres, blows. front: what the map needs. rest: everything else
  const row = (seed) => ({ seed, jobs: [] }),
    first = row(90210),
    rest = row(4711),
    lots = new Map()
  let seed = 0,
    into = first,
    front = [],
    map = null,
    busy = false
  const noise = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 2147483648 - 1
    },
    within = (q, f) => {
      const s = seed,
        was = into
      seed = q.seed
      into = q
      try {
        f()
      } finally {
        q.seed = seed
        seed = s
        into = was
      }
    }
  const add = (job) => into.jobs.push(job),
    early = (f) => within(first, f),
    lot = (name, make) => {
      if (homes.has(name)) lots.set(name, make)
      else make()
    },
    wanted = (name) => !homes.has(name) || map === 'all' || homes.get(name).has(map)
  // What has nothing above 5 kHz is kept at half the rate: half the memory
  const half = (d) => {
    const n = d.length >> 1,
      o = new Float32Array(n)
    for (let i = 0; i < n; i++)
      o[i] = 0.25 * d[(2 * i - 1 + d.length) % d.length] + 0.5 * d[2 * i] + 0.25 * d[2 * i + 1]
    return o
  }
  const put = (name, parts, rate = SR) => {
    if (!wanted(name)) return
    if (DARK.has(name)) {
      parts = parts.map(half)
      rate /= 2
    }
    const n = parts[0].length,
      b = ctx
        ? ctx.createBuffer(parts.length, n, rate)
        : new AudioBuffer({ length: n, sampleRate: rate, numberOfChannels: parts.length })
    parts.forEach((d, i) => b.getChannelData(i).set(d))
    samples[name] = b
  }
  // Baked in slices of 4 ms beside the game, in pieces a slow phone manages between two pictures. The room for a sound is taken when it is its turn, not before. Whoever starts at once does not wait: a sound that is not ready yet is left out. Without a browser: at once
  const PIECE = 3000
  // make() gives a function of time. wide: made twice, so left and right are not the same air
  const fill = (n, make, wide, done) => {
    const parts = []
    for (let k = 0; k < (wide ? 2 : 1); k++) {
      let d, f
      for (let a = 0; a < n; a += PIECE)
        add(() => {
          if (!d) {
            parts.push((d = new Float32Array(n)))
            f = make()
          }
          for (let i = a; i < min(n, a + PIECE); i++) d[i] = f(i / SR)
        })
    }
    add(() => done(parts))
  }
  const once = (name, len, make, wide) =>
    lot(name, () => {
      const n = round(len * SR)
      fill(n, make, wide, (parts) => {
        for (const d of parts) for (let i = n - 400; i < n; i++) d[i] *= (n - i) / 400
        put(name, parts)
      })
    })
  // The end is faded into the beginning. tone: what is the same in both adds up twice, so it is faded more
  const loop = (name, len, make, wide, tone) =>
    lot(name, () => {
      const n = round(len * SR),
        e = round(0.12 * SR)
      fill(n + e, make, wide, (parts) =>
        put(
          name,
          parts.map((d) => {
            for (let i = 0; i < e; i++) {
              const u = i / e,
                k = tone ? 1 : 0.5
              d[i] = d[i] * u ** k + d[n + i] * (1 - u) ** k
            }
            return d.subarray(0, n)
          })
        )
      )
    })
  const low = (k) => {
      let y = 0
      return (x) => (y += (x - y) * k)
    },
    dull = (k) => {
      const a = low(k),
        b = low(k)
      return (x) => b(a(x))
    }
  const band = (q) => {
    let l = 0,
      b = 0
    return (x, f) => {
      const w = 2 * sin((PI * min(f, 7000)) / SR)
      l += w * b
      b += w * (x - l - b / q)
      return b
    }
  }
  const crack = (t, d) => (t < 0 ? 0 : noise() * exp(-d * t))
  const embers = (rate, fall) => {
    let c = 0
    return (v = 1) => {
      if (noise() > 1 - rate) c = (noise() > 0 ? 1 : -1) * (0.35 + 0.65 * abs(noise())) * v
      c *= fall
      return c
    }
  }
  const bell = (list) => (t) => {
    if (t < 0) return 0
    let y = 0
    for (const [f, a, d] of list) y += a * sin(TAU * f * t) * exp(-d * t)
    return y
  }

  // The blow in the chest: it falls from 180 to 46 Hz. The knock above it is what a small loudspeaker can still say
  once('rBoom', 0.85, () => {
    const g = dull(0.13)
    return (t) =>
      tanh(
        2.2 * sin(TAU * (46 * t + 4.6 * (1 - exp(-30 * t)))) * exp(-5.2 * t) +
          0.75 * sin(TAU * (122 * t + 1.3 * (1 - exp(-60 * t)))) * exp(-15 * t) +
          2.0 * g(noise()) * exp(-13 * t) +
          0.8 * crack(t, 240)
      )
  })
  // The burst: everything catches fire at once
  once(
    'rIgnite',
    0.95,
    () => {
      const a = band(1.1),
        b = dull(0.1),
        e = embers(0.02, 0.86)
      return (t) =>
        tanh(
          1.5 * a(noise(), 420 + 3300 * exp(-8 * t)) * min(1, t * 160) * exp(-5.6 * t) +
            2.1 * b(noise()) * exp(-3.6 * t) +
            0.55 * e(exp(-4 * t)) +
            0.5 * crack(t, 60)
        )
    },
    1
  )
  // Held breath: air is drawn in, and stops
  once(
    'rSuck',
    0.07,
    () => {
      const a = band(1.4)
      return (t) => {
        const u = t / 0.07
        return tanh(2.4 * a(noise(), 500 + 3600 * u * u) * u ** 2.4)
      }
    },
    1
  )
  // The tail while it burns
  loop(
    'rBurn',
    1.8,
    () => {
      const a = dull(0.04),
        b = band(1.2),
        c = band(2),
        e = embers(0.01, 0.88),
        g = low(0.0012)
      return (t) => {
        const f = 0.85 + 14 * g(noise()) + 0.12 * sin(TAU * 10 * t)
        return tanh(
          1.35 * (4.2 * a(noise()) * f + 0.7 * b(noise(), 430) * f + 0.26 * c(noise(), 1500) + 0.55 * e())
        )
      }
    },
    1
  )
  // It goes out: unburnt gas pops in the pipes
  once('rOut', 0.62, () => {
    const a = band(1.1),
      list = [
        [0.012, 1],
        [0.085, 0.62],
        [0.17, 0.8],
        [0.235, 0.42],
        [0.37, 0.34],
      ]
    return (t) => {
      let y = 0.9 * a(noise(), 1500 * exp(-7 * t) + 170) * exp(-6 * t)
      for (const [s, v] of list) {
        const u = t - s
        if (u > 0 && u < 0.12)
          y +=
            v *
            (1.1 * sin(TAU * (92 * u + 0.5 * (1 - exp(-70 * u)))) * exp(-36 * u) +
              0.8 * noise() * exp(-75 * u))
      }
      return tanh(1.4 * y)
    }
  })
  // Wind round the helmet, low and high
  loop(
    'rWind',
    2.4,
    () => {
      const a = dull(0.03),
        b = band(0.8),
        p = TAU * abs(noise())
      return (t) => {
        const g = 1 + 0.22 * sin(((TAU * t) / 2.4) * 2 + p) + 0.16 * sin(((TAU * t) / 2.4) * 5 + 2 * p)
        return tanh(
          1.25 * (3.6 * a(noise()) * g + 0.55 * b(noise(), 520 + 170 * sin(((TAU * t) / 2.4) * 3 + p)) * g)
        )
      }
    },
    1
  )
  loop(
    'rHiss',
    1.6,
    () => {
      const a = low(0.3),
        b = low(0.55)
      return (t) => {
        const n = b(noise())
        return 0.95 * (n - a(n))
      }
    },
    1
  )
  // Something goes by. The loudest moment lies at PEAK[name], and there the pitch falls
  const pass = (name, len, at, hi, lo, q, up, down, deep) =>
    once(name, len, () => {
      const a = band(q),
        b = dull(0.05)
      return (t) => {
        const e = t < at ? (t / at) ** up : exp(-down * (t - at)),
          f = lo + (hi - lo) / (1 + exp(((t - at) * 4.5) / at))
        return tanh(
          1.9 * a(noise(), f) * e +
            deep * 3 * b(noise()) * e +
            deep * 0.45 * sin(TAU * (58 * t + 0.6 * (1 - exp(-t * 9)))) * e
        )
      }
    })
  pass('rPost', 0.22, PEAK.rPost, 2900, 620, 1.2, 2.2, 24, 0.15)
  pass('rWhoosh', 0.75, PEAK.rWhoosh, 1500, 330, 1.1, 2.4, 7, 0.55)
  pass('rGate', 1.1, PEAK.rGate, 760, 170, 0.9, 2.2, 4.6, 1.1)
  // The gearbox, and a shot in the pipe
  once('rGear', 0.14, () => {
    const b = band(2)
    return (t) =>
      tanh(
        1.5 *
          (sin(TAU * (74 * t + 0.5 * (1 - exp(-80 * t)))) * exp(-34 * t) +
            0.5 * b(noise(), 1900) * exp(-60 * t) +
            0.5 * crack(t, 300) +
            0.4 * crack(t - 0.021, 260))
      )
  })
  once('rPop', 0.13, () => {
    const b = band(1.3)
    return (t) =>
      tanh(
        2 *
          (sin(TAU * (105 * t + 0.8 * (1 - exp(-70 * t)))) * exp(-38 * t) +
            1.1 * b(noise(), 900) * exp(-52 * t) +
            0.5 * crack(t, 150))
      )
  })
  // Tyres. Rubber that sticks and slips; the beginning of a slide
  loop(
    'rSkid',
    1.4,
    () => {
      const g = low(0.0016),
        m = low(0.01),
        b = band(3)
      let p = 0
      return (t) => {
        p += (TAU * 655 * (1 + 1.6 * g(noise()) + 0.01 * sin(TAU * 20 * t))) / SR
        const a = clamp(0.62 + 3.6 * m(noise()), 0, 1.3)
        return tanh(
          0.9 * (sin(p) + 0.62 * sin(2 * p + 0.4) + 0.4 * sin(3 * p) + 0.16 * sin(5 * p)) * a +
            1.0 * b(noise(), 1450) * (1.3 - a)
        )
      }
    },
    0,
    1
  )
  once('rChirp', 0.26, () => {
    const b = band(2.4)
    let p = 0
    return (t) => {
      p += (TAU * (620 + 620 * exp(-13 * t))) / SR
      const v = min(1, t * 90) * exp(-13 * t)
      return tanh(
        (1.1 * (sin(p) + 0.6 * sin(2 * p) + 0.35 * sin(3 * p)) * (0.7 + 0.5 * noise()) +
          1.5 * b(noise(), 1300) +
          0.9 * sin(TAU * (70 * t + 0.4 * (1 - exp(-50 * t))))) *
          v
      )
    }
  })
  // What the slide is loading: a chord of coils, A3. All its tones are whole numbers of hertz, so it runs in a circle
  loop(
    'rCoil',
    1,
    () => (t) => {
      let y = 0
      for (let h = 1; h < 8; h++)
        y += h ** -1.25 * (sin(TAU * 220 * h * t) + 0.8 * sin(TAU * (220 * h + (h % 3) + 1) * t + h))
      return tanh(0.62 * y * (0.78 + 0.22 * sin(TAU * 9 * t)))
    },
    0,
    1
  )
  // A stage is reached, A4; and the perfect release: two teeth of a very good ratchet
  once('rPing', 0.8, () => {
    const k = bell([
      [440, 0.62, 5],
      [880, 0.34, 7],
      [1320, 0.16, 10],
      [1838, 0.13, 15],
      [2790, 0.09, 24],
    ])
    return (t) => tanh(1.25 * (k(t) + 0.3 * crack(t, 420)))
  })
  once('rClick', 0.16, () => {
    const a = bell([
        [1240, 0.42, 46],
        [2410, 0.46, 58],
        [3790, 0.3, 74],
        [5630, 0.2, 95],
      ]),
      b = bell([
        [1660, 0.4, 34],
        [3130, 0.44, 46],
        [4870, 0.32, 60],
        [7100, 0.18, 85],
      ])
    return (t) =>
      tanh(1.7 * (0.75 * a(t) + 0.6 * crack(t, 520) + b(t - 0.027) + 0.75 * crack(t - 0.027, 430)))
  })
  const tools = { once, loop, dull, low, band, noise, crack, embers, bell, put, add, early, lot, samples, SR }
  cast(put, add)
  objects(tools)
  into = rest
  strings(tools)
  crackle(tools)
  town(tools)
  ground(tools)
  places(tools)
  steel(tools)
  shower(tools)
  sea(tools)
  rail(tools)
  glow(tools)
  const next = () => (first.jobs.length ? first : front.length ? front[0].q : rest.jobs.length ? rest : null)
  const bake = (ms) => {
    const end = performance.now() + ms
    let q
    while ((q = next()) && performance.now() < end) {
      try {
        within(q, q.jobs.shift())
      } catch {
        if (q !== first && q !== rest) q.jobs.length = 0
      }
      if (front[0]?.q === q && !q.jobs.length) front.shift()
    }
    return !!q
  } // a phone short of memory: this one sound is missing, the others are not
  const soft = globalThis.requestAnimationFrame && !globalThis.bakeNow,
    go = () => {
      if (!soft) {
        bake(1e9)
        return
      }
      if (busy) return
      busy = true
      const on = () => {
        if (bake(4)) setTimeout(on, 9)
        else {
          busy = false
          if (map === null) need(0)
        }
      }
      setTimeout(on, 60)
    } // nobody has chosen yet: the first page shows Io
  const need = (id) => {
    if (id === map) return
    map = id
    front = front.filter((f) => wanted(f.name))
    let h = 17
    for (const [name, make] of lots)
      if (!wanted(name)) delete samples[name]
      else if (!samples[name] && !front.some((f) => f.name === name)) {
        for (const c of name) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0
        const q = row(h)
        h = 17
        q.jobs.push(make)
        front.push({ name, q })
      }
    go()
  }
  Object.defineProperty(samples, 'need', { value: need })
  go()
}
const DARK = new Set([
  'iHall',
  'pVolcano',
  'pDraught',
  'pLake',
  'pShut',
  'pRun',
  'gAsh',
  'gSmooth',
  'oJoint',
  'oSill',
  'oDeck',
  'oGrate',
  'wRoof',
  'wDoor',
  'wHome',
  'wHum',
  'gLawn',
  'gPour',
  'wCreek',
  'gFord',
  'eOpen',
  'eCalve',
  'tCrick',
  'tRadio',
  'eSea',
  'eStream',
  'eBub',
  'eSmoke',
  'eGroan',
  'eSing',
  'gSwell',
  'gDown',
  'cCreak',
  'cStone',
  'cHeavy',
  'tGong',
  'tTrain',
  'rCoil',
  'fRoar',
  'fRattle',
  'xTone',
  'xLamp',
  'xSlip',
  'xNear',
  'xWide',
])
const PEAK = { rPost: 0.045, rWhoosh: 0.15, rGate: 0.17 }

// What stands so close to the road that one hears it go by. s: metres into the lap, x: metres from the middle, kind: post, board or gate (over the road)
export function things(c) {
  const out = [],
    road = c.road,
    L = c.len,
    put = (s, x, kind) => out.push({ s: ((s % L) + L) % L, x, kind })
  put(0, 0, 'gate')
  if (!c.turn && c.surface !== 4)
    for (let j = 1; j < c.count; j += 7) {
      const s = j * c.size
      for (const q of [-1, 1]) {
        const k = road.kind(s, q)
        if (k === 'rail' || k === 'apron') put(s, q * (road.limit(s, q) + 1.4), 'post')
      }
    }
  if (c.turn)
    for (let s = 9; s < L; s += 18)
      for (const q of [-1, 1]) put(s + (q > 0 ? 9 : 0), q * (road.limit(s, q) + 2.6), 'post')
  // The turn boards, where road.js puts them
  const bends = [],
    kept = []
  for (let j = 0; j < c.count; j += 8) {
    const s = j * c.size,
      b = angle(c.at(s + 10).a - c.at(s - 10).a)
    if (abs(b) > (c.id < 4 ? 0.42 : 0.38)) bends.push({ s, q: -sign(b), w: abs(b) })
  }
  for (const b of bends.sort((a, b) => b.w - a.w))
    if (!kept.some((k) => k.q === b.q && abs(near(k.s - b.s, L)) < 45)) {
      kept.push(b)
      put(b.s, b.q * (road.limit(b.s, b.q) + 2.4), 'board')
    }
  for (const r of c.rings) put(r.s, r.x, 'board')
  for (const [s] of road.data?.cleft?.slabs ?? []) put(s, 0, 'gate')
  const d = c.data
  if (road.fork && !c.id) put(c.jumps.at(-1).s - 60, 0, 'gate')
  if (d.trench) for (const s of [...d.trench, ...(d.grates ?? []).map((g) => g[0])]) put(s, 0, 'gate')
  if (d.bore) for (const s of d.bore) put(s, 0, 'gate')
  for (const n of c.near ?? []) put(n.s, n.x, n.over ? 'gate' : n.h > 4 ? 'board' : 'post') // set by whoever builds the place, also later than the first race
  return out.sort((a, b) => a.s - b.s)
}

export class Rush {
  constructor(sound) {
    const s = (this.s = sound),
      mode = s.mode.bind(s)
    s.mode = (m, id) => {
      if (m === 'drive' && id !== undefined) s.expect(id)
      return mode(m, id)
    }
    // An iPhone lets sound begin on the end of a touch, not on its beginning; and after a call or a locked screen it wants to be asked again
    if (!s.asks) {
      s.asks = true
      for (const e of ['touchend', 'click', 'keydown'])
        document.addEventListener(
          e,
          () => {
            if (s.ctx && s.ctx.state !== 'running' && !document.hidden) s.unlock()
          },
          { passive: true }
        )
    }
    const c = (this.ctx = s.ctx),
      m = s.mix,
      gain = (to, v = 1) => {
        const g = c.createGain()
        g.gain.value = v
        g.connect(to)
        return g
      },
      filter = (to, type, f) => {
        const b = c.createBiquadFilter()
        b.type = type
        b.frequency.value = f
        b.connect(to)
        return b
      }
    // Nothing leaves louder than this: a limiter, and behind it a lid that is straight up to .8 and then bends. The browser's limiter makes everything louder by itself, MAKEUP takes that back
    const lid = c.createWaveShaper(),
      limit = c.createDynamicsCompressor(),
      curve = new Float32Array(2049)
    for (let i = 0; i < 2049; i++) {
      const x = ((i - 1024) / 1024) * 2,
        a = abs(x)
      curve[i] = sign(x) * (a < 0.8 ? a : 0.8 + 0.17 * tanh((a - 0.8) / 0.17))
    }
    lid.curve = curve
    limit.threshold.value = -3
    limit.knee.value = 3
    limit.ratio.value = 20
    limit.attack.value = 0.002
    limit.release.value = 0.16
    s.master.disconnect()
    s.master.connect(gain(limit, 0.88))
    const back = gain(lid, 0.5 / MAKEUP)
    limit.connect(back)
    lid.connect(c.destination)
    // The music goes through a lid of its own: it ducks under a blow and comes back brighter
    this.shine = filter(s.master, 'highshelf', 2600)
    this.lid = filter(this.shine, 'lowpass', 20000)
    this.lid.Q.value = 0.4
    this.thin = filter(this.lid, 'highpass', 12)
    this.thin.Q.value = 0.5
    this.duck = gain(this.thin)
    this.open = 20000
    m.score.disconnect()
    m.score.connect(this.duck)
    // world: engine, tyres and wind make room for a blow. hits: what must be heard
    this.dip = gain(m.effects)
    s.chassis.disconnect(m.effects)
    s.chassis.connect(this.dip)
    this.world = gain(this.dip)
    this.air = gain(this.dip)
    this.hits = gain(m.effects)
    // Every source that starts is counted. A loop only runs while it is heard, whoever asked for it
    const make = c.createBufferSource.bind(c)
    this.alive = 0
    c.createBufferSource = () => {
      const b = make(),
        go = b.start.bind(b)
      b.start = (...a) => {
        this.alive++
        go(...a)
      }
      b.addEventListener('ended', () => this.alive--)
      return b
    }
    const raw = s.loop.bind(s)
    this.sleepers = new Set()
    s.loop = (name, to, rate, rank) =>
      this.sleeper(raw, name, name === 'rumble' && this.place ? this.place.far : to, rate, rank)
    for (const k of ['wind', 'jet', 'skid', 'motor', 'turbine', 'rail']) {
      s[k].retire()
      const no = { setTargetAtTime() {} }
      s[k] = { rate: no, volume: no, retire() {} }
    } // ours take their place
    for (const [k, by] of [
      ['grit', 'grit'],
      ['frost', 'grit'],
      ['ribs', 'kerb'],
      ...(s.sing ? [['sing', 'grit']] : []),
    ]) {
      s[k].retire()
      const o = (s[k] = s.loop(k, s.chassis)),
        set = o.volume.setTargetAtTime
      o.volume.setTargetAtTime = (v, t, q) => set(v * (this.ground?.[by] ?? 1), t, q)
    } // a way of its own has a floor of its own and no kerbs
    // The music and the power-ups ask too. Drums, bass and tune stay, the hats and the second voices go first
    const note = s.play.bind(s)
    s.play = (bus, name, ...a) => {
      if (
        this.room(
          bus === m.fx
            ? 2
            : name === 'hat' || name === 'ride' || bus === m.answer
              ? 0
              : bus === m.keys
                ? 1
                : 3
        )
      )
        note(bus, name, ...a)
    }
    s.rivals = () => {}
    s.grid = () => {
      s.lift = -1
    } // and Rush.field takes the place of rivalMix
    this.motor = new Motor(this, s.chassis)
    this.geiger = new Geiger(this)
    this.band = new Band(this)
    this.cues = new Cues(this)
    this.town = new Town(this)
    this.ground = new Ground(this)
    this.place = new Place(this)
    this.hull = new Hull(this)
    this.rain = new Rain(this)
    this.sea = new Sea(this)
    this.moon = new Moon(this)
    this.rift = new Rift(this)
    const still = s.still
    if (still)
      s.still = (...a) => {
        if (!this.hull.land) still.apply(s, a)
      } // the first version of Europa's silence. hull.js does it now, where there are ways
    this.loops = {}
    this.shots = []
    this.cars = []
    this.race = null
    this.slack = 0
    this.clear()
    // A phone gets fewer voices, and so does whoever cannot keep up (see update). What is left out is what matters least
    this.weak =
      (globalThis.navigator?.hardwareConcurrency || 8) <= 4 ||
      !!globalThis.matchMedia?.('(pointer: coarse)').matches
    this.late = 0
    this.before = 0
  }
  // A long single sound (the ice that breaks, the gong) does not go on into the next race
  clear() {
    for (const q of [...this.shots]) if (q.long) q.kill()
    this.boosting = 0
    this.chain = -1
    this.hot = 0
    this.asked = null
    this.sliding = 0
    this.stage = 0
    this.quiet = {}
    this.slow = 1
    this.seat.length = 0
    this.fresh = 0
    this.told = {}
    this.geiger?.clear()
    this.cues?.clear()
    this.town?.clear()
    this.ground?.clear()
    this.place?.clear()
    this.hull?.clear()
    this.rain?.clear()
    this.sea?.clear()
    this.moon?.clear()
    this.rift?.clear()
  }
  seat = []
  // How many voices there may be, and who may still come in when it gets full. Rank 3: boost, stage of a slide, countdown, warnings. They always come.
  // 2: the engine, the slide, wind, what the player does. 1: karts beside him, big things going by. 0: posts, sparks, crackle, everything far away
  get most() {
    return this.weak ? 20 : 31
  }
  room(rank) {
    return rank > 2 || this.alive < this.most * [0.78, 0.87, 0.95][rank]
  }
  sleeper(raw, name, to, rate = 1, rank = RANKS[name] ?? 2) {
    let on = null,
      level = 0,
      speed = rate,
      since = 0,
      gone = false
    const wake = (t) => {
      if (!on && !gone && this.s.samples[name] && this.room(rank)) on = raw(name, to, speed)
      return on
    }
    const me = {
      rate: {
        setTargetAtTime: (v, t, k) => {
          speed = v
          on?.rate.setTargetAtTime(v, t, k)
        },
      },
      volume: {
        setTargetAtTime: (v, t, k) => {
          level = v
          if (v > 0.0015) {
            since = 0
            wake(t)?.volume.setTargetAtTime(v, t, k)
          } else if (on) {
            on.volume.setTargetAtTime(0, t, k)
            since ||= t
          }
        },
      },
      retire: () => {
        gone = true
        on?.retire()
        on = null
        this.sleepers.delete(tidy)
      },
    }
    const tidy = (t) => {
      if (on && since && t - since > 0.5) {
        on.retire()
        on = null
      }
    }
    this.sleepers.add(tidy)
    return me
  }
  // One sound. o: at (seconds from now), end (speed at the end), pan, pan2 (where it goes), bus, rank (see above), len, fade (s, dies away by itself)
  shot(name, level, o = {}) {
    const c = this.ctx,
      b = this.s.samples[name]
    if (!b || level < 0.004) return null
    const live = this.shots,
      rank = o.rank ?? 1
    if (!this.room(rank)) return null
    if (live.length >= ROOM) {
      const w = live.reduce((a, b) => (b.rank < a.rank || (b.rank === a.rank && b.level < a.level) ? b : a))
      if (w.rank > rank || (w.rank === rank && w.level > level)) return null
      w.kill()
    }
    const t = c.currentTime + max(0, o.at || 0) + 0.002,
      rate = o.rate || 1,
      end = o.end || rate,
      len = min(o.len || 9, b.duration / sqrt(rate * end)),
      src = c.createBufferSource(),
      g = c.createGain()
    src.buffer = b
    src.playbackRate.setValueAtTime(rate, t)
    if (end !== rate) src.playbackRate.exponentialRampToValueAtTime(end, t + len)
    if (o.loop) src.loop = true
    g.gain.value = level
    g.gain.setValueAtTime(level, t)
    if (o.len) {
      g.gain.setValueAtTime(level, t + len * 0.6)
      g.gain.linearRampToValueAtTime(0, t + len)
    } else if (o.fade) g.gain.setTargetAtTime(0, t + 0.05, o.fade)
    src.connect(g)
    let last = g
    if (o.pan !== undefined) {
      last = c.createStereoPanner()
      last.pan.setValueAtTime(clamp(o.pan, -1, 1), t)
      if (o.pan2 !== undefined) last.pan.linearRampToValueAtTime(clamp(o.pan2, -1, 1), t + (o.turn || len))
      g.connect(last)
    }
    last.connect(o.bus || (this.hull ? this.hull.bus(name) : this.hits))
    const me = {
      rank,
      level,
      long: b.duration > 3,
      to: (v, t) => {
        if (!o.len) g.gain.setTargetAtTime(v, t, 0.05)
      },
      kill: () => {
        g.gain.cancelScheduledValues(c.currentTime)
        g.gain.setTargetAtTime(0, c.currentTime, 0.006)
        src.stop(c.currentTime + 0.03)
        live.splice(live.indexOf(me), 1)
      },
    }
    live.push(me)
    src.onended = () => {
      src.disconnect()
      g.disconnect()
      last.disconnect()
      const i = live.indexOf(me)
      if (i >= 0) live.splice(i, 1)
    }
    src.start(t, o.from || 0)
    if (o.len) src.stop(t + len + 0.01)
    return me
  }
  // A loop that is only there while it is heard
  set(key, name, t, level, rate = 1, pan, tc = 0.05, to = this.world, rank) {
    let v = this.loops[key]
    if (!v) {
      if (level < 0.002) return
      const p = this.ctx.createStereoPanner?.()
      p.connect(to)
      v = this.loops[key] = { ...this.s.loop(name, p, 1, rank), pan: p.pan, node: p, name, off: 0 }
    }
    v.level = level
    v.volume.setTargetAtTime(level, t, tc)
    if (level >= 0.002) {
      v.off = 0
      v.rate.setTargetAtTime(rate, t, 0.045)
      if (pan !== undefined) v.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.03)
    } else if (!v.off) v.off = t
    else if (t - v.off > 0.7) {
      v.retire()
      const n = v.node
      setTimeout(() => n.disconnect(), 200)
      delete this.loops[key]
    }
  }
  // The harmony of the bar one hears now, as notes from E4 upwards: every step of these lies in the chord
  scale() {
    const s = this.s,
      song = s.cue,
      n = song.bars.length * 16,
      ahead = Math.ceil(max(0, (s.nextBeat - this.ctx.currentTime) / song.step)),
      bar = song.bars[((((s.step - ahead) % n) + n) % n) >> 4]
    const up = this.band.up
    if (bar === this.bar && up === this.tuned) return this.notes
    this.bar = bar
    this.tuned = up
    const set = [...new Set(bar.chord.slice(1).map((p) => (((p + up) % 12) + 12) % 12))],
      out = []
    for (let p = 64; out.length < 14; p++) if (set.includes(p % 12)) out.push(p)
    return (this.notes = out)
  }
  ring(n, level, o = {}) {
    const p = this.scale()
    return this.shot(o.name || 'rPing', level, {
      ...o,
      len: o.len || 0.5,
      rate: 2 ** ((p[min(n, p.length - 1)] - (o.name ? 57 : 69)) / 12) * (o.up || 1),
    })
  }

  brass(n, level, o = {}) {
    const p = this.scale()
    return this.shot('bBrass', level, {
      rank: 2,
      ...o,
      rate: 2 ** ((p[min(n, p.length - 1)] - 57 - 12) / 12),
    })
  }
  // Everything else steps back: how far (0..1), how long, and down to what pitch the music is shut meanwhile
  press(deep, long, shut) {
    const t = this.ctx.currentTime,
      k = 1 - 0.75 * deep
    for (const [g, v] of [
      [this.duck.gain, k],
      [this.dip.gain, 1 - 0.5 * deep],
    ]) {
      g.setTargetAtTime(v, t, 0.008)
      g.setTargetAtTime(1, t + long, 0.1 + long * 0.4)
    }
    if (shut) {
      this.lid.frequency.setTargetAtTime(shut, t, 0.012)
      this.lid.frequency.setTargetAtTime(this.open, t + long, 0.12 + long * 0.5)
    }
  }

  // Boost. The race is held for two pictures when it comes from nothing (race.slow), so the blow waits for the picture. Out of another boost it comes at once
  boost(race, t) {
    const p = race.player,
      held = (race.slow ?? 1) < 0.9,
      wait = held ? max(0, 2 / 60 - (this.ctx.outputLatency || 0)) : 0,
      fresh = t >= this.hot - 1,
      big =
        clamp(
          this.asked === 'Cell boost' ? 0.92 + (p.red || 0) : 0.45 + (0.55 * (p.boost - 0.3)) / 0.6,
          0.45,
          1
        ) * (fresh ? 1 : 0.8)
    this.chain = t < this.hot ? min(3, this.chain + 1) : 0
    const n = this.chain,
      up = 1 + 0.045 * n
    if (wait > 0.01) {
      this.shot('rSuck', 0.34, { rate: 0.07 / wait, rank: 0 })
      for (const q of [this.duck.gain, this.dip.gain]) q.setTargetAtTime(0.3, t, 0.008)
    }
    this.shot('rBoom', 0.52 * big, { at: wait, rate: up, rank: 3 })
    this.shot('rIgnite', 0.48 * big, { at: wait, rate: 0.94 + 0.07 * n, rank: 3, len: 0.75 })
    if (this.red > 0) this.shot('gArc', 0.22 + 0.34 * this.red, { at: wait, rate: 1.15, rank: 3 }) // out of the red zone: the hotter, the more it spits
    this.ring(1 + n, 0.09, { name: 'drive', at: wait, up: 0.5, end: 0, len: 0.34, loop: 1 })
    this.ring(3 + n, 0.12 + 0.012 * n, { at: wait + 0.055 })
    // The music gives way for a tenth of a second, then the lid comes off
    const at = t + wait,
      d = this.duck.gain,
      f = this.lid.frequency
    d.setTargetAtTime(1 - 0.76 * big, at, 0.008)
    d.setTargetAtTime(1.1, at + 0.05 + 0.06 * big, 0.1)
    f.setTargetAtTime(big > 0.7 ? 480 : 1400, at, 0.01)
    f.setTargetAtTime(this.open, at + 0.12, 0.13)
    this.shine.gain.setTargetAtTime(4, at + 0.12, 0.12)
    this.dip.gain.setTargetAtTime(1 - 0.5 * big, at, 0.006)
    this.dip.gain.setTargetAtTime(1, at + 0.1, 0.09)
    this.since = at
  }
  // Something at another kart: as loud and from where the player hears it
  near(kart, name, level, o = {}) {
    const r = this.race,
      p = r?.player,
      k = r?.cars[kart - 1]
    if (!k || !p) return null
    const x = r.course.dx(k.x - p.x),
      z = k.z - p.z,
      d = hypot(x, z)
    if (d > 70) return null
    return this.shot(name, (level * this.place.to(k) * clamp((70 - d) / 20)) / (1 + (d * d) / 300), {
      rank: 0,
      ...o,
      pan: clamp((x * cos(p.heading) + z * sin(p.heading)) / sqrt(d * d + 6)) * 0.9,
    })
  }
  // Called from inside Race.step: whatever goes wrong with a sound, the race goes on. It is reported, not hidden
  fx(name, ...a) {
    try {
      return this.tell(name, ...a)
    } catch (e) {
      console.error('sound ' + name, e)
      return true
    }
  }
  tell(name, strength = 1, kart = 0, label) {
    this.s.off = null // where the old sounds of audio.js come from, if somebody says so for this one
    if (this.geiger.fx(name, strength, kart)) return true
    if (!kart && (this.sea.fx(name, strength) || this.moon.fx(name))) {
      this.band.fx(name, strength, kart)
      return true
    }
    this.band.fx(name, strength, kart)
    if (name === 'slide') return true // heard in tyres(), the moment the wheels let go
    if (!TONES.has(name)) return this.cues.fx(name, strength, kart, label)
    if (kart) return true
    const t = this.ctx.currentTime
    switch (name) {
      case 'boost':
        this.asked = label || 'boost'
        return true
      case 'release':
        if (!strength) {
          this.shot('rOut', 0.1, { rate: 1.5, bus: this.world })
          this.ring(0, 0.1, { up: 0.5, len: 0.2, rank: 0 })
        }
        return true
      case 'launch':
        this.shot('rChirp', 0.3, { rate: 0.8, bus: this.world })
        return true
      case 'tone':
        this.stage = strength
        this.ring(2 * (strength - 1), 0.3 + 0.07 * strength, { rank: 3 })
        return true
      case 'snap':
        this.shot('rClick', 0.46, { rank: 3 })
        this.ring(2 * strength, 0.3, { at: 0.03, rank: 2 })
        this.ring(2 * strength + 2, 0.34, { at: 0.085, rank: 3 })
        return true
      case 'count':
        this.ring(0, 0.42, { rank: 3 })
        this.shot('rClick', 0.16, { rate: 0.6, rank: 2 })
        return true
      case 'go':
        this.ring(2, 0.42, { rank: 3 })
        this.ring(4, 0.4, { rank: 2 })
        this.shot('rBoom', 0.5, { rate: 1.15, rank: 2 })
        this.shot('rIgnite', 0.34)
        return true
    }
    return false
  }
  update(t, race) {
    if (race !== this.race) {
      this.race = race
      this.clear()
      for (const v of this.cars) v.loop?.retire()
      this.cars = []
      for (const k in this.loops) this.set(k, '', t, 0)
      this.open = 20000
      for (const q of [this.duck.gain, this.dip.gain, this.lid.frequency, this.shine.gain])
        q.cancelScheduledValues(t + 0.001)
      for (const q of [this.duck.gain, this.dip.gain]) q.setTargetAtTime(1, t, 0.05)
      this.lid.frequency.setTargetAtTime(this.open, t, 0.05)
      this.shine.gain.setTargetAtTime(0, t, 0.1)
      this.at = race?.player.s
      if (race) {
        this.top = race.tune?.top || 1
        this.motor.seat(player())
      }
    }
    for (const f of this.sleepers) f(t)
    for (const k in this.loops) if (this.loops[k].off && t - this.loops[k].off > 0.8) this.set(k, '', t, 0) // the loops of the last map: nobody asks for them any more, and each still takes a voice
    // Too slow for its own pictures for three seconds: a weak device
    const dt = t - this.before
    this.before = t
    if (race && dt > 0 && dt < 0.25) {
      this.late = clamp(this.late + (dt > 0.028 ? dt : -dt * 0.5), 0, 3)
      if (this.late >= 3) this.weak = true
    }
    if (!race) {
      this.motor.hush(t)
      if (this.s.state !== 'pause' && this.band.race) {
        this.band.race = null
        this.band.clear()
      }
      return
    } // a pause keeps the song where it is, the menu does not
    const p = race.player,
      c = race.course,
      pace = race.pace || 1,
      slow = race.slow ?? 1,
      go = !race.count && !race.done
    this.slow += (slow - this.slow) * 0.25 // two pictures of held breath do not bend the sound, a slow motion does
    const v = max(0, p.speed * pace),
      w = v / 38,
      air = p.air > 0.1,
      deep = c.surface === 4 || !!p.wet,
      flow = 0.45 + 0.55 * this.slow
    if (this.asked) {
      this.boost(race, t)
      this.asked = null
    }
    // While it burns; how far it can be from a full class speed is heard in its pitch, and every link of the chain lifts it
    const burn = p.boost > 0
    if (burn) this.hot = t + 1.1
    if (!burn && this.boosting && this.shot('rOut', 0.22, { bus: this.world }))
      (this.shine.gain.setTargetAtTime(0, t, 0.25), this.duck.gain.setTargetAtTime(1, t, 0.2))
    this.boosting = burn
    this.set(
      'burn',
      'rBurn',
      t,
      burn ? (p.burn > 0 ? 0.15 : 0.3) * (t < (this.since || 0) ? 0.3 : 1) : 0,
      (0.86 + 0.07 * max(0, this.chain) + 0.1 * min(1.5, w)) * flow,
      undefined,
      burn ? 0.04 : 0.09
    )
    // Wind: nothing at a walk, a storm at the top. Behind another kart it is half as strong, and one hears it come back
    const shade = 1 - 0.5 * (p.draft || 0),
      k = min(2.1, w)
    this.place.update(t, p, race, go)
    this.hull.update(t, p, c, this.place.here, go)
    const breeze = this.place.breeze
    this.set(
      'wind',
      'rWind',
      t,
      min(0.4, 0.19 * k ** 1.6 * shade * breeze * (air ? 1.35 : 1) * (deep ? 0.35 : 1)),
      (0.62 + 0.42 * k) * flow,
      undefined,
      0.09,
      this.air
    )
    this.set(
      'hiss',
      'rHiss',
      t,
      deep || this.weak
        ? 0
        : min(0.2, 0.155 * (max(0, k - 0.55) / 0.9) ** 1.6 * shade * breeze * breeze * (air ? 1.3 : 1)),
      (0.7 + 0.3 * k) * flow,
      undefined,
      0.12,
      this.air
    )
    this.motor.update(t, p, race, { pace, flow, go, air, deep })
    this.geiger.update(t, p, race, go)
    this.band.update(t, p, race, go)
    this.cues.update(t, p, go)
    this.town.update(t, p, race)
    if (c !== this.course || c.near !== this.known) {
      this.course = c
      this.known = c.near
      this.list = things(c)
    }
    this.red = go ? p.red || 0 : 0
    this.ground.update(t, p, c, race, go && !air ? 1 : 0, v)
    this.rain.update(t, p, c, race, go, v)
    this.sea.update(t, p, race, go, v)
    this.moon.update(t, p, c, this.place.here, go)
    this.rift.update(t, p, race, go)
    this.tyres(p, c, t, v, air, go, flow)
    if (go) this.beside(p, c, t, v * slow)
    this.field(race, t, pace, flow)
    const kit = this.s.kit
    if (kit && kit !== this.kit) {
      this.kit = kit
      const f = kit.shot.bind(kit)
      kit.shot = (n, level, ...a) =>
        this.room(level < 0.1 ? 0 : level < 0.25 ? 1 : 2) ? f(n, level, ...a) : null
      const where = kit.where.bind(kit)
      kit.where = (...a) => {
        const q = where(...a)
        q.gain *= this.hull.v
        return q
      }
      const set = kit.set.bind(kit)
      kit.set = (key, ...a) => key === 'due' || set(key, ...a)
    }
    // the coil below sings that now, in tune
  }
  // Slide: the tyres by what lies under them, and the coil that climbs through the chord
  tyres(p, c, t, v, air, go, flow) {
    const on = go && !air ? clamp(v / 22) : 0,
      drift = p.drift && on ? 1 : 0,
      type = c.surface,
      off = !(p.side > 500) && abs(p.side) - c.road.half(p.s) > 0.5 && c.road.kind(p.s, p.side) !== 'apron',
      steer = abs(p.steer || 0)
    const rubber =
        (off || type === 1 || type === 4 ? 0 : type === 3 ? 0.45 : 1) * this.ground.rubber * this.rain.slick,
      scrub = max(
        drift * (0.66 + 0.34 * steer),
        0.9 * clamp(p.wash || 0),
        0.6 * clamp(abs(p.loose || 0)),
        max(0, steer - 0.75) * 0.5 * clamp(v / 38)
      )
    this.set(
      'skid',
      'rSkid',
      t,
      rubber * on * 0.135 * scrub,
      (0.8 + 0.24 * clamp(v / 45) + 0.1 * steer - 0.06 * (p.drift && p.steer * p.drift < 0 ? 1 : 0)) * flow,
      undefined,
      0.035
    )
    this.set(
      'grind',
      'cGrind',
      t,
      on * 0.4 * clamp(p.grind || 0),
      (0.62 + 0.42 * clamp(v / 50)) * flow,
      undefined,
      0.03
    )
    if (drift && !this.sliding) {
      this.stage = 0
      if (t > (this.quiet.chirp || 0)) {
        this.shot('rChirp', 0.2 * rubber + 0.04, { rate: 0.9 + 0.2 * this.dice(), bus: this.world })
        this.quiet.chirp = t + 0.35
      }
    }
    this.sliding = drift
    const q = drift && p.charge > 0.06 ? clamp(p.charge / 0.56) : 0,
      n = this.scale(),
      near_ = p.due < 0.35 ? 1 - p.due / 0.35 : 0,
      note = n[min(2 * max(0, this.stage - 1), n.length - 1)] - (this.stage ? 0 : 5)
    // Shortly before the next stage it leans up towards it
    this.set(
      'coil',
      'rCoil',
      t,
      q ? (0.024 + 0.016 * this.stage) * q + 0.03 * near_ * near_ : 0,
      2 ** ((note - 57 + 0.9 * near_ * near_) / 12),
      undefined,
      q ? 0.05 : 0.03
    )
  }
  dice() {
    return (this.seed = (Math.imul(this.seed || 4711, 1664525) + 1013904223) >>> 0) / 4294967296
  }
  // What stands beside the road. Each is put on the clock a little before it is reached, so that its loudest moment is the moment it goes by
  beside(p, c, t, v) {
    const L = c.len,
      from = this.at ?? p.s,
      to = p.s + v * 0.18
    this.at = to
    if (p.side > 500 || this.hull.v < 0.5 || v < 9 || to <= from || to - from > 30) return
    for (const o of this.list) {
      let d = o.s - from
      d -= L * Math.floor(d / L)
      if (d >= to - from) continue
      const wait = max(0, (from + d - p.s) / v),
        side = o.x - p.side,
        far = abs(side),
        k = clamp(v / 38, 0, 1.7),
        pan = clamp(side / 7, -0.92, 0.92)
      if (o.kind === 'gate')
        this.shot('rGate', 0.41 * k ** 1.4, {
          at: wait - PEAK.rGate / (0.8 + 0.3 * k),
          rate: 0.8 + 0.3 * k,
          rank: 1,
          bus: this.world,
        })
      else if (o.kind === 'board')
        this.shot('rWhoosh', (0.34 * k * k) / (1 + (far * far) / 60), {
          at: wait - PEAK.rWhoosh / (1.1 + 0.3 * k),
          rate: 1.1 + 0.3 * k,
          pan: pan * 0.4,
          pan2: pan,
          turn: 0.2,
          rank: 0,
          bus: this.world,
        })
      else
        this.shot('rPost', (0.42 * k * k) / (1 + (far * far) / 70), {
          at: wait - PEAK.rPost / (0.8 + 0.35 * k),
          rate: (0.8 + 0.35 * k) * (0.93 + 0.14 * this.dice()),
          pan,
          rank: 0,
          bus: this.world,
        })
    }
  }
  // The others: the four nearest have a voice each, however many there are. Their pitch bends as they come and go, and whoever is passed is a gust
  field(race, t, pace, flow) {
    if (t < this.fresh) return
    this.fresh = t + 0.024
    const p = race.player,
      c = race.course,
      L = c.len,
      co = cos(p.heading),
      si = sin(p.heading),
      list = []
    for (const r of race.cars) {
      if (r.rescue || (r.finished && race.done)) continue
      const x = c.dx(r.x - p.x),
        z = r.z - p.z,
        y = r.y - p.y,
        d = sqrt(x * x + y * y + z * z)
      if (d < 60) list.push({ r, x, z, d })
      const gap = near(r.s - p.s, L),
        dv = (p.speed - r.speed) * pace,
        wait = gap / dv,
        side = r.side - p.side,
        told = this.told[r.id] || 0
      if (
        abs(dv) > 2 &&
        wait > 0 &&
        wait < 0.13 &&
        abs(side) < 10 &&
        t > told &&
        !race.count &&
        this.place.to(r) > 0.5
      ) {
        this.told[r.id] = t + 0.9
        const k = clamp(0.3 + abs(dv) / 17),
          pan = clamp(side / 3.4, -0.95, 0.95)
        this.shot('rWhoosh', (0.56 * k) / (1 + (side * side) / 40), {
          at: wait - PEAK.rWhoosh / (0.72 + 0.4 * k),
          rate: 0.72 + 0.4 * k,
          pan: dv > 0 ? pan * 0.35 : pan,
          pan2: dv > 0 ? pan : pan * 0.4,
          turn: 0.25,
          bus: this.world,
        })
      }
    }
    list.sort((a, b) => a.d - b.d)
    const four = list.slice(0, this.weak ? 2 : 4)
    let sum = 0
    for (const o of this.cars) o.level = 0
    for (const o of four) {
      let v = this.cars.find((k) => k.r === o.r)
      if (!v) {
        v =
          this.cars.find((k) => k.idle) ||
          (this.cars.length < (this.weak ? 2 : 4)
            ? null
            : this.cars.find((k) => !four.some((f) => f.r === k.r)))
        if (v) v.loop?.retire()
        else this.cars.push((v = {}))
        const pan = this.ctx.createStereoPanner()
        pan.connect(this.world)
        v.r = o.r
        v.idle = false
        v.pan = pan.pan
        const id = o.r.id ?? 0
        v.loop = this.s.loop('e' + (kartOf(id) % VOICES.length) + 'High', pan)
        v.tune = 1 + 0.014 * (((id * 7) % 5) - 2)
      }
      const r = o.r,
        near_ = sqrt(o.d * o.d + 3),
        come = (((p.vx - r.vx) * o.x + (p.vz - r.vz) * o.z) / near_) * pace,
        speed = min(1.25, abs(r.speed) / 50)
      v.pan.setTargetAtTime((0.92 * (o.x * co + o.z * si)) / near_, t, 0.028)
      v.loop.rate.setTargetAtTime(
        ((v.tune * (revs(abs(r.speed)) + (r.boost > 0 ? 0.07 : 0) + (r.air > 0.2 ? 0.14 : 0))) / HIGH) *
          (1 + 0.1 * (pace - 1)) *
          (1 + clamp(come / 95, -0.28, 0.28)) *
          flow,
        t,
        0.05
      )
      v.level =
        (clamp((60 - o.d) / 14) / (1 + (o.d * o.d) / 110)) *
        (0.45 + 0.55 * speed + (r.boost > 0 ? 0.2 : 0)) *
        this.place.to(r)
      sum += v.level ** 2
    }
    const mix = 0.42 / sqrt(max(1, sum / 1.2))
    for (const v of this.cars) {
      v.loop.volume.setTargetAtTime(mix * (v.level || 0), t, 0.04)
      if (v.level) v.off = 0
      else if (!v.off) v.off = t
      else if (t - v.off > 0.8 && !v.idle) {
        v.loop.retire()
        v.idle = true
        v.r = null
        v.loop = { volume: { setTargetAtTime() {} }, retire() {} }
      }
    }
  }
}
const TONES = new Set(['boost', 'release', 'launch', 'tone', 'snap', 'count', 'go'])
// By sample, for loops. What is not here is 2
const RANKS = {
  grit: 1,
  ribs: 1,
  frost: 1,
  rHiss: 0,
  kDart: 3,
  kCharge: 3,
  kHum: 2,
  ...Object.fromEntries(VOICES.map((_, i) => ['e' + i + 'High', 1])),
}
const ROOM = 11,
  MAKEUP = 1.1476
