// Power-ups. Pure rules, no drawing: the same seed and the same driving give the same race.
// Every one has an answer that pays the kart it was aimed at, so a good driver turns the pack's weapons into speed.
//
//   race.kit=new Kit(race,seed)      race.kit.step(input) once per tick, after the rivals
//   .cores[i]  {s,side,x,y,z,back,type,row}   three in a row, always three different ones. type: what hangs there, 1..7, 0 before the first kart has come near. back: race time from which it stands there again
//   .live[i]   {on,type,s,side,x,y,z,a,age,life,owner,target,phase,q}, a fixed pool. owner, target: 0 player, 1..5 race.cars[k-1], -1 none
//              y is the road there, as course.at gives it, or higher for what flies. An entry keeps its index for life
//              1 slug   phase: bounces so far. q: speed in m/s. target: the kart it will reach next
//              2 vent   phase 0 opening, 1 blowing. q: half width
//              4 cable  s, side, x, y, z: the far end. phase 1: it holds the road, not a kart. q: metres left
//              5 well   phase 0 in flight, 1 open. q: radius
//              7 ring   phase 0 follows, 1 locked, 2 strike. q: radius
//   .by        whose power-up it was, set before 'struck', 'block', 'parry' and 'dodge'
//   karts      item, itemWait, field, burn, stun, tow, immune, see SLOT
// Only this file writes those fields. physics.js and rivals.js read burn and stun where they work out the drive.
import { angle, wrap, STEP as dt } from './course.js'
import { clamp, lerp, random, PI } from './mesh.js'
import { LANE, across, laneOf } from './routes.js'

export const KIT = [
  { id: 1, name: 'Meteor', line: 'A burning rock down the road. It never steers: move over.' },
  { id: 2, name: 'Geyser', line: 'The moon breaks through the road. Hop just before it and ride it.' },
  { id: 3, name: 'Magnetosphere', line: 'Stops one hit. Raised at the last moment, it pays a boost.' },
  { id: 4, name: 'Flux Tube', line: 'A rope of plasma to the kart ahead. Fire again to let go.' },
  { id: 5, name: 'Black Hole', line: 'Drags karts in and slows them. Skim its edge for a sling.' },
  { id: 6, name: 'Solar Flare', line: 'The hardest boost there is, and the hardest to steer.' },
  { id: 7, name: 'Great Red Storm', line: 'Lightning on those ahead. Leave the ring once it stops.' },
]
export const SLOT = { item: 0, itemWait: 0, field: 0, burn: 0, stun: 0, tow: -1, immune: 0 }
export const RULES = {
  calm: 5,
  safe: 3.5,
  back: 2,
  spin: 0.2,
  surge: 1.5, // s without hits at the start, after a hit; until a core is back; until a new one can be used
  reach: [1.8, 1.9], // a core counts within so many metres along and across
  see: 200, // so far ahead of the first kart a row is laid out. It stays like that until the first one comes round again
  slug: { v: 58, over: 20, rear: 40, life: 5, bounce: 2, half: 1.5, high: 1.1, keep: 0.6 }, // keep: share of the angle left after a rail
  vent: {
    ahead: 30,
    behind: 4.5,
    arm: 0.35,
    life: 12,
    after: 4,
    half: 2.1,
    up: 9.5,
    fall: 19,
    early: 0.62,
    low: 5.2,
    ride: 2.6,
  }, // after: s it lasts once it has hit
  field: { time: 5, parry: 0.35, pay: 2.4 },
  tow: {
    far: 90,
    time: 2.5,
    road: 1,
    pull: 22,
    over: 13,
    brake: 3,
    cut: 0.4,
    near: 5,
    best: 16,
    off: [0.25, 2],
  },
  well: { ahead: 55, fly: 0.45, life: 4, r: 8.5, core: 3.4, skim: 4.9, pull: [3, 9], mire: 0.45, sling: 2.6 },
  burn: { time: 1.7 },
  storm: { follow: 1.5, lock: 0.6, flash: 0.4, r: 2.6, near: 7.6, most: 3, rest: 14, again: 20 },
  // what a hit does: share of speed kept, s without drive
  cost: { 1: [0.62, 0.5], 2: [0.62, 1], 5: [0.92, 0.6], 7: [0.58, 0.75] },
}
// Chances of 1 to 7 for the leader, the middle and the last
const DEAL = [
  [24, 42, 34, 0, 0, 0, 0],
  [27, 17, 11, 16, 15, 14, 0],
  [12, 2, 6, 25, 13, 32, 16],
]
// From the mildest to the strongest: Magnetosphere, Geyser, Meteor, Flux Tube, Black Hole, Solar Flare, Great Red Storm
const MILD = [0, 3, 2, 1, 4, 5, 6, 7]
// How many metres further to the side a rival will drive for each of the seven: in the lead, and at the very back. In between by place; the weaker drivers care less
const WANT = [
  [0, 1, 5, 5, -6, -4, 3, -4],
  [0, 1, -6, -3, 4, 3, 7, 8],
]
// Rivals by level. see: share of dangers noticed. ahead: s they look ahead. hop, skim, parry: how often they know the clever answer.
// mercy: s after a hit on the player in which they aim nothing at him. spare: how often they leave the player alone, kind: when he is in the back half. wait: s before they use something anyway.
export const MINDS = [
  { see: 0.35, ahead: 0.8, hop: 0.04, skim: 0, parry: 0, spare: 0.8, kind: 0.95, mercy: 15, wait: [5, 8] },
  {
    see: 0.6,
    ahead: 1.05,
    hop: 0.15,
    skim: 0.12,
    parry: 0.12,
    spare: 0.1,
    kind: 0.6,
    mercy: 8,
    wait: [3, 8],
  },
  {
    see: 0.8,
    ahead: 1.3,
    hop: 0.4,
    skim: 0.55,
    parry: 0.35,
    spare: 0.6,
    kind: 0.6,
    mercy: 8,
    wait: [2.5, 7],
  },
  { see: 0.93, ahead: 1.6, hop: 0.6, skim: 0.8, parry: 0.6, spare: 0.6, kind: 0.6, mercy: 8, wait: [2, 7] },
]
const POOL = 24
// Places that change on the last lap, by course: no cores there, and nothing at all on Io once its road is shut
const KEEP = { 0: [1000, 1376], 1: [1160, 1420], 2: [1790, 1960], 3: [540, 790] }
const SHELTER = new Set([4, 5]) // under ice or rock no lightning comes in
const near = (d, l) => d - l * Math.round(d / l)

