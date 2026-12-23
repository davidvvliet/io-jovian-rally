// Io's tide on Caldera Run: the ground moves. Pure numbers, no rendering, no memory: the same for the same race time.
//
// One cycle, always the same, to be learned by heart:
//   the warning (groan, steam, lamps) -> the outer half of the road rises in one long lift, lava comes up over the inner half -> it stays up
//   -> the lava runs off, the wave of radiation passes and the raised rock gives shelter -> it sinks. x below: seconds from high tide
//
// What is real: Io's orbit is a little oval (e = .0041), kept so by the resonance with Europa and Ganymede. Jupiter pulls hardest when Io is
// closest, once per orbit of 42.5 hours, and the solid ground rises and falls by as much as 100 m (NASA). Io goes round twice while
// Europa goes round once, so Europa passes at every second high tide. Rock under load holds, then slips.
// What is exaggerated, with numbers:
//   time       an orbit of 42.46 hours takes 27 seconds: 5700 times as fast
//   place      the real bulge is as wide as the moon, nobody standing there would see it. Here one half of the road goes up 4.2 m along a fault
//   hills      46 of the 100 m, within a few hundred metres of road
//   Jupiter    grows and shrinks by 2.5 percent each way, in truth by .4
//   Europa     drawn about 5 times as large as it looks from Io at its nearest (.7 degrees), and lifted over the horizon
//   the wave   the volcanoes do feed Jupiter's radiation belts, but not in one gust six seconds after high tide
//
// The rule for the driver: high tide, high road. Low tide, low road.
// In every stretch of SPLITS a fault runs along the middle of the road. The block with the outside half rises. It is the longer way, but dry, and
// while it rises it carries a kart along. The inside half is the short way. At high tide the pressure brings lava up over it.
// The cut before the finish belongs to the low road too. One daring line: from the edge of the raised road over the lava to the inside of the bend.
//
//   level(t)         the tide itself, -1 at its lowest, 1 at high tide
//   metres(t)        the same on NASA's scale, 0 to 100, for the instrument
//   phase(t)         x: seconds from the nearest high tide, -13.5 to 13.5
//   stand(t)         how high the block stands, 0 to 1
//   flood(t)         lava on the low road and in the cut: 0 drained, 1 full
//   lava(t), deep(t) how far it stands above the road, and 0..1 how much of it is felt
//   tide.lift(x,z,t) metres the ground stands above its place without a tide. Goes on top of course.land()
//   tide.carry(s,side,t)  -1..1: the high road carries a kart while it rises and holds it back while it sinks. The low road is quick while it is drained
//   tide.rub(s,side,t)    lava under the wheels, like the shoulder: 0..1
//   tide.step(s,t)   how far the high road stands above the low one at s
//   tide.wall(s,side,air,t)  the face of the fault for a kart on the low road, like the island of a fork: {over,back,turn,guide} or null
//   tide.mouth(t,lap)     the mouth of the volcano, the eruption included
//   signal(k,t)      what the lane signals show, crust(t) and spill(t): the crust lane
//   pick(k,t,v)      for drivers who plan: which half of stretch k to take, -1 left, 1 right, for whoever reaches it at t with speed v. See worth()
import { clamp, TAU } from './mesh.js'
import { CARRY } from './tyres.js'

