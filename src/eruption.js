// THE ERUPTION LAP: Io's last lap. Pure rules, no rendering: the same race time and seed always give the same lap.
// The volcano blows when the player starts the last lap, or a few seconds after a rival who is ahead. Lava bombs fall on the road, each behind a glowing mark.
// The bowl beside s 1200-1315 fills with lava until it has swallowed the road, a barrier turns everyone onto a steel
// deck, and the deck throws them over the lake, towards Jupiter, to land just before the finish.
//
// The deck has its own coordinates (t, q): metres along its path and metres to the right of it. The path runs on
// through the air and ends on the centre line, so a kart in a leap is always somewhere on the lap as well: at()
// gives the s that belongs to each t. It only grows, so places, splits and ghosts keep working.
import { clamp, lerp, random } from './mesh.js'
import { angle } from './course.js'

const ease = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
export const SHUT = 16,
  WAIT = 6 // s after the blast; s the blast waits for the player. The quickest kart needs 23 s
// from the line to the barrier, so the road is closed before anyone gets there
const COMES = 950,
  OUT = 12 // m of the lap where the first kart of the last lap shuts it, 2 s before the barrier; s the lava waits at most
export const BACK = 1040 // m of the lap, see burns()
const YARD = [930, 1310] // the deck goes up only while nobody is here, so nobody sees it appear or stands under it
export const LAKE = {
  x: -90,
  z: 45,
  west: -240,
  east: 10,
  north: -10,
  south: 170, // a point in it, and a box around all of it
  low: -13,
  road: -10.4,
  full: -6.2,
} // level at the start, while the road is dry (its outer edge lies at -10.36), and full: road under from s 1212 to 1314
export const FUNNEL = [1022, 1070]
const TURN = { side: 5, radius: 25, ease: 10, heading: 0.52 }, // where the barrier starts, and where the deck does
  HALF = 7.2,
  RUN = 20,
  SLOPE = 0.2,
  LAND = [1352, 1363],
  END = 1372 // half width; straight before the lip; its slope; landings at 38 and at 53 m/s
const SMOOTH = [46, 126] // metres of the path over which s is evened out
const ROLL = 0.95 // from the middle of a kart to what touches the rail
export const FLOOR = 38,
  TOPS = 53 // the deck brings everyone up to this, so nobody falls short

// Where bombs fall: [s, metres of road they are spread over]. Clear of ramps, of the barrier and of the two hard corners.
const ZONES = [
  [132, 30],
  [196, 34],
  [404, 30],
  [462, 26],
  [590, 20],
  [742, 30],
  [866, 20],
  [934, 26],
  [1006, 16],
]
export const BOMB = { warn: 2.2, gone: 1.4, beat: 2.6, r: 2.6, touch: 0.35, early: 46, late: 29, tail: 14 } // s of warning, s it stays hot, s between volleys, radius,
// m/s of the first and the last kart they are meant for, and s more after that one
// touch: how far into a kart the heat reaches. The clear lane is at least 5.5 m wide
const HIT = 0.62 // share of speed left after one