// Rows of cores: on straights, clear of ramps and their landings, of strips and last-lap places. The same on every visit.
export function rows(course) {
  const L = course.len,
    n = L > 1200 ? 3 : 2,
    keep = KEEP[course.id],
    out = []
  const price = (s) => {
    let bend = 0,
      cost = 0
    for (let d = -35; d <= 45; d += 10) bend += Math.abs(angle(course.at(s + d + 10).a - course.at(s + d).a))
    cost += 9 * bend
    for (const j of course.jumps) {
      const d = near(s - j.s, L)
      if (d > -48 && d < 100) cost += 8
    }
    for (const p of course.pads) {
      const d = Math.abs(near(s - p.s, L))
      if (d < 24) cost += 3 * (1 - d / 24) + 1
    }
    if (course.road.half(s) < 7.6) cost += 3
    const f = course.road.fork
    if (f && s > f.from - 30 && s < f.to + 20) cost += 8
    if (keep && s > keep[0] - 20 && s < keep[1] + 10) cost += 20
    return cost
  }
  for (let k = 0; k < n; k++) {
    const mid = (L * (k + 0.55)) / n,
      far = (L * 0.4) / n
    let best = 1e9,
      at = mid
    for (let s = mid - far; s <= mid + far; s += 3) {
      if (s < 95 || s > L - 45) continue
      const c = price(s) + (0.9 * Math.abs(s - mid)) / far
      if (c < best) {
        best = c
        at = s
      }
    }
    out.push(at)
  }
  return out
}

export class Kit {
  constructor(race, seed = 1) {
    const c = race.course,
      cpu = race.cpu
    this.dx = c.dx ? (x) => c.dx(x) : (x) => x // on the station the road runs round the inside of a cylinder, x with it
    this.race = race
    this.c = c
    this.cpu = cpu
    this.len = c.len
    this.karts = [race.player, ...race.cars]
    this.R = c.road.routes ?? null // R: more than one way round, see routes.js
    this.mind = MINDS[Math.max(0, ['easy', 'medium', 'hard', 'expert'].indexOf(cpu.level.name))]
    this.rand = random((seed * 6007 + (c.id | 0) * 15485863 + 41) >>> 0)
    for (let i = 0; i < 9; i++) this.rand()
    this.rested = -99
    this.by = -1
    this.W = new Float64Array(8)
    this.o = { n: 0, at: new Float64Array(POOL), half: new Float64Array(POOL), t: new Float64Array(POOL) }
    this.cores = []
    for (const s of (this.rows = rows(c))) {
      const w = c.road.half(s) - 2.5
      for (const k of [-1, 0, 1]) {
        const p = c.at(s, k * w)
        this.cores.push({
          s,
          side: k * w,
          x: p.x,
          y: p.y,
          z: p.z,
          back: 0,
          type: 0,
          row: (this.cores.length / 3) | 0,
        })
      }
    }
    this.laps = this.rows.map(() => -1)
    // Of the three places in a row the one on the racing line comes first, the one that costs most last. The same on every visit
    const D = cpu.plan.lines[0].D
    this.order = this.rows.map((s, n) => {
      const d = D[Math.round(wrap(s, c.len) / c.size) % c.count]
      return [0, 1, 2].sort(
        (a, b) => Math.abs(this.cores[n * 3 + a].side - d) - Math.abs(this.cores[n * 3 + b].side - d) || a - b
      )
    })
    this.live = Array.from({ length: POOL }, () => ({
      on: false,
      type: 0,
      s: 0,
      side: 0,
      x: 0,
      y: 0,
      z: 0,
      a: 0,
      age: 0,
      life: 0,
      owner: -1,
      target: -1,
      phase: 0,
      q: 0,
      node: 0,
      road: 0,
      vx: 0,
      vz: 0,
      x0: 0,
      y0: 0,
      z0: 0,
      gone: -1,
      aim: -1,
      way: 0,
    }))
    // What the rules remember about each kart. saw: 0 not yet seen, 1 noticed, 2 missed, 3 knows the clever answer
    this.notes = this.karts.map((k) => ({
      s0: k.s,
      up: false,
      left: -9,
      blown: 0,
      ride: false,
      raised: -9,
      mire: 0,
      well: -1,
      skim: 99,
      slid: 0,
      marked: -99,
      struck: -99,
      ready: 0,
      wait: 0,
      spare: 0,
      keen: 0,
      lane: 0,
      when: -9,
      saw: new Uint8Array(POOL),
    }))
    // Where everybody has to drive: a good place for a vent
    const A = cpu.plan.lines[0]
    this.tight = new Uint8Array(c.count)
    for (let i = 0; i < c.count; i++) {
      const s = i * c.size
      if (
        Math.abs(A.K[i]) > 0.017 ||
        c.road.half(s) < 7.5 ||
        c.pads.some((p) => Math.abs(near(p.s - s, c.len)) < 4)
      )
        this.tight[i] = 1
    }
  }