const E = 0.0041
// Seconds per orbit, the first high tide, metres the block rises.
// sink: share of that by which the low road goes down
export const CLOCK = { period: 27, start: 8.5, amp: 4.2, sink: 0.22 }
// What full carry adds to a kart's top speed and thrust (cap, thrust), and which share of it counts while the block sinks (back): tyres.js. lava: rub on the flooded road.
// glass: what the drained low road gives, the lava leaves a smooth skin when it runs off
export const PUSH = { ...CARRY, lava: 0.8, glass: 0.9 }
// from, to: metres of the lap. gain: how strongly the high road carries, how quick the drained low road is, how much its lava holds back.
// up: the side that rises. longer: metres more on that side. rise: length of the tilting part at the start. drop: the high road ends in
// an edge there, otherwise it tilts back. early: a second pair of lane signals, where something hides the first one from afar. left, right: metres from the middle to where the lift has faded, limited by the inside of the bend
export const SPLITS = [
  {
    from: 36,
    to: 204,
    sign: 1,
    gain: [1, 1, 0.7],
    up: -1,
    longer: 12,
    rise: 30,
    drop: 1,
    early: [-44],
    left: 60,
    right: 46,
  },
  {
    from: 296,
    to: 384,
    gain: [1.1, 1, 0.9],
    up: -1,
    longer: 12,
    rise: 26,
    drop: 0,
    early: [],
    left: 60,
    right: 30,
  },
  {
    from: 688,
    to: 786,
    sign: 1,
    gain: [1.2, 0.5, 1.7],
    up: -1,
    longer: 10,
    rise: 28,
    drop: 0,
    early: [],
    left: 60,
    right: 38,
  },
]
// What stands over the road: [from, to, left, right] in metres
// Measured from above in the finished scene (lab.js &roof=1): start arch, gantries, pipes, conveyor. All of them short: the long shelter is the wall
export const SHADE = [
  [0, 1.5, -9, 9],
  [513, 519.5, -9, 9],
  [595.5, 601.5, -9, 9],
  [801.5, 808.5, -9, 9],
  [932.5, 938.5, -9, 9],
  [1038.5, 1041.5, -9, 9],
  [1374, 1376, -9, 9],
]
const FULL = 25 // the lift is full this far out
const FACE = 0.5 // the broken columns stand out this far from the middle of the road
const PUSH_OFF = 0.065 // metres per tick: whoever stands on the fault when it moves is pushed aside, never thrown
const ease = (u) => {
  u = clamp(u)
  return u * u * (3 - 2 * u)
}

// Kepler: the mean anomaly runs evenly, the distance follows from the eccentric one. The tide goes with one over the distance cubed.
const cube = (M) => {
  let A = M
  for (let i = 0; i < 3; i++) A = M + E * Math.sin(A)
  return (1 - E * Math.cos(A)) ** -3
}
const near = (1 - E) ** -3,
  far = (1 + E) ** -3
export const level = (t) => ((cube((TAU * (t - CLOCK.start)) / CLOCK.period) - far) / (near - far)) * 2 - 1
export const swell = (t) => (level(t) + 1) / 2 // the hills far from the road follow the tide directly
export const metres = (t) => 100 * clamp(swell(t))
export const phase = (t) => {
  const T = CLOCK.period,
    x = t - CLOCK.start
  return x - T * Math.round(x / T)
}
// The cycle. warn: it starts to groan. lift to top: one lift. in, full, off, dry: the lava. wave to gone: the radiation (dose.js has the same numbers). sink to down
export const X = {
  warn: -9.8,
  lift: -5.4,
  top: -3.2,
  in: -4.9,
  full: -3.4,
  off: 4.2,
  dry: 5.4,
  wave: 5.5,
  gone: 10.1,
  sink: 10.5,
  down: 12.7,
}
const go = (x, a, b) => ease((x - a) / (b - a))
export const stand = (t) => {
  const x = phase(t)
  return go(x, X.lift, X.top) * (1 - go(x, X.sink, X.down))
}
export const rate = (t) => (((stand(t + 0.01) - stand(t - 0.01)) / 0.02) * CLOCK.period) / TAU
export const flood = (t) => {
  const x = phase(t)
  return go(x, X.in, X.full) * (1 - go(x, X.off, X.dry))
}

// How far the lava stands above the road, below it while it is drained. It holds a kart back as soon as it shows
export const lava = (t) => -0.35 + 0.55 * flood(t)
export const deep = (t) => clamp(lava(t) / 0.17)

