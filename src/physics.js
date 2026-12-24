// One simulation tick is always 1/60 s. Control samples contain held axes,
// with one-shot commands latched until a physics step actually consumes them.
import { Field } from './field.js'
import { strew, chill } from './dust.js'
import { Meteor, wedge } from './meteor.js'
import { fly, aloft } from './flight.js'
import { Shelf } from './shelf.js'
import { ENTRY } from './lines.js'
import { angle, STEP as dt } from './course.js'
import { clamp, lerp } from './mesh.js'
import { DRIVERS, grid, Rivals } from './rivals.js'
import { GUIDE_ANGLE } from './roads.js'
import { rail, reach, sway, veer } from './contact.js'
import { Ride } from './ride.js'
import { BOOST, SLIDE, bend as arcOf, burn, next, stage } from './slide.js'
import { FIRE, fit, fill, heat, dose, front, shade, WARN } from './fire.js'
import { CARRY, ENGINE, GRIP, COAST, WIND, corner, fade, grip as total, settle } from './tyres.js'
import { KARTS, kartOf } from './karts.js'
import { Eruption, FLOOR } from './eruption.js'
import { Moves, MOVES } from './moves.js'
import { Kit, SLOT } from './kit.js'
import { jets, laneOf } from './routes.js'
import { cue, deep } from './tide.js'

const near = (d, l) => d - l * Math.round(d / l)
const SOFT = 0.35 // share of the speed into a soft bank that is lost along it
const FALLS = true,
  EDGE = 0.45 // whoever leaves a ramp over its side falls. EDGE: m the ground has to be lower than a tick ago to be a fall