  // ------------------------------------------------------------ shared by all of them
  say(name, label, strength, i) {
    this.race.event(name, label, strength, i || undefined)
  }
  name(i) {
    return KIT[i - 1].name
  }
  // Somewhere the road is not the road: Io's barrier, deck and lake once they are up
  closed(s) {
    return !!this.race.eruption?.shut && (s = wrap(s, this.len)) > KEEP[0][0] && s < KEEP[0][1]
  }
  // Can this kart use things, and can it be hit?
  able(k) {
    return !k.leap && !k.rescue && !k.finished && !(k.ghost > 0) && !this.closed(k.s)
  }
  open(k) {
    return this.race.time >= RULES.calm && !(k.immune > 0) && this.able(k)
  }
  mass(k) {
    return 1 + (k.field > 0 ? 1.2 : 0) + (k.burn > 0 ? 2 : 0)
  } // in a shoving match
  // A trick that came off: a boost, and where the skill moves are in, their surge on top (see moves.js)
  reward(i, time, label, much = 1) {
    const k = this.karts[i]
    this.boost(i, time, label)
    if (this.race.player.surge !== undefined) k.surge = Math.max(k.surge, RULES.surge * much)
  }
  boost(i, time, label) {
    if (i) this.cpu.turbo(this.karts[i], time)
    else this.race.turbo(time, label)
  }
  freed(i = 0) {
    // put back on the road
    const k = this.karts[i],
      q = this.notes[i]
    this.release(i)
    k.immune = Math.max(k.immune, 2.5)
    k.stun = k.burn = 0
    q.blown = q.mire = 0
    q.ride = false
    q.well = -1
  }
  spawn(type, i, life) {
    let e = null
    for (const x of this.live)
      if (!x.on && x.gone < this.race.time) {
        e = x
        break
      }
    if (!e) for (const x of this.live) if (x.on && x.type === 2 && (!e || x.age > e.age)) e = x // full: the oldest vent goes
    if (!e) return null
    e.on = true
    e.type = type
    e.owner = i
    e.target = -1
    e.age = 0
    e.life = life
    e.phase = 0
    e.q = 0
    const n = this.live.indexOf(e)
    for (const q of this.notes) q.saw[n] = 0
    return e
  }
  drop(e) {
    e.on = false
    e.gone = this.race.time // its place stays free for the rest of this tick
    if (e.type === 5) {
      const n = this.live.indexOf(e)
      for (const q of this.notes) if (q.well === n) q.well = -1
    }
  }
  // Where the road forks. Lanes are numbered as in routes.js: side above 500 is a route
  // How far k is across the road from e, seen from e's road. Far too much if they are on different ones
  off(k, e) {
    return this.R && (k.side > 500 || e.side > 500) ? this.R.seen(k, e.side) - e.side : k.side - e.side
  }
  // Not over or under each other either, on a bridge or in a tunnel
  level(k, e) {
    return !this.R || Math.abs(k.y - e.y) < 5
  }
  // Can what goes along the road get from a to b without turning off: the same road, or one of them is before the fork or after the end of the other's route
  linked(a, b) {
    const m = laneOf(a.side),
      n = laneOf(b.side)
    if (m === n || !this.R) return true
    if (m && n) return false
    const r = this.R.list[(m || n) - 1],
      main = m ? b : a,
      s = main.s - this.len * Math.round((main.s - r.mid) / this.len)
    let from = r.from,
      to = r.to
    for (let i = 0; i < r.mouths.length; i++) {
      const q = r.mouths[i]
      if (q.end === 'in') from = q.s1
      else to = q.s0
    }
    return s < from || s > to
  }
  // Does e, a meteor, come to where k is? For the warning
  reaches(e, k) {
    const m = laneOf(e.side),
      n = laneOf(k.side)
    if (m === n || !this.R) return true
    return n ? this.karts[e.aim] === k && this.linked(e, k) : this.linked(e, k)
  }
  aside(e, k) {
    const x = -this.off(k, e)
    return Math.abs(x) < 1e4 ? x : 0
  }
  // side at s, kept so many metres away from the edge, and not further out than most
  within(side, s, less, most = 1e9) {
    if (side <= 500) {
      const h = Math.min(most, this.c.road.half(s) - less)
      return clamp(side, -h, h)
    }
    const r = this.R.strip(side),
      h = Math.min(r.J || r.doors.length ? 1e9 : most, r.half(clamp(r.metre(s), 0, r.long)) - less)
    return LANE * r.k + clamp(across(side), -h, h)
  }
  // d metres further along his own road. A route has other metres than the lap: on a short cut the lap runs faster than he does
  along(k, d) {
    if (!(k.side > 500) || !this.R) return k.s + d
    const r = this.R.strip(k.side),
      u = r.metre(k.s)
    return k.s + r.s(u + d) - r.s(u)
  }
  headed(k) {
    return this.R && k.side > 500 ? this.R.heading(k.s, laneOf(k.side)) : this.heading(k.s)
  }
  // Put something on the road at s, side
  lay(e, s, side) {
    if (side > 500) {
      if (this.R.lay(e, s, side)) {
        e.road = e.a
        e.node = this.node(e.s)
        e.y = this.cpu.height(e)
        return
      }
      s = e.s
      side = e.side // past the end of the route the main road goes on
    }
    const c = this.cpu,
      f = wrap(s, this.len) / this.c.size,
      i = Math.floor(f) % this.c.count,
      j = (i + 1) % this.c.count,
      u = f - Math.floor(f)
    e.a = e.road = c.A[i] + c.B[i] * u
    e.node = i
    e.s = s
    e.side = side
    e.x = c.X[i] + this.dx(c.X[j] - c.X[i]) * u + side * Math.cos(e.a)
    e.z = c.Z[i] + (c.Z[j] - c.Z[i]) * u + side * Math.sin(e.a)
    e.y = c.height(e)
  }
  node(s) {
    return Math.floor(wrap(s, this.len) / this.c.size) % this.c.count
  }
  heading(s) {
    return this.cpu.A[this.node(s)]
  }
  // Fired straight down the road, half corrected by where the kart is going
  bore(k, i) {
    const road = this.headed(k)
    return road + 0.5 * clamp(angle((i ? Math.atan2(k.vx, -k.vz) : k.travel) - road), -0.5, 0.5)
  }
  // Up into the air. Gravity differs from moon to moon, a throw should not: step() pulls it down at the same rate everywhere.
  lift(i, vy, ride) {
    const k = this.karts[i],
      q = this.notes[i]
    q.blown = this.race.time
    q.ride = ride
    if (i) {
      k.fly = dt
      k.ramp = k.rise = k.slide = 0
      k.flip = false
    } else {
      k.air = Math.max(k.air, 0.05)
      k.rampFlight = false
    }
    k.y += 0.05
    k.vy = vy
    k.crest = k.trick = false
  }
  hop(i) {
    // what the player's jump does
    const c = this.karts[i]
    if (c.fly || c.ramp || c.leap) return
    c.fly = dt
    c.vy = 3.73 + clamp(c.vy, -2.1, 2.1)
    c.y += c.vy * dt
    c.crest = c.flip = c.trick = false
    c.speed *= 0.955
  }