// THE CRUST LANE before the finish lies higher than the low road: its lava comes later and is gone sooner. x of its flood; it wells up at the entry SPILL s before the rest and runs out
// over the way in, so that nobody drives into it unawares. bed, brim: how far the lava stands above the lane and above its entry. pool, spill: how much of it is felt, 0..1
export const LANE = { in: -2.4, full: -1, off: 1.5, dry: 2.6 },
  SPILL = 3,
  THROUGH = 3.8
export const bed = (t) => {
  const x = phase(t)
  return -0.35 + 0.55 * go(x, LANE.in, LANE.full) * (1 - go(x, LANE.off, LANE.dry))
}
export const brim = (t) => {
  const x = phase(t)
  return -0.35 + 0.55 * go(x, LANE.in - SPILL, LANE.full - SPILL) * (1 - go(x, LANE.off, LANE.dry))
}
export const pool = (t) => clamp(bed(t) / 0.17),
  spill = (t) => clamp(brim(t) / 0.17)
// May one take it who comes to its entry at t? Not if the lava would catch him inside, THROUGH s long. barred: the cross on the gate before it, for who reads it 60 to 110 m before the entry
export const crust = (t) => pool(t) < 0.1 && pool(t + THROUGH / 2) < 0.1 && pool(t + THROUGH) < 0.1
export const barred = (t) => {
  t = Math.max(t, 1)
  return !crust(t + 1.8) || !crust(t + 3)
}
// THE MOUTH OF THE VOLCANO. The lava comes from below and reaches it last. open: s after a high tide. shut: s before one. near: so long before it shuts one sees it coming
export const MOUTH = { open: 3.8, shut: 3, near: 5.2 }

// The sign before the ground moves, 0..1: until the block stands clearly above the road, then a remainder while it stays up
export const warn = (t) => {
  const x = phase(t)
  return (
    go(x, X.warn, X.warn + 0.7) * (1 - 0.85 * go(x, X.top - 0.8, X.top + 0.4)) * (1 - go(x, X.off, X.dry))
  )
}
// The next time after t at which the blocks are down again and the rock closes
export const closes = (t) => {
  const { period: P, start } = CLOCK,
    a = start + X.down
  return a + P * Math.ceil((t - a + 1e-6) / P)
}
// How hot the skin of the low road still is after the lava has run off, and how the first glow shows in its cracks before the lava comes
export const ember = (t) =>
  Math.max(
    deep(t),
    0.85 * deep(t - 1.5),
    0.55 * deep(t - 3),
    0.3 * deep(t - 5),
    0.6 * deep(t + 1.6),
    0.3 * deep(t + 2.8)
  )
// How hard the volcanoes work: 1 is what they do without a tide
export const surge = (t) => 0.55 + 1.05 * clamp(swell(t)) ** 2

// Sounds of the moon, one for each step of the cycle: 'groan' the warning, 'heave' the lift, 'sink' as it starts to go down, 'shut' when it is
const TICK = 1 / 60
export const cue = (t) => {
  const x = phase(t),
    at = (a) => x >= a && x - TICK < a
  return at(X.warn) ? 'groan' : at(X.lift) ? 'heave' : at(X.sink) ? 'sink' : at(X.down) ? 'shut' : null
}
// The lift for the eye: seconds since it began, and 1 as long as dust hangs over the edge
export function pulse(t, out = [9, 0]) {
  const x = phase(t) - X.lift
  out[0] = x < 0 ? 9 : x
  out[1] = +(x >= 0 && x < 4)
  return out
}
export const beat = (t) => {
  const x = phase(t) - X.lift
  return x < 0 ? 0 : 1.1 * Math.exp(-1.1 * x)
}
// The wave of radiation as one sees it, 0..1
export const wave = (t) => {
  const x = phase(t)
  return go(x, X.wave - 0.6, X.wave) * (1 - go(x, X.wave + 3, X.gone))
}
// For the one small sign beside the bar: 'lift' while the ground warns (in: seconds of the race clock until it moves), 'up' while the block stands, else ''
export function sign(t, out = { kind: '', in: 0 }) {
  const x = phase(t)
  out.kind = x >= X.warn && x < X.lift ? 'lift' : x >= X.lift && x < X.sink ? 'up' : ''
  out.in = out.kind === 'lift' ? X.lift - x : out.kind ? X.sink - x : 0
  return out
}
// The deep rolling under everything, 0..1: while the crust warns and while it moves
export const rumble = (t) => clamp(0.45 * warn(t) + 0.75 * Math.min(1, Math.abs(rate(t))))