export class Eruption {
  constructor(course, seed = 1, rookie = false) {
    this.c = course
    this.t0 = this.first = null
    this.t = -1
    this.up = false
    this.closed = [FUNNEL[1], 1318] // the stretch nobody drives while the deck is up
    this.from = null
    this.fill = SHUT
    this.past = [] // when it shut, when the lava begins to rise, and who was behind the barrier in that moment
    this.lay()
    this.rain(random((seed * 9301 + 49297) >>> 0), rookie)
  }
  // Called by the rivals, whose clock runs on after the player's finish. t runs from the blast.
  step(time, player, karts, laps) {
    this.karts = karts
    if (this.t0 === null) {
      if (this.first === null && karts.some((k) => k.lap >= laps)) this.first = time
      if (this.first === null || (player.lap < laps && time - this.first < WAIT)) return this.t
      this.t0 = time
    }
    this.t = time - this.t0
    const L = this.c.len
    if (this.from === null) this.close(karts, laps)
    else if (this.past.length) {
      // the lava waits at the edge of the road until they are out, but not for ever
      const all = this.past
      for (let i = all.length - 1; i >= 0; i--) {
        const d = all[i].s - Math.floor(all[i].s / L) * L
        if (d < FUNNEL[0] || d >= this.closed[1] || this.t >= this.from + OUT) all.splice(i, 1)
      }
      if (all.length) this.fill = this.t
    }
    if (!this.up) {
      if (
        this.from !== null ||
        karts.every((k) => {
          const d = k.s - Math.floor(k.s / L) * L
          return d < YARD[0] || d > YARD[1]
        })
      ) {
        this.up = true
        this.c.deck = this.over
      }
    }
    return this.t
  }
  get on() {
    return this.t0 !== null
  } // up: deck and barrier stand. shut: they count
  get shut() {
    return this.from !== null
  }
  // It shuts from SHUT on, as soon as nobody is right at the barrier, and in any case before the first kart of the last lap is there
  close(karts, laps) {
    const L = this.c.len
    let near = false,
      first = false
    for (const k of karts) {
      const d = k.s - Math.floor(k.s / L) * L
      if (k.lap >= laps && d >= COMES && d < this.closed[1]) first = true
      else if (d >= FUNNEL[0] - 10 && d < FUNNEL[1] + 5) near = true
    }
    if (!first && (this.t < SHUT || near)) {
      if (this.t >= SHUT) this.fill = this.t
      return
    }
    this.from = this.t
    this.fill = Math.max(SHUT, this.t)
    for (const k of karts) {
      const d = k.s - Math.floor(k.s / L) * L
      if (d >= FUNNEL[0] && d < this.closed[1]) this.past.push(k)
    }
  }
  free(k) {
    for (let i = 0; i < this.past.length; i++) if (this.past[i] === k || this.past[i].of === k) return true
    return false
  } // behind the barrier when it shut: he drives on as if it were not there. of: whose mirror among the rivals this is
  // The diversion opens to the right. Point back up the chute at the
  // same progress even if the kart stopped against the angled barrier.
  atTurn(k) {
    const s = k.s % this.c.len
    return this.shut && !this.free(k) && s >= FUNNEL[0] - 22 && s <= FUNNEL[1] + 20 && !k.leap?.fly
  }
  realign(k) {
    if (k.leap) return // Race.reset centres a kart already on the steel.
    const here = this.c.at(k.s, TURN.side)
    const d = (k.s % this.c.len) + 14 - FUNNEL[1]
    const next = d < 0 ? this.c.at(k.s + 14, TURN.side) : this.at(d)
    Object.assign(k, here, { side: TURN.side, a: Math.atan2(next.x - here.x, here.z - next.z) })
  }
  level(t = this.t) {
    return t < 3
      ? LAKE.low
      : t < SHUT
        ? lerp(LAKE.low, LAKE.road, (t - 3) / (SHUT - 3))
        : lerp(LAKE.road, LAKE.full, ease((t - this.fill) / 5))
  }