  // ------------------------------------------------------------ being hit
  hit(i, type, by) {
    const k = this.karts[i],
      q = this.notes[i],
      keep = RULES.cost[type][0],
      stun = RULES.cost[type][1]
    if (!this.open(k)) return false
    this.by = by
    if (k.field > 0) {
      k.field = 0
      k.immune = 0.5
      this.say('block', this.name(type), 0.6, i)
      if (this.race.time - q.raised <= RULES.field.parry) this.reward(i, RULES.field.pay, 'Parry')
      return true
    }
    this.release(i)
    if (k.speed > 0) k.speed *= keep
    k.boost = k.burn = k.drift = k.charge = 0
    k.stun = stun
    k.immune = RULES.safe
    k.trick = false
    q.struck = this.race.time
    if (i) {
      k.hit = 1
      k.slide = 0
    } else {
      k.rampFlight = false
      k.whip = k.action = 0
    }
    if (type === 5) q.mire = RULES.well.mire
    if (type === 2) this.lift(i, RULES.vent.up, false)
    this.say('struck', this.name(type), 1 - keep + stun * 0.5, i)
    return true
  }

  // ------------------------------------------------------------ taking and using
  place(i) {
    return i ? this.karts[i].place : this.cpu.me.place
  }
  // Lay out row n for everybody: one thing each from what suits the leader, the middle and the last, always three different ones. The mildest hangs on the racing line, the strongest where the line costs most
  deal(n) {
    const row = this.cores.slice(n * 3, n * 3 + 3),
      many = this.karts.length,
      time = this.race.time,
      W = this.W,
      had = []
    for (let j = 0; j < 3; j++) {
      const u = j / 2
      let all = 0
      for (let t = 1; t <= 7; t++) {
        let w =
          u < 0.5
            ? lerp(DEAL[0][t - 1], DEAL[1][t - 1], u * 2)
            : lerp(DEAL[1][t - 1], DEAL[2][t - 1], u * 2 - 1)
        if (
          had.includes(t) ||
          (t === 7 && (many < 4 || SHELTER.has(this.c.id) || time - this.rested < RULES.storm.rest))
        )
          w = 0
        all += W[t] = w
      }
      let r = this.rand() * all,
        pick = 1
      for (let t = 1; t <= 7; t++)
        if (W[t]) {
          pick = t
          r -= W[t]
          if (r <= 0) break
        }
      had.push(pick)
    }
    had
      .sort((a, b) => MILD[a] - MILD[b])
      .forEach((t, j) => {
        row[this.order[n][j]].type = t
      })
  }
  // The first kart that comes near a row for a new round has it laid out. Somebody a lap down, just before it, keeps what he sees
  layout() {
    for (let n = 0; n < this.rows.length; n++) {
      let first = -1,
        round = this.laps[n],
        behind = false
      for (let i = 0; i < this.karts.length; i++) {
        const d = near(this.rows[n] - this.karts[i].s, this.len)
        if (d < 0 || d > RULES.see) continue
        const m = Math.round((this.karts[i].s + d - this.rows[n]) / this.len)
        if (m > round) {
          behind = first >= 0 || behind
          round = m
          first = i
        } else if (m < round) behind = true
      }
      if (first < 0) continue
      const old = this.laps[n]
      this.laps[n] = round
      if (old < 0 || !behind) this.deal(n)
    }
  }
  take(i, core) {
    const k = this.karts[i],
      q = this.notes[i],
      time = this.race.time
    core.back = time + RULES.back
    const type = core.type || 1 + ((this.rand() * 7) | 0) // a thing without a kind there is only in tests
    if (type === 7) this.rested = time
    k.item = type
    k.itemWait = RULES.spin
    q.ready = 0
    q.spare = this.rand()
    q.wait = lerp(this.mind.wait[0], this.mind.wait[1], this.rand())
    q.keen = this.rand()
    this.say('core', undefined, 1, i)
  }
  fire(i, rear = false) {
    const k = this.karts[i],
      q = this.notes[i],
      R = RULES,
      type = k.item
    if (k.tow >= 0) {
      this.castoff(i)
      return true
    }
    if (!type || k.itemWait > 0 || !this.able(k)) return false
    if (type === 1) {
      const e = this.spawn(1, i, R.slug.life)
      if (!e) return false
      const a = this.bore(k, i) + (rear ? PI : 0)
      e.node = this.node(k.s)
      e.s = k.s
      e.x = k.x + 3 * Math.sin(a)
      e.z = k.z - 3 * Math.cos(a)
      e.a = a
      e.q = rear ? R.slug.rear : Math.max(R.slug.v, k.speed + R.slug.over)
      e.aim = -1
      if (this.R) {
        e.side = k.side
        e.y = k.y
        e.way = laneOf(k.side)
        if (!rear) e.aim = this.ahead(i, 130)
        this.find(e)
      } else this.cpu.locate(e)
      e.y = this.cpu.height(e)
    } else if (type === 2) {
      let s = this.along(k, rear ? R.vent.ahead : -R.vent.behind)
      if (!(k.side > 500))
        for (const j of this.c.jumps) {
          const d = near(s - j.s, this.len)
          if (d > -12 && d < 3) s -= d + 12
        } // not under a ramp
      if (this.closed(s)) return false
      const e = this.spawn(2, i, R.vent.life)
      if (!e) return false
      this.lay(e, s, this.within(k.side, s, 1))
      e.q = R.vent.half
    } else if (type === 3) {
      k.field = R.field.time
      q.raised = this.race.time
    } else if (type === 4) {
      const j = this.ahead(i, R.tow.far),
        e = this.spawn(4, i, j < 0 ? R.tow.road : R.tow.time)
      if (!e) return false
      e.target = j
      e.phase = j < 0 ? 1 : 0
      const s = this.along(k, 45)
      this.lay(e, s, k.side > 500 ? this.within(k.side, s, 1, 5) : clamp(k.side, -5, 5))
      k.tow = this.live.indexOf(e)
    } else if (type === 5) {
      const s = this.along(k, R.well.ahead)
      if (this.closed(s)) return false
      const e = this.spawn(5, i, R.well.fly + R.well.life)
      if (!e) return false
      this.lay(e, s, k.side > 500 ? this.within(k.side, s, 1, 1.8) : clamp(k.side, -1.8, 1.8))
      e.vx = k.x + this.dx(e.x - k.x)
      e.vz = e.z
      e.q = R.well.r
      e.x = e.x0 = k.x
      e.y = e.y0 = k.y
      e.z = e.z0 = k.z
    } else if (type === 6) {
      k.burn = R.burn.time
      k.boost = Math.max(k.boost, k.burn)
      if (!i) k.burnTime = k.boost
    } else {
      // The first ones ahead of him: nothing else in the kit comes down on them from in front
      let n = 0
      const place = this.place(i)
      for (const o of this.cpu.ranks) {
        const j = o === this.cpu.me ? 0 : o.id + 1
        if (o.place >= place || n >= R.storm.most) break
        if (
          this.race.shelf?.hides(this.karts[j]) ||
          !this.able(this.karts[j]) ||
          this.race.time - this.notes[j].marked < R.storm.again
        )
          continue // not the same one twice in a row
        const e = this.spawn(7, i, R.storm.follow + R.storm.lock + R.storm.flash)
        if (!e) break
        e.target = j
        e.q = R.storm.r
        this.follow(e)
        this.notes[j].marked = this.race.time
        n++
        this.say('mark', undefined, 1, j)
      }
      if (!n)
        for (const o of this.cpu.ranks) {
          // nobody ahead: down on the first one behind
          const j = o === this.cpu.me ? 0 : o.id + 1
          if (o.place <= place || this.race.shelf?.hides(this.karts[j]) || !this.able(this.karts[j])) continue
          const e = this.spawn(7, i, R.storm.follow + R.storm.lock + R.storm.flash)
          if (!e) return false
          e.target = j
          e.q = R.storm.r
          this.follow(e)
          this.notes[j].marked = this.race.time
          n++
          this.say('mark', undefined, 1, j)
          break
        }
      if (!n) return false
    }
    k.item = 0
    if (type < 7) this.say(['slug', 'vent', 'field', 'tow', 'well', 'burn'][type - 1], undefined, 1, i)
    return true
  }
  // Nearest kart in front, on the road, whichever lap it is on. Not one on another way round
  ahead(i, far, from = 6) {
    const k = this.karts[i]
    let best = far,
      pick = -1
    for (let j = 0; j < this.karts.length; j++) {
      const o = this.karts[j]
      if (j === i || !this.able(o)) continue
      const d = near(o.s - k.s, this.len)
      if (d > from && d < best && (!this.R || this.linked(k, o))) {
        best = d
        pick = j
      }
    }
    return pick
  }
  behind(i, far) {
    const k = this.karts[i]
    let best = far
    for (let j = 0; j < this.karts.length; j++) {
      const d = j === i ? -1 : near(k.s - this.karts[j].s, this.len)
      if (d > 0 && d < best && (!this.R || this.linked(this.karts[j], k))) best = d
    }
    return best
  }
  release(i) {
    const k = this.karts[i]
    if (k.tow >= 0) {
      this.drop(this.live[k.tow])
      k.tow = -1
    }
  }
  castoff(i) {
    const e = this.live[this.karts[i].tow],
      T = RULES.tow
    const good = e.target < 0 ? 0.3 : clamp(1 - (e.q - T.best) / 30) * clamp(e.age / 0.5)
    this.release(i)
    this.reward(i, T.off[0] + T.off[1] * good, 'Cast off', good)
    this.say('castoff', undefined, good, i)
  }

