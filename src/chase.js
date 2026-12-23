// The camera behind the kart, the boost seen from it, and the picture between two ticks. For the eye only: nothing in the rules reads it.
//   chase.step(race,c)        once a tick, after the rules            chase.event(type,strength)   what happened to the player
//   chase.put(a) … back()     karts and camera stand at a, 0..1, between the last tick and this one, so that any clock runs smoothly
//   chase.tail                m from the middle of the kart to its last bolt
//   chase.spot(), place()     where the camera stands and looks       chase.breathe()              how fast the clock may run in this frame
// It never jerks: everything it does has a weight. What jumps in the rules (a hit, a landing, a slide that starts) moves the kart in the picture at
// once, and the camera follows. No shaking anywhere. lab/next/feel/smooth.mjs measures it.
// A map that has something standing beside or in its road gives course.sight(p) -> [from,to] or null: metres from the centre line between
// which the camera has to stay while the player is at p.s, p.side. One place for a fault, a wall, a pillar, a house.
import { angle, STEP } from './course.js'
import { clamp, lerp, PI } from './mesh.js'
import { laneOf } from './routes.js'
const { sin, cos, abs, exp, max, min, sqrt, hypot, atan2 } = Math
const calm = matchMedia('(prefers-reduced-motion: reduce)')
export const PACE = [1, 1.15, 1.3, 1.45],
  TRIAL = 1 // the clock by class, and the class of every time trial
// up, back: m above and behind the kart. tip: rad the camera looks down. lens, degrees from top to bottom: standing, at full speed, boost, burn
export const SETS = [
  { name: 'Low', up: 2.6, back: 6.5, tip: 0.085, lens: [64, 71, 82, 85] },
  { name: 'Middle', up: 3.2, back: 7.5, tip: 0.11, lens: [62, 69, 80, 83] },
  { name: 'High', up: 3.8, back: 8.5, tip: 0.135, lens: [60, 66, 77, 80] },
]
const smooth = (x) => x * x * (3 - 2 * x),
  SHOT = 0.13 // SHOT: heading the leap on Io is filmed at, see step
const BREATH = 2,
  HELD = 0.5 // pictures a boost holds its breath, and how fast the clock runs meanwhile
// How quickly each thing follows, 1/s: the higher, the closer. All without overshoot
const W = {
  lid: 14,
  sill: 9,
  look: 19,
  swing: 9,
  roll: 8,
  slope: 9,
  up: 13,
  air: 13,
  x: 13,
  z: 13,
  lens: 6,
  wider: 13,
  back: 8,
  sway: 9,
  squat: 15,
  rush: 12,
  flow: 6,
}
const LINE = [
    'x',
    'y',
    'z',
    'side',
    'air',
    'steer',
    'roll',
    'spring',
    'tilt',
    'speed',
    'whip',
    'stuntAt',
    's',
  ],
  TURN = ['a', 'heading', 'travel']
const EYE = [
  'high',
  'lid',
  'sill',
  'look',
  'air',
  'swing',
  'up',
  'slope',
  'roll',
  'lens',
  'back',
  'wide',
  'squat',
  'rush',
  'flow',
  'from',
  'to',
  'x',
  'z',
  'sway',
  'sky',
]
const AXES = [
    ['x', 'vx'],
    ['y', 'vy'],
    ['z', 'vz'],
  ],
  FLAT = 0.06,
  STEEP = 0.14 // m in one tick that nobody notices, sideways and up
const HEAD = 1.1,
  OPEN = 6,
  ROOF = 2.4 // under a bridge the lens stays HEAD below its surface. OPEN: m above the kart, nothing overhead. ROOF: a floor lower than that over his feet is a step beside him, not a roof
const ROOM = 0.11,
  FREE = 60 // ROOM of half the picture: at least so much road stays visible below the kart. FREE: no limit from the map
// The larger, the smaller of two, without a corner where they meet. k: how wide the bend is
const over = (a, b, k) => (a + b + sqrt((a - b) ** 2 + k * k)) / 2,
  under = (a, b, k) => -over(-a, -b, k)