  // ------------------------------------------------------------ the deck and the flight
  lay() {
    const c = this.c,
      P = (this.P = []),
      s0 = FUNNEL[1],
      a0 = c.at(s0, TURN.side)
    let { x, z, a } = a0,
      k = 0
    P.push({ x, z, a })
    // Ease into the bend, hold it, ease out just in time to point at the lake.
    while (angle(TURN.heading - a) > 0.004) {
      const left = angle(TURN.heading - a),
        most = 1 / TURN.radius
      k = Math.min(k + most / TURN.ease, most, Math.sqrt((2 * left * most) / TURN.ease) + 0.0012)
      a += k
      x += Math.sin(a)
      z -= Math.cos(a)
      P.push({ x, z, a })
    }
    for (let i = 0; i < RUN; i++) {
      x += Math.sin(a)
      z -= Math.cos(a)
      P.push({ x, z, a })
    }
    this.lip = P.length - 1
    // Through the air: a cubic from the lip to the centre line, then along it.
    const e = c.at(LAND[0]),
      l = Math.hypot(e.x - x, e.z - z) * 0.36
    const X = [x, x + Math.sin(a) * l, e.x - Math.sin(e.a) * l, e.x],
      Z = [z, z - Math.cos(a) * l, e.z + Math.cos(e.a) * l, e.z]
    const at = (V, u) =>
      V[0] * (1 - u) ** 3 + 3 * V[1] * u * (1 - u) ** 2 + 3 * V[2] * u * u * (1 - u) + V[3] * u ** 3
    let px = x,
      pz = z,
      run = 0
    for (let i = 1; i <= 900; i++) {
      const u = i / 900,
        qx = at(X, u),
        qz = at(Z, u),
        d = Math.hypot(qx - px, qz - pz)
      run += d
      if (run >= 1) {
        run -= 1
        const f = 1 - run / d,
          h = Math.atan2(qx - px, -(qz - pz))
        P.push({ x: lerp(px, qx, f), z: lerp(pz, qz, f), a: h })
      }
      px = qx
      pz = qz
    }
    this.touch = P.length - 1
    for (let s = LAND[0] + 1 - run; s <= END; s++) {
      const p = c.at(s)
      P.push({ x: p.x, z: p.z, a: p.a })
    }
    this.last = P.length - 1
    // The s of every metre: the foot of the perpendicular on the centre line, followed step by step round the bend.
    let s = s0
    for (const p of P) {
      p.s = s = Math.max(s + 0.02, c.project(p.x, p.z, s).s)
    }
    // Round the middle of the bend that foot runs 110 m in five steps. Spread it out: the standings follow no leaps.
    for (let i = SMOOTH[0]; i < SMOOTH[1]; i++)
      P[i].s = lerp(P[SMOOTH[0]].s, P[SMOOTH[1]].s, (i - SMOOTH[0]) / (SMOOTH[1] - SMOOTH[0]))
    // Height of the deck, in the terms of course.ground: level with the road, a flat bridge, then the lip.
    const y0 = c.ground(a0.x, a0.z)
    let y = y0
    for (let t = 0; t <= this.lip; t++) {
      // Up over the old ramp, whose corner it crosses, then level, then the lip
      const up =
        0.06 * ease((t - 3) / 6) * ease((32 - t) / 8) + SLOPE * ease((t - this.lip + RUN + 14) / (RUN + 6))
      y += up
      P[t].y = Math.max(y, c.ground(P[t].x, P[t].z) + 0.05 * ease(t / 6))
    }
    const xs = P.slice(0, this.lip + 1).map((p) => p.x),
      zs = P.slice(0, this.lip + 1).map((p) => p.z)
    this.box = [
      Math.min(...xs) - HALF,
      Math.max(...xs) + HALF,
      Math.min(...zs) - HALF,
      Math.max(...zs) + HALF,
    ]
    this.half = HALF
    // course.ground asks this once the deck is up, so wheels, shadows, sparks and the camera all find it.
    this.over = (x, z) => {
      const b = this.box
      if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) return -1e9
      const f = this.find(x, z, 0, this.lip)
      return Math.abs(f.q) <= HALF && f.t > 0 && f.t < this.lip ? this.deck(f.t) : -1e9
    }
  }
  deck(t) {
    const P = this.P,
      i = clamp(Math.floor(t), 0, this.lip - 1)
    return lerp(P[i].y, P[i + 1].y, t - i)
  }
  // (x,z) -> (t,q), looking between two metres of the path
  find(x, z, from, to) {
    const P = this.P
    let best = 1e18,
      k = from
    for (let i = from; i <= to; i++) {
      const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2
      if (d < best) {
        best = d
        k = i
      }
    }
    const p = P[k],
      dx = x - p.x,
      dz = z - p.z
    return {
      t: clamp(k + dx * Math.sin(p.a) - dz * Math.cos(p.a), 0, this.last),
      q: dx * Math.cos(p.a) + dz * Math.sin(p.a),
    }
  }
  at(t, q = 0) {
    const P = this.P,
      i = clamp(Math.floor(t), 0, this.last - 1),
      u = clamp(t - i),
      A = P[i],
      B = P[i + 1],
      a = A.a + angle(B.a - A.a) * u
    return {
      x: lerp(A.x, B.x, u) + q * Math.cos(a),
      z: lerp(A.z, B.z, u) + q * Math.sin(a),
      a,
      s: lerp(A.s, B.s, u),
    }
  }
  // Where a ghost was: its tape holds s and side, and on the deck side means q. Null anywhere else.
  replay(s, q) {
    const P = this.P,
      d = s - 2 * this.c.len
    if (d < P[0].s || d > P[this.last].s) return null
    let i = 0
    while (P[i + 1].s < d) i++
    return this.at(i + (d - P[i].s) / (P[i + 1].s - P[i].s), q)
  }
  // Is this kart on the deck, or in the air after it? Keeps k.leap={t,q}, null when it is on the ordinary road.
  follow(k, L) {
    const lap = Math.floor(k.s / L) * L
    if (k.leap) {
      const from = Math.max(0, Math.floor(k.leap.t) - 5),
        f = this.find(k.x, k.z, from, Math.min(this.last, from + 12))
      k.leap.t = f.t
      k.leap.q = f.q
      if (f.t >= this.last - 0.5 || (f.t <= 0 && k.s - lap < FUNNEL[1] - 1)) k.leap = null
    } else if (this.shut && !this.free(k)) {
      const d = k.s - lap
      if (d >= FUNNEL[1] && d < FUNNEL[1] + 12)
        k.leap = { ...this.find(k.x, k.z, 0, 14), fly: null, base: lap }
    }
    return k.leap
  }
  // Where a pilot looks who follows the middle of the way, some metres ahead. Null while that is the ordinary road.
  aim(k, ahead) {
    if (k.leap) return this.at(k.leap.t + ahead)
    if (this.free(k)) return null
    const s = this.sides(k.s + ahead + 8)
    return s && this.c.at(k.s + ahead, (s[0] + s[1]) / 2)
  }
  // The rails of the deck, or the barrier that leads to it. Same answer as road.wall, plus the frame it is in.
  wall(k, air) {
    const f = k.leap,
      w = (this.hit ||= {})
    if (f) {
      const most = f.t <= this.lip ? HALF - ROLL : HALF + 1,
        over = Math.abs(f.q) - most
      if (over <= 0) return null
      const q = Math.sign(f.q) * (most - 0.1)
      return Object.assign(w, {
        over: over * Math.sign(f.q),
        back: q,
        turn: 0,
        guide: f.t > this.lip || air > 1,
        at: this.at(f.t, q),
      })
    }
    const [l, r] = (!this.free(k) && this.sides(k.s)) || []
    if (l === undefined) return null
    const over = k.side < l ? k.side - l : k.side > r ? k.side - r : 0
    if (!over) return null
    const e = this.sides(k.s + 1) || [l, r],
      i = over < 0 ? 0 : 1
    return Object.assign(w, {
      over,
      back: over < 0 ? l + 0.1 : r - 0.1,
      turn: Math.atan(e[i] - [l, r][i]),
      guide: false,
      at: null,
    })
  }
  // Limits for the middle of a kart between the start of the barrier and the deck, null elsewhere or while the road is open.
  sides(s) {
    if (!this.shut) return null
    const L = this.c.len
    return this.funnel(s - Math.floor(s / L) * L)
  }
  funnel(d) {
    if (d < FUNNEL[0] || d > FUNNEL[1] + 12) return null
    const u = clamp((d - FUNNEL[0]) / (FUNNEL[1] - FUNNEL[0])),
      r = this.c.road,
      m = HALF - ROLL
    return [lerp(-r.limit(d, -1), TURN.side - m, u), lerp(r.limit(d, 1), TURN.side + m, ease((u - 0.5) * 2))]
  }
  // Everyone leaves with enough speed and comes down on the same stretch, whatever happens on the way: the height is
  // a parabola over the way flown, not over time, so a boost in the air is only sooner there, never further.
  launch(k) {
    const v = clamp(k.speed, FLOOR, TOPS),
      to = this.landing(v),
      run = to - this.lip,
      T = run / v,
      p = this.at(to)
    const y0 = this.deck(this.lip - 0.001),
      y1 = this.c.ground(p.x, p.z),
      up = SLOPE * run
    k.leap.fly = { run, y0, up, down: y0 + up - y1, time: T }
    return v
  }
  landing(v) {
    const s = lerp(LAND[0], LAND[1], (v - FLOOR) / (TOPS - FLOOR))
    let i = this.touch
    while (i < this.last - 6 && this.P[i].s < s) i++
    return i
  }
  height(f) {
    const u = (f.t - this.lip) / f.fly.run
    return f.fly.y0 + f.fly.up * u - f.fly.down * u * u
  } // course.ground terms
  climb(f, v) {
    const u = (f.t - this.lip) / f.fly.run
    return ((f.fly.up - 2 * f.fly.down * u) / f.fly.run) * v
  }
  // On the road where the lava is now? Only for someone most of a lap behind. The rescue puts him back before the
  // barrier (BACK), never forward, so that it cannot gain a place.
  burns(k) {
    const L = this.c.len,
      d = k.s - Math.floor(k.s / L) * L
    return (
      this.on &&
      !k.leap &&
      !this.free(k) &&
      d > 1195 &&
      d < 1318 &&
      k.air < 0.4 &&
      k.y - 0.32 < this.level() - 0.1
    )
  }

  // ------------------------------------------------------------ bombs
  // A fixed list for the whole lap. Each zone gets a volley every BOMB.beat seconds while anyone may be near: one or
  // two bombs on three lanes, never three, so one lane is always clear. The mark is as large as the bomb is dangerous.
  // Rookie gets one at a time, less often, and sees it coming for longer.
  rain(rand, rookie) {
    const c = this.c,
      B = (this.bombs = []),
      beat = BOMB.beat * (rookie ? 1.6 : 1),
      warn = rookie ? 3 : BOMB.warn
    for (const [s0, long] of ZONES) {
      const from = Math.max(s0 / BOMB.early + 1.4, warn),
        to = s0 / BOMB.late + BOMB.tail
      let free = 1
      for (let at = from + rand() * 1.2; at < to; at += beat) {
        free = (free + 1 + Math.floor(rand() * 2)) % 3 // the clear lane moves every time
        const two = rand() < 0.55 && !rookie && c.road.half(s0) > 8.4,
          skip = rand() < 0.5 ? 1 : 2,
          s = s0 + (rand() - 0.5) * long
        for (const j of two ? [1, 2] : [skip]) {
          const lane = ((free + j) % 3) - 1,
            d = s + (j - 1.5) * 4 * (two ? 1 : 0),
            side = lane * (c.road.half(d) - 1.5),
            p = c.at(d, side)
          B.push({
            at: at + (two ? (j - 1) * 0.22 : 0),
            warn,
            gone: BOMB.gone,
            s: d,
            side,
            x: p.x,
            y: p.y,
            z: p.z,
            a: p.a,
            r: BOMB.r,
            lane,
            free: free - 1,
          })
        }
      }
    }
    B.sort((a, b) => a.at - b.at)
  }
  // The bomb this kart is touching: it has just come down, or is still hot.
  struck(k) {
    if (!this.on || k.air > 1.2) return null
    const L = this.c.len,
      d = k.s - Math.floor(k.s / L) * L
    for (const b of this.bombs) {
      if (b.at > this.t) break
      if (
        this.t < b.at + b.gone &&
        Math.abs(b.s - d) < 5 &&
        (b.x - k.x) ** 2 + (b.z - k.z) ** 2 < (b.r + BOMB.touch) ** 2
      )
        return b
    }
    return null
  }
  // For a driver at s doing v: the marks it can see and will reach while they are dangerous. Fills and returns out.
  threats(s, v, out) {
    out.length = 0
    if (!this.on) return out
    const L = this.c.len,
      d = s - Math.floor(s / L) * L
    for (const b of this.bombs) {
      if (b.at - b.warn > this.t) break
      const ds = b.s - d
      if (this.t > b.at + b.gone || ds < -1 || ds > 75) continue
      const there = this.t + ds / Math.max(v, 12)
      if (there > b.at - 0.5 && there < b.at + b.gone + 0.25) out.push(b)
    }
    return out
  }
  back(k) {
    return Math.floor(k.s / this.c.len) * this.c.len + BACK
  }
  hurt(v) {
    return Math.max(Math.min(v, 15), v * HIT)
  }
}