  // ------------------------------------------------------------ one tick
  step(input) {
    const R = RULES,
      T = this.race.time,
      K = this.karts,
      L = this.len
    if (input.item) this.fire(0, !!input.back)
    this.layout()
    for (let i = 0; i < K.length; i++) {
      const k = K[i],
        q = this.notes[i]
      if (k.itemWait > 0) {
        k.itemWait = Math.max(0, k.itemWait - dt)
        if (!k.itemWait) this.say('item', this.name(k.item), 1, i)
      } else if (k.item) q.ready += dt
      if (k.field > 0) k.field = Math.max(0, k.field - dt) // timers at rest are not written: every write of a fraction costs memory
      if (k.burn > 0) k.burn = Math.max(0, k.burn - dt)
      if (k.stun > 0) k.stun = Math.max(0, k.stun - dt)
      if (k.immune > 0) k.immune = Math.max(0, k.immune - dt)
      const up = k.air > 0.02 || k.fly > 0
      if (up && !q.up) q.left = T
      q.up = up
      if (q.blown) {
        if (!up && T > q.blown + 0.1) {
          q.blown = 0
          q.ride = false
        } else k.vy -= (R.vent.fall - this.cpu.g) * dt
      }
      if (q.mire > 0) {
        q.mire -= dt
        if (k.speed > 15) k.speed -= 30 * dt
      }
      if (!k.item && k.air < 2.3 && this.able(k))
        for (let n = 0; n < this.cores.length; n++) {
          const o = this.cores[n],
            d = near(o.s - k.s, L)
          if (
            d > R.reach[0] ||
            d < -R.reach[0] ||
            o.back > T ||
            !o.type ||
            Math.abs(o.side - k.side) > R.reach[1]
          )
            continue
          this.take(i, o)
          break
        }
      if (i && ((k.item && !k.itemWait) || k.tow >= 0) && (this.cpu.tick + i) % 6 === 0) this.use(i)
    }
    for (let n = 0; n < POOL; n++) {
      const e = this.live[n]
      if (!e.on) continue
      e.age += dt
      if (e.type === 1) this.slug(e)
      else if (e.type === 2) this.vent(e)
      else if (e.type === 4) this.cable(e)
      else if (e.type === 5) this.well(e, n)
      else this.ring(e)
      if (!e.on) continue
      if (e.type === 4) {
        if (e.age >= e.life) this.release(e.owner)
      } else if (e.age >= e.life || this.closed(e.s)) this.drop(e)
    }
    for (let i = 0; i < K.length; i++) this.notes[i].s0 = K[i].s
  }
  slug(e) {
    const R = RULES.slug,
      K = this.karts,
      r = this.c.road
    this.race.shelf?.carry(e, dt)
    e.x += e.q * Math.sin(e.a) * dt
    e.z -= e.q * Math.cos(e.a) * dt
    if (this.R) {
      if (!this.trail(e)) return
    } else {
      this.cpu.locate(e)
      let q = e.side < 0 ? -1 : 1,
        over = Math.abs(e.side) - (r.limit(e.s, q) - 0.3)
      if (over <= 0 && r.fork && e.side > 6) {
        const g = r.gate(e.s)
        if (g && e.side > g[0] && e.side < g[1]) over = e.side - g[0]
      } // the island of a fork
      if (over > 0) {
        const back = Math.cos(e.a - e.road) < 0,
          line = back ? e.road + PI : e.road,
          off = angle(e.a - line)
        if (off * q * (back ? -1 : 1) > 0) {
          e.phase++
          this.say('bounce', undefined, e.phase > R.bounce ? 0.4 : 1, e.owner)
          if (e.phase > R.bounce) {
            this.drop(e)
            return
          }
          e.a = line - off * R.keep
        }
        e.x -= q * over * Math.cos(e.road)
        e.z -= q * over * Math.sin(e.road)
        e.side -= q * over
      }
      e.y = this.cpu.height(e)
    }
    for (const j of this.c.jumps) {
      const d = near(e.s - j.s, this.len)
      if (d > -7 && d <= 0 && Math.abs(e.side - j.x) < 4.18) e.y += (7 + d) * 0.15
    }
    const way = Math.cos(e.a - e.road) < 0 ? -1 : 1
    let best = 130
    e.target = -1
    for (let i = 0; i < K.length; i++) {
      const k = K[i]
      if ((i === e.owner && e.age < 0.7) || k.leap) continue
      const d = near(k.s - e.s, this.len) * way,
        x = Math.abs(this.off(k, e))
      if (d > 0 && d < best && x < 3.2) {
        best = d
        e.target = i
      }
      if (Math.abs(d) > 1.9 || x > R.half || k.y - e.y > R.high || !this.level(k, e) || !this.open(k))
        continue
      if (k.field > 0 && this.race.time - this.notes[i].raised <= RULES.field.parry) {
        // Straight back to where it came from, at the one who fired it
        const o = K[e.owner]
        this.by = e.owner
        e.a = Math.atan2(this.dx(o.x - e.x), e.z - o.z)
        e.owner = i
        e.age = 0
        e.phase = 0
        e.q = near(o.s - k.s, this.len) > 0 ? Math.max(R.v, o.speed + R.over) : R.rear
        this.reward(i, RULES.field.pay, 'Parry')
        this.say('parry', undefined, 1, i)
        return
      }
      this.hit(i, 1, e.owner)
      this.drop(e)
      return
    }
  }
  // Where the road forks it stays on its road, with one exception: if the kart it is meant for has turned off, and the fork still lies ahead, it goes after him
  find(e) {
    const t = this.R.follow(e)
    e.s = t.s
    e.side = t.side
    e.road = t.a
    e.way = t.lane
    e.node = this.node(e.s)
  }
  trail(e) {
    const S = RULES.slug,
      R = this.R,
      was = laneOf(e.side),
      y = e.y
    const to = e.aim >= 0 && !was ? laneOf(this.karts[e.aim].side) : 0
    if (to) {
      const r = R.list[to - 1]
      if (r.d.enter === 'lane')
        for (let i = 0; i < r.mouths.length; i++) {
          const m = r.mouths[i],
            s = e.s - this.len * Math.round((e.s - r.mid) / this.len)
          if (m.end !== 'in' || s < m.s0 - 4 || s > m.s1 + 8) continue
          const p = r.point(
            clamp(r.metre(e.s) + 16, 2, r.long),
            0,
            (this.o.spot ??= { x: 0, y: 0, z: 0, a: 0 })
          )
          e.a = Math.atan2(this.dx(p.x - e.x), e.z - p.z)
          e.way = to
        }
    }
    this.find(e)
    const now = laneOf(e.side),
      w = now ? R.strip(e.side).touch(e.x, e.z, 0, 0.3) : this.c.road.touch(e.s, e.side, 0, 0.3)
    if (w && w.over) {
      const q = Math.sign(w.over),
        over = Math.abs(w.over),
        back = Math.cos(e.a - e.road) < 0,
        line = (back ? e.road + PI : e.road) + (w.turn || 0) * (back ? -1 : 1),
        off = angle(e.a - line)
      if (off * q * (back ? -1 : 1) > 0) {
        e.phase++
        this.say('bounce', undefined, e.phase > S.bounce ? 0.4 : 1, e.owner)
        if (e.phase > S.bounce) {
          this.drop(e)
          return false
        }
        e.a = line - off * S.keep
      }
      e.x -= q * over * Math.cos(e.road)
      e.z -= q * over * Math.sin(e.road)
      e.side -= q * over
    }
    e.y = this.cpu.height(e)
    if ((was || now) && Math.abs(e.y - y) > 1.6) {
      this.drop(e)
      return false
    } // over an edge, or into a gap
    return true
  }
  // It never throws the one who dropped it, but he can ride it like anybody else
  vent(e) {
    const R = RULES.vent,
      K = this.karts
    if (e.age < R.arm) return
    e.phase = 1
    for (let i = 0; i < K.length; i++) {
      const k = K[i],
        q = this.notes[i]
      if (
        near(e.s - k.s, this.len) > 0 ||
        near(e.s - q.s0, this.len) <= 0 ||
        Math.abs(this.off(k, e)) > R.half ||
        !this.level(k, e) ||
        k.leap
      )
        continue
      if (q.up && !k.crest) {
        // Just hopped: the jet carries. In the air from something else: nothing happens
        if (!q.blown && this.race.time - q.left < R.early && this.able(k)) {
          this.lift(i, R.low, true)
          this.reward(i, R.ride, 'Jet ride')
          this.say('ride', 'Jet ride', 1, i)
          continue
        }
        if (k.air > 0.35) continue
      }
      if (i !== e.owner && this.hit(i, 2, e.owner)) e.life = Math.min(e.life, e.age + R.after)
    }
  }
  cable(e) {
    const R = RULES.tow,
      i = e.owner,
      k = this.karts[i],
      j = e.target
    if (!this.able(k)) {
      this.release(i)
      return
    }
    let top = 53
    if (j < 0) e.q = near(e.s - k.s, this.len)
    else {
      const o = this.karts[j],
        q = this.notes[j]
      e.q = near(o.s - k.s, this.len)
      e.s = o.s
      e.side = o.side
      e.x = o.x
      e.y = o.y
      e.z = o.z
      q.slid = (j ? o.slide : o.drift) ? q.slid + dt : 0
      if (
        (q.slid > R.cut && e.age > 0.3) ||
        !this.able(o) ||
        e.q > R.far + 15 ||
        (this.R && !this.linked(k, o)) ||
        Math.abs(angle(this.headed(o) - this.headed(k))) > 1.1
      ) {
        q.slid = 0
        this.release(i)
        this.say('cut', undefined, 1, j)
        return
      }
      if (o.speed > 18) o.speed -= R.brake * dt
      top = Math.min(top, o.speed + R.over)
    }
    if (e.q < R.near) {
      this.release(i)
      return
    }
    if (k.speed < top) k.speed = Math.min(top, k.speed + R.pull * dt)
  }
  // It pulls everybody, but it never catches the one who threw it
  well(e, n) {
    const R = RULES.well,
      K = this.karts
    if (!e.phase) {
      const u = clamp(e.age / R.fly)
      e.x = lerp(e.x0, e.vx, u)
      e.z = lerp(e.z0, e.vz, u)
      e.y = lerp(e.y0, this.cpu.height(e), u) + 7 * u * (1 - u)
      if (u >= 1) e.phase = 1
      return
    }
    for (let i = 0; i < K.length; i++) {
      const k = K[i],
        q = this.notes[i],
        dx = this.dx(e.x - k.x),
        dz = e.z - k.z,
        d = Math.hypot(dx, dz)
      if (
        d > R.r ||
        k.air > 2.5 ||
        !this.able(k) ||
        (this.R && (!this.level(k, e) || Math.abs(this.off(k, e)) > R.r + 3))
      ) {
        if (q.well === n) {
          // out again: was that close, fast and clean?
          q.well = -1
          if (q.skim < R.skim && q.skim > R.core && k.speed > 22 && this.able(k)) {
            this.reward(i, R.sling, 'Sling')
            this.say('sling', 'Sling', 1, i)
          }
        }
        continue
      }
      if (q.well < 0) {
        q.well = n
        q.skim = 99
      }
      if (q.well !== n || q.skim < 0) continue // in another one, or caught already
      if (d < R.core && i !== e.owner && this.hit(i, 5, e.owner)) {
        q.skim = -1
        continue
      }
      q.skim = Math.min(q.skim, d)
      const a = (lerp(R.pull[1], R.pull[0], d / R.r) * dt) / Math.max(d, 1)
      if (i) {
        k.vx += dx * a
        k.vz += dz * a
        k.speed = k.wasSpeed = Math.hypot(k.vx, k.vz)
      } else if (k.speed > 4) {
        const vx = k.speed * Math.sin(k.travel) + dx * a,
          vz = -k.speed * Math.cos(k.travel) + dz * a
        k.speed = Math.min(53, Math.hypot(vx, vz))
        k.travel = Math.atan2(vx, -vz)
        if (!k.recover) k.heading = k.travel
      }
    }
  }
  // The ring runs ahead of its kart, where that kart will be when the lightning comes if it does nothing
  follow(e) {
    const k = this.karts[e.target],
      s = this.along(k, k.speed * RULES.storm.lock)
    this.lay(e, s, this.within(k.side, s, -1))
  }
  ring(e) {
    const R = RULES.storm,
      k = this.karts[e.target]
    if (!e.phase) {
      if (!this.able(k) || this.race.shelf?.hides(k)) {
        this.drop(e)
        return
      }
      this.follow(e)
      if (e.age >= R.follow) e.phase = 1
    } else if (e.phase === 1 && e.age >= R.follow + R.lock) {
      e.phase = 2
      this.say('strike', undefined, 1, e.target)
      for (let i = 0; i < this.karts.length; i++) {
        const o = this.karts[i],
          d = Math.hypot(this.dx(o.x - e.x), o.z - e.z)
        if (this.race.shelf?.hides(o)) continue
        if (d < R.r + 0.4 && this.level(o, e)) this.hit(i, 7, e.owner)
        else if (i === e.target && d < R.near && this.open(o)) {
          this.by = e.owner
          this.say('dodge', 'Near miss', 1, i)
        }
      }
    }
  }

