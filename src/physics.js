// One simulation tick is always 1/60 s. Control samples contain held axes,
// with one-shot commands latched until a physics step actually consumes them.
import { Field } from './field.js'
import { Meteor, wedge } from './meteor.js'
import { Shelf } from './shelf.js'
import { angle, STEP as dt } from './course.js'
import { clamp, lerp } from './mesh.js'
import { DRIVERS, grid, Rivals } from './rivals.js'
import { GUIDE_ANGLE, impactStrength, retention } from './roads.js'
import { Eruption, FLOOR } from './eruption.js'
import { Moves, MOVES } from './moves.js'
import { Kit, SLOT } from './kit.js'

const near = (d, l) => d - l * Math.round(d / l)
const GRAVITY_SCALE = 3.5
const EARLY = 0.8 // seconds a slide may wait for its bend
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
    this.laps = course.data.laps ?? (course.id > 3 ? 1 : 3)
    this.cpu = new Rivals(course, seed, {
      count,
      drivers,
      slot,
      level,
      laps: this.laps,
      countdown: 0,
      tune: { gravityScale: GRAVITY_SCALE },
    })
    if (course.id === 2) this.field = this.cpu.field = new Field(course)
    if (course.id === 3) this.meteor = this.cpu.meteor = new Meteor(course)
    if (course.id === 1) this.shelf = this.cpu.shelf = new Shelf(course)
    this.cars = this.cpu.cars
    // Io's last lap, see eruption.js
    course.deck = null
    this.eruption =
      this.cpu.er =
      course.leap =
        course.id === 0 && this.laps > 1
          ? new Eruption(course, mode === 'trial' ? 0 : seed, mode === 'race' && level === 0)
          : null // a trial has the same bombs every time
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
      load: 1,
      crest: false,
      settle: 0,
      rampFlight: false,
      trick: false,
      whip: 0,
      action: 0,
    }
    const p = this.player
    p.travel = p.heading = p.a
    this.time = 0
    this.split = 0
    this.times = []
    p.leap = null
    p.safe = 0
    this.moves = new Moves(this)
    this.waiting = 0
    this.guided = false
    this.cooldowns = new Float32Array(course.items.length)
    this.place = this.cars.length + 1
    this.done = false
    this.kit = this.cpu.kit = kit && mode === 'race' ? new Kit(this, seed) : null
  }
  turbo(duration, label) {
    const p = this.player
    duration *= this.tune.boost // a kart with long boosts pushes more gently, see cap and thrust
    if (duration <= p.boost && (label === 'Drift boost' || label === 'Super drift')) {
      p.action = Math.min(0.55, p.boost)
      p.label = 'Boost active'
      this.event('covered', p.label)
      return
    }
    if (duration > p.boost) p.burnTime = duration
    p.boost = Math.max(p.boost, duration)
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
    Object.assign(p, this.course.at(p.s), {
      speed: 8,
      side: 0,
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
    })
    if (f) {
      const q = this.eruption.at(f.t)
      p.x = q.x
      p.z = q.z
      p.a = q.a
      p.y = this.course.ground(q.x, q.z) + 0.32
      f.q = 0
    }
    if (this.eruption?.atTurn(p)) {
      this.eruption.realign(p)
      this.guided = true
    }
    this.waiting = 0
    p.travel = p.heading = p.a
    p.vx = Math.sin(p.travel) * p.speed
    p.vz = -Math.cos(p.travel) * p.speed
    this.event('reset')
  }
  step(input) {
    if (this.done) return
    const start = this.time === 0
    this.time += dt
    const p = this.player,
      c = this.course,
      L = c.len,
      v = p.speed,
      er = this.eruption
    const lapCue = this.shelf?.step(dt, p) || this.field?.step(dt, p) || this.meteor?.step(dt, p)
    if (lapCue) this.event(lapCue)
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
    const lastS = p.s
    p.hit = Math.max(0, p.hit - dt)
    p.boost = Math.max(0, p.boost - dt)
    p.firm = Math.max(0, p.firm - dt)
    const hold = tune.grip * (p.firm && p.boost ? wedge.hold : 1)
    this.moves.step(input, dt)
    if (start && input.launch && input.gas && !input.brake) {
      this.event('launch')
      this.turbo(0.78, 'Perfect start')
    }
    if (input.boost && p.cells === 5 && !input.brake && v >= 0) {
      p.cells = 0
      this.turbo(1.03 + Math.min(0.65, p.boost), 'Cell boost')
    }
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
    const behind = c.ground(p.x - dx, p.z - dz),
      ahead = c.ground(p.x + dx, p.z + dz)
    const drop = ((2 * c.ground(p.x, p.z) - ahead - behind) * v * v) / (16 * g * tune.weight)
    p.load = lerp(p.load, clamp(1.15 - 0.43 * drop, 0.35, 1) * (c.weight ? 0.3 + 0.7 * heavy : 1), 0.24)
    p.steer = lerp(p.steer, input.steer, dt * (input.steer ? 8 : 13))
    // Releasing a loaded slide returns stored energy in two stages.
    if (input.drift && v > 13 && !off && (Math.abs(p.steer) > 0.19 || p.drift)) {
      if (!p.drift && !flying) {
        p.drift = Math.sign(p.steer)
        p.idle = 0
        p.charge = this.moves.slide()
      }
      // Countersteering is fine. Only bank energy on a bend in the
      // direction of the slide, never by weaving down a straight.
      const arc =
        (leap ? angle(er.at(leap.t + 6).a - er.at(leap.t - 6).a) : angle(c.at(p.s + 6).a - c.at(p.s - 6).a)) *
        p.drift
      const corner = clamp((arc - 0.042) / 0.092)
      if (corner === 0 && !p.charge) p.idle += dt
      if (!flying && corner > 0)
        p.charge = clamp(
          p.charge +
            dt * corner * (0.61 + 0.39 * Math.abs(p.steer)) * tune.drift * (p.idle > EARLY ? 0.15 : 1),
          0,
          1.65
        )
    } else if (p.drift) {
      if (!off && !(input.brake > 0.5) && p.charge >= 0.56) {
        this.turbo(p.charge > 0.94 ? 0.57 : 0.33, p.charge > 0.94 ? 'Super drift' : 'Drift boost')
        this.moves.release()
      }
      p.charge = p.drift = 0
    }
    // Direction of travel follows the steering rack with some lag. The body
    // can yaw further into a drift than the velocity vector. Attitude jets
    // preserve limited authority in the air. Counter-steer unwinds the slip.
    const error = angle(road - p.travel)
    const turn = clamp(Math.abs(v) / 7) * (v < 0 ? -1 : 1)
    // At high speed traction limits yaw. A lift transfers load to the
    // front wheels. Trail braking lets a driver turn in later.
    const fast = clamp((Math.abs(v) - 34) / 12)
    // Rookie eases off in the marked entries. Starting a drift, spending
    // boost or braking manually takes priority. Trials always use manual gas.
    const coast = this.rookie && v > 31 && !p.drift && !p.boost && c.road.corner(p.s + 5) > 0.3
    const gas = coast ? 0 : Math.min(1, +input.gas || 0),
      foot = Math.min(1, +input.brake || 0)
    const transfer = 1 + Math.max(0.24 * foot, 0.12 * (1 - gas))
    const grip = flying ? 0.59 : (1 - 0.28 * rub) * (0.68 + 0.32 * p.load) * hold
    const align = clamp((1.54 * error + 0.95 * bend) * (1 - 0.53 * Math.abs(p.steer)), -1.3, 1.3)
    const yaw =
      p.steer * (1.78 - 0.013 * Math.abs(v)) * tune.turn * (p.burn ? 0.7 : 1) + (p.drift ? 0.39 * p.drift : 0)
    const rate = turn * yaw * grip * transfer * (1 - 0.39 * fast) + Math.abs(turn) * align * (1 - 0.24 * fast)
    const loaded = p.drift && rate * p.drift > 0
    p.bite = clamp(p.bite + dt * (loaded ? 6 : -4))
    const lift = Math.max(foot, p.boost ? 0 : 0.7 * (1 - gas))
    const limit = flying || leap ? Infinity : c.road.lateral(p.s, v, p.bite, lift, hold) / Math.max(1, v)
    // Over the lake the jets hold the line to the landing. Steering still picks the side to come down on.
    if (sky)
      p.travel = angle(
        p.travel +
          3.2 *
            dt *
            angle(road + clamp(0.17 * p.steer, -0.09 * (5.2 + leap.q), 0.09 * (5.2 - leap.q)) - p.travel)
      )
    else p.travel = angle(p.travel + dt * clamp(rate, -limit, limit))
    // The rail redirects momentum immediately. It takes the chassis
    // twelve simulation ticks to swing back onto its new trajectory.
    if (p.recover > 0) {
      p.heading = angle(p.heading + angle(p.travel - p.heading) / p.recover)
      p.recover--
    } else p.heading = p.travel
    const slideTarget = p.drift * 0.388 * tune.slip + 0.057 * p.steer
    p.a = angle(p.a + angle(p.heading + slideTarget - p.a) * dt * (p.drift ? 9 : 14))
    let draft = 0
    for (const r of this.cars) {
      const d = near(r.s - p.s, L)
      if (d > 3 && d < 17 && Math.abs(r.side - p.side) < 2.7) draft = 1
    }
    p.draft = lerp(p.draft, draft, dt * 4)
    const cap =
      (p.burn ? 56 : p.boost ? 38 + 12 / Math.sqrt(tune.boost) : 38 + 2.6 * p.draft) * tune.top +
      MOVES.cap * p.surge
    const thrust =
      (17 + 3.5 * p.draft + (p.boost ? 24 / tune.boost : 0) + (p.burn ? 20 : 0)) * tune.accel +
      MOVES.push * p.surge
    const drive = (gas || p.boost) && !p.stun
    const pull = drive ? (p.boost ? 1 : gas) : 0,
      drag = -Math.sign(v) * Math.min(6, Math.abs(v) / dt)
    let accel =
      v > cap ? -(v - cap) * 1.22 : drive ? pull * thrust * (1 - (v / cap) ** 2) + (1 - pull) * drag : drag
    if (foot) accel = foot * (v > 0 ? -30 : v > -10 ? -11 : 0) + (1 - foot) * accel
    if (flying) accel = p.boost ? Math.max(0, accel) * 0.61 : 0
    else {
      accel -= v * 0.74 * rub
      if (drive)
        accel -= pull * clamp(p.vy / Math.max(5, Math.abs(v)), -0.22, 0.22) * c.gravity * GRAVITY_SCALE
      accel -= Math.abs(p.steer) * v * (p.drift ? 0.117 : 0.069)
    }
    // The deck ends in a launcher, so that nobody leaves it too slowly
    if (leap && !sky && leap.t > er.lip - 26 && v < FLOOR) accel += 75
    p.speed = clamp(v + dt * accel, -10, 53)
    p.vx = Math.sin(p.travel) * p.speed
    p.vz = -Math.cos(p.travel) * p.speed
    p.x += p.vx * dt
    p.z += p.vz * dt
    p.roll += (p.speed * dt) / 0.55
    let track = leap ? null : c.project(p.x, p.z, p.s)
    if (track) {
      p.s = track.s
      p.side = track.side
    }
    if (er && er.follow(p, L)) {
      track = er.at(p.leap.t)
      p.s = p.leap.base + track.s
      p.side = p.leap.q
    } else track ||= c.project(p.x, p.z, p.s)
    // Energy rails catch an overshoot. Resolve position first so a hit
    // cannot trap the kart in the same rail on the next tick.
    const clearance = flying ? p.y + (p.vy - g * dt) * dt - c.ground(p.x, p.z) - 0.32 : 0
    const wall = er?.wall(p, clearance) || (p.leap ? null : c.road.wall(p.s, p.side, clearance))
    if (wall) {
      const sign = Math.sign(wall.over)
      p.side = wall.back
      const q = wall.at || c.at(p.s, p.side)
      p.x = q.x
      p.z = q.z
      const incoming = angle(p.travel - q.a - wall.turn),
        direction = p.speed < 0 ? -1 : 1
      const normal = Math.sin(incoming) * sign * direction
      if (normal > 0) {
        // Clear of the barrier, skim along the edge with shallow inward
        // thrust. Keep the flight and let the chassis settle behind it.
        const back = wall.guide
          ? GUIDE_ANGLE
          : Math.atan2(clamp(normal * 0.39, 0.09, 0.43), Math.max(0.47, Math.cos(incoming)))
        p.travel = angle(q.a + wall.turn - sign * direction * back)
        p.recover = wall.guide ? 16 : 12
        if (!wall.guide) {
          const impact = impactStrength(p.speed, normal)
          p.wallSide = sign
          p.grind = clamp(Math.abs(p.speed) / 35) * (0.45 + 0.55 * impact)
          if (!p.rail) {
            p.speed *= retention(normal, impact, tune.weight)
            p.rail = 0.34
            if (normal > 0.48) p.boost = 0
            this.event('crash', 'Rail contact', impact)
          }
          p.drift = p.charge = 0
          p.rampFlight = p.trick = false
          p.whip = 0
        }
        p.vx = Math.sin(p.travel) * p.speed
        p.vz = -Math.cos(p.travel) * p.speed
      }
    }
    let impact = 0,
      scrape = 0
    for (const r of this.cars) {
      const delta = p.leap && r.leap ? r.leap.t - p.leap.t : near(r.s - p.s, L),
        dx = p.side - r.side
      const along = Math.abs(delta),
        across = Math.abs(dx),
        height = Math.abs(p.y - r.y)
      // A small gap between contact and separation keeps suspension and
      // steering jitter from firing another hit against the same kart.
      if (along > 4 || across > 3.4 || height > 2 || r.ghost > 0) this.contacts[r.id] = 0
      if (along > 3.52 || across > 2.93 || height > 1.6 || r.ghost > 0) continue
      const x = c.dx(r.x - p.x),
        z = r.z - p.z,
        vx = p.vx - r.vx,
        vz = p.vz - r.vz
      const closing = (vx * x + vz * z) / Math.max(0.1, Math.hypot(x, z))
      if (!this.contacts[r.id]) impact = Math.max(impact, clamp((closing - 0.8) / 8))
      this.contacts[r.id] = 1
      scrape = Math.max(scrape, clamp(0.27 + Math.hypot(vx, vz) * 0.09))
      const shove = tune.shove * (this.kit ? this.kit.mass(p) / this.kit.mass(r) : 1)
      const push = ((Math.sign(dx) || 1) * (2.96 - Math.abs(dx)) * 0.62) / (1 + shove),
        give = push * shove // the heavier kart gives less way
      p.x += push * Math.cos(track.a)
      p.z += push * Math.sin(track.a)
      r.x -= give * Math.cos(track.a)
      r.z -= give * Math.sin(track.a)
      if (delta > 0 && p.speed > r.speed + 1) {
        const impulse = ((p.speed - r.speed) * 0.64) / (1 + shove)
        p.speed -= impulse
        r.vx += impulse * shove * Math.sin(r.a)
        r.vz -= impulse * shove * Math.cos(r.a)
      }
    }
    p.scrape = lerp(p.scrape, scrape, scrape ? 0.36 : 0.15)
    if (impact > 0 && !p.hit) this.event('bump', undefined, impact)
    const ground = c.ground(p.x, p.z) + 0.32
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
    const kicker = !flying && this.meteor?.take(p, lastS, v)
    if (kicker) launch = true
    else if (this.meteor) ramp = Math.max(ramp, this.meteor.rise(p))
    const floor = ground + ramp
    p.damping += (-196 * p.spring - 18 * p.damping) * dt
    p.spring += p.damping * dt
    if (flying) {
      if (input.jump) this.moves.press(p.y - floor, g)
      if (input.jump && p.rampFlight && !p.trick && p.air > 0.5 && !p.rail) {
        p.trick = true
        p.whip = 0.52
        this.event('trick')
      }
      if (sky && p.leap) {
        p.y = er.height(p.leap) + 0.32
        p.vy = er.climb(p.leap, p.speed)
      } else {
        p.vy -= g * dt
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
        if (sky) p.leap = null
        const kick = this.meteor?.land(p)
        if (kick) {
          this.turbo(kick, 'Impact boost')
          p.firm = kick
        } else if (p.trick && worth) this.turbo(worth + Math.min(0.34, p.boost), 'Trick landing')
        p.rampFlight = p.trick = p.crest = false
        p.settle = 0.53
      }
    } else if (launch || (input.jump && v > 4 && p.thrust >= 0.99)) {
      const slope = (c.ground(p.x + p.vx * 0.07, p.z + p.vz * 0.07) - ground + 0.32) / 0.07
      p.vy = (launch ? Math.max(3, v * (kicker ? wedge.slope : 0.15)) : 3.73) + clamp(slope, -2.1, 2.1)
      const lift = launch && c.data.jet?.(p, this.time)
      if (lift) this.turbo(lift, 'Geyser lift')
      p.y = Math.max(floor, p.y) + p.vy * dt
      if (launch && p.leap) {
        p.speed = er.launch(p)
        p.y = er.height(p.leap) + 0.32
        p.vy = er.climb(p.leap, p.speed)
        p.drift = p.charge = 0
        this.event('leap')
      }
      // Button hops use the thruster to clear obstacles. Only a
      // ramp supplies the extra energy for a trick on landing.
      p.rampFlight = launch
      if (!launch) {
        this.moves.hop(input)
        // Divert forward thrust to the vertical jets.
        p.speed *= 0.955
        p.vx *= 0.955
        p.vz *= 0.955
      }
      p.thrust = 0
      this.event('jump')
    } else if (drop > 2.25 && !off && !runway && v > 25 && !p.settle && !p.rail) {
      p.crest = true
      p.vy = ((ahead - behind) * v) / 8 + 1.48
      p.y = Math.max(floor + 0.01, p.y + p.vy * dt)
      this.event('crest')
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
    const vent = this.shelf?.cross(p, lastS)
    if (vent) this.turbo(vent, vent > 0.5 ? 'Twin vents' : 'Ice vent')
    if (!flying)
      for (const pad of c.pads) {
        const d = near(p.s - pad.s, L)
        if (Math.abs(p.side - pad.x) < 2.1 && d >= -2.6 && d + 2.6 < p.s - lastS)
          this.turbo(0.46, 'Launch strip')
      }
    for (let i = 0; i < c.items.length; i++) {
      const item = c.items[i]
      if (p.leap || this.cooldowns[i] > this.time || Math.abs(near(p.s - item.s, L)) > 1.9) continue
      if (Math.abs(p.side - item.x) > (item.ring ? 3.46 : 1.9)) continue
      if (item.ring) {
        if (p.air < 0.55 || p.air > 6.65) continue
        this.event('ring')
        this.turbo(0.62, 'Slip gate')
      } else {
        if (p.air > 2.31 || p.cells === 5) continue
        p.cells++
        this.event('star')
        if (p.cells === 5) this.event('bank')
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
