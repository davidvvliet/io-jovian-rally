// The skill moves of the player's kart. Nobody needs them, and a kart that never uses them drives exactly as it always did.
//   snap       let go of a slide just after its sparks change colour: the boost kicks harder
//   link       from a paid slide straight into one the other way: it starts part-charged, a little more each time, up to three
//   slipshot   a second in the draft, then pull out: a short surge
//   roll spin  hop again in a ramp flight: the whip, then a barrel roll, then a full spin. Not finished at touchdown: heavy, no boost
//   clean      hop just before the wheels touch: a surge, and a slide that is already charging if you hold drift
//   side       hop while steering hard: a jump of about one kart's width
// race.moves is made by physics.js, which calls step, slide, release, press, land and hop. All state that others may show is on the kart:
//   surge      1..0 extra thrust and top speed, fades in .7 s         link    slides linked so far, 0..3
//   stunt      0 none, 1 whip, 2 roll, 3 spin: what it is turning now  stuntAt 0..1 how far     stunts  how many are asked for
//   tone       seconds since the sparks last changed colour           due     seconds until they do, 9 if not in sight
//   draftTime  seconds in the draft                                   event 'tone', strength 1 or 2: they change now
import { angle } from './course.js'
import { SLIDE, stage } from './slide.js'
import { FIRE, fill } from './fire.js'
export const MOVES = {
  cap: 7,
  push: 22,
  fade: 0.7, // a full surge: m/s on top, m/s² more thrust, seconds until it is gone
  snap: 0.12,
  kick: [0.4, 0.8, 1.2], // window, surge for the first and for the second colour
  link: 0.65,
  head: 0.12,
  more: 0.08,
  pay: 0.75, // window, charge to start with and more for each link, surge that each link adds when the slide is let go
  draft: 1,
  out: 2.7,
  shot: 1.5, // seconds in the draft, how far out, surge
  turn: [0.52, 0.62, 0.8],
  worth: [0.42, 0.75, 1.15],
  late: 0.3,
  heavy: 0.93, // seconds each trick takes, seconds of boost, no new trick this close to the ground, speed kept
  clean: 0.12,
  mash: 0.35,
  land: 1.15,
  crest: 0.6,
  ready: 0.25,
  level: 0.25,
  air: 0.3, // window, a press this soon before spoils it, surge after a ramp and after a crest, charge, how straight, shortest flight
  beat: 0.22, // hammering the key asks for no further tricks
  side: 2.9,
  jet: 0.3, // metres, seconds
}
const M = MOVES,
  near = (d, l) => d - l * Math.round(d / l)
