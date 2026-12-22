// What the game shows a new player, and when: one short line in the race at the moment it matters, never a box that stops it.
//   learn=new Learn({prefs,save,controls,touch})   once. Sorts the save: who has raced before knows the basics, an empty save starts on Rookie
//   learn.kit()                power-ups on or off for the next race. Off in the first two races of an empty save, unless switched on by hand
//   learn.begin(race)          before the lights. learn.step(back) after every tick, learn.event(name,label,kart), learn.end() at the flag
//   learn.plate(count,armed)   what stands on the plate now. learn.strip() the keys for the first race. learn.speaks(name) may a move be named yet
// Rules: one line at a time, 2.5 s at most. Gone for good once he has done it, three times at most if he does not, twice in one race. One new thing a race, and from
// stop 2 on one answer to a power-up besides; the answer goes first. In the save: prefs.learn={known,shown,paid,new}, prefs.hints===false is off.
// It only reads the race. Nothing here changes how anybody drives.
import { angle } from './course.js'
import { crossing } from './slot.js'
import { key } from './ui.js'
const STAY = 2.5,
  GAP = 9,
  REST = 1.5,
  TIMES = 3,
  TWICE = 2,
  LEAST = 0.9 // s a line stays, s before the same again, s between two things, showings in all and in one race, s to read it
// k(name): the key or button in use. Under a thumb the buttons have names, so t gives those
const TEXT = {
  boost: (k, t) => (t ? 'Tap Boost' : k('boost') + 'Boost'),
  slide: (k, t) => 'Hold ' + (t ? 'Drift' : k('drift')) + ' in the bend',
  pay: () => 'Let go · Boost',
  core: () => 'Drive through a core',
  fire: (k, t) => (t ? 'Tap the slot · Fire' : k('fire') + 'Fire'),
  slug: () => 'Slug behind · Move over',
  ramp: () => 'Take the ramp',
  trick: (k, t) => (t ? 'Hop' : k('hop')) + ' in the air · Trick',
  launch: () => 'Gas on 1',
  snap: () => 'Let go as the sparks flash',
  slipshot: () => 'Pull out now',
  roll: (k, t) => (t ? 'Hop' : k('hop')) + ' again · Barrel roll',
  link: () => 'Straight into the next drift',
  clean: (k, t) => (t ? 'Hop' : k('hop')) + ' as you land',
  side: (k, t) => 'Steer + ' + (t ? 'Hop' : k('hop')) + ' · Side hop',
  vent: () => 'Vent · Hop just before it',
  well: () => 'Well · Keep to its edge',
  cable: () => 'Cable · Drift to cut it',
  storm: () => 'Storm · Leave the ring',
  field: (k, t) => (t ? 'Tap the slot · Field stops it' : k('fire') + 'Field stops it'),
  behind: (k, t) => (t ? 'Slide off the slot · Fire behind' : k('back') + '+ ' + k('fire') + 'Fire behind'),
  jet: (k, t) =>
    t ? 'Slide off the slot · Vent ahead, ride it' : k('back') + '+ ' + k('fire') + 'Vent ahead · Ride it',
}
// The order in which they come. The first four are the basics of stop 1
const TOPICS = [
    ['boost'],
    ['slide', 'pay'],
    ['core', 'fire', 'slug'],
    ['ramp', 'trick'],
    ['launch'],
    ['snap'],
    ['slipshot'],
    ['roll'],
    ['link'],
    ['clean'],
    ['side'],
  ],
  BASICS = 4
const ANSWERS = ['field', 'vent', 'well', 'cable', 'storm', 'behind', 'jet']
const BEFORE = ['keys', 'boost', 'slide', 'pay', 'ramp', 'trick'] // known to everybody who played before there were hints
// Praise for these waits until the move has been shown. Done by chance it is not learned yet, done three times it is; a slipshot is mostly chance
const NAMED = {
  snap: 'snap',
  link: 'link',
  slipshot: 'slipshot',
  roll: 'roll',
  spin: 'roll',
  clean: 'clean',
  side: 'side',
}
const near = (d, l) => d - l * Math.round(d / l)
const raced = (p) =>
  !!(
    Object.keys(p.records || {}).length ||
    Object.keys(p.medals || {}).length ||
    Object.keys(p.cups || {}).length ||
    Object.keys(p.moonCups || {}).length ||
    p.tally?.races ||
    p.career?.won?.length
  )