export class Chase {
  constructor(set = 1) {
    this.set = set
    this.tail = 2.6
    this.now = {}
    this.was = {}
    this.at = {}
    this.reset(null)
  }
  get spec() {
    return SETS[this.set] ?? SETS[1]
  }
  next() {
    this.set = (this.set + 1) % SETS.length
    return this.spec.name
  }
  reset(race) {
    this.race = race
    const p = race?.player,
      N = this.now
    for (const n of EYE) N[n] = 0
    this.lane = 0
    this.turn = this.tip = this.goal = this.lean = 0
    this.over = ''
    Object.assign(N, {
      lid: (p?.y ?? 0) + OPEN,
      sill: (p?.y ?? 0) - OPEN,
      look: p?.a ?? 0,
      up: p?.y ?? 0,
      lens: this.spec.lens[0],
      from: -FREE,
      to: FREE,
    }) // x, z: how far the camera lags behind the kart
    Object.assign(this.was, N)
    Object.assign(this.at, N)
    this.speed = Object.fromEntries(EYE.map((n) => [n, 0]))
    this.push = {}
    this.last = p ? { x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, on: false } : null
    this.breath = 0
    this.buzz = 0
    this.lit = false
    this.fresh = 0
    this.a = 1
    this.karts = race
      ? [p, ...race.cars].map((k) => ({
          k,
          was: this.note(k, {}),
          now: this.note(k, {}),
          real: this.note(k, {}),
          off: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 },
          x: k.x,
          y: k.y,
          z: k.z,
          dx: 0,
          dy: 0,
          dz: 0,
          on: false,
          step: false,
        }))
      : []
    this.time = this.then = race?.time ?? 0
  }
  note(k, o) {
    for (const n of LINE) o[n] = k[n]
    for (const n of TURN) o[n] = k[n]
    return o
  }
  // The rules sometimes set a kart over by half a metre from one tick to the next: out of a rail, out of another kart, up a step in the ground, and a hit
  // throws him from one way into another. The drawn kart gets there within a tenth of a second instead. What he really drives is not touched
  glide(q, c, h) {
    const { k, off: o } = q,
      dx = c.dx(k.x - q.x),
      dy = k.y - q.y,
      dz = k.z - q.z
    if (dx * dx + dz * dz > 9 || abs(dy) > 4) {
      for (const n in o) o[n] = 0
      q.on = false
    } // put back on the road
    else {
      // Against the way of the tick before. Such a thing lasts one tick: twice in a row it is a new way, or a ramp, and he is really driving it
      const ex = dx - q.dx,
        ey = dy - q.dy,
        ez = dz - q.dz,
        m = hypot(ex, ez),
        far = m > FLAT,
        up = abs(ey) > STEEP
      q.step = q.on && !q.step && (far || up)
      if (q.step) {
        if (far) {
          const u = 1 - FLAT / m
          o.x -= ex * u
          o.z -= ez * u
        }
        if (up) o.y -= ey - STEEP * Math.sign(ey)
      } else {
        q.dx = dx
        q.dy = dy
        q.dz = dz
        q.on = true
      }
      const w = 22,
        e = exp(-w * h)
      for (const [a, b] of AXES) {
        const t = (o[b] + w * o[a]) * h
        o[a] = (o[a] + t) * e
        o[b] = (o[b] - w * t) * e
      }
      const r = hypot(o.x, o.z)
      if (r > 0.6) {
        o.x *= 0.6 / r
        o.z *= 0.6 / r
      }
      o.y = max(-0.4, min(0.4, o.y)) // never deep in a rail or in the road
    }
    q.x = k.x
    q.y = k.y
    q.z = k.z
    this.note(k, q.now)
    q.now.x += o.x
    q.now.y += o.y
    q.now.z += o.z
  }
  // Follows `to` like something with a weight and never swings past it. Exact for any length of a tick, so every class looks the same
  go(n, to, h, w = W[n]) {
    const N = this.now,
      v = this.speed
    if (this.push[n]) {
      const q = this.push[n] * (1 - exp(-32 * h))
      this.push[n] -= q
      v[n] += q
    } // a blow arrives within 50 ms, not from one tick to the next
    const d = N[n] - to,
      q = (v[n] + w * d) * h,
      e = exp(-w * h)
    N[n] = to + (d + q) * e
    v[n] = (v[n] - w * q) * e
  }
  blow(n, x) {
    this.push[n] = (this.push[n] || 0) + x
  }
  event(type, strength = 1) {
    const p = this.race?.player,
      still = calm.matches
    if (!p) return
    if (type === 'boost') {
      const fresh = !this.lit
      this.lit = true
      if (!still) {
        this.blow('back', fresh ? 9 : 4)
        this.blow('squat', fresh ? 1.6 : 0.8)
        this.blow('lens', fresh ? 70 : 30)
        if (fresh) {
          this.breath = BREATH
          this.race.slow = HELD
        }
      }
      this.fresh = 0.32
    }
    if (type === 'reset') return this.reset(this.race)
    if (!still && type === 'crash') this.blow('sway', -(p.wallSide || 0) * 0.5 * min(1, strength)) // leans away from the rail it hit
  }
  // Between two ticks everything is drawn a little late. Where picture and tick come equally fast (Rookie on a 60 Hz screen) that would be the same delay
  // for a whole race, so the clock moves on by up to half a percent until the pictures lie right behind the ticks. dt, rest: s of the race
  creep(dt, rest) {
    const lag = 1 - rest / STEP
    return abs(dt / STEP - Math.round(dt / STEP)) < 0.02 && lag > 0.06
      ? min(0.005 * dt, (lag - 0.06) * STEP)
      : 0
  }
  // The clock of this frame: a boost starts with two pictures in which the world runs at half speed
  breathe() {
    const slow = this.breath > 0 ? HELD : 1
    if (this.breath > 0) this.breath--
    return (this.race.slow = slow)
  }
  step(race, c) {
    const p = race.player,
      h = STEP / (race.pace || 1),
      N = this.now,
      S = this.spec,
      V = this.speed,
      still = calm.matches,
      f = (r) => 1 - exp(-r * h)
    Object.assign(this.was, N)
    this.then = this.time
    this.time = race.time
    for (const q of this.karts) {
      const o = q.was
      q.was = q.now
      q.now = o
      this.glide(q, c, h)
    }
    const P = this.karts[0].now // the player as he is drawn
    const v = clamp(p.speed / 38),
      boost = p.boost > 0
    if (!boost) this.lit = false
    this.fresh = max(0, this.fresh - h)
    if (this.fresh < 0.27) this.breath = 0 // also when no picture was drawn meanwhile
    // Where it looks: along the way of travel, and a little into the bend ahead
    const R = c.road.routes,
      on = p.side > 500,
      l = p.leap,
      w = smooth(N.wide),
      road = on ? R.way(p, 5) : c.at(p.s + 5),
      ahead = on ? R.way2(p, 17) : c.at(p.s + 17)
    let to =
      l && race.way
        ? p.heading + 0.37 * angle(race.way.at(l.t + 9).a - p.heading) + w * 0.95 * angle(SHOT - p.heading)
        : p.heading + 0.23 * angle(road.a - p.heading) + 0.18 * angle(ahead.a - p.heading)
    // Another road under him bends another way: the camera takes that over within half a second
    const swap = R && this.lane !== laneOf(p.side)
    if (swap) this.turn = angle(this.goal - to)
    if (R) {
      to += this.turn
      this.turn *= exp(-5 * h)
      this.goal = to
      this.high(p, h)
      N.sky = clamp(N.sky + (p.thrown > 0 ? h / 0.7 : -h / 0.5))
    } else N.high = p.air
    this.go('look', N.look + angle(to - N.look), h)
    // In a slide it hangs behind: the kart shows its flank and moves to the outside, the bend opens on the inside
    this.go(
      'swing',
      (still ? 0.4 : 1) * (p.drift * (0.105 + 0.05 * clamp(p.charge)) + 0.018 * p.steer * v),
      h
    )
    this.go(
      'roll',
      (still ? 0 : -p.steer * 0.02 - p.drift * 0.034) + (p.wall > 0 ? p.wallUp * 0.15 * p.lean : 0),
      h
    ) // wall: riding a rock face, see tide.js
    const lies = c.still ? 'still' : 'ground',
      X = p.x - 4 * sin(N.look),
      Z = p.z + 4 * cos(N.look),
      x1 = p.x + 13 * sin(N.look),
      z1 = p.z - 13 * cos(N.look),
      near = on ? c.floor(p.side, X, Z) : c[lies](X, Z),
      far = on ? c.floor(p.side, x1, z1) : c[lies](x1, z1) // still: the land without a rising block
    let up = clamp((far - near) / 17, -0.24, 0.24)
    if (R) {
      if (swap) this.tip = this.lean - up
      up += this.tip
      this.tip *= exp(-5 * h)
      this.lean = up
      this.lane = laneOf(p.side)
      this.roof(p, c, R, h)
    }
    this.go('slope', up, h)
    // The camera hangs on the kart by soft ropes. As long as the kart runs evenly it stands exactly behind it; a hit, a hop or a landing
    // throws the kart, not the camera
    const o = this.last,
      dx = c.dx(P.x - o.x),
      dy = P.y - o.y,
      dz = P.z - o.z,
      air =
        (c.data.place || N.sky > 0
          ? min(N.high, 4)
          : race.shelf
            ? min(N.high, p.vy < 0 && !p.leap ? 34 : 7)
            : N.high) *
          0.24 *
          (1 - N.wide) -
        1.7 * smooth(N.sky)
    if (dx * dx + dz * dz > 9 || abs(dy) > 4) {
      N.x = N.z = V.x = V.z = V.up = 0
      N.up = P.y
      N.high = p.air
      N.lid = P.y + OPEN
      N.sill = P.y - OPEN
      V.lid = V.sill = 0
      this.over = ''
      N.air = V.air = 0
      o.on = false
    } // put back on the road
    else {
      const vx = dx / h,
        vy = dy / h,
        vz = dz / h
      if (o.on) {
        V.x += o.vx - vx
        V.up += o.vy - vy
        V.z += o.vz - vz
      }
      N.up += dy
      this.go('x', 0, h)
      this.go('z', 0, h)
      this.go('up', P.y - air, h)
      this.go('air', air, h)
      o.vx = vx
      o.vy = vy
      o.vz = vz
      o.on = true
    }
    o.x = P.x
    o.y = P.y
    o.z = P.z
    const lens = S.lens,
      fast = lerp(lens[0], lens[1], v),
      want = still ? fast + (boost ? 4 : 0) : p.burn > 0 ? lens[3] : boost ? lens[2] : fast
    this.go('lens', want, h, boost ? W.wider : W.lens)
    this.go('back', still ? 0 : boost ? 0.35 : -0.3 * v, h)
    this.go('sway', 0, h)
    this.go('squat', boost && !still ? 0.022 : 0, h)
    this.go('rush', (boost ? (p.burn > 0 ? 1.7 : 1) : 0) + (this.fresh > 0 ? 0.4 : 0), h)
    this.go('flow', clamp((abs(p.speed) * (race.pace || 1) - 24) / 42), h)
    const [a, b] = (!on && c.sight?.(p)) || [-FREE, FREE]
    N.from += (a - N.from) * f(N.from < -20 && a > -20 ? 60 : 8)
    N.to += (b - N.to) * f(N.to > 20 && b < 20 ? 60 : 8)
    // The leap on Io's last lap: swing round until Jupiter stands behind the kart, step back and zoom in, so that the
    // planet grows and the kart does not. Back in time to see the landing.
    const fly = l?.fly,
      u = fly ? (l.t - (fly.t0 ?? race.way.lip)) / fly.run : 1
    N.wide = clamp(
      N.wide + (!still && fly && race.eruption && ((1 - u) * fly.run) / p.speed > 1.4 ? 0.024 : -0.036)
    )
    // Wheels on the edge of the road: for the pad, the picture stays quiet
    const edge = abs(c.road.edge(p.s, p.side) + 1.3),
      kerb =
        p.air < 0.1 && !l && abs(p.speed) > 9
          ? max(clamp(1.35 - edge * 1.6), 0.75 * c.road.rub(p.s, p.side, race.time))
          : 0
    this.buzz = lerp(this.buzz, kerb * v, 0.35)
  }
  // Height over the road below him, for the camera. Over an edge it changes by metres from one tick to the next: the camera sees it change at 20 m/s
  high(p, h) {
    const N = this.now
    N.high = min(p.air, N.high + 20 * h)
    if (p.air < N.high) N.high = max(p.air, N.high - 60 * h)
  }
  // A floor over his head: the lens stays below it, and goes down in time. A floor he has fallen from: the lens stays above it until it is past its edge
  roof(p, c, R, h) {
    const N = this.now,
      b = this.spec.back,
      sx = sin(N.look),
      sz = -cos(N.look),
      feet = p.y - 0.32,
      own = laneOf(p.side),
      at = (d) => R.over(p.x + d * sx, p.z + d * sz, feet, own),
      high = (d) => {
        const y = at(d)
        return y > feet + ROOF ? y : Infinity
      }
    const kart = min(high(0), high(8), high(-0.4 * b)),
      lens = at(-b),
      step = lens < feet + ROOF,
      low = step ? kart : min(kart, lens)
    if (low > 1e6) this.over = ''
    else if (!this.over) this.over = kart < 1e6 ? 'under' : 'above'
    this.go('lid', this.over === 'under' ? low - HEAD : p.y + OPEN, h)
    this.go('sill', lens < 1e6 && (step || this.over === 'above') ? lens + 0.9 : p.y - OPEN, h)
  }
  put(a) {
    this.a = a = min(1, a)
    for (const n of EYE) this.at[n] = lerp(this.was[n], this.now[n], a)
    if (!this.race || this.held) return
    const c = this.race.course
    this.held = true
    for (const { k, was, now, real } of this.karts) {
      this.note(k, real)
      const dx = c.dx(now.x - was.x),
        dz = now.z - was.z,
        b = dx * dx + dz * dz > 9 ? 1 : a // put back on the road: no way between
      for (const n of LINE)
        if (now[n] !== undefined && was[n] !== undefined) k[n] = was[n] + (now[n] - was[n]) * b
      for (const n of TURN)
        if (now[n] !== undefined && was[n] !== undefined) k[n] = was[n] + angle(now[n] - was[n]) * b
      k.x = was.x + dx * b
    }
    this.race.time = lerp(this.then, this.time, a)
  }
  back() {
    if (!this.held) return
    this.held = false
    for (const { k, real } of this.karts) {
      for (const n of LINE) if (real[n] !== undefined) k[n] = real[n]
      for (const n of TURN) if (real[n] !== undefined) k[n] = real[n]
    }
    this.race.time = this.time
    this.a = 1
  }
  get lag() {
    return this.a >= 1 ? 0 : (1 - this.a) * STEP
  }
  spot(p, c, reverse, tall = 0) {
    const A = this.at,
      S = this.spec,
      w = smooth(A.wide),
      look = A.look + (reverse ? PI : 0),
      from = look - (reverse ? 0 : A.swing),
      range = lerp(S.back + A.back, 17.5, w)
    let x = p.x + A.x - range * sin(from),
      z = p.z + A.z + range * cos(from)
    if (A.from > -20 || A.to < 20) {
      const q = c.project(x, z, p.s),
        side = clamp(q.side, A.from, A.to)
      if (side !== q.side) {
        const r = c.at(q.s, side)
        x = r.x
        z = r.z
      }
    }
    let y = A.up + lerp(S.up + tall, 3.14, w) - A.slope * (reverse ? -1 : 1) * 0.67 * range * (1 - w)
    // Never in the ground, and never a crest between lens and kart
    y = over(y, c.ground(x, z, p.y) + 1.3, 0.5)
    for (const q of [0.4, 0.72])
      y = over(
        y,
        p.y + 1 + (c.ground(p.x + (x - p.x) * q, p.z + (z - p.z) * q, p.y) + 0.55 - p.y - 1) / q,
        0.5
      )
    if (c.road.routes) y = under(over(y, A.sill, 0.5), A.lid, 0.5)
    return Object.assign((this.view ??= {}), { x, y, z, range, look, w })
  }
  place(cam, p, c, race, reverse, narrow = 0) {
    const { x, y, z, look, w, range } = this.view,
      A = this.at,
      S = this.spec,
      air = c.data.place ? min(A.high, 4) : A.high
    cam.position.set(x, y, z)
    cam.fov = lerp(A.lens, 41, w) + narrow
    let down =
      lerp(
        -S.tip +
          0.075 * smooth(clamp(1 - race.time * 0.88)) +
          (reverse ? -0.71 : 0.71) * A.slope -
          min(air, 6) * 0.004,
        -0.082,
        w
      ) -
      0.13 * smooth(A.sky)
    // The whole kart stays in the picture, whatever its length and the slope: the lens tips down as far as its tail needs
    if (!reverse)
      down = under(
        down,
        Math.atan(Math.tan((cam.fov * PI) / 360) * (1 - ROOM)) -
          atan2(y - under(A.up + A.air, p.y, 0.3) + 0.05, max(0.8, range - this.tail)),
        0.03
      )
    cam.rotation.set(
      down + (c.turn ? 0.05 + 0.08 * sin(look) ** 2 : 0),
      -look - (reverse ? 0 : 0.5 * A.swing),
      A.roll + A.sway * 0.2,
      cam.rotation.order
    )
  }
}