export const GRAVITY_SCALE = 3.5
export class Race {
  constructor(
    course,
    mode,
    level,
    event = () => {},
    seed = 932,
    tune = {},
    {
      kit = false,
      rivals = 5,
      count = rivals.length ?? rivals,
      drivers = rivals.map?.((k) => DRIVERS[k]) ?? DRIVERS,
      laps = course.data.laps ?? (course.id > 3 ? 1 : 3),
    } = {}
  ) {
    if (mode !== 'race') count = 0
    const slot = count === 1 ? 2 : count // in a duel the player starts a row behind
    this.tune = {
      top: 1,
      accel: 1,
      grip: 1,
      turn: 1,
      weight: 1,
      drift: 1,
      slip: 1,
      boost: 1,
      shove: 1,
      link: 1,
      trick: 1,
      land: 1,
      ...tune,
    }
    this.course = course
    this.mode = mode
    this.event = event
    course.clock = 0
    this.laps = laps
    const fresh = course.id === 3 ? strew(course) : null,
      ways = course.id === 3 ? course.road.routes : null
    if (ways) {
      ways.tick(0, 0)
      ways.was = 0
      ways.since = -1e9
    }
    this.cpu = new Rivals(course, seed, {
      count,
      drivers,
      slot,
      level,
      laps: this.laps,
      countdown: 0,
      say: event,
      tune: { gravityScale: GRAVITY_SCALE },
    })
    if (course.id === 2) this.field = this.cpu.field = new Field(course)
    if (course.id === 3) this.meteor = this.cpu.meteor = new Meteor(course)
    if (course.id === 1) this.shelf = this.cpu.shelf = new Shelf(course)
    this.cars = this.cpu.cars
    // Io's last lap, see eruption.js
    course.deck = null
    const io = (this.eruption =
      course.id === 0 && this.laps > 1
        ? new Eruption(course, mode === 'trial' ? 0 : seed, mode === 'race' && level === 0)
        : null) // a trial has the same bombs every time
    this.way = this.cpu.er = course.leap = io || this.shelf?.way || null
    if (this.shelf) this.shelf.laps = this.laps
    if (course.tide) course.tide.last = this.eruption ? this.laps - 1 : 1e9
    this.rookie = mode === 'race' && level === 0
    this.contacts = new Uint8Array(this.cars.length)
    this.player = {
      ...SLOT,
      ...grid(course, slot),
      speed: 0,
      lap: 1,
      boost: 0,
      air: 0,
      vy: 0,
      vx: 0,
      vz: 0,
      steer: 0,
      drift: 0,
      charge: 0,
      cells: 0,
      roll: 0,
      spring: 0,
      damping: 0,
      hit: 0,
      scrape: 0,
      idle: 0,
      firm: 0,
      bite: 0,
      draft: 0,
      thrust: 1,
      tilt: 0,
      travel: 0,
      recover: 0,
      rail: 0,
      wallSide: 0,
      grind: 0,
      under: 0,
      over: false,
      load: 1,
      crest: false,
      settle: 0,
      rampFlight: false,
      trick: false,
      whip: 0,
      action: 0,
      twist: 0,
      swing: 0,
      spun: 0,
      mercy: 0,
      wild: 0,
      knocked: 9,
      caught: 0,
      toCome: 0,
      calm: this.rookie,
      ax: 0,
      ay: 0,
      wash: 0,
      loose: 0,
      force: 0,
      dug: 0,
      foot: 0,
      wound: 0,
      slid: 9,
      stage: 0,
      next: 0,
      shaded: 0,
    }
    const p = this.player
    fit(p)
    this.brim = false
    this.level = clamp(level | 0, 0, 3)
    this.sky = { in: 9, k: 0 }
    this.wave = null
    this.tail = 0
    p.ride = new Ride()
    // Callisto's dust belongs to the race, not to the course. Player first, then rivals by number, so that the same race gives the same road
    if (fresh) {
      p.cold = 1
      this.dust = this.cpu.dust = fresh
      this.sweepers = [p, ...this.cars]
    }
    for (const r of this.cars) r.bulk = KARTS[kartOf(r.id)]?.tune.shove ?? 1 // weight of the kart he drives
    p.travel = p.heading = p.a
    this.time = 0
    this.split = 0
    this.times = []
    p.leap = null
    p.safe = 0
    this.moves = new Moves(this)
    this.waiting = 0
    this.guided = false
    this.knock = 0
    this.cooldowns = new Float32Array(course.items.length)
    this.place = this.cars.length + 1
    this.done = false
    this.kit = this.cpu.kit = kit && mode === 'race' ? new Kit(this, seed) : null
    // Io's last lap: nobody turns into a route that leads to where the road is closed
    if (course.road.routes) {
      course.road.routes.tick(0)
      course.road.routes.closed = this.eruption
        ? (r, since = 0) => this.eruption.on && this.eruption.t >= since && r.to > 980
        : null
    }
  }
  // A slide ends or swaps sides: the colour it reached pays
  cash(spoilt) {
    const p = this.player,
      n = spoilt ? 0 : stage(p.charge)
    if (n) {
      this.turbo(SLIDE.pay[n - 1], SLIDE.name[n - 1])
      fill(p, FIRE.slide[n - 1] + (this.moves.release() ? FIRE.snap : 0))
    } else this.event('release', undefined, 0)
    p.charge = p.drift = 0
  }
  // Radiation, and the bar that burns while the key is down
  fire(input, real) {
    const p = this.player,
      c = this.course,
      F = FIRE
    this.cpu.tempo = this.pace || 1
    this.wave = front(c, this.time, this.sky) && (this.sky.in /= this.pace || 1) < WARN ? this.sky : null
    p.roof = p.leap?.fly ? 0 : shade(c, p.s, p.side, this.time)
    p.shaded = Math.max(p.roof, p.draft * F.tow)
    const d = dose(c, p.s, p.side, this.time) * (1 - p.shaded) * (1 + F.took * this.tail),
      now = heat(p, Math.min(1, d), dt, real, this.level)
    if (now === 1) {
      p.drift = p.charge = 0
      this.event('fry')
    } else if (now === 2) this.event('boot')
    // The key: down it burns, up it stops. Who only sends the press burns until the store is empty, or presses again
    if (input.boost && !p.fried && !(input.brake > 0.5) && p.speed >= 0) {
      if (p.lit && input.burn === undefined) p.lit = false
      else if (!p.lit && p.store >= F.least) {
        p.lit = true
        p.store -= 0.3 / F.full
        this.turbo(0.3, 'Cell boost')
      }
    }
    if (p.lit && (input.burn === false || input.brake > 0.5)) p.lit = false
    if (p.lit && p.boost <= 2 * dt) {
      // whatever else burns goes first
      p.store -= dt / F.full
      if (p.store <= 0) {
        p.store = 0
        p.lit = false
      } else p.boost = p.burnTime = 2 * dt
    }
    if (p.draft > 0.5 && !p.fried) fill(p, F.draft * dt)
    if (p.store < 1) this.brim = false
    else if (!this.brim) {
      this.brim = true
      this.event('bank')
    }
  }
  // Does the road bend to that side a moment ahead?
  turnsTo(way, v) {
    const c = this.course,
      side = this.player.side,
      s = this.player.s + v * SLIDE.soon
    return (side > 500 ? c.road.arc(s, side, 6) : angle(c.at(s + 6).a - c.at(s - 6).a)) * way > SLIDE.arc[0]
  }
  turbo(duration, label) {
    const p = this.player
    duration *= this.tune.boost // a kart with long boosts pushes more gently, see cap and thrust
    p.boost = p.burnTime = burn(p.boost, duration)
    p.action = 0.82
    p.label = label
    this.event('boost', label)
  }
  reset() {
    const p = this.player,
      f = p.leap
    p.impactFlight = false
    if (f?.fly) return // nothing to be saved from up there
    this.moves.clear()
    this.kit?.freed()
    this.contacts.fill(0)
    p.scrape = p.bite = p.grind = p.wallSide = 0
    const side = this.course.tide ? this.course.tide.dry(p.s, this.time) : 0
    Object.assign(p, this.course.at(p.s, side), {
      speed: 8,
      side,
      vy: 0,
      air: 0,
      charge: 0,
      drift: 0,
      boost: 0,
      hit: 1,
      rail: 0,
      recover: 0,
      crest: false,
      rampFlight: false,
      trick: false,
      whip: 0,
      settle: 0.35,
      load: 1,
      action: 0,
      twist: 0,
      swing: 0,
      spun: 0,
      wild: 0,
      toCome: 0,
      mercy: 1,
      ax: 0,
      ay: 0,
      wash: 0,
      loose: 0,
      force: 0,
      dug: 0,
      foot: 0,
      wound: 0,
    })
    if (f) {
      const q = this.way.at(f.t)
      p.x = q.x
      p.z = q.z
      p.a = q.a
      p.y = this.course.ground(q.x, q.z) + 0.32
      f.q = 0
    }
    if (this.way?.atTurn(p)) {
      this.way.realign(p)
      this.guided = true
    }
    this.waiting = 0
    p.travel = p.heading = p.a
    p.vx = Math.sin(p.travel) * p.speed
    p.vz = -Math.cos(p.travel) * p.speed
    this.event('reset')
  }
  // The player against every rival, after all have moved
  touch(p) {
    const hits = this.cpu.hits,
      own = this.tune.shove * (this.kit ? this.kit.mass(p) : 1)
    let impact = 0,
      scrape = 0
    for (const r of this.cars) {
      if (r.ghost > 0 || !hits.pair(p, r, 0, r.id + 1, own, this.cpu.mass(r))) {
        this.contacts[r.id] = 0
        continue
      }
      this.contacts[r.id] = 1
      impact = Math.max(impact, hits.impact)
      scrape = Math.max(scrape, hits.scrape)
      if (hits.impact) r.hit = Math.max(r.hit, hits.impact)
      if (this.course.wall && !r.fly && r.side < 500) r.y = Math.max(r.y, this.course.ground(r.x, r.z) + 0.32)
    }
    p.scrape = lerp(p.scrape, scrape, scrape ? 0.36 : 0.15)
    if (impact > 0 && !p.hit) this.event('bump', undefined, impact)
  }
  // How steeply the ground climbs where the kart goes. On ground that moves its own vertical speed says something else
  slope(p) {
    const c = this.course,
      x = Math.sin(p.travel),
      z = -Math.cos(p.travel)
    return (c.floor(p.side, p.x + x, p.z + z) - c.floor(p.side, p.x - x, p.z - z)) / 2
  }
  step(input) {
    if (this.done) return
    const start = this.time === 0
    this.course.clock = this.time += dt
    const sign = this.course.tide && cue(this.time)
    if (sign) this.event(sign)
    const p = this.player,
      c = this.course,
      L = c.len,
      v = p.speed,
      er = this.way,
      R = c.road.routes
    let lead = p.s
    for (let i = 0; i < this.cars.length; i++) lead = Math.max(lead, this.cars[i].s)
    R?.tick(this.time, Math.max(0, Math.floor(lead / L)))
    const lapCue =
      this.shelf?.step(dt, p, this.cpu.pack, this.time, this.laps) ||
      this.field?.step(dt, p) ||
      this.meteor?.step(this.time, lead, p)
    if (lapCue) this.event(lapCue)
    this.dust?.step(dt, this.sweepers, this.meteor.at === null ? null : this.meteor.t - this.meteor.at)
    const leap = p.leap,
      sky = leap?.fly
    const tune = this.tune
    p.action = Math.max(0, p.action - dt)
    p.rail = Math.max(0, p.rail - dt)
    p.grind = Math.max(0, p.grind - dt * 7)
    p.settle = Math.max(0, p.settle - dt)
    p.whip = Math.max(0, p.whip - dt)
    const rub = leap ? 0 : c.road.rub(p.s, p.side, this.time),
      off = rub > 0,
      flying = p.air > 0
    const W = this.shelf?.water(p),
      wet = !!W?.wet
    let dip = 0
    const draw = this.shelf?.guide(p, dt, input.steer)
    if (draw) {
      p.travel = angle(p.travel + draw)
      p.heading = angle(p.heading + draw)
    }
    if (wet && !p.wet) {
      this.event('splash')
      const q = this.shelf.ride.entry(p, p.a)
      dip = this.shelf.ride.dip(v, q) - v
      if (q < ENTRY.bad) this.event('heavy')
      p.trick = false
      p.vy *= 0.5
      p.rampFlight = false
    }
    p.wet = wet
    const lastS = p.s
    p.hit = Math.max(0, p.hit - dt)
    p.boost = Math.max(0, p.boost - dt)
    p.firm = Math.max(0, p.firm - dt)
    const held = tune.grip * (p.firm && p.boost ? wedge.hold : 1)
    // The ground under the front and the rear axle. feel() hands out one shared object
    let feel = c.road.feel(p.s + 1.6, p.side, this.time, v),
      front = feel.hold,
      rear = front,
      pace = feel.pace,
      sand = feel.drag,
      icy = feel.ice,
      carry = feel.carry
    if (!leap) {
      feel = c.road.feel(p.s - 1.6, p.side, this.time, v)
      rear = feel.hold
      pace = (pace + feel.pace) / 2
      sand = (sand + feel.drag) / 2
      icy = (icy + feel.ice) / 2
      carry = (carry + feel.carry) / 2
    }
    if (flying || leap || wet) {
      front = rear = pace = 1
      sand = icy = carry = 0
    }
    if (this.dust) {
      const k = chill(p, input, icy, dt)
      front += k
      rear += k
    }
    this.moves.step(input, dt)
    if (start && input.launch && input.gas && !input.brake) {
      this.event('launch')
      this.turbo(0.78, 'Perfect start')
    }
    this.fire(input, dt / (this.pace || 1))
    const lane = c.road.lane(p.s, p.side),
      road = leap ? er.at(leap.t).a : c.road.heading(p.s, lane)
    const bend = angle(
      (leap
        ? er.at(leap.t + clamp(v * 0.42, 4, 19)).a
        : c.road.heading(p.s + clamp(v * 0.42, 4, 19) * c.road.rate(p.s, lane), lane)) - road
    )
    // Sample both axles' path over the crest. A magnetic suspension holds
    // long shallow rises but unloads progressively as normal force falls.
    const heavy = c.weight ? c.weight(p.vx) : 1,
      g = c.gravity * GRAVITY_SCALE * heavy
    const dx = 4 * Math.sin(p.travel),
      dz = -4 * Math.cos(p.travel)
    const deck = p.side > 500,
      behind = deck ? c.floor(p.side, p.x - dx, p.z - dz) : c.still(p.x - dx, p.z - dz),
      here = deck ? c.floor(p.side, p.x, p.z) : c.still(p.x, p.z),
      ahead = !deck
        ? c.still(p.x + dx, p.z + dz)
        : R.beyond(p, p.x + dx, p.z + dz)
          ? 2 * here - behind
          : c.floor(p.side, p.x + dx, p.z + dz)
    const drop = ((2 * here - ahead - behind) * v * v) / (16 * g * tune.weight)
    p.load = lerp(p.load, clamp(1.15 - 0.43 * drop, 0.35, 1) * (c.weight ? 0.3 + 0.7 * heavy : 1), 0.24)
    p.steer = lerp(p.steer, input.steer, dt * (input.steer ? 13 : 16))
    // Releasing a loaded slide returns stored energy in two stages.
    const way =
      Math.abs(input.steer || 0) > 0.3
        ? Math.sign(input.steer)
        : Math.abs(p.steer) > 0.19
          ? Math.sign(p.steer)
          : 0
    p.slid = p.drift ? p.slid + dt : 9
    // The road swings the other way and so do his hands: the slide swaps sides, without a break
    if (
      p.drift &&
      input.drift &&
      way === -p.drift &&
      p.slid > SLIDE.swap &&
      !flying &&
      !leap &&
      v > SLIDE.from &&
      this.turnsTo(way, v)
    )
      this.cash(input.brake > 0.5)
    if (
      (input.drift && v > SLIDE.from && (way || p.drift)) ||
      (p.drift && p.slid < SLIDE.least && v > SLIDE.from)
    ) {
      if (!p.drift && !flying) {
        p.drift = way
        p.idle = p.slid = 0
        p.charge = this.moves.slide()
        p.bite = Math.max(p.bite, SLIDE.bite[0])
        p.ride.h += SLIDE.hop
        this.event('slide', undefined, way)
      }
      // Countersteering is fine. Only bank energy on a bend in the
      // direction of the slide, never by weaving down a straight.
      const arc =
        (leap
          ? angle(er.at(leap.t + 6).a - er.at(leap.t - 6).a)
          : p.side > 500
            ? c.road.arc(p.s, p.side, 6)
            : angle(c.at(p.s + 6).a - c.at(p.s - 6).a)) * p.drift
      const corner = off ? 0 : clamp((arc - SLIDE.arc[0]) / SLIDE.arc[1])
      if (corner === 0 && !p.charge) p.idle += dt
      if (!flying && corner > 0)
        p.charge = clamp(
          p.charge +
            dt *
              corner *
              (SLIDE.rate[0] + SLIDE.rate[1] * clamp(p.steer * p.drift)) *
              tune.drift *
              (p.idle > SLIDE.wait ? SLIDE.early : 1),
          0,
          SLIDE.most2
        )
    } else if (p.drift) {
      this.cash(input.brake > 0.5)
    }
    p.stage = p.drift ? stage(p.charge) : 0
    p.next = p.drift ? next(p.charge) : 0
    // Direction of travel follows the steering rack with some lag. The body
    // can yaw further into a drift than the velocity vector. Attitude jets
    // preserve limited authority in the air. Counter-steer unwinds the slip.
    const error = angle(road - p.travel)
    const turn = clamp(Math.abs(v) / 7) * (v < 0 ? -1 : 1)
    // At high speed traction limits yaw. A lift transfers load to the
    // front wheels. Trail braking lets a driver turn in later.
    const fast = clamp((Math.abs(v) - 34) / 12)
    // Rookie eases off for a bend that asks for more than the tyres hold, and lets go of the brake
    // when the kart is slow enough for it. Starting a drift or spending boost takes priority. Trials
    // always use manual gas.
    let coast = false,
      ease = 1
    p.foot = input.brake ? p.foot + dt : 0
    if (this.rookie && v > COAST.slow && !leap) {
      let free = 1e9
      for (let t = 0.15; t < COAST.see; t += 0.3) {
        const d = v * t,
          k =
            (lane > 1
              ? Math.abs(c.road.arc(p.s + d * c.road.rate(p.s, lane), p.side, 6))
              : Math.abs(angle(c.road.heading(p.s + d + 6, 0) - c.road.heading(p.s + d - 6, 0)))) / 12
        if (t < 0.5 && k * v * v > COAST.at * total(v)) coast = v > COAST.from && !p.drift
        if (k > 0.008) free = Math.min(free, Math.sqrt((COAST.at * total(v)) / k + 2 * COAST.stop * d))
      }
      if (free < 1e9 && p.foot < COAST.held)
        ease = clamp((v / free - COAST.fit) / (1 - COAST.fit), COAST.least, 1)
    }
    const gas = coast || p.fried ? 0 : Math.min(1, +input.gas || 0),
      foot = ease * Math.min(1, +input.brake || 0)
    const grip = (1 - GRIP.shoulder * rub) * (1 - GRIP.crest + GRIP.crest * p.load) * held // of what a dry, level road gives
    const align = clamp((1.54 * error + 0.95 * bend) * (1 - 0.53 * Math.abs(p.steer)), -1.3, 1.3)
    const yaw =
      p.steer * (1.78 - 0.013 * Math.abs(v)) * tune.turn * (p.burn ? 0.7 : 1) + (p.drift ? 0.39 * p.drift : 0)
    const slip = p.drift && !flying && !leap && !wet,
      into = clamp(p.steer * p.drift, -1, 1)
    const own = slip
      ? turn *
        p.drift *
        Math.min(SLIDE.most, (total(v) / Math.max(9, Math.abs(v))) * arcOf(into)) *
        tune.turn *
        (p.burn ? 0.8 : 1)
      : flying || leap || wet
        ? turn *
          yaw *
          (wet ? 1.1 : flying ? (this.shelf ? this.shelf.agile(p) : 0.59) : 1) *
          (1 - 0.39 * fast)
        : turn *
          (yaw * (1 - 0.39 * fast) +
            p.steer *
              Math.min(
                0,
                (GRIP.rack * total(v)) / Math.max(9, Math.abs(v)) -
                  (1.78 - 0.013 * Math.abs(v)) * (1 - 0.39 * fast)
              ))
    let rate =
      own +
      Math.abs(turn) * align * (1 - 0.24 * fast) * (flying || leap || wet || this.rookie ? 1 : GRIP.guide)
    if (slip && rate * p.drift < 0) rate = 0
    p.bite = clamp(p.bite + dt * (p.drift ? SLIDE.bite[1] : -4))
    const hold = total(v, 1, grip),
      stop = Math.min(v > 0 ? GRIP.brake : 11, (0.95 * hold * (front + rear)) / 2) // m/s² the brakes find
    p.a = angle(p.a - p.twist) // where it would point without a knock
    let gone = 0,
      side = rate
    if (!flying && !leap && !wet) {
      // On a slope the wheels only do what lies along it, the ground does the rest
      const lean = c.wall ? c.road.feel(p.s, p.side, this.time).bank || 0 : 0,
        flat = Math.cos(lean)
      const t = corner(
        p,
        dt,
        rate * v * flat,
        own * v * flat,
        hold,
        front,
        rear,
        v > 0 ? foot * stop : 0,
        p.force,
        p.bite,
        icy
      )
      gone = t.scrub
      p.ay = t.side
      side = Math.abs(v) > 1 ? (t.side / flat + 15 * Math.sin(lean)) / v : 0
    } else p.ay = p.wash = p.loose = 0
    const loose = sway(p, dt, (grip * (front + rear)) / 2, input.steer, gas || p.boost ? 1 : 0, v, flying)
    // Over the lake the jets hold the line to the landing. Steering still picks the side to come down on.
    if (sky)
      p.travel = angle(
        p.travel +
          3.2 *
            dt *
            angle(road + clamp(0.17 * p.steer, -0.09 * (5.2 + leap.q), 0.09 * (5.2 - leap.q)) - p.travel)
      )
    else p.travel = angle(p.travel + dt * (side * loose.hold + loose.turn))
    if (c.wall && !flying && !leap) p.travel -= c.wall.lead(p.s, p.side, p.travel, dt)
    // The rail redirects momentum immediately. It takes the chassis
    // twelve simulation ticks to swing back onto its new trajectory.
    if (p.recover > 0) {
      p.heading = angle(p.heading + angle(p.travel - p.heading) / p.recover)
      p.recover--
    } else p.heading = p.travel
    const slideTarget = p.drift
      ? p.drift * (SLIDE.nose[0] + SLIDE.nose[1] * into) * tune.slip
      : 0.057 * p.steer
    p.a = angle(
      p.a +
        angle(p.heading + slideTarget - p.a) *
          dt *
          (p.drift ? (p.slid < SLIDE.snap ? SLIDE.quick : SLIDE.calm) : 14) +
        p.twist
    )
    let draft = 0,
      tail = 0
    for (const r of this.cars) {
      const d = near(r.s - p.s, L)
      if (Math.abs(r.side - p.side) < 2.7) {
        if (d > 3 && d < 17) draft = 1
        else if (d < -3 && d > -14) tail = 1
      }
    }
    p.draft = lerp(p.draft, draft, dt * 4)
    this.tail = lerp(this.tail, tail, dt * 4)
    const cap =
      (p.burn ? 56 : p.boost ? 38 + (BOOST.top - 38) / Math.sqrt(tune.boost) : 38 + 2.6 * p.draft) *
        tune.top *
        pace +
      CARRY.cap * (carry < 0 ? CARRY.back : 1) * carry +
      MOVES.cap * p.surge +
      (wet ? W.top - 4 : 0) +
      (p.boost ? FIRE.push[0] * p.red : 0)
    const thrust =
      ((17 +
        3.5 * p.draft +
        (p.boost ? ENGINE.boost / tune.boost : 0) +
        (p.burn ? 20 : 0) +
        (p.boost ? FIRE.push[1] * p.red : 0)) *
        tune.accel +
        MOVES.push * p.surge +
        CARRY.thrust * Math.max(0, carry)) *
      loose.push
    const drive = (gas || p.boost) && !p.stun
    const pull = drive ? (p.boost && !coast ? 1 : gas) : 0,
      drag = -ease * Math.sign(v) * Math.min(6, Math.abs(v) / dt)
    let accel = v > cap ? -(v - cap) * 1.22 : drive ? pull * thrust * fade(v, cap) + (1 - pull) * drag : drag
    if (drive) accel = Math.min(accel, 1.5 * hold * rear)
    if (foot) accel = foot * (v > 0 ? -stop : v > -10 ? -stop : 0) + (1 - foot) * accel
    if (flying && !wet) accel = p.boost ? Math.max(0, accel) * 0.61 : 0
    else {
      accel -= v * (0.74 * rub + sand) + Math.sign(v) * (loose.scrub + gone)
      if (drive)
        accel -=
          pull *
          clamp(c.tide ? this.slope(p) : p.vy / Math.max(5, Math.abs(v)), -0.22, 0.22) *
          c.gravity *
          GRAVITY_SCALE
      if (p.leap) accel -= Math.abs(p.steer) * v * (p.drift ? 0.117 : 0.069)
    }
    if (p.side > 500 && !flying) {
      const r = R.strip(p.side),
        h = r.d.haul ? r.d.haul(clamp(r.metre(p.s) / r.long)) : 0
      if (h)
        accel =
          v < h
            ? Math.max(accel, Math.min(32, (h - v) * 6))
            : v > h + 7
              ? Math.min(accel, (h + 7 - v) * 4)
              : accel
    }
    // The deck ends in a launcher, so that nobody leaves it too slowly
    if (leap && !sky && leap.t > er.lip - 26 && v < FLOOR) accel += 75
    settle(p, flying || !drive ? 0 : pull * thrust * (1 - foot), flying || v < 0 ? 0 : foot * stop, dt)
    if (foot && v > 0 && !flying)
      p.wound = Math.min(WIND.most, p.wound + WIND.keep[this.rookie ? 0 : 1] * foot * stop * v * dt)
    else if (p.wound > 0) {
      const out =
        drive && !flying && v > 3 && v < cap
          ? Math.min(p.wound / (v * dt), pull * WIND.push * hold * (1 - WIND.turn * Math.abs(p.steer)))
          : 0
      accel += out
      p.wound = Math.max(0, p.wound - out * v * dt - p.wound * WIND.leak * dt)
    }
    p.speed = clamp(v + dt * accel + dip, -10, 58)
    if (wet && !leap) {
      const s = Math.sin(p.travel),
        k = Math.cos(p.travel)
      p.speed += (W.ax * s - W.az * k) * dt
      p.travel = angle(p.travel + ((W.ax * k + W.az * s) * dt) / Math.max(9, p.speed))
    }
    const high = flying && p.side > 500 ? R.strip(p.side) : null
    if (high?.d.sky && (p.thrown > 0 || high.hole(high.metre(p.s)))) {
      fly(p, high, input.steer || 0, input.brake > 0.3 ? -1 : p.boost > 0 ? 1 : 0, dt)
      p.speed = Math.hypot(p.vx, p.vz)
      p.travel = p.heading = Math.atan2(p.vx, -p.vz)
      p.recover = 0
    } else {
      if (p.thrown) p.thrown = 0
      p.vx = Math.sin(p.travel) * p.speed
      p.vz = -Math.cos(p.travel) * p.speed
    }
    p.x += p.vx * dt
    p.z += p.vz * dt
    p.roll += (p.speed * dt) / 0.55
    const was = p.side
    let track = leap ? null : c.track(p)
    if (track?.gap) p.gap = track.gap // over the gap of a route
    if (track) {
      p.s = track.s
      p.side = track.side
    }
    if (er && (er.any || !(p.side > 500)) && er.follow(p, L)) {
      track = er.at(p.leap.t)
      p.s = p.leap.base + track.s
      p.side = p.leap.q
    } else track ||= c.project(p.x, p.z, p.s)
    // Energy rails catch an overshoot. Resolve position first so a hit
    // cannot trap the kart in the same rail on the next tick.
    // The first tick past an edge he does not fly yet, but the ground is far below him already: no bank down there holds him
    const clearance =
      flying || (p.side > 500 && p.y - c.floor(p.side, p.x, p.z) - 0.32 > EDGE)
        ? p.y + (p.vy - g * dt) * dt - c.floor(p.side, p.x, p.z) - 0.32
        : 0
    const far = p.leap ? 0 : reach(p.a - track.a),
      over = p.side > 500 ? R.strip(p.side) : null,
      rim =
        p.leap || (p.gap && !over && R.leaps(p.gap, p.s, p.side) && !c.road.tall(p.s, p.side))
          ? null
          : over
            ? aloft(p, over)
              ? null
              : over.touch(p.x, p.z, clearance, far)
            : c.road.touch(p.s, p.side, clearance, far)
    const wall =
      (!over && er?.wall(p, clearance)) || rim || (over && c.data.body?.(over, p, this.time, this.cpu.seed))
    if (wall) {
      const sign = Math.sign(wall.over),
        direction = p.speed < 0 ? -1 : 1
      p.side = wall === rim ? rim.back - sign * rim.far : wall.back
      const q = wall.at || c.at(p.s, p.side),
        line = q.a + wall.turn
      if (c.id === 3 && !wall.at && wall === rim && !over && Math.abs(rim.over) <= 1.5) {
        const d = rim.back - sign * rim.far - track.side
        p.x += d * Math.cos(q.a)
        p.z += d * Math.sin(q.a)
      } else {
        p.x = q.x
        p.z = q.z
      }
      if (wall.soft) {
        // A bank of loose ground turns him along it and takes a little of his speed
        const into = Math.sin(angle(p.travel - line)) * sign * direction
        if (into > 0) {
          const hard = into * Math.abs(p.speed)
          p.speed -= wall.high ? 0 : direction * SOFT * hard
          p.travel = angle(line - sign * direction * 0.02)
          p.recover = 16
          p.wallSide = sign
          p.vx = Math.sin(p.travel) * p.speed
          p.vz = -Math.cos(p.travel) * p.speed
          if (hard > 5 && !wall.high) this.event('crash', 'Soft bank', Math.min(0.35, hard / 45))
        }
      } else if (wall.guide) {
        // Clear of the barrier, skim along the edge with shallow inward
        // thrust. Keep the flight and let the chassis settle behind it.
        if (Math.sin(angle(p.travel - line)) * sign * direction > 0) {
          p.travel = angle(line - sign * direction * GUIDE_ANGLE)
          p.recover = 16
          p.vx = Math.sin(p.travel) * p.speed
          p.vz = -Math.cos(p.travel) * p.speed
        }
      } else {
        const hit = rail(p, line, sign, p.vx, p.vz)
        if (hit.vx !== p.vx || hit.vz !== p.vz) veer(p, hit.vx, hit.vz, true)
        if (hit.impact > 0) {
          p.wallSide = sign
          p.grind = clamp(Math.abs(p.speed) / 35) * (0.45 + 0.55 * hit.impact)
          if (!p.rail || hit.impact > this.knock + 0.15) {
            this.knock = hit.impact
            if (hit.normal > 0.48) p.boost = 0
            this.cpu.hits.note(
              0,
              -1,
              hit.impact,
              p.x + hit.x,
              p.y + 0.35,
              p.z + hit.z,
              -sign * Math.cos(line),
              -sign * Math.sin(line),
              hit.slide,
              hit.spin
            )
            this.event('crash', 'Rail contact', hit.impact)
          }
          p.rail = 0.34
          if (hit.impact > 0.12 && hit.impact <= SLIDE.knock && p.drift) p.charge *= 0.6
          else if (hit.impact > 0.12) {
            p.drift = p.charge = 0
            p.rampFlight = p.trick = false
            p.whip = 0
          }
        }
      }
    }
    if (p.side > 500) p.under = 0
    else if (c.tide && !p.leap) {
      const set = (s, x) => {
        p.s = s
        p.side = x
        const q = c.at(s, x)
        p.x = q.x
        p.z = q.z
      }
      const keep = flying ? 0 : c.tide.hold(p.s, p.side, this.time)
      if (keep) set(p.s, p.side + keep)
      // Into a block that stands higher than the kart, shoved by another one or from the wrong side: it stays outside
      const out = c.tide.bar(p, this.time)
      if (out) {
        set(out.s, out.side)
        if (out.end) {
          // the end of a block stops the kart and leads it round to the low road
          if (Math.abs(p.speed) > 6 && !p.rail) this.event('crash', 'Rail contact', 0.4)
          p.rail = 0.34
          p.speed *= 0.86
          p.boost = 0
          p.drift = p.charge = 0
        }
      }
      p.under = c.tide.under(p.s, p.side, this.time) // which way the low road lies, for a kart that is on it beside a block
    }
    const ground = (p.leap && er.any ? er.bed(p.leap, p.x, p.z) : c.floor(p.side, p.x, p.z)) + 0.32
    let ramp = 0,
      launch = !!p.leap && !p.leap.fly && p.leap.t >= er.lip,
      runway = !!p.leap
    if (!p.leap)
      for (const j of c.jumps) {
        const d = near(p.s - j.s, L)
        if (d >= -32 && d < 2) runway = true
        // The outer tire still rides the deck when the chassis clears it.
        if (Math.abs(p.side - j.x) > 4.18) continue
        if (d >= -7 && d <= 0) ramp = (7 + d) * 0.15
        if (d > 0 && d <= p.s - lastS && v > 8) launch = true
      }
    const edge = !leap && this.shelf?.edge(lastS, p)
    if (edge) launch = true
    if ((this.shelf?.sunk && !leap && this.shelf.lower(p.s)) || this.shelf?.lipped(p)) runway = true
    const kicker = !flying && this.meteor?.take(p, lastS, v)
    if (kicker) launch = true
    else if (this.meteor) ramp = Math.max(ramp, this.meteor.rise(p))
    const floor = ground + ramp
    const stood = p.stood ?? 0
    p.stood = ramp // how high up a ramp he was a tick ago
    if (flying && R && p.vy > 0 && R.over(p.x, p.z, p.y) < p.y + 1.9) p.vy = 0 // his head is at the underside of a bridge
    if (flying && R && p.side > 500 && p.y - floor > 2) {
      // the ceiling of a tunnel comes down to meet him
      const lid = R.lid(p.x, p.z, p.y, floor) - 1.9
      if (lid < p.y - 0.2) {
        if (!p.rail) {
          this.event('crash', 'Rail contact', 0.5)
          p.speed *= 0.72
          p.vx *= 0.72
          p.vz *= 0.72
          p.boost = 0
          p.drift = p.charge = 0
          p.rampFlight = p.trick = false
        }
        p.rail = 0.34
        p.y = Math.max(floor, lid, p.y - 0.5)
        p.vy = Math.min(p.vy, -8)
      }
    }
    if (R && p.crest && p.y - floor > 0.8 && (was > 500 || p.side > 500)) p.crest = false // off a crest and over an edge: nothing pulls him back down
    p.damping += (-196 * p.spring - 18 * p.damping) * dt
    p.spring += p.damping * dt
    if (flying && !(launch && er?.any)) {
      // the geyser takes a kart that floats as well
      if (p.under && !p.over && p.y - floor > 1.8 && deep(this.time) > 0.3) {
        p.over = true
        p.rampFlight = true
      }
      if (input.jump) this.moves.press(p.y - floor, g)
      if (input.jump && p.rampFlight && !p.trick && p.air > 0.5 && !p.rail) {
        p.trick = true
        p.whip = 0.52
        this.event('trick')
      }
      if (sky && p.leap) {
        if (er.settle) p.speed = er.settle(p.leap, p.speed, dt)
        p.y = er.height(p.leap) + 0.32
        p.vy = er.climb(p.leap, p.speed)
      } else {
        if (wet) this.shelf.sink(p, g, dt, W)
        else p.vy -= (this.shelf?.pull(p, g) ?? g) * dt
        p.y += p.vy * dt
      }
      if (p.crest) {
        // The magnetic return keeps crest clearance small even on a
        // moonlet. Conventional ramp jumps follow a free ballistic arc.
        const clearance = p.y - floor
        p.vy -= dt * (6 + Math.max(0, clearance) * 95)
        if (clearance > 0.25) p.y = lerp(p.y, floor + 0.25, 0.46)
      }
      if (p.y <= floor) {
        p.damping = -Math.min(2.7, 0.31 * Math.abs(p.vy))
        p.y = floor
        p.vy = 0
        if (!p.crest) this.event('land', undefined, sky ? 2 : 1)
        const worth = this.moves.land(input, track.a)
        if (sky) {
          p.leap = null
          if (this.shelf) this.event('column')
        }
        const kick = this.meteor?.land(p)
        if (kick) {
          this.turbo(kick, 'Impact boost')
          p.firm = kick
        } else if (p.trick && worth) this.turbo(worth + Math.min(0.34, p.boost), 'Trick landing')
        if (p.over) {
          p.over = false
          if (c.tide.rub(p.s, p.side, this.time) < 0.05) {
            this.event('leap')
            this.turbo(0.7, 'Lava leap')
          }
        }
        if (p.gap) {
          if (laneOf(p.side) === p.gap && !R.strip(p.side).d.bend) {
            this.event('leap')
            this.turbo(0.7, 'Lava leap')
          }
          p.gap = 0
        } // who clears it is paid like for every leap over lava
        p.rampFlight = p.trick = p.crest = false
        p.settle = 0.53
      }
    } else if (wet && W.ay && !leap) {
      p.vy = 6
      p.y = Math.max(floor, p.y + p.vy * dt)
      p.rampFlight = true
      this.event('upwell')
    } else if (launch || (input.jump && v > 4 && p.thrust >= 0.99)) {
      const hx = p.vx * 0.07,
        hz = p.vz * 0.07,
        slope =
          (p.side > 500 && R.beyond(p, p.x + hx, p.z + hz)
            ? ground - 0.32 - c.floor(p.side, p.x - hx, p.z - hz)
            : c.floor(p.side, p.x + hx, p.z + hz) - ground + 0.32) / 0.07
      p.vy = (launch ? Math.max(3, v * (kicker ? wedge.slope : 0.15)) : 3.73) + clamp(slope, -2.1, 2.1)
      if (!launch && R) p.vy = jets(slope, v)
      if (edge) {
        p.vy = -v * this.shelf.steep()
        this.event('drop')
      }
      const lift = launch && c.data.jet?.(p, this.time)
      if (lift) this.turbo(lift, 'Geyser lift')
      p.y = (edge ? p.y : Math.max(floor, p.y)) + p.vy * dt
      if (launch && p.leap) {
        p.speed = er.launch(p)
        p.y = er.height(p.leap) + 0.32
        p.vy = er.climb(p.leap, p.speed)
        p.drift = p.charge = 0
        this.event('leap')
        if (this.shelf) this.event('gasp')
      }
      // Button hops use the thruster to clear obstacles. Only a
      // ramp supplies the extra energy for a trick on landing.
      p.rampFlight = launch && !edge
      if (!launch) {
        this.moves.hop(input)
        // Divert forward thrust to the vertical jets.
        p.speed *= 0.955
        p.vx *= 0.955
        p.vz *= 0.955
      }
      p.thrust = 0
      this.event('jump')
    } else if (
      (R &&
        (p.y - floor > EDGE || (p.side > 500 && p.y - floor > 0.02 && R.pit(p))) &&
        (was > 500 || p.side > 500)) ||
      (FALLS && stood > 0.25 && ramp < stood - 0.2)
    ) {
      // Over an edge: the end of a route, its open side, a gap, the side of a ramp. He keeps the way he was going, and falls
      p.crest = false
      p.rampFlight = !!track.leap && v > 20
      p.vy = clamp(p.vy, this.shelf?.lipped(p) ? -11.5 : -9, 0.3 * Math.max(8, Math.abs(v))) - g * dt
      p.y += p.vy * dt
      if (track.leap) this.event('jump')
    } else if (drop > 2.25 && !off && !runway && v > 25 && !p.settle && !p.rail) {
      p.crest = true
      p.vy = ((ahead - behind) * v) / 8 + 1.48
      p.y = Math.max(floor + 0.01, p.y + p.vy * dt)
      this.event('crest')
    } else if (c.tide && !p.leap && p.y - floor > 0.35 && c.tide.split(p.s - 1)) {
      // over the edge of a block: nothing holds it up
      p.rampFlight = p.y - floor > 1.2
      p.trick = false
      p.settle = 0
      p.vy = clamp(p.vy, -3, 3) - g * dt
      p.y += p.vy * dt
      this.event('edge')
    } else {
      p.vy = (floor - p.y) / dt
      p.y = floor
      p.thrust = Math.min(1, p.thrust + dt * 0.85)
    }
    p.air = Math.max(0, p.y - floor)
    p.tilt = lerp(p.tilt, clamp(p.vy / Math.max(14, Math.abs(p.speed)), -0.26, 0.26), 0.13)
    const current = this.field?.pull(p, lastS)
    if (current > 1) this.turbo(current, 'Magnetic launch')
    else if (current > p.boost) {
      p.boost = current
      p.burnTime = current
    }
    // (no vents in the road: what rises in the ocean carries, see Shelf.water)
    if (!flying || p.air < (c.data.reach ?? 0))
      for (const pad of c.pads) {
        const d = near(p.s - pad.s, L)
        if (Math.abs(p.side - pad.x) < 2.1 && d >= -2.6 && d + 2.6 < p.s - lastS)
          this.turbo(BOOST.strip, 'Launch strip')
      }
    if (!flying && p.side > 500)
      for (const pad of R.strip(p.side).pads) {
        const d = near(p.s - pad.s, L)
        if (R.dead(R.strip(p.side), pad.u)) continue
        if (Math.abs(p.side - pad.x) < 2.1 && d >= -2.6 && d + 2.6 < p.s - lastS)
          this.turbo(BOOST.strip, 'Launch strip')
      }
    for (let i = 0; i < c.items.length; i++) {
      const item = c.items[i]
      if (p.leap || this.cooldowns[i] > this.time || Math.abs(near(p.s - item.s, L)) > 1.9) continue
      if (Math.abs(p.side - item.x) > 3.46) continue
      {
        if (p.air < 0.55 || p.air > 6.65) continue
        this.event('ring')
        this.turbo(BOOST.gate, 'Slip gate')
      }
      this.cooldowns[i] = this.time + 10
    }
    if (er?.on) {
      p.safe = Math.max(0, p.safe - dt)
      const b = p.safe ? null : er.struck(p)
      if (b) {
        // hard, but over at once, and never twice in a row
        p.speed = er.hurt(p.speed)
        p.boost = 0
        p.safe = 2.5
        p.drift = p.charge = 0
        p.wallSide = p.side < b.side ? 1 : -1
        this.event('crash', 'Lava bomb', 0.85)
      }
      if (er.burns(p)) {
        p.s = er.back(p)
        this.reset()
      }
      // One intervention per approach. Never let a parked kart inch
      // forward through repeated resets, or count the time spent paused.
      if (!er.atTurn(p)) {
        this.waiting = 0
        this.guided = false
      } else if (Math.abs(p.speed) >= 25 / 3.6 || p.air > 0.28) this.waiting = 0
      else if (!this.guided) {
        this.waiting++
        if (this.waiting === 120) this.event('diversion', 'Follow the arrows →')
        if (this.waiting === 360) this.reset()
      }
    }
    this.cpu.step(dt, p)
    this.touch(p)
    p.ride.step(p, dt, p.air > 0.05 || !!p.leap?.fly, +input.brake || 0)
    for (const r of this.cars) r.ride.step(r, dt, !!r.fly, 0)
    this.kit?.step(input)
    if (er?.t === 0) this.event('erupt')
    this.place = this.cpu.me.place
    if (p.s >= p.lap * L) {
      // The standings interpolate the crossing between two 60 Hz ticks.
      // Use that same instant for splits, records and the cup total.
      const seen = this.cpu.me.lapStart,
        crossing = seen > this.time - 2.5 * dt ? seen : this.time
      this.times.push(crossing - this.split)
      this.split = crossing
      if (p.lap >= this.laps) this.time = crossing
      if (p.lap >= this.laps) {
        this.done = true
        this.event('win')
      } else {
        p.lap++
        this.event('lap', p.lap === this.laps ? 'Final lap' : 'Lap ' + p.lap)
      }
    }
  }
}