export class Learn {
  constructor(host) {
    this.host = host
    const p = host.prefs
    if (!Array.isArray(p.learn?.known)) {
      const old = raced(p)
      p.learn = { known: old ? [...BEFORE] : [], shown: {}, paid: 0, ...(!old && { new: 1 }) }
      if (!old && p.level === 1) p.level = 0 // 1 was only ever the standard
    }
    this.race = null
    this.line = ''
    this.luck = {}
  }
  get on() {
    return this.host.prefs.hints !== false
  }
  get book() {
    return this.host.prefs.learn
  }
  kit() {
    const p = this.host.prefs
    return p.kit ?? !(p.learn.new && (p.tally?.races || 0) < 2)
  }
  knows(n) {
    return this.book.known.includes(n)
  }
  seen(n) {
    return this.book.shown[n] || 0
  }
  met(topic) {
    return topic.some((n) => this.seen(n) > 0 || this.knows(n))
  } // it has come up before
  spent(topic) {
    return topic.every((n) => this.knows(n) || this.seen(n) >= TIMES)
  }
  speaks(name) {
    const n = NAMED[name]
    return !n || !this.on || this.met([n])
  }
  know(n) {
    if (this.knows(n)) return
    this.book.known.push(n)
    if (this.line === n) this.stop()
    this.host.save()
    if (n === 'trick') this.know('ramp')
  }
  // ---- a race
  begin(race) {
    const c = race.course,
      L = c.len
    this.race = race
    this.line = ''
    this.at = 0
    this.rest = 0
    this.quiet = -9
    this.hurt = -9
    this.last = {}
    this.said = {}
    this.ready = 0
    this.live = -1
    this.free = 9
    this.own = -9
    this.after = { slug: null, vent: null, well: null, storm: null }
    this.bends = bends(c)
    this.rows = race.kit?.rows || []
    // What is new today: the first thing on the list that he has not met and that can happen here
    const can = [
      c.stars.length >= 5,
      this.bends.length > 0,
      !!race.kit,
      c.jumps.length > 0,
      true,
      this.book.paid >= 3 && this.bends.length > 0,
      race.cars.length > 0,
      c.jumps.length > 0,
      this.bends.length > 1,
      c.jumps.length > 0,
      !!race.kit,
    ]
    this.list = TOPICS.filter((t, i) => can[i] && !this.met(t) && !this.spent(t))
    this.basic = TOPICS.slice(0, BASICS).every((t, i) => !can[i] || this.met(t))
    this.fresh = null
    this.reply = '' // what came up for the first time in this race
    this.go = this.on && (this.list[0] === TOPICS[4] || (this.met(TOPICS[4]) && !this.spent(TOPICS[4])))
    if (this.go) this.told = false
  }
  end() {
    if (this.race) {
      this.stop()
      this.know('keys')
      this.race = null
    }
  }
  // May this line come now? Known, used up and just seen ones may not; of the unknown things only today's
  may(n) {
    if (
      this.knows(n) ||
      this.seen(n) >= TIMES ||
      this.said[n] >= TWICE ||
      this.race.time - (this.last[n] ?? -99) < GAP
    )
      return false
    const topic = TOPICS.find((t) => t.includes(n))
    if (!topic) return this.basic && (this.seen(n) > 0 || !this.reply || this.reply === n)
    if (this.met(topic) || this.fresh === topic) return true
    if (this.fresh) return false
    // Its moment may never come: in the second half of the race the next on the list may have it
    const r = this.race,
      late = r.cpu.me.s > r.laps * r.course.len * 0.5
    return this.list[0] === topic || (late && this.list[1] === topic)
  }
  start(n, live = -1) {
    const topic = TOPICS.find((t) => t.includes(n))
    if (topic) {
      if (!this.met(topic)) this.fresh = topic
    } else if (!this.seen(n)) this.reply = n
    this.line = n
    this.at = this.race.time
    this.live = live
    this.was = 0
    if (live >= 0 && n in this.after)
      this.after[n] = { i: live, born: this.race.time - this.race.kit.live[live].age }
    this.book.shown[n] = this.seen(n) + 1
    this.said[n] = (this.said[n] || 0) + 1
  }
  stop() {
    const n = this.line
    if (!n) return
    const t = this.race.time - this.at
    this.line = ''
    this.last[n] = this.rest = this.race.time
    this.before = n
    if (t < 0.5 && !this.knows(n)) {
      this.book.shown[n]--
      this.said[n]--
      if (this.after[n]) this.after[n] = null
    } // nobody can have read it
    this.host.save()
  }
  step(back) {
    // back: he is looking back, so what he fires goes that way
    const r = this.race
    if (!r || r.done) return
    const p = r.player,
      now = r.time
    this.free = p.drift ? 0 : this.free + 1 / 60
    // What he does by himself needs no words any more
    if (p.drift && p.charge > 0.2) this.know('slide')
    if (p.item) this.know('core')
    if (this.ready && !p.item) {
      this.know('fire')
      if (back && this.ready === 1) this.know('behind')
      this.own = back && this.ready === 2 ? now : -9
    }
    this.ready = p.item && !p.itemWait ? p.item : 0
    // A danger he was warned of is over: he has learned the answer unless it hit him
    if (r.kit)
      for (const n in this.after) {
        const w = this.after[n]
        if (!w) continue
        const l = r.kit.live[w.i],
          over =
            !l.on ||
            Math.abs(now - l.age - w.born) > 0.1 ||
            (n !== 'storm' &&
              (n === 'slug' ? near(p.s - l.s, r.course.len) < -3 : near(p.s - l.s, r.course.len) > 7))
        if (over) {
          this.after[n] = null
          if (this.hurt < w.born) this.know(n)
        }
      }
    if (!this.on) return
    if (this.line) {
      const t = now - this.at,
        due = t < STAY && (this.moment(this.line, true) || (t < LEAST && !this.gone()))
      if (!due) this.stop()
      else if (ANSWERS.includes(this.line)) return
    }
    if (p.hit || p.rail || now - this.quiet < 0.3) return
    // An answer goes before everything else. A line that has just come up is given time to be read, unless it can wait
    for (const n of ANSWERS)
      if (n !== this.line && this.may(n) && this.moment(n)) {
        this.stop()
        return this.start(n, this.live)
      }
    if (this.line) return
    for (const topic of TOPICS)
      for (const n of topic)
        if (
          n !== 'launch' &&
          this.may(n) &&
          (now - this.rest > REST || topic.includes(this.before) || !this.rest) &&
          this.moment(n)
        )
          return this.start(n, this.live)
  }
  gone() {
    const p = this.race.player
    return this.line === 'trick' || this.line === 'roll' || this.line === 'clean'
      ? !p.air
      : this.line === 'fire'
        ? !p.item
        : false
  }
  // Is it the moment for this line? on: it is standing there already and may stay a little longer
  moment(n, on = false) {
    const r = this.race,
      p = r.player,
      c = r.course,
      v = Math.max(8, p.speed),
      up = p.air > 0.5
    if (!on) this.live = -1
    switch (n) {
      case 'boost':
        return p.cells === 5 && !p.boost && (on || (!up && !p.drift && p.speed > 18 && this.wind(45) < 0.25))
      case 'slide': {
        const b = this.bend(p.s, 1)
        return (
          !p.drift &&
          !(b && this.ramp(this.gap(b) + 12)) &&
          (on
            ? this.inside(p.s) || (b && this.gap(b) < v * 1.4)
            : !up && v > 20 && b && this.gap(b) < v * 1.1 && this.gap(b) > v * 0.3)
        )
      }
      case 'pay':
        return p.drift && p.charge >= 0.56
      case 'core': {
        if (p.item) return false
        for (const s of this.rows) {
          const d = near(s - p.s, c.len)
          if (d > (on ? -3 : 22) && d < 62 && !up)
            return on || r.kit.cores.some((o) => Math.abs(near(o.s - s, c.len)) < 1 && o.back <= r.time)
        }
        return false
      }
      case 'fire':
        return p.item > 0 && !p.itemWait
      case 'slug':
        return this.slug(on ? 3.2 : 2.4, on ? 0 : 0.7)
      case 'ramp': {
        const j = this.ramp(on ? 90 : 80)
        return !up && j && (on || (near(j.s - p.s, c.len) > 34 && Math.abs(j.x - p.side) > 2.6))
      } // he is about to miss it
      case 'trick':
        return p.rampFlight && !p.trick && !p.rail && (on ? p.air > 0.2 : up && this.soon() > 0.6)
      case 'snap':
        return p.drift && (p.charge < 0.56 ? p.charge > 0.06 && p.due < (on ? 3 : 1.6) : on && p.tone < 0.35)
      case 'slipshot':
        return on ? p.draftTime > 0 : p.draftTime > 1 && r.time > 6 && p.speed > 30 && this.wind(60) < 0.3
      case 'roll':
        return p.trick && p.stunts === 1 && this.soon() > r.moves.left + (on ? 0.62 : 1.05)
      case 'link': {
        if (!p.drift) return on && this.free < 0.65
        const b = this.bend(p.s, -Math.sign(p.drift))
        return p.charge >= 0.4 && b && this.gap(b) < v * 1.3
      }
      case 'clean':
        return (
          p.rampFlight &&
          p.air > 0 &&
          !(p.stunts > 1) &&
          this.knows('trick') &&
          (on || (this.soon() < 0.95 && this.soon() > 0.3 && r.moves.flew > 0.5))
        )
      case 'side':
        return !up && (this.ahead(2, 1.7, 0.45, 1.2) || this.slug(1.8, on ? 0 : 0.6))
      case 'vent':
        return this.ahead(2, 1.8, on ? 0 : 0.5, 1.4)
      case 'well':
        return this.ahead(5, 2.2, on ? -0.2 : 0.6, 2.5)
      case 'cable':
        return this.onme(4)
      case 'storm':
        return this.onme(7)
      case 'field':
        return (
          p.item === 3 &&
          !p.itemWait &&
          !(p.field > 0) &&
          (this.slug(1.7, on ? 0 : 0.5) || this.onme(7) || this.ahead(2, 1.2, 0.3, 1))
        )
      case 'behind': {
        if (this.ready !== 1 || (!on && r.cpu.me.s < r.laps * c.len * 0.5)) return false // no danger, so it leaves the first half to those
        let back = false
        for (const k of r.cars) {
          const d = near(k.s - p.s, c.len)
          if (d > 0 && d < 80) return false
          if (d < -4 && d > -32 && Math.abs(k.side - p.side) < 4) back = true
        }
        return back && (on || this.wind(40) < 0.3)
      }
      case 'jet': {
        // the Vent goes the other way: ahead, to be ridden by whoever is in front
        if (
          this.ready !== 2 ||
          up ||
          (!on && (r.cpu.me.s < r.laps * c.len * 0.5 || this.wind(75) > 0.3 || this.ramp(80)))
        )
          return false
        for (const k of r.cars) {
          const d = near(k.s - p.s, c.len)
          if (d > 0 && d < 45) return false
        }
        return true
      }
    }
    return false
  }
  // ---- what the road and the others are about to do. live: which of the kit's things it is about
  slug(far, least) {
    const r = this.race,
      p = r.player
    if (!r.kit) return false
    for (let i = 0; i < r.kit.live.length; i++) {
      const l = r.kit.live[i]
      if (!l.on || l.type !== 1 || l.target !== 0 || l.owner === 0) continue
      const t = near(p.s - l.s, r.course.len) / Math.max(1, l.q - Math.max(0, p.speed))
      if (t > least && t < far && crossing(l, r) < 2.4) {
        this.live = i
        return true
      }
    }
    return false
  }
  ahead(type, far, least, wide) {
    const r = this.race,
      p = r.player,
      v = Math.max(12, p.speed)
    if (!r.kit) return false
    for (let i = 0; i < r.kit.live.length; i++) {
      const l = r.kit.live[i]
      if (!l.on || l.type !== type || l.owner === 0) continue
      const t = near(l.s - p.s, r.course.len) / v
      if (t > least && t < far && Math.abs(l.side - p.side) < l.q + wide) {
        this.live = i
        return true
      }
    }
    return false
  }
  onme(type) {
    const k = this.race.kit
    if (!k) return false
    for (let i = 0; i < k.live.length; i++) {
      const l = k.live[i]
      if (l.on && l.type === type && l.target === 0 && l.owner !== 0 && !(type === 7 && l.phase > 1)) {
        this.live = i
        return true
      }
    }
    return false
  }
  soon() {
    const p = this.race.player,
      g = this.race.cpu.g,
      v = this.race.moves.fall
    return (v + Math.sqrt(Math.max(0, v * v + 2 * g * p.air))) / g
  } // s until the wheels touch
  wind(d) {
    // how much the road turns within d metres
    const c = this.race.course,
      A = this.race.cpu.A,
      n = Math.ceil(d / c.size)
    let i = Math.floor((((this.race.player.s % c.len) + c.len) % c.len) / c.size),
      sum = 0
    for (let k = 0; k < n; k++) {
      const a = A[i % c.count],
        b = A[(i + 1) % c.count]
      sum += Math.abs(angle(b - a))
      i++
    }
    return sum
  }
  ramp(d) {
    const c = this.race.course,
      s = this.race.player.s
    for (const j of c.jumps) {
      const g = near(j.s - s, c.len)
      if (g > -2 && g < d) return j
    }
    return null
  }
  gap(b) {
    const L = this.race.course.len
    return (((b.from - this.race.player.s) % L) + L) % L
  }
  bend(s, dir) {
    // the next one worth a drift. dir 1: any, else only that way
    let best = null,
      d = 1e9
    const any = arguments[1] === 1 && !this.race.player.drift
    for (const b of this.bends) {
      const g = this.gap(b)
      if (g < d && (any || b.dir === dir)) {
        d = g
        best = b
      }
    }
    return best
  }
  inside(s) {
    const L = this.race.course.len
    for (const b of this.bends) {
      const d = (((s - b.from) % L) + L) % L
      if (d < (b.to - b.from) * 0.5) return true
    }
    return false
  }
  // ---- what happened
  event(n, label, kart) {
    if (kart || !this.race) return
    if (n === 'struck' || n === 'crash') {
      if (n === 'struck') this.hurt = this.race.time
      return this.stop()
    }
    if (n === 'trick' || n === 'launch') return this.know(n)
    if (n === 'cut') return this.know('cable')
    if (n === 'block' || n === 'parry') return this.know('field')
    if (n === 'ride') return this.know(this.race.time - this.own < 3 ? 'jet' : 'vent')
    if (n === 'boost') {
      if (label === 'Cell boost') this.know('boost')
      if (label === 'Drift boost' || label === 'Super drift') {
        this.know('pay')
        if (this.book.paid < 3) this.book.paid++
      }
      return
    }
    const m = NAMED[n]
    if (!m || this.knows(m)) return
    this.luck[m] = (this.luck[m] || 0) + 1
    if (this.met([m]) || (m !== 'slipshot' && this.luck[m] >= 3)) this.know(m)
  }
  // The HUD has something that cannot wait: wrong way, a new road
  hush() {
    this.quiet = this.race?.time ?? 0
    this.stop()
  }
  // ---- what stands there
  cap(n) {
    return key(this.host.controls.hint(n)) + ' '
  }
  plate(count, armed, other = false) {
    if (count > 0) {
      if (this.race?.time) return 'Resume'
      if (armed) return 'Launch set'
      if (!this.go || other || count > STAY) return ''
      if (!this.told) {
        this.told = true
        if (!this.met(TOPICS[4])) this.fresh = TOPICS[4]
        this.book.shown.launch = this.seen('launch') + 1
      }
      return TEXT.launch()
    }
    return this.line ? TEXT[this.line]((n) => this.cap(n), this.host.touch && !this.host.controls.pad) : ''
  }
  // Three keys, and only until the first race is over
  strip() {
    if (!this.on || this.knows('keys')) return ''
    const c = this.host.controls,
      k = (n) => key(c.hint(n))
    return (
      k('gas') +
      ' Gas ' +
      (c.pad ? key('Stick') : key(c.hint('left') + ' ' + c.hint('right'))) +
      ' Steer ' +
      k('brake') +
      ' Brake'
    )
  }
  turn() {
    this.host.prefs.hints = !this.on
    if (!this.on && this.race) this.stop()
    this.host.save()
  }
}
// Bends long enough for a drift to pay: where they begin and end, and which way they go. The same sum as the charge in physics.js, at 34 m/s
function bends(c) {
  const list = [],
    d = 3,
    n = Math.floor(c.len / d)
  let open = null
  for (let i = 0; i < n * 1.2; i++) {
    const s = i * d,
      arc = angle(c.at(s + 6).a - c.at(s - 6).a),
      dir = Math.sign(arc),
      q = Math.min(1, Math.max(0, (Math.abs(arc) - 0.042) / 0.092))
    if (open && (q < 0.12 || dir !== open.dir)) {
      open.to = s
      if (
        open.sum > 0.72 &&
        open.from < c.len &&
        !list.some((b) => Math.abs(b.from - (open.from % c.len)) < d)
      )
        list.push(open)
      open = null
    }
    if (!open && q > 0.12) open = { from: s, to: s, dir, sum: 0 }
    if (open) open.sum += ((q * d) / 34) * 0.95
  }
  return list
}