export class Moves {
  constructor(race) {
    this.race = race
    this.p = race.player
    this.clear()
  }
  clear() {
    Object.assign(this.p, {
      surge: 0,
      link: 0,
      tone: 9,
      due: 9,
      draftTime: 0,
      stunt: 0,
      stuntAt: 0,
      stunts: 0,
    })
    this.was = this.left = this.flew = this.jet = this.fall = this.high = 0
    this.free = this.tap = this.last = 9
    this.dir = this.dash = 0
  }
  step(input, dt) {
    const p = this.p,
      c = p.charge
    if (p.surge) p.surge = Math.max(0, p.surge - dt / M.fade)
    // The sparks change colour. due counts down to it, so that eyes and ears can be there in time
    if (c - this.was < 0.1 && stage(c) > stage(this.was)) {
      // only by sliding
      p.tone = 0
      this.race.event('tone', undefined, stage(c))
    } else p.tone += dt
    p.due =
      p.drift && c > this.was && stage(c) < 3
        ? Math.max(0, (SLIDE.at[stage(c)] - c) / (c - this.was) - 1) * dt
        : 9
    this.was = c
    this.free += dt
    this.tap += dt
    this.last += dt
    if (!p.drift && this.free > M.link) p.link = 0
    this.flew = p.air > 0 ? this.flew + dt : 0
    this.fall = (p.air - this.high) / dt
    this.high = p.air // against the road, which may be coming up
    if (p.trick && !p.stunts) {
      p.stunts = p.stunt = 1
      this.left = M.turn[0]
    }
    if (p.stunt) {
      this.left -= dt
      if (this.left <= 0 && p.stunt < p.stunts) {
        this.left += M.turn[p.stunt++]
        this.race.event(p.stunt === 2 ? 'roll' : 'spin')
      }
      p.stuntAt = Math.min(1, 1 - Math.max(0, this.left) / M.turn[p.stunt - 1])
      if (!p.trick) p.stunt = p.stunts = p.stuntAt = 0 // the rail ended it
    }
    if (this.jet > 0) {
      const d = (this.dash * M.side * dt) / M.jet
      this.jet -= dt
      p.x += d * Math.cos(p.travel)
      p.z += d * Math.sin(p.travel)
    }
    if (this.race.cars.length) this.follow(dt)
  }
  // In the draft of the kart ahead, and out of it to the side you steer to
  follow(dt) {
    const p = this.p,
      L = this.race.course.len
    let on = 0,
      out = 0
    for (const r of this.race.cars) {
      const d = near(r.s - p.s, L),
        x = p.side - r.side
      if (d > 3 && d < 17) {
        if (Math.abs(x) < M.out) on = 1
        else if (Math.abs(x) < M.out + 1.5 && x * p.steer > 0) out = 1
      }
    }
    if (on) p.draftTime += dt
    else if (p.draftTime) {
      if (p.draftTime >= M.draft && out && p.speed > 28 && !p.rail) {
        p.surge = Math.max(p.surge, M.shot)
        this.race.event('slipshot')
      }
      p.draftTime = 0
    }
  }
  // A slide begins. Returns the charge it starts with
  slide() {
    const p = this.p,
      c = this.race.course,
      dir = Math.sign(p.drift)
    if (this.free > M.link || dir !== -this.dir || angle(c.at(p.s + 45).a - c.at(p.s).a) * dir < 0.1)
      return (p.link = 0) // only into a bend, but whoever flicks early is right
    p.link = Math.min(3, p.link + 1)
    this.free = 9
    this.race.event('link', undefined, p.link)
    return (M.head + M.more * p.link) * this.race.tune.link
  }
  // A slide has just paid its boost
  release() {
    const p = this.p
    this.free = 0
    this.dir = Math.sign(p.drift)
    const snap = p.tone <= M.snap + 1e-6,
      n = stage(p.charge)
    p.surge = Math.max(p.surge, (snap ? M.kick[n - 1] : 0) + M.pay * p.link * this.race.tune.link)
    this.race.event(snap ? 'snap' : 'release', undefined, n)
    return snap
  }
  // Hop pressed in the air, h metres up
  press(h, g) {
    const p = this.p,
      v = this.fall,
      soon = (v + Math.sqrt(Math.max(0, v * v + 2 * g * h))) / g
    const calm = this.last > M.beat
    this.tap = this.last < M.mash ? 9 : 0
    this.last = 0
    if (calm && p.trick && p.rampFlight && !p.rail && p.stunts < 3 && soon > M.late) p.stunts++
  }
  // Touchdown. Returns the seconds of boost the tricks are worth
  land(input, road) {
    const p = this.p,
      race = this.race,
      n = p.stunts,
      short = n > 1 && (this.left > 0 || p.stunt < n)
    if (short && !race.rookie) {
      p.speed *= M.heavy
      p.damping *= 1.8
      race.event('heavy', 'Heavy landing', 1)
    } else if (
      this.tap <= M.clean + 1e-6 &&
      this.flew >= M.air &&
      !p.rail &&
      Math.abs(angle(p.travel - road)) < M.level
    ) {
      if (p.rampFlight || p.crest || p.leap) {
        p.surge = Math.max(p.surge, (p.crest ? M.crest : M.land) * race.tune.land)
        fill(p, FIRE.clean * (p.crest ? 0.5 : 1))
      } // never for a hop of his own
      else p.speed /= 0.955 // your own hop: only what it took
      if (input.drift && Math.abs(p.steer) > 0.19) {
        p.drift = Math.sign(p.steer)
        p.charge = M.ready
        p.idle = p.slid = 0
        race.event('slide', undefined, p.drift)
      }
      race.event('clean')
    }
    p.stunt = p.stunts = p.stuntAt = 0
    this.tap = 9
    return short ? (race.rookie ? M.worth[0] : 0) : n > 1 ? M.worth[n - 1] * race.tune.trick : M.worth[0]
  }
  // Hop from the road while steering hard. The key counts, not how far the wheels are round already. With drift held it is the hop into a slide
  hop(input) {
    const p = this.p,
      dir = Math.sign(input.steer || 0)
    if (p.drift || input.drift || Math.abs(input.steer) < 0.8 || p.steer * dir < 0.12 || p.speed < 12) return
    this.dash = dir
    this.jet = M.jet
    this.race.event('side', undefined, dir)
  }
}