export class Tide {
  constructor(c) {
    this.c = c
    this.cell = 4
    const { nodes, count, size } = c,
      xs = nodes.map((n) => n.x),
      zs = nodes.map((n) => n.z),
      pad = 70
    this.x = Math.min(...xs) - pad
    this.z = Math.min(...zs) - pad
    this.w = Math.ceil((Math.max(...xs) + pad - this.x) / this.cell) + 1
    this.h = Math.ceil((Math.max(...zs) + pad - this.z) / this.cell) + 1
    // For every cell the nearest node of the road, if that lies in a stretch that splits
    this.map = new Int16Array(this.w * this.h).fill(-1)
    const inside = (i) => {
      const s = i * size
      return SPLITS.some((q) => s > q.from - 8 && s < q.to + 8)
    }
    for (let k = 0; k < this.h; k++)
      for (let i = 0; i < this.w; i++) {
        const x = this.x + i * this.cell,
          z = this.z + k * this.cell
        let best = 66 * 66,
          n = -1
        for (let j = 0; j < count; j++) {
          const d = (nodes[j].x - x) ** 2 + (nodes[j].z - z) ** 2
          if (d < best) {
            best = d
            n = j
          }
        }
        if (n >= 0 && inside(n)) this.map[i + k * this.w] = n
      }
    this.s = this.side = 0
    this.hit = { over: 0, back: 0, turn: 0, guide: false }
    this.last = 1e9
    this.way = { open: true, kind: 'open', to: 0, since: 99, back: 0 }
  }
  // Metres of the lap and from the middle, into this.s and this.side. False where nothing splits
  find(x, z) {
    const i = Math.round((x - this.x) / this.cell),
      k = Math.round((z - this.z) / this.cell)
    if (i < 0 || k < 0 || i >= this.w || k >= this.h) return false
    const n = this.map[i + k * this.w]
    if (n < 0) return false
    const { nodes, count, size } = this.c
    let best = 1e9
    for (let j = n - 4; j < n + 4; j++) {
      const p = nodes[(j + count) % count],
        q = nodes[(j + 1 + count) % count],
        dx = q.x - p.x,
        dz = q.z - p.z
      const u = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz)),
        ex = x - p.x - u * dx,
        ez = z - p.z - u * dz,
        d = ex * ex + ez * ez
      if (d < best) {
        best = d
        this.s = (j + u) * size
        this.side = Math.sqrt(d) * (ex * Math.cos(p.a) + ez * Math.sin(p.a) < 0 ? -1 : 1)
      }
    }
    return true
  }
  // Lane signals: one pair before the road parts. The second stretch follows 90 m behind the first and has none: there the wall and the light on the raised half say it.
  // [s, side, turned towards the road, stretch, -1 left or 1 right]
  signals() {
    const R = this.c.road,
      out = []
    SPLITS.forEach((q, i) => {
      if (q.sign)
        for (const k of [-1, 1]) {
          const s = q.from - 5
          out.push([s, k * (R.limit(s, k) + 3.4), -k * 0.16, i, k])
        }
    })
    return out
  }
  // How the mouth stands at race time t in the leader's lap (from 0, the current one if left out). On the last lap the eruption shuts it for good: from the moment the leader comes past the line.
  //   kind   'open', 'closing' (the last seconds before it shuts, one still gets in), 'shut'    open   true for the first two
  //   to     s until it shuts, 0 when shut    since   s since it shut, 99 while open    back   s until it opens again, 0 while open, 99 after the eruption
  // One shared object: read it at once. last: number of the eruption's lap, set by Race
  mouth(t, lap) {
    const P = CLOCK.period,
      long = P - MOUTH.open - MOUTH.shut,
      o = this.way,
      R = this.c.road.routes,
      now = R?.lap ?? 0,
      over = (lap ?? now) >= this.last,
      at = over && now >= this.last ? Math.min(t, R.since) : t,
      u = (((at - CLOCK.start - MOUTH.open) % P) + P) % P
    if (over) {
      o.open = false
      o.kind = 'shut'
      o.to = 0
      o.back = 99
      o.since = t - at + Math.max(0, u - long)
      return o
    }
    o.open = u < long
    o.to = o.open ? long - u : 0
    o.kind = !o.open ? 'shut' : o.to <= MOUTH.near ? 'closing' : 'open'
    o.since = o.open ? 99 : u - long
    o.back = o.open ? 0 : P - u
    return o
  }
  wrap(s) {
    const l = this.c.len
    return ((s % l) + l) % l
  }
  split(s) {
    s = this.wrap(s)
    for (const q of SPLITS) if (s > q.from && s < q.to + 3) return q
    return null
  }
  // Share of the full lift at s, on the high road (up) and on the low one. It ends at a row of the road's mesh
  share(q, s, up) {
    if (!q) return 0
    s = this.wrap(s)
    const h = this.c.size,
      e = Math.floor(q.to / h) * h
    return ease((s - q.from) / q.rise) * (up && q.drop ? +(s < e + h) : ease((q.to - s) / 30))
  }
  // The lift is this factor of the place times stand(t)*amp. ground: the coarse land under the road stays down next to the fault, or it would show through
  factor(s, side, ground) {
    const q = this.split(s)
    if (!q) return 0
    const x = side * q.up,
      m = +(x > (ground ? 10.5 : 0)),
      lo = -CLOCK.sink * this.share(q, s, false)
    return (
      (lo + (this.share(q, s, true) - lo) * m) *
      (1 - ease((Math.abs(side) - FULL) / ((side < 0 ? q.left : q.right) - FULL)))
    )
  }
  factorAt(x, z, ground) {
    return this.find(x, z) ? this.factor(this.s, this.side, ground) : 0
  }
  at(s, side, t) {
    return this.factor(s, side) * stand(t) * CLOCK.amp
  }
  lift(x, z, t) {
    const h = stand(t) * CLOCK.amp
    return h ? this.factorAt(x, z) * h : 0
  }
  // How steeply the lift itself climbs along the road, on this side of the fault. For the attitude of karts and camera, which must not look across it
  tilt(x, z, t) {
    const h = stand(t) * CLOCK.amp
    if (!h || !this.find(x, z)) return 0
    const { s, side } = this,
      q = this.split(s)
    if (!q) return 0
    const up = side * q.up > 0,
      f = (d) => (up ? 1 : -CLOCK.sink) * this.share(q, s + d, false)
    return ((f(1) - f(-1)) / 2) * h
  }
  // Between which metres from the middle of the road a camera behind this kart has to stay: on his side of the face, or null.
  // Near the edge up there the limit already comes along with him, so that a fall to the low road moves the camera over without a jump
  sight(p, t) {
    const h = this.c.size,
      s = this.wrap(p.s),
      far = 60
    let q = null
    for (const k of SPLITS) if (s > k.from && s < k.to + 11) q = k
    if (!q) return null
    const w = Math.min(s, Math.floor(q.to / h) * h),
      d = Math.max(this.step(w, t), this.step(s - 7, t))
    if (d < 0.05) return null
    const x = -p.side * q.up,
      k = clamp((d - 0.05) / 0.9),
      out = (this.gap2 ??= [0, 0])
    // x: metres into the low road. Up there and well away from the edge nothing limits it
    if (x < -4.2 || (x < 0 && s > q.to + 3)) return null
    const a = x < 0 ? x - 0.7 : -3 + (FACE + 0.85 + 3) * k - 1.5 * Math.max(0, s - w - 6) // past the end of a block it lets go little by little
    if (q.up < 0) {
      out[0] = a
      out[1] = far
    } else {
      out[0] = -far
      out[1] = -a
    }
    return out
  }
  carry(s, side, t) {
    const R = this.c.road,
      f = R.fork
    if (R.lane(s, side)) {
      s = this.wrap(s)
      return 1.2 * (1 - deep(t)) * ease((s - f.from) / 20) * ease((f.to - s) / 20)
    }
    const q = this.split(s)
    return q
      ? this.share(q, s, false) *
          (side * q.up > 0 ? clamp(rate(t), -1, 1) * q.gain[0] : PUSH.glass * (1 - deep(t)) * q.gain[1])
      : 0
  }
  rub(s, side, t) {
    const q = this.split(s)
    return q && side * q.up < 0 ? PUSH.lava * q.gain[2] * this.share(q, s, false) * deep(t) : 0
  }
  step(s, t) {
    const q = this.split(s)
    return q ? (this.share(q, s, true) + CLOCK.sink * this.share(q, s, false)) * stand(t) * CLOCK.amp : 0
  }
  // far: how far the kart reaches to the side. The face is there from the first 10 cm on, but it takes a metre of height until it has pushed
  // a kart all the way off the fault. Above the edge there is nothing to hit
  wall(s, side, air, t, far = 1.6) {
    const q = this.split(s)
    if (!q) return null
    const d = this.step(s, t),
      x = -side * q.up,
      w = this.hit
    if (d < 0.1 || x < 0 || air > d - 0.1) return null
    const keep = (FACE + far) * clamp((d - 0.1) / 0.9)
    if (x >= keep) return null
    w.over = (keep - x) * q.up
    w.back = side - Math.min(keep - x, PUSH_OFF) * q.up
    w.guide = d < 1.1
    return w
  }
  // On the high road: a kart whose wheels hang over the edge is moved back onto it, slowly enough that anyone who wants to go down still can
  hold(s, side, t) {
    const q = this.split(s)
    if (!q) return 0
    const x = side * q.up
    return x > 0 && x < 1.3 && this.step(s, t) > 0.1 ? Math.min(1.3 - x, 0.025) * q.up : 0
  }
  // Shelter from what comes out of the sky, 0..1: below things that stand over the road, and on the low road behind a block that stands up
  shelter(s, side, t) {
    const w = this.wrap(s)
    for (const [a, b, l, h] of SHADE) if (w > a && w < b && side > l && side < h) return 1
    const q = this.split(s)
    return q && side * q.up < 0 ? clamp((this.step(s, t) - 1.2) / 1) * clamp((9.5 + side * q.up) / 2) : 0
  }
  // For a kart on the low road beside a block that stands up: the sign of its side, otherwise 0
  under(s, side, t) {
    const q = this.split(s)
    return q && side * q.up <= 0 && this.step(s, t) > 0.1 ? -q.up : 0
  }
  // Where a kart is put back on the road: in the middle of the half that is worth more now, never on the fault
  dry(s, t) {
    s = this.wrap(s)
    const k = SPLITS.findIndex((q) => s > q.from - 12 && s < q.to + 3)
    return k < 0 ? 0 : 4.3 * pick(k, t, 25)
  }
  // Where the high road of a stretch stops short, in metres of the lap
  end(q) {
    return Math.floor(q.to / this.c.size) * this.c.size + this.c.size
  }
  // Is this kart inside a block that stands higher than it does? Then where it belongs: {s, side, end: it came against the end of the block}
  bar(p, t) {
    const q = this.split(p.s)
    if (!q || p.side * q.up <= 0) return null
    const s = this.wrap(p.s),
      d = this.end(q) - s
    if (
      this.step(q.drop && d < 0.6 ? s + d - 0.6 : s, t) < 0.15 ||
      this.c.ground(p.x, p.z) + 0.32 - p.y < 0.15
    )
      return null
    const o = (this.out ??= { s: 0, side: 0, end: false })
    if (p.under) {
      o.s = p.s
      o.side = -0.3 * q.up
      o.end = false
      return o
    }
    if (!q.drop || d > 3 || this.c.ground(p.x, p.z) + 0.32 - p.y < 0.25) return null
    o.s = p.s + d + 0.25
    o.side = p.side - 0.09 * q.up
    o.end = true
    return o
  }
}
// What a half of stretch k is worth to a kart that enters it at t with speed v, in metres won against the plain road. The outside is the longer way.
export function worth(k, high, t, v = 37) {
  const q = SPLITS[k]
  let sum = 0
  for (let i = 0; i < 6; i++) {
    const u = (i + 0.5) / 6,
      w = t + (u * (q.to - q.from)) / v,
      r = rate(w),
      f = deep(w)
    sum += high
      ? PUSH.cap * q.gain[0] * (r < 0 ? r * PUSH.back : Math.min(1, r))
      : PUSH.cap * PUSH.glass * q.gain[1] * (1 - f) - 24 * PUSH.lava * q.gain[2] * f
  }
  return ((sum / 6) * 0.8 * (q.to - q.from)) / v - (high ? q.longer : 0)
}
export const pick = (k, t, v) => SPLITS[k].up * (worth(k, true, t, v) > worth(k, false, t, v) ? 1 : -1)
// What the lane signals show: the half to take for whoever gets there in a moment, -1 left, 1 right. Decided once for the whole orbit: where both halves are worth nearly the same the better one changes
// back and forth within half a second, and a sign that does that says nothing. So every piece shorter than HOLD goes to its neighbours, the shortest first. A list per stretch: [phase it begins, side]
const HOLD = 2,
  READ = 1.8,
  START = { until: 4, at: 2.8, v: 28 } // START: the field comes to the first pair 2.2 to 3.4 s after green, slower than ever again