  // ------------------------------------------------------------ how the rivals play, ten times a second
  // Has kart i noticed entry n? Decided once for each of them. Everybody knows his own.
  saw(i, n, clever) {
    const q = this.notes[i],
      m = this.mind
    if (!q.saw[n])
      q.saw[n] = this.live[n].owner === i || this.rand() < m.see ? (this.rand() < clever ? 3 : 1) : 2
    return q.saw[n]
  }
  // Called from Rivals.think, after the rest of the tactics: get out of the way, or go and fetch a core.
  think(c, left, right) {
    const i = c.id + 1,
      m = this.mind,
      q = this.notes[i],
      v = Math.max(c.speed, 12),
      L = this.len,
      o = this.o,
      ready = c.item === 3 && !c.itemWait
    if (!this.race.eruption?.on) c.evade = NaN
    if (c.evade === c.evade || !this.able(c)) return // a lava bomb comes first
    o.n = 0
    let want = NaN,
      raise = false
    if (!(c.field > 0.3))
      for (let n = 0; n < POOL; n++) {
        // behind a field he goes straight on
        const e = this.live[n]
        if (!e.on || e.type === 4) continue
        const ds = near(e.s - c.s, L)
        let side = e.side,
          half = 0
        if (this.R) {
          side = c.side - this.off(c, e)
          if (Math.abs(side - c.side) > 1e4 || !this.level(c, e)) continue
        } // on another road: none of his business
        if (e.type === 1) {
          if (e.owner === i && e.age < 0.7) continue
          const off = e.a - e.road,
            close = e.q * Math.cos(off) - v,
            t = -ds / close
          if (!(t > 0 && t < m.ahead)) continue
          side += e.q * Math.sin(off) * t
          if (Math.abs(side - c.side) > 3.6) continue
          const saw = this.saw(i, n, m.parry)
          if (saw === 2) continue
          half = 2.5
          if (ready && Math.abs(side - c.side) < 1.8 && t < (saw === 3 ? 0.3 : 0.75)) raise = true
        } else if (e.type === 2) {
          if (ds < 1 || ds > v * (0.5 + m.ahead) || Math.abs(side - c.side) > 4) continue
          const saw = this.saw(i, n, m.hop),
            own = e.owner === i
          if (saw === 2 || (own && saw === 1)) continue
          half = own ? 0 : 2.9
          if (saw === 3 && Math.abs(side - c.side) < 2.6) {
            if (ds < v * Math.min(0.4, 4.5 / this.cpu.g)) this.hop(i) // up there when he crosses it, however short a hop is here
            want = clamp(side, left, right)
            continue
          }
          if (ready && ds < v * 0.25 && Math.abs(side - c.side) < 1.8) raise = true
        } else if (e.type === 5) {
          if (ds < -3 || ds > v * (0.8 + m.ahead)) continue
          const saw = this.saw(i, n, m.skim),
            own = e.owner === i
          if (saw === 2 || (own && saw === 1)) continue
          half = own ? 0 : 5.5
          if (saw === 3) {
            // round it close by, on the side with more room
            const a = side - 4.7,
              b = side + 4.7 // the pull brings him closer
            if (a >= left || b <= right)
              want = a < left ? b : b > right ? a : Math.abs(a - c.side) < Math.abs(b - c.side) ? a : b
          }
        } else {
          if (e.phase === 2 || Math.abs(side - c.side) > 4 || ds < -3 || ds > 40) continue
          if ((!e.phase && (e.target !== i || e.age < RULES.storm.follow - 0.12)) || this.saw(i, n, 0) === 2)
            continue
          half = 4.2
          if (ready && e.phase) raise = true
        }
        if (half) {
          o.at[o.n] = side
          o.t[o.n] = Math.abs(ds) / v
          o.half[o.n++] = half
        }
      }
    if (raise && this.fire(i)) {
      c.hold = 0.5
      return
    }
    if (o.n || want === want) {
      let best = 1e9,
        pick = c.side
      for (let k = 0; k <= 12; k++) {
        const x = left + ((right - left) * k) / 12
        let cost = want === want ? 3 * Math.abs(x - want) : Math.abs(x - c.side) + 0.1 * Math.abs(x)
        if (this.race.time - q.when < 0.35) cost += 0.8 * Math.abs(x - q.lane) // stay with a decision
        for (let n = 0; n < o.n; n++) {
          cost += 40 * clamp((o.half[n] - Math.abs(x - o.at[n])) / 1.2)
          if ((x - o.at[n]) * (c.side - o.at[n]) < 0) cost += o.t[n] < 1.1 ? 32 : 12 // not straight across it to the other side
        }
        if (c.lo <= c.hi && (x < c.lo - 0.3 || x > c.hi + 0.3)) cost += 9 // somebody is there
        if (cost < best) {
          best = cost
          pick = x
        }
      }
      c.evade = q.lane = pick
      q.when = this.race.time
      c.pass = 0
      c.hold = 0.2
      return
    }
    if (c.item || c.pass || c.hold > 0) return
    let best = 5.5,
      to = null
    for (const k of this.cores) {
      const ds = near(k.s - c.s, L)
      if (ds < 4 || ds > v * 4.4 || !k.type || k.back > this.race.time + ds / v) continue // he moves over no faster than 1.8 m/s, so he has to make up his mind early
      const far = Math.abs(k.side - this.cpu.lineAt(c, k.s) - c.shift)
      if (far > (1.8 * ds) / v + RULES.reach[1]) continue // from where his line takes him anyway
      const d =
        far -
        lerp(WANT[0][k.type], WANT[1][k.type], (c.place - 1) / Math.max(1, this.karts.length - 1)) * m.see
      if (d < best) {
        best = d
        to = k
      }
    }
    if (to) c.goal = clamp(to.side, left, right) - this.cpu.lineAt(c, to.s)
  }
  // What to do with the thing in the slot. They wait for a good moment, but not for ever.
  use(i) {
    const c = this.karts[i],
      q = this.notes[i],
      K = this.karts,
      v = c.speed,
      late = q.ready > q.wait,
      done = q.ready > q.wait + 8
    if (!this.able(c) || c.fly || this.race.time < RULES.calm - 1) return
    if (c.tow >= 0) {
      const e = this.live[c.tow]
      if (e.target >= 0 && e.q < 9 + 6 * q.keen) this.castoff(i)
      return
    }
    const j = this.ahead(i, 95, 7),
      o = j < 0 ? null : K[j],
      ds = o ? near(o.s - c.s, this.len) : 1e9,
      sore = this.race.time - this.notes[0].struck < this.mind.mercy
    const fair =
      j !== 0 ||
      (!sore &&
        (q.spare >= (this.cpu.me.place * 2 > K.length + 1 ? this.mind.kind : this.mind.spare) || done))
    switch (c.item) {
      case 1: {
        if (o && fair && ds < 62 && q.ready > 0.3) {
          // would it hit him if he stays on his line?
          const a = this.bore(c, i),
            t = ds / Math.max(8, Math.max(RULES.slug.v, v + RULES.slug.over) - o.speed)
          const x = this.dx(o.x - c.x) + o.vx * t,
            z = o.z + o.vz * t - c.z
          if (Math.abs(x * Math.cos(a) + z * Math.sin(a)) < (late ? 1.5 : 0.9)) {
            this.fire(i)
            return
          }
        }
        const back = this.behind(i, 24)
        if (
          late &&
          (c.place === 1 || !o) &&
          back < 22 &&
          back > 7 &&
          !(sore && Math.abs(near(c.s - K[0].s, this.len)) < 30)
        )
          this.fire(i, true)
        else if (done && fair) this.fire(i, !o)
        break
      }
      case 2: {
        const b = this.behind(i, 45)
        if ((b > 13 && b < 45 && (late || this.tight[this.node(c.s - RULES.vent.behind)])) || done)
          this.fire(i)
        break
      }
      case 3: // kept for a threat, see think, or for a shoving match
        if (late && o !== K[0])
          for (const k of this.cpu.pack)
            if (k !== c && Math.abs(near(k.s - c.s, this.len)) < 3.5 && Math.abs(k.side - c.side) < 3.4) {
              this.fire(i)
              return
            }
        if (q.ready > q.wait + 20) this.fire(i)
        break
      case 4:
        if ((o && fair && ds > 16 && ds < 82 && this.clear(c, 1)) || (done && fair)) this.fire(i)
        break
      case 5:
        if ((o && fair && ds > (late ? 14 : 38) && ds < 85 && this.clear(c, 1)) || (done && fair))
          this.fire(i)
        break
      case 6:
        if (this.clear(c, 1.5) || done) this.fire(i)
        break
      case 7:
        if (q.ready > 0.4 + 1.6 * q.keen && !(sore && this.cpu.me.place < c.place)) this.fire(i)
    }
  }
  clear(c, time) {
    for (let t = 0.3; t <= time; t += 0.3)
      if (this.cpu.sample(c, c.s, c.speed * t).v * c.pace < 46) return false
    return true
  }
}