const plan = [],
  opening = []
function decide(k) {
  const P = CLOCK.period,
    n = Math.round(P * 20),
    v = Array.from({ length: n }, (_, i) => pick(k, i / 20 + READ, 38)),
    L = []
  for (let i = 0; i < n; i++) if (v[i] !== v[(i + n - 1) % n]) L.push([i / 20, v[i]])
  if (!L.length) return [[0, v[0]]]
  const long = (i) => (((L[(i + 1) % L.length][0] - L[i][0]) % P) + P) % P
  while (L.length > 2) {
    let m = 0
    for (let i = 1; i < L.length; i++) if (long(i) < long(m)) m = i
    if (long(m) >= HOLD) break
    const j = (m + 1) % L.length
    L.splice(Math.max(m, j), 1)
    L.splice(Math.min(m, j), 1)
  }
  return L
}
function planned(L, t) {
  const P = CLOCK.period,
    x = ((t % P) + P) % P
  let q = L.length - 1
  for (let i = 0; i < L.length && L[i][0] <= x; i++) q = i
  return L[q][1]
}
export function signal(k, t) {
  const L = (plan[k] ??= decide(k))
  if (k === 0) {
    // the first pair is read from the grid: one word from the first red light until all are past it, and on until the plan says the same for good
    if (!opening.length) {
      const side = pick(0, START.at, START.v)
      let u = START.until
      for (let i = 0; i <= HOLD * 20; i++)
        if (planned(L, START.until + i / 20) === side) u = START.until + i / 20
      opening.push(side, u)
    }
    if (t < opening[1]) return opening[0]
  }
  return t < L[0][0] && L[0][0] < HOLD ? L[0][1] : planned(L, t) // no change right after the start either
}
// The side a rival decides on, once per stretch. A good driver works out how the tide will stand when he gets there, a weaker one goes by
// what he sees now, and everybody misjudges now and then. dice: 0..1, skill: 0..1
export const planSide = (k, at, v, now, skill, dice) => {
  const side = pick(k, skill > 0.45 || dice > 0.6 ? at : now, v)
  return dice < 0.16 * (1 - skill) ? -side : side
}
